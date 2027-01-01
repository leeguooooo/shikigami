// Package desk is what the app knows about the on-call service. The interface
// is written against Service alone: package link talks to the real one, and
// package demo makes one up. The field names are those of the messages of
// `shikigami lark oncall app`, whatever the case.
package desk

import (
	"context"
	"encoding/json"
	"errors"
	"slices"
	"time"
)

// App is a chat app the service answers in. Each is covered on its own.
type App string

const (
	Lark     App = "lark"
	WeChat   App = "wechat"
	DingTalk App = "dingtalk"
	Slack    App = "slack"
	Telegram App = "telegram"
	WhatsApp App = "whatsapp"

	// MailApp is the mailboxes. They are connected in the same window, and are
	// not among the chat apps.
	MailApp App = "mail"
)

// Apps are those this app can show. The service leaves out any other.
var Apps = []App{Lark, WeChat, DingTalk, Slack, Telegram, WhatsApp}

type Scope string

const (
	Person Scope = "person"
	Group  Scope = "group"
)

// State is how a chat is looked after now.
type State string

const (
	Covered State = "covered" // new messages are answered
	Held    State = "held"    // switched off by the user: no AI gets in
	Yours   State = "yours"   // the user wrote there; it goes on by itself at Until
	Stuck   State = "stuck"   // stopped by itself; Reason says why
	Off     State = "off"     // not covered, also under "everything"
)

// Reason is why a chat is Stuck.
type Reason string

const (
	ReasonUnread  Reason = "unread"  // a picture, file or voice message
	ReasonChecks  Reason = "draft"   // the draft failed the checks
	ReasonUnsure  Reason = "sent"    // not known whether the reply went out
	ReasonOffline Reason = "offline" // the chat's session was cut off
	ReasonGap     Reason = "gap"     // too many messages to read them all
	ReasonRun     Reason = "run"     // no draft came back
	ReasonSender  Reason = "sender"  // not sure who wrote
	ReasonCalm    Reason = "calm"    // not urgent, so the answer comes a little later
	ReasonLimit   Reason = "limit"   // too many replies within an hour
	ReasonLong    Reason = "long"    // messages too long
	ReasonFront   Reason = "front"   // WeChat was in front for too long
	ReasonPace    Reason = "pace"    // kept back to spare the account
	ReasonOpen    Reason = "open"    // not answered, and they may wait
	ReasonLook    Reason = "look"    // the user was said to be on it
	ReasonTag     Reason = "tag"     // a tag says that the user looks first
	ReasonRequest Reason = "request" // they ask the user to decide something
	ReasonShown   Reason = "shown"   // written, and goes out once the user presses Send
	ReasonQuota   Reason = "quota"   // Codex: the allowance is used up
	ReasonModel   Reason = "model"   // Codex: this account may not use the model
	ReasonSignIn  Reason = "signin"  // Codex is not signed in
	ReasonKey     Reason = "key"     // its key is in a variable that is not there
	ReasonNet     Reason = "net"     // its server cannot be reached
	ReasonStart   Reason = "start"   // Codex does not start
	ReasonOld     Reason = "old"     // this Codex cannot run confined
)

// Session is the agent session behind a chat.
type Session string

const (
	NoSession Session = ""
	Idle      Session = "idle"
	Working   Session = "working"
	Waiting   Session = "waiting" // stands at a question or a permission prompt
	Closed    Session = "closed"  // can be opened again as it was
)

type Chat struct {
	ID, Name string
	App      App
	Scope    Scope
	State    State
	Reason   Reason
	// Followed: a session of its own takes part, rather than the service.
	Followed bool
	Session  Session
	// SessionName is the title of that session, else its project.
	SessionName string
	// Review: every message waits for the user's yes.
	Review  bool
	Trusted bool
	// Level is how freely the chat is answered, and Levels what the user can
	// choose for it, empty where shikigami is too old to know them.
	Level  Level
	Levels []Level
	// Sparing is whether little is to be said in this group, nil where that
	// cannot be chosen. It stands apart from Level for apps that do not know it.
	Sparing *bool
	// Share is how much of what was said in this group today an AI wrote for the
	// user, nil where nobody counted.
	Share *Share
	// Spare tells whether the second AI may write here, "on" or "off"; empty
	// where there is none.
	Spare string
	Last  time.Time
	// Until is when a chat that is Yours goes on by itself.
	Until time.Time
	// Who is the key of the other person, as in Net.
	Who string
	// About and Head tell two of one name apart: the department of a person, or
	// what a group is for, and the key of who owns it. Empty where the apps did
	// not say, and on a phone.
	About, Head string
	// Mark is on or off where the chat has its own setting for Marks.
	Mark string
	// Marked: what an AI sends there carries the mark, by whichever setting. It
	// does not write in the user's voice then.
	Marked bool
	// Voice is how the user writes in this chat alone, nil where it is as
	// everywhere (Snapshot.Usual) and always was. Wish is what the user wants in
	// this chat, nil where none can be noted.
	Voice *ChatVoice
	Wish  *string
	Learn *VoiceStudy // while the user has it learn, and until they decide
	// Limit is how many messages an hour go out there, nil where nobody counts
	// them or shikigami is too old to say.
	Limit *Limit
	// Origins is who set what is not the default here, by the rule: wish, limit
	// or mark. Nil: shikigami is too old to say.
	Origins map[string]Origin
	// Follow is how a session follows a group in Lark. Nil: none does,
	// shikigami is too old to say, and on a phone.
	Follow *Following
	// Match is the other name that a search found the chat by, and Query what
	// was looked for, in lower case.
	Match, Query string
	// Account is whose chat this is, where the user has two accounts in its app.
	Account string
	// By is who answers there: a session by its address, OnCall, or empty for
	// nobody. Things are the matters in it that single sessions have.
	By     string
	Things []Affair
	// Giving is what became of giving it to another session, nil for nothing.
	Giving *Giving
	// Fixed: only one session can have it, the one that follows it.
	Fixed bool
	// Ending is what became of the last message there, nil where nobody knows.
	Ending *Ending
}

// EndKind is what was done about a message.
type EndKind string

const (
	EndWrite   EndKind = "write"   // a reply was begun
	EndAgain   EndKind = "again"   // the chat went on, so once more
	EndLater   EndKind = "later"   // the app refuses it for now
	EndSent    EndKind = "sent"    // answered
	EndQuiet   EndKind = "quiet"   // no answer needed
	EndYou     EndKind = "you"     // it waits for the user
	EndTrouble EndKind = "trouble" // it could not
	EndYours   EndKind = "yours"   // the user wrote there themselves
	StepSaid   EndKind = "said"    // in a Trace: a message
	StepLost   EndKind = "lost"    // in a Trace: one that cannot be read now
)

// Ending is what became of the last message of a chat. Text is the reason of
// the AI. A phone gets neither that nor Why.
type Ending struct {
	Is   EndKind
	Why  Reason
	Text string
	At   time.Time
}

// Trace is one step of how a message was dealt with. Text is read from the
// chat when it is asked for, and Type tells what a message without any is.
type Trace struct {
	Is   EndKind
	From string
	Mine bool
	Text string
	Type string
	Why  Reason
	At   time.Time
}

// OnCall is the service itself, where a chat has no session.
const OnCall = "oncall"

// Affair is a matter in a chat. Title and Asked are empty on a phone.
type Affair struct {
	ID, Session, Title, Asked string
	// Waits is them or us, or empty.
	Waits  string
	Since  time.Time
	Giving *Giving
}

// Giving is a chat or a matter on its way to a session: after the one that has
// it is done with its turn, or opening with a new session. trouble: nothing
// changed, and Why says what went wrong.
type Giving struct{ To, State, Why string }

// Hand is a session that runs on this Mac and can have a chat. Asks is what it
// needs from the user, not on a phone.
type Hand struct {
	ID, Name, Project, Asks string
	State                   Session
	// Untitled: Name says only that it is a session. Then Agent is the AI
	// (claude, codex or pi), Began when it started, if that is known, and there
	// is no Project where it runs in the home folder or a temporary one.
	Untitled bool
	Agent    string
	Began    time.Time
}

// LastWord is the last message of a chat; Last is nil where there is none to show.
type LastWord struct {
	App  App
	ID   string
	Last *struct {
		From string
		Mine bool
		Text string
		Type string
		At   time.Time
	}
}

// Gave is what came of giving a chat or a matter to a session. From is who had
// it, to give it back. Later: it goes there once that one is done, or the new
// one is open.
type Gave struct {
	From  string
	Later bool
	Ask   *Question
}

// Level is how freely a chat is answered.
type Level string

const (
	Careful Level = "careful" // the user sees every message before it goes out
	Normal  Level = "normal"
	Casual  Level = "casual"  // small talk in a group too, and more of it
	Sparing Level = "sparing" // in a group: no jokes, and what can wait comes later
)

// Manner is the level that holds for a chat, and Manners are those to choose
// from, both with Sparing.
func (c Chat) Manner() Level {
	if c.Sparing != nil && *c.Sparing {
		return Sparing
	}
	return c.Level
}

func (c Chat) Manners() []Level {
	if c.Sparing == nil {
		return c.Levels
	}
	return append(slices.Clone(c.Levels), Sparing)
}

// Share is the messages of today in a group, and those an AI wrote for the
// user. Much: so many that the others may mind.
type Share struct {
	AI, All int
	Much    bool
}

// Limit is the most messages an hour in a chat.
type Limit struct {
	// Most is 0 without a limit, which only a chat that is Free can have.
	Most int
	Free bool
	// Until is when the next message can go out, if they are used up.
	Until time.Time
}

// Origin is who set a rule for a chat.
type Origin struct {
	// By is user or session, and empty where nobody noted it.
	By, Who string
	At      time.Time
}

// Following is how a session follows a chat: what wakes it, and what it is told.
type Following struct {
	Wakes   string   // all, or mine for what is addressed to the user
	Words   []string // these wake it too
	Bots    string   // empty for none, all, or how many
	Keep    bool     // not only until a week goes by without a message
	Acks    bool     // "got it" wakes nobody
	Results int      // for so many minutes mere results are collected
	Trusted bool
	Told    string // what it reads with a message
	Wish    string // what the user wants there; it got that with the chat
}

// Allowed is something the user allowed that is in force now and is no setting
// of its own. Kind is mandate, reads, note or inbound. Who are the sessions,
// Text the scope or the note, and To who may be told of a note, empty for every
// colleague. At, Until and Last are zero where nobody knows or there is none.
type Allowed struct {
	Kind, ID, Who, Text, To string
	At, Until, Last         time.Time
	Count                   int
	// Phone is the one that it was agreed to on, if not on the Mac.
	Phone string
}

// Plugin is a program of the user's that sessions can hand a job to. It is not
// Ready when its files are no longer the ones the user agreed to.
type Plugin struct {
	Name, Description, When string
	Ready                   bool
	Added                   time.Time
}

// Looser is a rule that a session changed so that more goes out, until the user
// keeps it or takes it back. From and To are a number, empty for no limit, or
// on and off.
type Looser struct {
	Chat, Name          string
	App                 App
	Rule, Who, From, To string
	At                  time.Time
}

// Seat is one of two accounts that the user has in the same app.
type Seat struct {
	App App
	// ID is empty for the first one.
	ID, Name string
	All      bool // every direct chat in it is covered
}

// Marks tells whether what an AI sends for the user says so in front.
type Marks struct{ On bool }

// Ask is a session's request that only the user can answer.
type Ask struct {
	ID   string
	From string // the session's name
	At   time.Time
	// Text is the whole request. A yes is only taken once all of it showed.
	Text string
	// To is the chat the text goes to, for a message held back; empty for
	// an action.
	To string
	// Who is the key of the person it goes to, in a direct chat, and Chat
	// the ID of the chat.
	Who, Chat string
	// WaitsFor names who is asked instead of the user; empty when it is theirs.
	WaitsFor string
	// CanOpen: the session's tab can be shown.
	CanOpen bool
	// CanLater: the user can put it off until the morning.
	CanLater bool
	// Later is when a request that was put off comes up again.
	Later time.Time
	// Left: it cannot be undone, so the session went on without it. Nothing
	// waits for the user.
	Left bool
	// Calm: a question without hurry. It is answered with Reply.
	Calm bool
	// Question is set where a session noted what it waits for. It is answered
	// with Reply: the letter of one of Picks, or words. Next is what the
	// session does then.
	Question, Next string
	// Picks is the choices, a line each. Best is the one it advises and Took
	// the one it went ahead with as nobody answered, counted from 1; 0 is none.
	Picks      string
	Best, Took int
	// Making: the user said that they are there, and the session makes a code
	// that is good for a short while. CodeText is that code, to be scanned with
	// CodeQR, until CodeTill. It is only shown, and kept nowhere.
	Making   bool
	CodeText string
	CodeQR   bool
	CodeTill time.Time
	// Once: one yes is enough where all of Text shows. The service decides
	// that, and again when the yes comes.
	Once bool
	// Heavy: it deletes, spends, gives access or goes live. A phone agrees to it
	// with Seals alone.
	Heavy bool
	// Sealable: it would be Heavy, but no phone is registered yet, so a tap does.
	Sealable bool
	// Final is what of it cannot be undone, in the session's words.
	Final string
	// Same is the kind of work that the user can agree to as well; empty where
	// they cannot, as on a phone.
	Same Routine
	// Site is set where a session wants to sign in to a website.
	Site LoginAsk
	// Back is set where a phone wants to sign in to a chat app again.
	Back App
}

// PluginRun is what became of a plugin run that the user agreed to. State is
// starting, accepted (no result yet), completed, failed or unknown.
type PluginRun struct {
	ID, Plugin, Title, State string
	// At is when the result came, or before that when it started.
	At time.Time
}

// Rule is what a tag does to messages for the people who have it.
type Rule string

const (
	RuleOff  Rule = "off"  // sent as usual
	RuleAsks Rule = "asks" // requests are shown to the user first
	RuleAll  Rule = "all"  // everything is
)

type Tag struct {
	ID, Text string
	Sure     bool // false: a guess of the AI
}

type TagRule struct {
	Tag    string
	People int
	Rule   Rule
	// Set: the user chose the rule. Else it is what holds by itself.
	Set bool
}

// Thread is a session of Claude Code or Codex on this Mac, open or closed.
type Thread struct {
	ID, Name string
	Agent    string // claude or codex
	// Project is the name of the repository Dir is in.
	Project, Dir string
	State        Session
	// In is the program an open one runs in.
	In string `json:"app"`
	// Chat is the name of the chat it follows, or empty.
	Chat   string
	Last   time.Time
	Pinned bool
	// Waits: nothing goes on until the user answers in its tab. The service
	// calls such a session working, for apps that do not know this.
	Waits bool
	// Denied is what it says it wants to do, when the AI's own check stopped it.
	Denied string
	// Asks is what it said it needs from the user when it ended its turn.
	Asks string
	// Background: its turn is over, and a command of it still runs.
	Background bool
	// Listening: it is put away, and a message opens it. The service calls such
	// a session idle, for apps that do not know this.
	Listening bool
	// Missing: its directory is gone, and it can only be opened there.
	Missing bool
	// Command opens it by hand.
	Command string
}

// History is the sessions on this Mac, newest first.
type History struct {
	Items []Thread
	// Hidden counts those not worth going back to: run by scripts, or hardly
	// used. More counts those beyond what one page takes.
	Hidden, More int
	// Reading: the transcripts are still being read, and there will be more.
	Reading bool
	// Old: some transcripts cannot be read right now, and what is shown of them
	// may be out of date.
	Old bool
	// PutAway is nil where the service cannot do it.
	PutAway *PutAway
}

// PutAway closes sessions that only waited for so long, until a message comes.
type PutAway struct {
	On      bool
	Minutes int
}

// Awake: On keeps the Mac from sleeping by itself while it is plugged in. Ask:
// the user was not asked yet.
type Awake struct{ On, Ask bool }

// Halted is an open session that the AI's own check stopped. Only what the user
// says in its tab lets it go on.
type Halted struct {
	ID, Name string
	// Text is what the session says it wants to do.
	Text string
	At   time.Time
	// Can: it can be answered from here. Picks are its choices, a line each.
	Can   bool
	Picks string
}

// Pending is something that is not finished: who has it and whom it waits for.
type Pending struct {
	// ID is empty for one that is only seen, such as a message without an
	// answer. It goes away by itself.
	ID, What string
	// Session is the address of the session that has it, From its name.
	Session, From string
	// Waits is "me" for the user, a name, or empty while it is worked on.
	Waits string
	Since time.Time
	Next  string
	// Answered: they have written since.
	Answered bool
	// For is who waits for this from the user's side. Ready: it is done, and
	// they have not been told.
	For   string
	Ready bool
	// Due is when somebody said it would be done, or zero.
	Due time.Time
}

// Mail is a mail that a session waits for: an answer to one, or with New any
// new one that fits.
type Mail struct {
	ID  string
	New bool
	// Subject and Who, a sender or an addressee, may be empty. Both were
	// written by somebody else, or are what a new mail has to fit.
	Subject, Who string
	// Owner is the session's address, From its name.
	Owner, From string
	CanOpen     bool
	Until, Last time.Time
	Answers     int
	Once        bool // the first answer ends it
}

// Mailbox is all of them.
type Mailbox struct {
	// Trouble is why none would be noticed: "stopped", nothing looks for new
	// mail, or "unread", the mailbox cannot be read.
	Trouble string
	Items   []Mail
	// Round is nil when shikigami is too old for it.
	Round *Round
}

// Elsewhere says that a session is open already, in a program that cannot be
// told to show it.
type Elsewhere struct{ App, TTY string }

func (e *Elsewhere) Error() string { return "open in " + e.App }

// ChatPage is where a chat of another Mac opens on this one.
type ChatPage struct{ Page string }

func (c *ChatPage) Error() string { return "open here" }

// FarTab is a tab of Rex on another Mac, for the Rex of this one to show. Server
// is the run of the Rex server there, by which it is found among the hosts here,
// and At where that serves it to other devices of the user, if it does.
type FarTab struct {
	Server  string `json:"server"`
	Session string `json:"session"`
	Window  string `json:"window"`
	At      string `json:"at,omitempty"`
	// Join is set once the user said yes to that Mac becoming a host of their
	// Rex, and is the name it gets there.
	Join string `json:"join,omitempty"`
}

func (*FarTab) Error() string { return "a tab to show here" }

// NoBridge says why the Rex of this Mac did not show a FarTab: "norex", "apart"
// while it is not connected to that Mac, "blocked", or "unsure" when several Macs
// have the name of this one. Can: a yes of the user connects them.
type NoBridge struct {
	Why string
	Can bool
}

func (e *NoBridge) Error() string { return "rex: " + e.Why }

// Shut says that Rex did not let itself be switched to a tab, and where the user
// finds that tab: which one from the left, in the window of this name.
type Shut struct {
	Window string
	Tab    int
	Name   string
}

func (e *Shut) Error() string { return "blocked" }
func (e *Shut) Unwrap() error { return ErrBlocked }

// Moved says that the directory of a session is gone.
type Moved struct{ Dir string }

func (e *Moved) Error() string { return "gone: " + e.Dir }

// Trusted is a person or group the user trusts by name.
type Trusted struct {
	ID, Name string
	App      App
	Group    bool
}

// Contact is a person, with the tags that set how they are answered.
type Contact struct {
	ID, Name string
	Me       bool
	App      App
	Tags     []Tag
	Trusted  bool
}

// Learning is the reading of chats for who does what.
type Learning struct {
	Known       int // how many things it remembers
	On          bool
	Done, Total int // Total 0: not reading now
	Last        time.Time
	// Trouble is why the reading rests: quota, model, signin, key, net, start, old or failed.
	Trouble string
	// Why it stands still otherwise: paused or busy. Nothing: the last look found
	// hardly anything new.
	Why     string
	Nothing bool
	// Waits are the apps beside Lark that are not read now: paused or unread.
	Waits map[App]string
}

// Fault is what keeps the service from working.
type Fault string

const (
	NoFault     Fault = ""
	LarkOffline Fault = "lark"    // Lark cannot be read; mostly the sign-in expired
	Stopped     Fault = "stopped" // the service does not run

	// With these there is nothing to show; Load returns them as errors.
	Missing  Fault = "missing" // shikigami is not installed
	NotSetUp Fault = "setup"   // on-call was never turned on here
	TooOld   Fault = "old"     // shikigami is older than this app needs
	AppOld   Fault = "appold"  // and this app is older than shikigami needs
	Silent   Fault = "silent"  // it does not answer

	// And on a phone.
	Far      Fault = "far"      // the Mac cannot be reached
	Unpaired Fault = "unpaired" // no Mac is paired
)

func (f Fault) Error() string { return "on-call: " + string(f) }

// Why an action did not happen.
var (
	ErrExpired  = errors.New("expired")   // the question is over: ask again
	ErrReadOnly = errors.New("read only") // the service does not take orders from this build
	ErrBlocked  = errors.New("blocked")   // the terminal app refuses to be controlled
	ErrGone     = errors.New("gone")      // no longer there
	ErrUnsure   = errors.New("unsure")    // it may be open already
	ErrNoRex    = errors.New("no rex")    // it needs Rex, which is not installed
)

// Behind tells how a shikigami stands that works but is too old for some of
// what this app shows.
type Behind string

const (
	UpToDate Behind = ""
	Renewing Behind = "renewing" // it is being brought up to date
	Old      Behind = "old"      // and that waits for the user, or failed
	NoNewer  Behind = "nonewer"  // there is no newer one to install yet
)

// Update is what shikigami found when it last looked for a newer version of
// itself. It installs one without being asked, unless the user turned that off.
type Update struct {
	Latest  string
	Checked time.Time
	Failed  bool // several times in a row
	// News is the main thing in each version after the installed one, the newest
	// first, in the user's language.
	News []Brought
	// Late is said once, on the overview: it is far behind, or cannot look.
	Late *Late
}

// Brought is what one version of shikigami brings. Day is when it came out.
type Brought struct{ Version, Day, Text string }

// Late is in the user's language already. Can: the button for it helps.
type Late struct {
	Title, Text string
	Can         bool
}

// Sample is a message somebody wrote to the user, or a made-up one, and the
// draft for it that is shown and never sent.
type Sample struct {
	Name, Text string
	App        App
	At         time.Time
	Made       bool // nobody wrote it
	// State is look, ready, reading, writing or draft.
	State      string
	Slow       bool // reading or writing takes longer than usual
	Draft, Why string
	Trouble    string // nothing was written: ai or stopped
}

// Connection is a chat app and where it stands: ready, missing (its program is
// not installed), unfit (it does not run on that computer), signin, approval
// (somebody else has to allow it), unclear, or trouble (connected, but it
// cannot be read; How says why).
type Connection struct {
	App       App
	Connected bool
	State     string
	How       string // one line about what is next, in the service's words
}

// ChatVoice is how the user writes in one chat. Text is empty where that is as
// everywhere again, and Before what it was until the last change.
type ChatVoice struct {
	Text, Before string
	At           time.Time
	Learnt       int // from so many messages of the user's; 0 when they wrote or changed it
	Hidden       int // so many examples with the words of others, which only the Mac shows
}

// VoiceStudy is how far shikigami is with learning how the user writes in a
// chat, and what came of it: nothing of it is kept until they take it.
type VoiceStudy struct {
	State string // reading, writing, ready, few or failed
	// On is mac or phone when the user pressed for it in another window. What
	// others wrote in the chat stays there, so there is nothing but the State.
	On          string
	Days, N     int // messages the user typed there, in so many days
	Usual, Turn int // characters in one, and how many they send in a row
	Tries       []VoiceTry
	Examples    []string // each a question and an answer, as they will be kept
}

// VoiceTry is one question from the chat, what an AI answers now, what it would
// answer then, and what the user answered.
type VoiceTry struct{ Q, Now, Then, Was string }

// VoiceMost and WishMost are the most a ChatVoice.Text has, in bytes, and a
// Chat.Wish, in characters.
const (
	VoiceMost = 600
	WishMost  = 500
)

// Snapshot is everything that shows, at one moment.
type Snapshot struct {
	// Usual is what an AI gets on how the user writes, in every chat without a
	// Voice. Nil: shikigami is too old to say.
	Usual   *string
	Version string
	Started time.Time
	Checked time.Time // the last look for new messages
	Healthy float64   // the share of the last 24 hours that worked; negative: unknown
	Fault   Fault

	Paused      bool // by "pause everything"
	All         bool // everything in Lark is covered
	WeChatAll   bool // and every direct chat in WeChat
	WeChatReady bool
	// WeChatNews: the user connected WeChat and was not told yet what it
	// announced about automatic replies.
	WeChatNews bool
	// Awake is whether the Mac may fall asleep while on-call answers. Nil: not told, or no Mac.
	Awake *Awake
	// Folder is set while the folder for sessions of chats is not confirmed yet:
	// "needed" when the next one would wait for that, else "open".
	Folder string
	// Screen: on-call can be looked at in a tab.
	Screen bool
	// Held is since when macOS most likely waits for the user to allow something
	// before on-call can run in the background; zero for no such thing.
	Held time.Time
	// Rex is installed.
	Rex bool
	// Accounts is empty while there is only one in each app.
	Accounts []Seat
	Trial    bool
	// Apps is nil when shikigami is too old to say.
	Apps []Connection
	// First is the step of the first use that the user is at: extras, app, ai,
	// chats or done. Empty for everybody who did not start in this app.
	First string
	// Try is the message that a first draft can be written for, at the last of
	// those steps. Nil for a shikigami that cannot.
	Try *Sample

	// Crew are the sessions that chats can go to, nil where shikigami is too old
	// to say.
	Crew []Hand

	Loosened []Looser
	Asks     []Ask
	Runs     []PluginRun // agreed to in the last day; none on a phone
	Blocked  []Halted
	// Awaits are open sessions that said they wait for the user, with what they
	// need. They go away once the user writes in their tab.
	Awaits   []Halted
	Board    []Pending
	Chats    []Chat
	Contacts []Contact
	Rules    []TagRule

	// Marks is nil when shikigami is too old to say.
	Marks *Marks
	// Backup is nil when shikigami is too old to say, and on a phone.
	Backup *Backup
	// Free is nil when shikigami is too old to say.
	Free *FreeHand
	// Delegates is nil when shikigami is too old to say.
	Delegates []Delegate
	Suggested []Delegate
	// Away is nil when the user is not on leave and there is nothing to look
	// at from the last one.
	Away *Away `json:"leave"`
	// Lately is what others decided for the user since they last looked, the
	// newest first. Empty while they are on leave: then Away has it.
	Lately []Settled `json:"lately"`
	// AwayWith is nil where nobody can be named to decide during a leave.
	AwayWith *AwayWith `json:"leaveWith"`
	// Absent are the colleagues on leave, now or later. It is nil when shikigami
	// is too old to say, and on a phone.
	Absent []Absence
	// Handover is nil when there is nobody to hand over to.
	Handover *Handover
	// Decide is what the sessions of others ask the user.
	Decide []Dilemma
	// Folks: people can be asked for a page at a time. Only a phone gets this.
	Folks bool
	// Waiting is who waits for an answer, the longest first. It is nil when
	// shikigami is too old to say.
	Waiting []Wait
	// Greetings are the answers to New Year greetings that still go out.
	Greetings *Line
	// Talk is what the user and the assistant said. It is nil when shikigami is
	// too old to have one.
	Talk     *Assist
	TrustAll bool
	Trusts   []Trusted
	// Except are the colleagues that TrustAll leaves out.
	Except []Trusted
	// Allowed is nil when shikigami is too old to say, and so is Plugins, which
	// is nil too on a phone and when the list cannot be read.
	Allowed []Allowed
	Plugins []Plugin
	// Receive is nil when shikigami is too old to say, and on a phone.
	Receive  *Receive
	Learning Learning

	// Aside are the connections whose page the user does not want: mail, douyin,
	// wecom and front. It is nil when shikigami is too old to keep that, and on a
	// phone.
	Aside []string

	// Mail is nil when shikigami is too old to say.
	Mail *Mailbox
	// Douyin is nil when shikigami is too old to say.
	Douyin *Site
	// WeCom is nil when shikigami is too old to say, and on a phone.
	WeCom *Relay
	// Front is nil when shikigami is too old to say, and on a phone.
	Front *Front
	// Dates is nil when shikigami is too old to say.
	Dates *Dates
	// Follow is what is to be asked at a time. It is nil when shikigami is too
	// old to say.
	Follow []Follow
	// Todos is nil when shikigami is too old to say, and on a phone.
	Todos *Todos
	// Memory is nil when shikigami is too old to have one, and on a phone.
	Memory *Memory
	// Notes is nil when shikigami is too old to say, on a phone, and where
	// memory-use does not run.
	Notes *Notes
	// Tools is nil when shikigami is too old to say, and on a phone.
	Tools *Toolbox
	// Extras is nil when shikigami is too old to say, and on a phone.
	Extras *Extras
	// Made is nil when shikigami is too old to say.
	Made *Made
	// Notify is nil when shikigami is too old to say, and on a phone.
	Notify *Notify
	// Pulse is nil when shikigami is too old to say, and on a phone.
	Pulse *Pulse
	// Net is nil when shikigami is too old to say.
	Net *Net `json:"people"`
	// AI is nil when shikigami is too old to say, and on a phone.
	AI *AI
	// Voice is nil when shikigami is too old to say, and on a phone.
	Voice *Voice

	// Update is nil when shikigami is too old to say.
	Update *Update
	// Duty is every account here, for another Mac to tell the same one.
	Duty []Shift

	// ReadOnly: the service shows everything and takes no orders.
	ReadOnly bool
	// Behind is the app's own finding, not the service's.
	Behind Behind `json:"-"`
}

// Assist is the conversation with the assistant, the same on the Mac and a phone.
type Assist struct {
	Entries []Spoken
	// Aloud: it takes sentences that were spoken, and knows them from typed ones.
	Aloud bool
	// Used is what the user had it do in sentences that are gone by now: waiting,
	// covered or an act of an Outcome.
	Used []string
}

// Spoken is a sentence of the user and what came of it. State is asked, working,
// done or lost: nobody was there to do it, or not to its end.
type Spoken struct {
	ID, From, Said, State string
	At                    time.Time
	Parts                 []Outcome
	// Steps are what is done for it, as it goes on, and Took is how many
	// milliseconds there were from the sentence to the last answer.
	Steps []Stage
	Took  int
}

// Stage is one of them: queue, read, find, matter or help. A name is as the
// user typed it.
type Stage struct {
	Do   string
	App  App
	Name string
	N    int // read: how many things were asked for
	At   time.Time
	Ms   *int // how long it took, nil while it is under way
	Late bool // it did not come to an end
}

// Outcome is one thing that came of it: what Kind says of Act, which are in
// src/platforms/talk.ts.
type Outcome struct {
	Kind, Act string // Kind is one of Cards
	Things    []Whom
	Total     int    // of a list that shows only its beginning
	Name      string // what the user called it
	Apps      []App  // everybody there is covered, or what a question was about
	Silent    []App  // did not answer
	Paused    bool
	Why       string
	Detail    string
	State     string // of a question: open, yes, no or late
	Aloud     bool   // asked only since it was spoken
	Pick      int    // from 1
	Undo      string // can, done or moved
	Trial     bool   // only drafts
	Is, By    string // how it stands, and which session or team that is with
	Until     time.Time
	Text      string // an answer in words
	Rows      []Row
	Day, Ref  string   // today, yesterday or week, and the report to open
	Of        []string // of several things in one sentence, the user's words for those that this answers
	Page      string   // where the app does what the assistant cannot
	Draft     *Draft   // of a date to keep
	// Of a chat: Session is that one can be shown, and Job that a session can be
	// opened to do what was asked, which then reads what Reads says, group or
	// person. Open is want, done or no, where its session was asked for.
	Session          bool
	Job, Reads, Open string
	// Of a person: what the user is to remember them by, and that this was noted
	// just now.
	Recall string
	Noted  bool
}

// Cards are the kinds of an Outcome that this app can show. It says so in its
// greeting, so that a newer service answers with none that it would not know.
var Cards = []string{
	"waiting", "covered", "did", "ask", "pick", "nobody", "already", "failed", "unclear", "page", "later",
	"state", "app", "person", "day", "due", "matter", "help", "which", "missing", "work", "date", "tap",
}

// Row is a line of an answer. Kind and Ref are what it is from: a matter, date,
// session, or a place in the docs.
type Row struct {
	Kind, Ref, Title, Line, State string
	App                           App
	At                            time.Time
	Origins                       []Whence
}

type Whom struct {
	ID   string
	App  App
	Name string
	Is   string // covered or off, in a list to pick from
}

// Shift is an account of the user, and whether it is answered for. Who is the
// same on every Mac, and says nothing else.
type Shift struct {
	App App
	Who string
	On  bool
	// Mac is the one it is on. Empty: shikigami there is too old to hand over.
	Mac string
	// Can: nothing keeps this Mac from answering for it.
	Can bool
	// Scope is what is looked after, or was until it moved. See Reach.
	Scope json.RawMessage
	// Groups are those that sessions here follow. They wait when it moves.
	Groups []string
	// Took are the changes by which it came here, the last first, and Moving
	// is the one by which it left, as long as nobody said that it arrived.
	Took   []string
	Moving *Moving
}

// Same tells whether it is the same account.
func (s Shift) Same(x Shift) bool { return s.App == x.App && s.Who == x.Who }

// Reach is the part of Shift.Scope that a person wants to know. The service on
// the other Mac gets the whole of it.
type Reach struct {
	All          bool
	Targets, Off []struct{ Chat, Name string }
}

// Reach is empty if nobody knows what is looked after.
func (s Shift) Reach() (r Reach, ok bool) {
	if json.Unmarshal(s.Scope, &r) != nil {
		return Reach{}, false
	}
	return r, r.All || len(r.Targets) > 0
}

// Moving is on-call on its way to another Mac.
type Moving struct {
	ID string
	To Mac
	At time.Time
}

type Mac struct {
	ID   string `json:"id"`
	Name string `json:"name"`
}

// NoLark tells that Lark was never connected here: what needs it says so then,
// and is no fault. An old shikigami works only with Lark.
func (s Snapshot) NoLark() bool {
	for _, a := range s.Apps {
		if a.App == Lark {
			return !a.Connected
		}
	}
	return false
}

// NoApp tells that no chat app is connected at all.
func (s Snapshot) NoApp() bool {
	for _, a := range s.Apps {
		if a.Connected {
			return false
		}
	}
	return s.Apps != nil
}

// Verb is something the user can do.
type Verb string

const (
	// Renew brings an old shikigami up to date. The app does that itself.
	Renew Verb = "renew"
	// Skip starts shikigami without a chat app that holds it up, until the app is
	// opened again, and Unskip takes that back. The app does both itself.
	Skip   Verb = "skip"
	Unskip Verb = "unskip"
	// PutAside takes the page of a connection, the ID, out of the sidebar, or puts
	// it back: Text is on or off.
	PutAside Verb = "cn-aside"

	Pause      Verb = "pause"
	Resume     Verb = "resume"
	CoverAll   Verb = "all"
	UncoverAll Verb = "unall"
	StartTry   Verb = "trial"
	GoLive     Verb = "live"

	Cover Verb = "cover"
	Hold  Verb = "hold"
	// Admit lets sessions into a Held chat again, without covering it.
	Admit    Verb = "admit"
	Leave    Verb = "leave"
	ReviewOn Verb = "review"
	Direct   Verb = "direct"
	// ChatLimit sets a chat's Limit to the number in Text; empty: the default.
	ChatLimit Verb = "limit"
	// ChatLevel gives a chat the Level in Text, with the Limit that belongs to it.
	ChatLevel Verb = "level"
	// SetVoice makes Text how the user writes in a chat, and SetWish what they
	// want there. Empty: as everywhere, and nothing. OpenUsual opens on the Mac
	// what the user wrote on how they write everywhere.
	SetVoice  Verb = "ch-voice"
	SetWish   Verb = "ch-wish"
	OpenUsual Verb = "ch-usual"
	// RuleBack takes back what a session set in a chat, and RuleKeep makes it
	// the user's own. Text is the rule.
	RuleBack Verb = "ch-back"
	RuleKeep Verb = "ch-keep"
	// RulePlain sets trust, acks or results of a chat that a session follows
	// back to the default. Text is the rule.
	RulePlain Verb = "ch-plain"
	// Disallow takes back what is Allowed: its Kind is the Tag.
	Disallow Verb = "pm-end"
	// DropPlugin takes a Plugin off the list, by its name in ID.
	DropPlugin Verb = "pl-drop"
	// Include ends that a colleague is left out of TrustAll.
	Include Verb = "unexcept"
	// LearnVoice learns from one chat how the user writes there. Text is empty
	// to begin, or again, use, stop, or drop and one of the Examples.
	LearnVoice Verb = "ch-learn"
	Reopen     Verb = "reopen"

	Agree Verb = "agree"
	// AgreeOnce agrees without a second question to an Ask with Once.
	AgreeOnce Verb = "agree-once"
	Refuse    Verb = "refuse"
	Later     Verb = "later" // asks again in the morning
	Reply     Verb = "reply" // answers a Calm one, or one with a Question, with Text

	Trust    Verb = "trust"
	Distrust Verb = "distrust"
	// Sessions do what can be undone without asking.
	Free        Verb = "free"
	Unfree      Verb = "unfree"
	TrustAll    Verb = "trustall"
	DistrustAll Verb = "distrustall"

	// People who decide for the user: what a session suggested, and what is set.
	Appoint   Verb = "delegate"
	Dismiss   Verb = "nodelegate"
	Unappoint Verb = "undelegate"
	Grave     Verb = "grave"
	Ungrave   Verb = "ungrave"

	// The user's own leave: it ends now, a decision of somebody else becomes a
	// no, or they have looked at it all.
	EndAway  Verb = "leave-end"
	Unsettle Verb = "leave-mind"
	SeenAway Verb = "leave-seen"

	// A Dilemma: pick the option whose letter is in Text, answer with Text, or
	// leave it.
	PickFor Verb = "de-pick"
	SayFor  Verb = "de-say"
	DropFor Verb = "de-drop"
	// NoAnswer takes a chat out of those that wait, until they write again.
	NoAnswer Verb = "wt-drop"
	// WriteFor has the AI draft an answer there, SendIt sends what the user made
	// of it after ten seconds, and UndoIt takes it back until then.
	WriteFor Verb = "wt-write"
	SendIt   Verb = "wt-send"
	UndoIt   Verb = "wt-undo"
	// NeedsOne has a draft written where on-call saw no need to answer.
	NeedsOne Verb = "wt-need"
	// GreetWrite has drafts written for several New Year greetings, GreetSend
	// sends several, and GreetStop keeps back those that did not go out. Text is
	// a list of Greet.
	GreetWrite Verb = "gr-write"
	GreetSend  Verb = "gr-send"
	GreetStop  Verb = "gr-stop"

	// Say tells the assistant Text, under an ID that the app makes up: the same
	// one twice is done once. The others press a button of what it showed, with
	// the ID "<sentence>:<part>"; SayPick has the number of the row, from 1, in Text.
	Say      Verb = "tk-say"
	Hear     Verb = "tk-hear" // the same, spoken: a yes in it agrees to nothing
	SayPick  Verb = "tk-pick"
	SayYes   Verb = "tk-yes"
	SayNo    Verb = "tk-no"
	SayUndo  Verb = "tk-undo"
	SayAgain Verb = "tk-again" // look once more where an app did not answer
	SayWork  Verb = "tk-work"  // a session does it, and may read that chat for it

	AddTag   Verb = "tag"
	SetRule  Verb = "rule"
	Right    Verb = "right"
	Wrong    Verb = "wrong"
	Learn    Verb = "learn"
	StopRead Verb = "stoplearn"
	// ReadNow reads what is new at once, or tries again after trouble.
	ReadNow Verb = "readnow"
	Forget  Verb = "forget"
	// LearnAll learns from all of WeChat, ForgetAll takes back what that found.
	LearnAll  Verb = "all-learn"
	StopAll   Verb = "all-stop"
	ForgetAll Verb = "all-forget"
	// LearnAgain counts the chats of an app again, LearnMore reads about more
	// people today than usual.
	LearnAgain Verb = "all-again"
	LearnMore  Verb = "all-more"
	// LearnOn reads on until the allowance is used up, with the AI and the model
	// in ID and Text if one is named; see SortWith.
	LearnOn Verb = "all-go"

	// Text is the address of the session, OnCall, or NewHand.
	GiveChat  Verb = "mv-host"
	GiveThing Verb = "mv-thing"
	// What waits goes on at once, or not at all; Tag is "thing" for a matter.
	GiveNow Verb = "mv-now"
	GiveNot Verb = "mv-no"

	Open  Verb = "open"  // goes back to a session: its tab, or a new one
	Close Verb = "close" // ends a session; it can be opened again
	Pin   Verb = "pin"
	Unpin Verb = "unpin"
	// Sessions that only wait are put away, or stay open.
	PutAwayOn  Verb = "pa-on"
	PutAwayOff Verb = "pa-off"
	// WeChatSeen says that the user read what WeChat announced.
	WeChatSeen Verb = "wx-seen"
	// LateSeen says that the user read that shikigami is behind.
	LateSeen Verb = "up-seen"
	// StayAwake keeps the Mac from sleeping while it is plugged in.
	StayAwake Verb = "wk-on"
	MaySleep  Verb = "wk-off"
	// TryOne has a first draft written that is only shown, TryNext one for
	// another message.
	TryOne  Verb = "tr-one"
	TryNext Verb = "tr-next"
	// ConfirmFolder opens the tab in which Claude Code asks for it.
	ConfirmFolder Verb = "tr-open"
	// ShowOnCall opens the tab to look at on-call, MoveAgain has it try the
	// background once more.
	ShowOnCall Verb = "bg-show"
	MoveAgain  Verb = "bg-again"
	// Tick finishes what is on the board.
	Tick Verb = "bd-done"
	// SeenWait takes a session that waits off the list, until it stops anew.
	SeenWait Verb = "aw-seen"
	// SayWait answers it: Text goes to the session, Tag is when it asked.
	SayWait Verb = "aw-say"
	// MarkDone says that something in a daily report is over, MarkOpen that it
	// is not, whatever was found.
	MarkDone Verb = "dd-done"
	MarkOpen Verb = "dd-open"

	Unwatch   Verb = "unwatch"   // stops waiting for a mail
	MailStart Verb = "mailstart" // looks for new mail again

	OpenSession Verb = "session" // shows the tab of the session behind a chat
	OpenChat    Verb = "chat"    // opens the chat in its app
	ShowFarTab  Verb = "rx-show" // shows the FarTab in Text, as JSON, in the Rex of this Mac
	Retry       Verb = "retry"
	Connect     Verb = "connect" // signs in to a chat app, or sets it up
	Begin       Verb = "begin"   // installs shikigami where it is missing, and sets on-call up
	GoToStep    Verb = "first"   // goes to the step of the first use in Text, "" to end it
)

// NewHand is a session that is still to open.
const NewHand = "new"

// Action is a verb and what it is about.
type Action struct {
	Do   Verb   `json:"do"`
	ID   string `json:"id,omitempty"` // of a chat, contact, request, session or tag
	App  App    `json:"app,omitempty"`
	Name string `json:"-"` // to show; never decides anything
	// Scope is what kind of chat it is about, to say what the yes means there.
	Scope Scope  `json:"-"`
	Tag   string `json:"tag,omitempty"`
	Rule  Rule   `json:"rule,omitempty"`
	// Person is the one to take off a setting; empty for all of them.
	Person string `json:"person,omitempty"`
	// Text is what the user wrote.
	Text string `json:"text,omitempty"`
}

// Question is what the service wants to hear a yes to before it acts. The
// service decides what needs one, so no client can leave it out.
type Question struct {
	ID     string
	Action Action
	// Detail is the full text the yes is about, if any.
	Detail string
	// Why a session is not closed or opened at once: working, chat, unknown
	// or args.
	Why string
}

type Page struct {
	Items []Chat
	Next  string
}

// Folk are people an app finds by a name.
type Folk struct {
	Items []Found
	// In is where it looked: "directory" of the company, the user's "contacts" or
	// only "chats"; "failed" when it gave no answer now, and empty when the app
	// is not connected.
	In string
	// With "failed": Why is "scope" without the permission, "signin" when the
	// sign-in ended, or "failed", and Say what the app answered.
	Why, Say string
}

// Found is one of them. Key is as in Net, Team the department and Match the
// other name they were found by.
type Found struct {
	Key, Name, Team, Match string
	App                    App
	Never                  bool // there is no chat with them yet
}

// Service is the on-call service. Its methods may take long and are called off
// the main thread.
type Service interface {
	// Load returns the state, or a Fault when there is none to show.
	Load(ctx context.Context) (Snapshot, error)
	// Watch calls fn, on any goroutine, after something changed.
	Watch(fn func()) (stop func())
	// Do acts, or returns the question to ask first and changes nothing.
	Do(ctx context.Context, a Action) (*Question, error)
	// Share says yes to a request and to its kind of work until then, in the
	// words that the user saw. The request is as they saw it: the service
	// refuses if its text or project is another one by now.
	Share(ctx context.Context, seen Ask, text string, until time.Time) error
	// Enter says yes to signing in to a website, once, today until then, always
	// or for the whole project. The request is as the user saw it, as with Share.
	Enter(ctx context.Context, seen Ask, choice string, until time.Time) error
	// Give is Do for GiveChat, GiveThing and GiveNow: it says who had it before.
	Give(ctx context.Context, a Action) (Gave, error)
	// Said are the last messages of chats, on this Mac only. One that is left out
	// is still being read.
	Said(ctx context.Context, of []Chat) ([]LastWord, error)
	// Steps is how the last message of a chat was dealt with, the first step
	// first; empty where nothing is known of it.
	Steps(ctx context.Context, c Chat) ([]Trace, error)
	// Confirm is the user's yes to a question. It fails once the question
	// expired or something else changed meanwhile.
	Confirm(ctx context.Context, id string) error
	// Sessions lists those worth going back to, or all. With a query it looks
	// through all of them, also in what was said.
	Sessions(ctx context.Context, query string, all bool) (History, error)
	// Find lists chats that are not covered yet.
	Find(ctx context.Context, app App, scope Scope, query string) (Page, error)
	// Folk finds people by name in one app, also those the user never wrote with.
	Folk(ctx context.Context, app App, query string) (Folk, error)
	// Daily is the report of a day.
	Daily(ctx context.Context, ask DailyAsk) (Daily, error)
	// Folks is a page of the people, for a phone, and Card what is noted about one.
	Folks(ctx context.Context, ask FolksAsk) (Folks, error)
	Card(ctx context.Context, id string) (Card, error)
	// Year is the review of a year that a daily report named.
	Year(ctx context.Context, year int) (Year, error)
	// Calendars are the days of these people, by their IDs. Without any: of those
	// the user keeps beside each other, and of the user. keep has it be these from
	// now on.
	Calendars(ctx context.Context, ids []string, keep bool) (Calendars, error)
	// Agenda is a day or a week of the user and of colleagues.
	Agenda(ctx context.Context, a AgendaAsk) (Agenda, error)
	// Draft reads a sentence about something to come and keeps nothing. at is the
	// time that the user pointed at, for a sentence that names none.
	Draft(ctx context.Context, text string, at time.Time) (Draft, error)
	// Taken are the titles of what the user has in the hour from then on.
	Taken(ctx context.Context, at time.Time) ([]string, error)
	// Note changes what is noted about people. It needs no question: each
	// change can be taken back.
	Note(ctx context.Context, a Action) (Noted, error)
	// Where tells of a chat app that is connected.
	Where(ctx context.Context, app App) (Place, error)
	// Join takes the user through connecting it one step at a time, and Part
	// disconnects it. The first field is "start", and "stop" is sent when the
	// user gives up. What they typed must not be kept, shown or logged.
	Join(ctx context.Context, app App, field, key string) (Joined, error)
	Part(ctx context.Context, app App) (Joined, error)
	// Shift is one step of moving on-call to another Mac; see MoveShift.
	Shift(ctx context.Context, s ShiftStep) (ShiftDone, error)
}

// Place is a chat app that is connected.
type Place struct {
	Live  bool    // messages arrive at once
	About string  // what is said of it
	More  *Choice // gets more out of it
}

// Choice is another step to go to. Next is the field to send.
type Choice struct{ Label, Next string }

// Joined is what came of it.
type Joined struct {
	Done bool
	Live bool
	Text string // what is wrong or what else to know, in the service's words

	// Next is the step that follows, and the field to send once the user did what this one asks. "scan" and "wait"
	// are sent by themselves, again and again.
	Next  string
	Wrong string // what went wrong; the step stays
	QR    string // to be scanned
	Code  string // to be typed in, on the page or in the chat app
	Ask   []Blank
	Link  *Link

	Button string  // what the button says that sends Next, where not the usual
	Also   *Choice // another way to go on

	// Pick is what can be clicked instead of typing: a click sends its Next as
	// if it had been typed. A second line of the label says where it is from.
	Pick []Choice
}

// Blank is a field for the user to fill in.
type Blank struct {
	Label  string
	Secret bool
	// Like is a pattern for the whole of what belongs here. Once the user went
	// to the page of the step, it is filled in as they copy it.
	Like string
}

// Link is a page for the user to open. Copy goes to the clipboard first.
//
// With Next the service opens it: the button sends that step instead.
type Link struct{ URL, Label, Copy, Next string }
