// Package words holds everything the app says. A language is one value of Text:
// a field left out does not compile into a silent gap, see TestComplete.
package words

import (
	"time"

	"github.com/egoist/mygo/i18n"

	"github.com/leeguooooo/shikigami/app/desk"
)

type Text struct {
	// Locale names the language as mygo does.
	Locale string
	// Space goes between two sentences.
	Space   string
	AppName string

	// Finding a chat or a session.
	AllTab, Covered, NotCovered, SomeChats, Trusted, TrustIt string
	Sessions2, SearchSessions, NoSessions, NoSessionsSub     string
	Open, OpenAgain, GoTo, CloseSession, Pin, Unpin, Pinned  string
	SessionsSub, ReadingSessions, DirGone                    string
	// The search failed: with what was found before still in the list, and without.
	// SessionsOld: some transcripts cannot be read.
	SessionsFailedOld, SessionsFailed, SessionsOld     string
	ShowAll, ShowFewer, ShownAll                       string
	Older, OlderProjects, HiddenSessions, MoreSessions func(n int) string
	In                                                 func(app string) string
	Moved                                              func(dir string) string
	Elsewhere                                          func(app, tty string) string
	CloseWhy                                           func(why, chat string) string
	Follows                                            func(chat string) string

	// Mails that sessions wait for.
	Mail, MailWaits, MailSub, NoMail, NoMailSub, NoSubject             string
	MailStopped, MailStart, MailUnread, MailNone, MailNotYet, MailStop string
	NewMail                                                            func(from, subject string) string
	MailWith, MailWakes, MailOnce                                      func(string) string
	MailCame                                                           func(n int, ago string) string
	MailLeft                                                           func(d time.Duration) string

	Assist    Assist
	Round     Round
	Board     Board
	Dates     Dates
	Agenda    Agenda
	Draft     Draft
	Follow    Follow
	Folks     Folks
	Todos     Todos
	Tools     Tools
	Notify    Notify
	Calm      Calm
	Origin    Origin
	Allowed   Allowed
	Same      Same
	SignIn    SignIn
	Seal      Seal
	Back      Back
	InForce   InForce
	NoMore    NoMore
	Receive   Receive
	WxNews    WeChatNews
	Awake     Awake
	Folder    Folder
	Away      Away
	Leaves    Leave
	Seek      Seek
	Calendars Calendars
	Handover  Handover
	Decide    Decide
	Waits     Waits
	Greet     Greet
	Talks     Talks
	Prons     Pron
	Hide      Hide
	Fit       Fit
	Shelves   Shelves
	Pace      Pace
	Support   Support
	Recall    Recall
	Island    Island
	Daily     Daily
	Year      Year
	Update    Update
	Menu      Menu
	Macs      Macs
	Apps      Apps
	First     First
	Extras    Extras
	Douyin    Site
	WeCom     WeCom
	Front     Front
	Memory    Memory
	Notes     Notes
	Bring     Bring
	Rec       Recordings
	Net       Net
	Tune      Tune
	AI        AI
	Voice     Voice
	Stats     Stats
	Backup    Backup
	Learn     Learn
	Problems  Problems
	Made      Made
	Stuck     Stuck
	Heard     Heard
	Permits   Permits

	// Pages.
	Home, Chats, People, Settings string

	// Status.
	OnDuty, PausedAll, Standby, FaultTitle, Trying string
	LookingAfter                                   func(chats int) string
	LookingAfterAll                                string
	PausedSub, StandbySub, TryingSub               string
	Checked                                        func(ago string) string
	FaultBody                                      map[desk.Fault]string
	FaultFix                                       map[desk.Fault]string
	PauseAll, ResumeAll                            string

	// Loading and failing.
	Loading                                        string
	Failures                                       map[desk.Fault]Failure
	HowTo                                          string
	Failed, Expired, Blocked, Gone, Unsure, Copied string
	// Maybe: nobody knows whether it was done. Late and Lost are why.
	Maybe, Late, Lost                                  string
	ReadOnly, ReadOnlySub, DemoOpen, CopyCommand       string
	Behind, BehindNow, BehindSub, BehindWait, BehindDo string

	// Waiting for the user.
	ForYou, NothingWaits, NothingWaitsSub string
	// Runs is what became of a plugin run, by its state.
	Runs                           map[string]string
	WantsTo                        func(who string) string
	WantsToSend                    func(who, chat string) string
	Refuse, AgreeDots, AskTomorrow string
	AsksAgain                      func(t time.Time) string
	// Sessions that stand at a question or a permission prompt, and those with a command left running.
	WaitForYou, InBackground string
	// Sessions put away until a message comes.
	Listening, PutAway string
	PutAwaySub         func(minutes int) string
	Look               string

	// Chats.
	CoverChat, SearchChats, Searching, NoMatch string
	Yours, OnHold, KeepOut                     string
	YoursUntil                                 func(t time.Time) string
	Reasons                                    map[desk.Reason]string
	Sessions                                   map[desk.Session]string
	Kind                                       func(app desk.App, scope desk.Scope) string
	OpenSession, NewSession, Reopen            string
	OpenChat                                   map[desk.App]string
	Resume, Leave, Cover                       string
	Review                                     string
	TrustPerson                                string
	More                                       string

	// Picking a chat.
	PersonTab, GroupTab string

	// People.
	PeopleTab, RulesTab, SearchPeople string
	Tags, OwnTag, Guess               string
	Guessed                           func(tag string) string
	Right, Wrong, Remove              string
	RulesSub, RulesNote               string
	Rules                             map[desk.Rule]string
	RuleCount                         func(n int) string
	PresetTags                        []string

	// Settings.
	Scope, AllLark, AllLarkSub, AllWeChat, AllWeChatSub, TrialMode, TrialModeSub  string
	TrustSection, TrustAll, TrustAllSub, TrustedList, NobodyTrusted               string
	FreeHand, FreeSub                                                             string
	FreeDone                                                                      func(n int) string
	DelegateSection, NoDelegates, GraveToo, GraveSub, EndIt, LookAt, NotThem      string
	ScopeName                                                                     func(scope, name string) string
	SuggestedBy, WaitsFor                                                         func(name string) string
	LearnSection, KeepLearning, LearnOff, LearnSoon, ForgetAll, ForgetSub, Forget string
	Learned                                                                       func(ago string) string
	Reading                                                                       func(done, total int) string
	Look2, Appearance, Language                                                   string
	Appearances                                                                   [3]string
	About, AppVersion, CheckUpdates, Version, Running, Health, Demo               string
	Since                                                                         func(t time.Time) string

	// Phones, on the Mac.
	ConnectPhone, ConnectPhoneSub                   string
	ScanTitle, ScanSub, CopyLink, LinkCopied        string
	NoApp, NoAppTitle, NoAppSub, HaveApp            string // while there is a TestFlight link
	AsksToPair                                      func(phone string) string
	SameCode, Allow, TurnAway, Online, PhoneTrouble string
	PairedAgo                                       func(ago string) string

	// The Mac, on a phone.
	ScanCode, PasteLink, NotALink, NoCamera, Connecting string
	CompareTitle, CompareSub, TurnedAway, NoAnswer      string
	MacSection, Unpair, UnpairSub, PairAgain            string
	// Without a Mac, and the policy of privacy on the website.
	TryDemo, LeaveDemo, GetMac, Privacy, ReadIt string
	AlreadyPaired                               func(mac string) string

	// Questions: the title, what it means, and the button that does it.
	Ask    map[desk.Verb]Question
	Cancel string
	// What happened, in a toast; none for what shows by itself.
	Done map[desk.Verb]func(name string) string
	Undo string

	// The menu bar.
	OpenApp, Quit, MenuDuty, MenuView, MenuScenes, Search string
	// Tray is what the icon says of itself: how things are, and how many
	// requests wait.
	Tray func(state string, asks int) string

	Ago func(d time.Duration) string

	// Made-up data: the names of its scenes, and what comes before a message.
	Scenes map[string]string
	ToChat func(chat string) string
}

// Failure is what shows instead of the service.
type Failure struct{ Title, Body, Fix string }

type Question struct {
	Title  func(name string) string
	Body   func(app desk.App) string
	Yes    string
	Danger bool
}

// Tags are the languages there are; the first is for everybody who reads none
// of them.
var Tags = []string{"en", "zh-Hans", "ja", "es"}

// Names are what the languages call themselves.
var Names = map[string]string{"en": "English", "zh-Hans": "简体中文", "ja": "日本語", "es": "Español"}

var texts = map[string]*Text{"en": &en, "zh-Hans": &zh, "ja": &ja, "es": &es}

// For returns the words of one of Tags, or English.
func For(tag string) *Text {
	if t := texts[tag]; t != nil {
		return t
	}
	return &en
}

// clock is the time here in hours and minutes.
func clock(t time.Time) string { return t.Local().Format("15:04") }

// since is the day and the time here as a language writes them. The service
// sends times in UTC.
func since(tag string, t time.Time) string {
	return i18n.FormatDate(tag, t.Local(), i18n.DateOptions{Skeleton: "MMMdjm"})
}
