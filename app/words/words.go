// Package words holds everything the app says. A language is one value of Text:
// a field left out does not compile into a silent gap, see TestComplete.
package words

import (
	"time"

	"github.com/leeguooooo/shikigami/app/desk"
)

type Text struct {
	AppName string

	// Finding a chat or a session.
	AllTab, Covered, NotCovered, SomeChats, Trusted, TrustIt string
	Sessions2, SearchSessions, NoSessions, NoSessionsSub     string
	Open, OpenAgain, GoTo, CloseSession, Pin, Unpin, Pinned  string
	SessionsSub, ReadingSessions, DirGone                    string
	ShowAll, ShowFewer, ShownAll                             string
	Older, OlderProjects, HiddenSessions, MoreSessions       func(n int) string
	In                                                       func(app string) string
	Moved                                                    func(dir string) string
	Elsewhere                                                func(app, tty string) string
	CloseWhy                                                 func(why, chat string) string
	Follows                                                  func(chat string) string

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
	ReadOnly, ReadOnlySub, DemoOpen, CopyCommand   string

	// Waiting for the user.
	ForYou, NothingWaits, NothingWaitsSub string
	WantsTo                               func(who string) string
	WantsToSend                           func(who, chat string) string
	Agree, Refuse, AgreeDots              string
	Look                                  string

	// Chats.
	CoverChat, SearchChats, Searching, NoMatch string
	States                                     map[desk.State]string
	Reasons                                    map[desk.Reason]string
	Sessions                                   map[desk.Session]string
	Apps                                       map[desk.App]string
	Scopes                                     map[desk.Scope]string
	OpenSession, Reopen                        string
	OpenChat                                   map[desk.App]string
	Pause, Resume, TurnOff, Leave, Cover       string
	Review                                     string
	TrustPerson                                string
	More                                       string

	// Picking a chat.
	PersonTab, GroupTab string

	// People.
	PeopleTab, RulesTab, SearchPeople, Me string
	Tags, OwnTag, Guess                   string
	Right, Wrong, Remove                  string
	RulesSub, RulesNote                   string
	Rules                                 map[desk.Rule]string
	RuleCount                             func(n int) string
	PresetTags                            []string

	// Settings.
	Scope, AllLark, AllLarkSub, AllWeChat, AllWeChatSub, TrialMode, TrialModeSub  string
	TrustSection, TrustAll, TrustAllSub, TrustedList, NobodyTrusted               string
	LearnSection, KeepLearning, LearnOff, LearnSoon, ForgetAll, ForgetSub, Forget string
	Learned                                                                       func(ago string) string
	Reading                                                                       func(done, total int) string
	Look2, Appearance, Language, LanguageSub                                      string
	Appearances                                                                   [3]string
	About, Version, Running, Health, Demo                                         string
	Since                                                                         func(t time.Time) string

	// Questions: the title, what it means, and the button that does it.
	Ask    map[desk.Verb]Question
	Cancel string
	// What happened, in a toast; none for what shows by itself.
	Done map[desk.Verb]func(name string) string
	Undo string

	// The menu bar.
	OpenApp, Quit, Waiting, MenuDuty, MenuView, MenuScenes, Search string

	Ago func(d time.Duration) string
}

// Failure is what shows instead of the service.
type Failure struct{ Title, Body, Fix string }

type Question struct {
	Title  func(name string) string
	Body   func(app desk.App) string
	Yes    string
	Danger bool
}

// For returns the words of a language: Chinese until the others are written.
func For(string) *Text { return &zh }
