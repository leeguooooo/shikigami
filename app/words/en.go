package words

import (
	"fmt"
	"time"

	"github.com/leeguooooo/shikigami/app/desk"
)

// count is a number and what it counts, for languages with a plural.
func count(n int, one, more string) string {
	if n == 1 {
		return "1 " + one
	}
	return fmt.Sprint(n, " ", more)
}

const stillAsksEn = " Production releases, deleting data, money, and access or secrets still need you."

var en = Text{
	Locale: "en", Space: " ", AppName: "Shikigami",
	AllTab: "All", Covered: "Added", NotCovered: "Other chats", SomeChats: "Single chats", Trusted: "Trusted", TrustIt: "Trust what they ask for",
	Sessions2: "Sessions", SearchSessions: "Search titles, folders and what was said", NoSessions: "No sessions", NoSessionsSub: "Claude Code and Codex sessions used on this Mac show up here",
	SessionsSub: "Close a session whenever you like. It opens again from here, as the same conversation. Nothing is deleted.", ReadingSessions: "Reading the sessions on this Mac. These are the ones read so far", DirGone: "Its folder is gone, cannot open",
	GoTo: "Go to", CloseSession: "Close", Pin: "Pin", Unpin: "Unpin", Pinned: "Pinned",
	ShowAll: "Show all", ShowFewer: "Show fewer", ShownAll: "These are all sessions, with those run by scripts and nearly empty ones",
	Older:         func(n int) string { return fmt.Sprintf("%d more", n) },
	OlderProjects: func(n int) string { return count(n, "project", "projects") + " not used for a week" },
	HiddenSessions: func(n int) string {
		return count(n, "session is", "sessions are") + " not listed: run by scripts, or nearly empty. A search finds them"
	},
	MoreSessions: func(n int) string {
		return count(n, "older session is", "older sessions are") + " not listed. Use the search"
	},
	In: named("in %s"),
	Moved: func(dir string) string {
		if dir == "" {
			return "Cannot open it: its folder is not known"
		}
		return "Cannot open it: its folder is gone: " + dir
	},
	Elsewhere: func(app, tty string) string {
		if app == "" {
			app = "another program"
		}
		if tty != "" {
			tty = " (" + tty + ")"
		}
		return "It is already open in " + app + tty + ". It was not opened a second time"
	},
	CloseWhy: func(why, chat string) string {
		if chat != "" {
			chat = "It follows “" + chat + "”. Nobody follows that chat once it is closed."
		}
		switch why {
		case "working":
			why = "It is working. Closing it interrupts that."
		case "unknown":
			why = "It is not known whether it is working."
		default:
			return chat
		}
		if chat != "" {
			why += " " + chat
		}
		return why
	},
	Open: "Open", OpenAgain: "Open again", Follows: named("follows “%s”"),
	Mail: "Mail", MailWaits: "Waiting for", MailSub: "The session wakes when an answer comes. The mails themselves are not shown here.",
	NoMail: "Not waiting for any mail", NoMailSub: "Tell a session “ask them by mail and carry on when they answer”,\nor “tell me when they write”, and it shows up here",
	NoSubject: "A mail", MailStopped: "Nothing looks for new mail now, so an answer would wake nobody.", MailStart: "Start looking",
	MailUnread: "The mailbox cannot be read; its password has probably expired. Tell a session to check the mail-use sign-in.", MailNone: "no answer yet", MailNotYet: "none yet", MailStop: "Stop waiting…",
	NewMail: func(from, subject string) string {
		switch {
		case subject == "":
			return "New mail from " + from
		case from == "":
			return "New mail titled “" + subject + "”"
		}
		return "New mail from " + from + " titled “" + subject + "”"
	},
	MailWith: named("with %s"), MailWakes: named("wakes “%s”"), MailOnce: named("%s or until one comes"),
	MailCame: func(n int, ago string) string {
		if n == 1 {
			return "1 came, " + ago
		}
		return fmt.Sprintf("%d came, the last %s", n, ago)
	},
	MailLeft: func(d time.Duration) string {
		switch h := int(d.Hours()); {
		case h >= 48:
			return fmt.Sprintf("for %d more days", h/24)
		case h >= 1:
			return fmt.Sprintf("for %d more h", h)
		}
		return "for less than an hour"
	},
	Home: "Overview", Chats: "Chats", People: "People and tags", Settings: "Settings",

	OnDuty: "On call", PausedAll: "Everything is paused", Standby: "Standby", FaultTitle: "On-call has stopped", Trying: "Trial",
	LookingAfter:    func(n int) string { return "Covering " + count(n, "chat", "chats") },
	LookingAfterAll: "Covering all of Lark",
	PausedSub:       "New messages are not answered. Resume goes on with the same chats",
	StandbySub:      "No chats are covered yet",
	TryingSub:       "Replies are written but not sent",
	Checked:         named("looked for messages %s"),
	FaultBody: map[desk.Fault]string{
		desk.LarkOffline: "Lark cannot be read. Most likely the sign-in has expired. Nobody answers new messages for now.",
		desk.Stopped:     "The on-call service is not running. Nobody answers new messages for now.",
	},
	FaultFix: map[desk.Fault]string{desk.LarkOffline: "Sign in to Lark again", desk.Stopped: "Start on-call"},
	PauseAll: "Pause everything", ResumeAll: "Resume",

	Loading: "Reading the on-call state",
	Failures: map[desk.Fault]Failure{
		desk.Missing:  {"Shikigami is not installed on this Mac", "This app is only the switches. The shikigami command does the work.\nInstall it as the guide says, then come back and look again.", "Look again"},
		desk.NotSetUp: {"On-call is not set up yet", "Sign in to the Lark command line, then set on-call up once as the guide says.\nIt shows up here by itself, without opening the app again.", "Look again"},
		desk.TooOld:   {"Shikigami is too old", "This app needs a newer version.\nOn-call moves to it by itself, and the covered chats stay the same.", "Update Shikigami"},
		desk.AppOld:   {"This app is too old", "Shikigami was updated, and this app does not know the new version yet.\nPlease install the new app. On-call goes on as before.", "Look again"},
		desk.Silent:   {"Cannot reach Shikigami", "It may be updating. The app keeps trying.\nThe on-call tab in the terminal is not affected.", "Try again"},
		desk.Far:      {"Cannot reach your Mac", "Check that the Mac is awake and online, and that Shikigami is running there.\nIf you removed this phone on the Mac, pair it again.", "Try again"},
		desk.Unpaired: {"Connect to your Mac", "Open Shikigami on the Mac, go to Settings > Phone and choose “Show code”. Then scan it here. Away from the Mac, ask a session for the login link of your phone and open it.", "Scan"},
	},
	HowTo:  "Installation guide",
	Failed: "Nothing changed. Try again", Expired: "Things have changed. Please confirm again",
	Blocked: "Rex refused to switch. Turn on Remote Control in Rex Settings > General > Client Info", Gone: "Could not open it. It may be closed or gone", Unsure: "It may be open already, so it was not opened", Copied: "Copied. Paste it into a terminal",
	ReadOnly: "This is a test build: it can look, not change", ReadOnlySub: "This test build is not signed for release. It shows on-call and cannot change it. Use the on-call tab in the terminal for that.",
	DemoOpen: "Made-up data: there is nothing to open", CopyCommand: "Copy the command that resumes it",

	ForYou: "Waiting for you", NothingWaits: "Nothing waits for you", NothingWaitsSub: "Sessions ask here before a release, deleting data and the like",
	WantsTo:     named("%s wants to do something"),
	WantsToSend: func(who, chat string) string { return fmt.Sprintf("%s wants to write in “%s”", who, chat) },
	Refuse:      "Refuse", AgreeDots: "Agree…", AskTomorrow: "Ask me tomorrow morning", WaitForYou: "Sessions waiting for your answer", InBackground: "a command still runs",
	AsksAgain: func(t time.Time) string { return "asks again " + since("en", t) },
	Look:      "Needs a look",

	CoverChat: "Choose chats", SearchChats: "Search people and groups", Searching: "Looking for other chats", NoMatch: "Nothing found",

	Yours: "back with you",
	Reasons: map[desk.Reason]string{
		desk.ReasonUnread: "Picture or file, look yourself", desk.ReasonChecks: "The draft failed the checks, not sent",
		desk.ReasonUnsure: "Not sure the reply arrived", desk.ReasonOffline: "Its session is closed",
		desk.ReasonGap: "Too many messages at once to read them all", desk.ReasonRun: "No draft came back", desk.ReasonSender: "Not sure who wrote it",
		desk.ReasonLimit: "10 replies within an hour", desk.ReasonLong: "Messages too long", desk.ReasonFront: "The WeChat window stayed in front, not sent",
		desk.ReasonOpen: "Not answered, they may be waiting", desk.ReasonLook: "Told them you are on it, please take a look", desk.ReasonTag: "Held back because of a tag, answer yourself",
	},

	Sessions: map[desk.Session]string{desk.NoSession: "no session", desk.Idle: "idle", desk.Waiting: "waits for you", desk.Working: "working", desk.Closed: "closed"},

	Kind: func(app desk.App, scope desk.Scope) string {
		return map[desk.App]string{desk.Lark: "Lark", desk.WeChat: "WeChat"}[app] + map[desk.Scope]string{desk.Person: " direct chat", desk.Group: " group"}[scope]
	},
	OpenSession: "Open the session", Reopen: "Reopen the session",
	OpenChat: map[desk.App]string{desk.Lark: "Open Lark", desk.WeChat: "Open WeChat"},
	Resume:   "Resume", TurnOff: "Turn off", Leave: "Stop following…", Cover: "Cover",

	Review:      "Show me first",
	TrustPerson: "Trust this person",

	More: "More",

	PersonTab: "People", GroupTab: "Groups",

	PeopleTab: "People", RulesTab: "Tag rules", SearchPeople: "Search people and tags",
	Tags: "Tags", OwnTag: "New tag, then Return", Guess: "Guessed by the AI", Guessed: named("%s?"),
	Right: "Right", Wrong: "Wrong", Remove: "Remove",

	RulesSub:   "Whether you see a message before a session sends it to these people",
	RulesNote:  "With several tags, the strictest one counts. That includes tags guessed by the AI.",
	Rules:      map[desk.Rule]string{desk.RuleOff: "Send as usual", desk.RuleAsks: "Show me requests first", desk.RuleAll: "Show me everything first"},
	RuleCount:  func(n int) string { return count(n, "person", "people") },
	PresetTags: []string{"Boss", "Colleague", "Report", "Client", "Supplier", "Friend"},

	Scope: "What is covered", AllLark: "Cover all of Lark", AllLarkSub: "Answers new messages in every direct chat and group",
	AllWeChat: "Cover WeChat direct chats", AllWeChatSub: "Only people you have written to. No official accounts or strangers. Groups are chosen one by one",
	TrialMode: "Trial", TrialModeSub: "Replies are written but not sent",
	FreeHand: "Free hand", FreeSub: "Sessions do what can be undone without asking you",
	FreeDone: func(n int) string {
		return "On, " + fmt.Sprint(n) + " done. What cannot be undone still comes to you"
	},
	TrustSection: "Trust", TrustAll: "Trust all colleagues", TrustAllSub: "Everybody of your organisation in Lark, nobody from outside",
	TrustedList: "People and groups you trust", NobodyTrusted: "Nobody yet. What others want you to agree to is asked first",
	DelegateSection: "People who decide for you", NoDelegates: "Nobody yet. Tell a session “ask Karl about this group”: it suggests that, and you confirm it here",
	GraveToo: "Also what is high-risk", GraveSub: "What cannot be undone, production, deleting data, spending, and access or secrets. While off, these come to you",
	EndIt: "End", LookAt: "Look…", NotThem: "No",
	ScopeName: func(scope, name string) string {
		switch scope {
		case "group":
			return fmt.Sprintf("Group “%s”", name)
		case "project":
			return fmt.Sprintf("Project “%s”", name)
		}
		return "Everywhere"
	},
	SuggestedBy: named("Suggested by “%s”, waits for you"), WaitsFor: named("Waiting for %s"),
	LearnSection: "Who does what", KeepLearning: "Learn from Lark chats", LearnOff: "Not learning. What was noted is kept", LearnSoon: "Starts in a moment",
	ForgetAll: "Forget everything", ForgetSub: "Deletes what was noted about who does what, and stops learning", Forget: "Forget…",
	Learned: named("Last look %s. Goes on with new messages"),
	Reading: func(done, total int) string { return fmt.Sprintf("Reading chats %d/%d", done, total) },
	Look2:   "General", Appearance: "Appearance", Appearances: [3]string{"System", "Light", "Dark"},
	Language: "Language",
	About:    "About", AppVersion: "App version", CheckUpdates: "Check for updates…", Version: "On-call service", Running: "Running", Health: "Worked in the last 24 hours", Demo: "Made-up data, not connected to Lark or WeChat",
	Since: func(t time.Time) string { return "since " + since("en", t) },

	PhoneSection:    "Phone",
	ConnectPhone:    "Connect a phone",
	ConnectPhoneSub: "Switch on-call and answer requests from your phone. The Mac has to be awake, with this app running.",
	ShowCode:        "Show code",
	ScanTitle:       "Scan with Shikigami on your phone",
	ScanSub:         "Works for 30 minutes and for one phone. Both devices then show the same number.",
	CopyLink:        "Copy link",
	LinkCopied:      "Copied. Send it only to your own phone",
	AsksToPair:      named("“%s” wants to connect to this Mac"),
	SameCode:        "Allow it only if the phone shows the same number. It can then switch on-call and agree to requests.",
	Allow:           "Allow",
	TurnAway:        "Turn away",
	Online:          "Connected",
	PhoneTrouble:    "Could not open the connection for phones. Check the network and try again",
	PairedAgo:       named("Paired %s"),
	ScanCode:        "Scan",
	PasteLink:       "Paste link",
	NotALink:        "This is not a pairing link of Shikigami",
	NoCamera:        "The camera cannot be used. Choose “Copy link” on the Mac and paste it here",
	Connecting:      "Connecting…",
	CompareTitle:    "Compare the number",
	CompareSub:      "If your Lark or the Mac shows the same number, agree there. This page waits while you go to Lark.",
	TurnedAway:      "This phone was not allowed to connect",
	NoAnswer:        "Cannot reach the Mac. The code or link may have expired: get a new one",
	MacSection:      "Paired Mac",
	Unpair:          "Unpair",
	UnpairSub:       "This phone can then no longer switch on-call",
	PairAgain:       "Pair again",
	AlreadyPaired:   named("Already connected to “%s”. To change the Mac, unpair in the settings first"),

	Cancel: "Cancel", Undo: "Undo",
	Ask: map[desk.Verb]Question{
		desk.Close: {Title: named("Close “%s”?"), Body: body("The conversation is kept, and opens again from here at any time."), Yes: "Close"},
		desk.Open:  {Title: named("Open “%s” with the usual options?"), Body: body("It was started with an option that is not known here, so it cannot open just as it was. The conversation goes on where it stopped."), Yes: "Open"},
		desk.Agree: {Title: fixed("Let it do this?"), Body: body("It holds for this one time. If the plan changes, it asks again."), Yes: "Agree"},
		desk.CoverAll: {Title: fixed("Cover everything?"), Body: func(a desk.App) string {
			if a == desk.WeChat {
				return "Direct chats are answered automatically from your WeChat account. Only people you have written to. Groups are chosen one by one."
			}
			return "From now on, new messages in every Lark direct chat and group are answered automatically from your account."
		}, Yes: "Cover"},
		desk.GoLive:   {Title: fixed("Answer for real?"), Body: body("From now on, new messages are answered automatically from your account."), Yes: "Answer for real"},
		desk.Unwatch:  {Title: named("Stop waiting for this mail for “%s”?"), Body: body("An answer no longer wakes the session. To wait again, the session has to watch it anew. The mail itself is not touched."), Yes: "Stop waiting"},
		desk.Leave:    {Title: named("Stop following “%s”?"), Body: body("You stay in the group, and the session stays open."), Yes: "Stop following", Danger: true},
		desk.Trust:    {Title: named("Trust “%s”?"), Body: body("The AI may agree to what they ask and do it without asking you." + stillAsksEn), Yes: "Trust"},
		desk.Free:     {Title: fixed("Switch on Free hand?"), Body: body("Every session then does what can be undone without asking you, including production releases, changes to test systems and access opened for a while. Each step is noted with how to undo it, and you get a summary at 9:00 and 21:00. Deleting data, spending, revoking a key in use and anything else that cannot be undone is left undone, without a message to you: it is in the same summary, and is done only if you say so. The session itself judges what can be undone. Requests that wait for you now go back to their sessions, to follow this rule."), Yes: "Switch on"},
		desk.Appoint:  {Title: fixed("Let them decide for you?"), Body: body("Check who it is, and what they would decide."), Yes: "Agree"},
		desk.Grave:    {Title: fixed("Let them decide high-risk matters too?"), Body: body("Otherwise these always come to you."), Yes: "Let them decide", Danger: true},
		desk.TrustAll: {Title: fixed("Trust all colleagues?"), Body: body("The AI may agree to what anybody of your organisation in Lark asks and do it without asking you. People from outside are not included." + stillAsksEn), Yes: "Trust all colleagues"},
		desk.Learn:    {Title: fixed("Learn from Lark chats?"), Body: body("Reads the chats you wrote in during the last 30 days, at most 40. The text goes to the model that writes the drafts. The result stays on this Mac."), Yes: "Start learning"},
		desk.Forget:   {Title: fixed("Forget who does what?"), Body: body("Everything noted is deleted, and learning stops. This cannot be undone."), Yes: "Forget everything", Danger: true},
		desk.Cover:    {Title: named("Cover “%s”?"), Body: body("New messages are answered automatically from your account. Once you write in the chat, it is yours again."), Yes: "Cover"},
	},
	Done: map[desk.Verb]func(string) string{
		desk.Open: named("Opened “%s”"), desk.Close: named("Closed “%s”. It opens again at any time"),
		desk.Agree: fixed("Agreed. The session goes on"), desk.Refuse: fixed("The session was told not to"), desk.Later: fixed("You are asked again at 9:00"),
		desk.Cover: named("Covering “%s”"), desk.Hold: named("Paused “%s”"), desk.TurnOff: named("Turned off “%s”"), desk.Leave: named("No longer following “%s”"),
		desk.Appoint: fixed("Set"), desk.Unappoint: fixed("Ended"),
		desk.Unwatch: fixed("No longer waiting for that mail"), desk.MailStart: fixed("Looking for new mail"),
		desk.Reopen: named("Reopened the session of “%s”"), desk.Forget: fixed("Everything is forgotten"),
	},

	OpenApp: "Open Shikigami", Quit: "Quit", MenuDuty: "On call", MenuView: "View", MenuScenes: "Demo",
	Search: "Search or go to…",
	Tray: func(state string, asks int) string {
		if asks > 0 {
			state += ", " + count(asks, "request waits for you", "requests wait for you")
		}
		return "Shikigami: " + state
	},
	Scenes: map[string]string{"normal": "Normal", "paused": "Paused", "trial": "Trial", "offline": "Lark signed out", "failed": "Service out of reach", "loading": "Loading", "empty": "Just installed"},
	ToChat: named("To send in “%s”:"),

	Ago: func(d time.Duration) string {
		switch {
		case d < 10*time.Second:
			return "just now"
		case d < time.Minute:
			return fmt.Sprintf("%d sec ago", int(d.Seconds()))
		case d < time.Hour:
			return fmt.Sprintf("%d min ago", int(d.Minutes()))
		case d < 24*time.Hour:
			return count(int(d.Hours()), "hour", "hours") + " ago"
		}
		return count(int(d.Hours()/24), "day", "days") + " ago"
	},
}
