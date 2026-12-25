// Package desk is what the app knows about the on-call service. The interface
// is written against Service alone: package link talks to the real one, and
// package demo makes one up. The field names are those of the messages of
// `shikigami lark oncall app`, whatever the case.
package desk

import (
	"context"
	"errors"
	"time"
)

// App is a chat app the service answers in. Each is covered on its own.
type App string

const (
	Lark   App = "lark"
	WeChat App = "wechat"
)

type Scope string

const (
	Person Scope = "person"
	Group  Scope = "group"
)

// State is how a chat is looked after now.
type State string

const (
	Covered State = "covered" // new messages are answered
	Held    State = "held"    // paused; offered for resuming
	Yours   State = "yours"   // the user wrote there and has the chat again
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
	ReasonLimit   Reason = "limit"   // too many replies within an hour
	ReasonLong    Reason = "long"    // messages too long
	ReasonFront   Reason = "front"   // WeChat was in front for too long
	ReasonOpen    Reason = "open"    // not answered, and they may wait
	ReasonLook    Reason = "look"    // the user was said to be on it
	ReasonTag     Reason = "tag"     // a tag says that the user looks first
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
	// Review: every message waits for the user's yes.
	Review  bool
	Trusted bool
	Last    time.Time
}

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
	// Background: its turn is over, and a command of it still runs.
	Background bool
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
}

// Elsewhere says that a session is open already, in a program that cannot be
// told to show it.
type Elsewhere struct{ App, TTY string }

func (e *Elsewhere) Error() string { return "open in " + e.App }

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
)

// Snapshot is everything that shows, at one moment.
type Snapshot struct {
	Version string
	Started time.Time
	Checked time.Time // the last look for new messages
	Healthy float64   // the share of the last 24 hours that worked; negative: unknown
	Fault   Fault

	Paused      bool // by "pause everything"
	All         bool // everything in Lark is covered
	WeChatAll   bool // and every direct chat in WeChat
	WeChatReady bool
	Trial       bool

	Asks     []Ask
	Chats    []Chat
	Contacts []Contact
	Rules    []TagRule

	// Free is nil when shikigami is too old to say.
	Free *FreeHand
	// Delegates is nil when shikigami is too old to say.
	Delegates []Delegate
	Suggested []Delegate
	TrustAll  bool
	Trusts    []Trusted
	Learning  Learning

	// Mail is nil when shikigami is too old to say.
	Mail *Mailbox

	// ReadOnly: the service shows everything and takes no orders.
	ReadOnly bool
}

// Verb is something the user can do.
type Verb string

const (
	Pause      Verb = "pause"
	Resume     Verb = "resume"
	CoverAll   Verb = "all"
	UncoverAll Verb = "unall"
	StartTry   Verb = "trial"
	GoLive     Verb = "live"

	Cover    Verb = "cover"
	Hold     Verb = "hold"
	TurnOff  Verb = "off"
	Leave    Verb = "leave"
	ReviewOn Verb = "review"
	Direct   Verb = "direct"
	Reopen   Verb = "reopen"

	Agree  Verb = "agree"
	Refuse Verb = "refuse"
	Later  Verb = "later" // asks again in the morning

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

	AddTag   Verb = "tag"
	SetRule  Verb = "rule"
	Right    Verb = "right"
	Wrong    Verb = "wrong"
	Learn    Verb = "learn"
	StopRead Verb = "stoplearn"
	Forget   Verb = "forget"

	Open  Verb = "open"  // goes back to a session: its tab, or a new one
	Close Verb = "close" // ends a session; it can be opened again
	Pin   Verb = "pin"
	Unpin Verb = "unpin"

	Unwatch   Verb = "unwatch"   // stops waiting for a mail
	MailStart Verb = "mailstart" // looks for new mail again

	OpenSession Verb = "session" // shows the tab of the session behind a chat
	OpenChat    Verb = "chat"    // opens the chat in its app
	Retry       Verb = "retry"
)

// Action is a verb and what it is about.
type Action struct {
	Do   Verb   `json:"do"`
	ID   string `json:"id,omitempty"` // of a chat, contact, request, session or tag
	App  App    `json:"app,omitempty"`
	Name string `json:"-"` // to show; never decides anything
	Tag  string `json:"tag,omitempty"`
	Rule Rule   `json:"rule,omitempty"`
	// Person is the one to take off a setting; empty for all of them.
	Person string `json:"person,omitempty"`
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

// Service is the on-call service. Its methods may take long and are called off
// the main thread.
type Service interface {
	// Load returns the state, or a Fault when there is none to show.
	Load(ctx context.Context) (Snapshot, error)
	// Watch calls fn, on any goroutine, after something changed.
	Watch(fn func()) (stop func())
	// Do acts, or returns the question to ask first and changes nothing.
	Do(ctx context.Context, a Action) (*Question, error)
	// Confirm is the user's yes to a question. It fails once the question
	// expired or something else changed meanwhile.
	Confirm(ctx context.Context, id string) error
	// Sessions lists those worth going back to, or all. With a query it looks
	// through all of them, also in what was said.
	Sessions(ctx context.Context, query string, all bool) (History, error)
	// Find lists chats that are not covered yet.
	Find(ctx context.Context, app App, scope Scope, query string) (Page, error)
}
