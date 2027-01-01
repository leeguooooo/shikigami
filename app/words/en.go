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
	AI:       aiEn,
	Backup:   backupEn,
	Learn:    learnEn,
	Voice:    voiceEn,
	Stats:    statsEn,
	Problems: problemsEn,
	Made:     madeEn,
	Permits:  permitsEn,
	Locale:   "en", Space: " ", AppName: "Shikigami",
	AllTab: "All", Covered: "Added", NotCovered: "Other chats", SomeChats: "Single chats", Trusted: "May agree for you", TrustIt: "Trust what they ask for",
	Sessions2: "Sessions", SearchSessions: "Search titles, folders and what was said", NoSessions: "No sessions", NoSessionsSub: "Claude Code and Codex sessions used on this Mac show up here",
	SessionsFailedOld: "That did not work. Below is what was found before", SessionsFailed: "The sessions could not be read", SessionsOld: "Some sessions cannot be read right now. What is listed of them may be out of date",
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
	Douyin:    douyinEn,
	WeCom:     wecomEn,
	Front:     frontEn,
	Memory:    memoryEn,
	Notes:     notesEn,
	Bring:     bringEn,
	Rec:       recordingsEn,
	Net:       netEn,
	Tune:      tuneEn,
	Assist:    assistEn,
	Round:     roundEn,
	Board:     boardEn,
	Dates:     datesEn,
	Agenda:    agendaEn,
	Draft:     draftEn,
	Follow:    followEn,
	Folks:     folksEn,
	Todos:     todosEn,
	Tools:     toolsEn,
	Notify:    notifyEn,
	Leaves:    leaveEn,
	Seek:      seekEn,
	Calendars: calendarsEn,
	Pace:      paceEn,
	Away:      awayEn, Handover: handoverEn, Decide: decideEn, Waits: waitsEn, Greet: greetEn, Talks: talksEn, Prons: pronEn, Hide: hideEn, Fit: fitEn, Shelves: shelvesEn, Support: supportEn, Recall: recallEn,
	Heard:   heardEn,
	Stuck:   stuckEn,
	Origin:  originEn,
	Allowed: allowedEn, Same: sameEn, SignIn: signInEn, Seal: sealEn, Back: backEn,
	InForce: inForceEn, NoMore: noMoreEn, Receive: receiveEn,
	Calm: calmEn, WxNews: weChatEn, Awake: awakeEn, Folder: folderEn, Island: islandEn,
	Daily:  dailyEn,
	Year:   yearEn,
	Update: updateEn, Menu: menuEn, Macs: macsEn,
	Apps: appsEn, First: firstEn, Extras: extrasEn,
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
	Home: "Overview", Chats: "Chats", People: "People", Settings: "Settings",

	OnDuty: "On call", PausedAll: "Everything is paused", Standby: "Standby", FaultTitle: "On-call has stopped", Trying: "Trial",
	LookingAfter:    func(n int) string { return "Covering " + count(n, "chat", "chats") },
	LookingAfterAll: "Covering all of Lark",
	PausedSub:       "New messages are not answered. Resume goes on with the same chats",
	StandbySub:      "No chats are covered yet",
	TryingSub:       "Replies are written but not sent",
	Checked:         named("looked for messages %s"),
	FaultBody: map[desk.Fault]string{
		desk.Stopped: "The on-call service is not running. Nobody answers new messages for now.",
	},
	FaultFix: map[desk.Fault]string{desk.LarkOffline: "Sign in to Lark again", desk.Stopped: "Start on-call"},
	PauseAll: "Pause everything", ResumeAll: "Resume",

	Loading: "Reading the on-call state",
	Failures: map[desk.Fault]Failure{
		desk.Missing:  {"Shikigami is not installed on this Mac", "This app is only the switches. The shikigami command does the work.\nInstall it as the guide says, then come back and look again.", "Look again"},
		desk.NotSetUp: {"On-call is not set up yet", "Run this once in Terminal: shikigami oncall prepare\nIt works with any chat app, or with none. It shows up here by itself, without opening the app again.", "Look again"},
		desk.TooOld:   {"Shikigami is too old", "This app needs a newer version.\nOn-call moves to it by itself, and the covered chats stay the same.", "Update Shikigami"},
		desk.AppOld:   {"This app is too old", "Shikigami was updated, and this app does not know the new version yet.\nPlease update the app; on an iPhone, in TestFlight or the App Store. On-call goes on as before.", "Look again"},
		desk.Silent:   {"Cannot reach Shikigami", "It may be updating. The app keeps trying.\nThe on-call tab in the terminal is not affected.", "Try again"},
		desk.Far:      {"Cannot reach your Mac", "It may be asleep or offline, or it restarted and nobody has signed in yet. Once somebody signs in, Shikigami goes on by itself.\nIf you removed this phone on the Mac, pair it again.", "Try again"},
		desk.Unpaired: {"Connect to your Mac", "Open Shikigami on the Mac, go to Settings > Devices and backup and choose “Show code and link”. Then scan it here. Away from the Mac, ask a session for the login link of your phone and open it.", "Scan"},
	},
	HowTo:  "Installation guide",
	Failed: "Nothing changed. Try again",
	Maybe:  "No answer came, so it may or may not have been done. Look first, then try again", Late: "Shikigami did not answer in time", Lost: "The connection to Shikigami broke off", Expired: "Things have changed. Please confirm again",
	Blocked: "Rex refused to switch. Turn on Remote Control in Rex Settings > General > Client Info", Gone: "Could not open it. It may be closed or gone", Unsure: "It may be open already, so it was not opened", Copied: "Copied. Paste it into a terminal",
	Behind: "Shikigami itself is still an old version, so some of this app is missing", BehindNow: "It is being updated. On-call and the covered chats stay the same.", BehindSub: "Update it to see everything. On-call and the covered chats stay the same.", BehindWait: "There is no newer one to install right now. It is tried again in a few hours; everything else works as usual.", BehindDo: "Update Shikigami",
	ReadOnly: "This is a test build: it can look, not change", ReadOnlySub: "This test build is not signed for release. It shows on-call and cannot change it. Use the on-call tab in the terminal for that.",
	DemoOpen: "Made-up data: there is nothing to open", CopyCommand: "Copy the command that resumes it",

	ForYou: "Waiting for you", NothingWaits: "Nothing waits for you", NothingWaitsSub: "You are asked here before money is spent, something is deleted and the like",
	Runs:        map[string]string{"starting": "Starting", "accepted": "Started, no result yet", "completed": "Done", "failed": "Failed", "unknown": "Not clear whether it started"},
	WantsTo:     named("%s wants to do something"),
	WantsToSend: func(who, chat string) string { return fmt.Sprintf("%s wants to write in “%s”", who, chat) },
	Refuse:      "Refuse", AgreeDots: "Agree…", AskTomorrow: "Ask me tomorrow morning", WaitForYou: "Sessions waiting for your answer", InBackground: "a command still runs",
	Listening: "listening", PutAway: "Put away sessions that only wait",
	PutAwaySub: func(n int) string {
		return fmt.Sprintf("A Claude session in Rex that was idle for %d minutes is closed and takes no memory. A message opens it again", n)
	},
	AsksAgain: func(t time.Time) string { return "asks again " + since("en", t) },
	Look:      "Needs a look",

	CoverChat: "Choose chats", SearchChats: "Search people and groups", Searching: "Looking for other chats", NoMatch: "Nothing found",

	Yours: "back with you", OnHold: "you switched it off, no AI gets in", KeepOut: "Keep AI out",
	YoursUntil: func(t time.Time) string { return "you wrote there, goes on at " + clock(t) },
	Reasons: map[desk.Reason]string{
		desk.ReasonQuota: "Your {AI} allowance is used up, nothing was written", desk.ReasonModel: "{AI} cannot use its current model, nothing was written", desk.ReasonKey: "{AI} has no key, nothing was written. The settings say which one is missing", desk.ReasonNet: "{AI} cannot reach its server, nothing was written. Check the network and the proxy", desk.ReasonSignIn: "{AI} is not signed in, nothing was written", desk.ReasonStart: "{AI} does not start, nothing was written", desk.ReasonOld: "{AI} is too old{OLD} to run confined, upgrade it first",
		desk.ReasonUnread: "Picture or file, look yourself", desk.ReasonChecks: "The draft failed the checks, not sent",
		desk.ReasonUnsure: "Not sure the reply arrived", desk.ReasonOffline: "Its session is closed",
		desk.ReasonGap: "Too many messages at once to read them all", desk.ReasonRun: "No draft came back", desk.ReasonSender: "Not sure who wrote it",
		desk.ReasonLimit: "This hour's messages are used up", desk.ReasonLong: "Messages too long", desk.ReasonPace: "Not sent, more messages could get the account restricted. The reply is in the notice", desk.ReasonFront: "The WeChat window stayed in front, not sent",
		desk.ReasonOpen: "Not answered, they may be waiting", desk.ReasonLook: "Told them you are on it, please take a look", desk.ReasonRequest: "They ask you to decide, nothing was answered for you", desk.ReasonShown: "A reply is ready and goes out once you press Send", desk.ReasonTag: "Held back because of a tag, answer yourself",
	},

	Sessions: map[desk.Session]string{desk.NoSession: "no session", desk.Idle: "idle", desk.Waiting: "waits for you", desk.Working: "working", desk.Closed: "closed"},

	Kind: func(app desk.App, scope desk.Scope) string {
		return map[desk.App]string{desk.Lark: "Lark", desk.WeChat: "WeChat", desk.DingTalk: "DingTalk (beta)", desk.Slack: "Slack (beta)", desk.Telegram: "Telegram (beta)", desk.WhatsApp: "WhatsApp (beta)"}[app] + map[desk.Scope]string{desk.Person: " direct chat", desk.Group: " group"}[scope]
	},
	OpenSession: "Open the session", NewSession: "A session for this chat: it reads what was said and deals with it with you", Reopen: "Reopen the session",
	OpenChat: map[desk.App]string{desk.Lark: "Open Lark", desk.WeChat: "Open WeChat", desk.DingTalk: "Open DingTalk", desk.Slack: "Open Slack", desk.Telegram: "Open Telegram", desk.WhatsApp: "Open WhatsApp"},
	Resume:   "Resume", Leave: "Stop following…", Cover: "Cover",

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
	DelegateSection: "People who decide for you", NoDelegates: "Nobody yet. Tell a session “ask Tess about this group”: it suggests that, and you confirm it here",
	GraveToo: "Also what is high-risk", GraveSub: "What cannot be undone, production, deleting data, spending, and access or secrets. While off, these come to you",
	EndIt: "End", LookAt: "Look…", NotThem: "No",
	ScopeName: func(scope, name string) string {
		switch scope {
		case "group":
			return fmt.Sprintf("Group “%s”, not direct chats", name)
		case "direct":
			return fmt.Sprintf("Direct chat with %s", name)
		case "project":
			return fmt.Sprintf("Project “%s”", name)
		}
		return "Everywhere"
	},
	SuggestedBy: named("Suggested by “%s”, waits for you"), WaitsFor: named("Waiting for %s"),
	LearnSection: "Who does what", KeepLearning: "Note who does what from chats", LearnOff: "Off. What was noted is kept", LearnSoon: "Counting your chats",
	ForgetAll: "Forget everything", ForgetSub: "Deletes what was noted about who does what, and stops reading", Forget: "Forget…",
	Learned: named("Last look %s. Goes on with new messages"),
	Reading: func(done, total int) string { return fmt.Sprintf("Reading chats %d/%d", done, total) },
	Look2:   "General", Appearance: "Appearance", Appearances: [3]string{"System", "Light", "Dark"},
	Language: "Language",
	About:    "About", AppVersion: "App version", CheckUpdates: "Check for updates…", Version: "On-call service", Running: "Running", Health: "Worked in the last 24 hours", Demo: "Made-up data, not connected to Lark or WeChat",
	Since: func(t time.Time) string { return "since " + since("en", t) },

	ConnectPhone:    "Connect a phone",
	ConnectPhoneSub: "Switch on-call and answer requests from your phone. The Mac has to be awake, with this app running.",
	ScanTitle:       "Scan with Shikigami on your phone",
	ScanSub:         "Works for 30 minutes and for one phone. Both devices then show the same number.",
	CopyLink:        "Copy link",
	NoApp:           "No app on the iPhone yet?",
	NoAppTitle:      "Scan with the iPhone’s camera",
	NoAppSub:        "Opens Apple’s TestFlight, which installs the app. It is in open testing and not in the App Store yet.",
	HaveApp:         "Now connect it",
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
	CompareSub:      "If your chat app or the Mac shows the same number, agree there. This page waits while you look.",
	TurnedAway:      "This phone was not allowed to connect",
	NoAnswer:        "Cannot reach the Mac. The code or link may have expired: get a new one",
	MacSection:      "Paired Mac",
	Unpair:          "Unpair",
	UnpairSub:       "This phone can then no longer switch on-call",
	PairAgain:       "Pair again",
	TryDemo:         "Try it with made-up data", LeaveDemo: "Leave", GetMac: "Get it for the Mac", Privacy: "Privacy policy", ReadIt: "Read",
	AlreadyPaired: named("Already connected to “%s”. To change the Mac, unpair in the settings first"),

	Cancel: "Cancel", Undo: "Undo",
	Ask: map[desk.Verb]Question{
		desk.SetAway:   {Title: fixed("Set this leave?"), Body: body("Read it through. You can change it later or end it early."), Yes: "Set it"},
		desk.HandSend:  {Title: named("Send the handover note to %s?"), Body: body("It goes out from your Lark, in your direct chat. This is all of it. It cannot be changed here afterwards."), Yes: "Send"},
		desk.TodoLevel: {Title: fixed("Look through new mail by itself?"), Body: body("Every half hour it looks at new mail of the last 7 days in the mailboxes below. What was sent to many and what you have answered is left out here; the rest goes to the AI you choose, at most 12 times a day. The text of mails about passwords or codes does not.\n\nWhat you have to answer or do is noted under To-dos, at most 10 a day. Mail from strangers is only listed. Once reminders-use is installed and allowed, title, date, sender and mailbox of what is noted go into Reminders, and with iCloud to your phone.\n\nIt answers nobody, pays nothing and changes nothing in your mailbox. You can turn it off at any time."), Yes: "Turn on"},
		desk.DatesOn:   {Title: fixed("Find dates in your messages?"), Body: body("From now on it looks at what is new in the places below: chats every 10 minutes, mail every half hour. Messages with a date, and a few lines before them, go to the AI you choose; those about passwords or codes do not. What is agreed on is noted, and follows when others move it or call it off; you can undo each. What is not settled is left alone, and you are not asked. When colleagues say themselves which days they are on leave, that is noted without the reason, sessions leave them alone, and you are told. What has an hour goes into a calendar of its own in Lark, made with the first entry, that only you can see; without Lark, into the macOS calendar. What has only a day goes into Reminders. It says what, when and where it comes from, not what was written. It answers nobody and changes nothing in your mailbox."), Yes: "Turn on"},
		desk.MailRound: {Title: fixed("Have AI go through your mail?"), Body: body("It reads what these mailboxes received in the last 7 days. The text goes to the AI you choose, and the result stays on this Mac. The text of mails about passwords or codes is not handed over. Nothing is sent and nothing in the mailboxes is changed. You are not asked again unless there is a new mailbox."), Yes: "Start"},
		desk.HandOver: {Title: named("Hand “%s” to another session?"), Body: func(desk.App) string {
			return "New messages there will wake the session below, and no longer the one that has it now. Trust that the old session was given in a group does not go with it."
		}, Yes: "Hand over"},
		desk.Close: {Title: named("Close “%s”?"), Body: body("The conversation is kept, and opens again from here at any time."), Yes: "Close"},
		desk.Open:  {Title: named("Open “%s” with the usual options?"), Body: body("It was started with an option that is not known here, so it cannot open just as it was. The conversation goes on where it stopped."), Yes: "Open"},
		desk.Agree: {Title: fixed("Let it do this?"), Body: body("It holds for this one time. If the plan changes, it asks again."), Yes: "Agree"},
		desk.CoverAll: {Title: fixed("Cover everything?"), Body: func(a desk.App) string {
			if a == desk.WeChat {
				return "Direct chats are answered automatically from your WeChat account. Only people you have written to. Groups are chosen one by one."
			}
			return "From now on, new messages in every Lark direct chat and group are answered automatically from your account."
		}, Yes: "Cover"},
		desk.GoLive:        {Title: fixed("Answer for real?"), Body: body("From now on, new messages are answered automatically from your account."), Yes: "Answer for real"},
		desk.MailCut:       {Title: named("Disconnect %s?"), Body: body("It is only taken out of mail-use."), Yes: "Disconnect", Danger: true},
		desk.Unwatch:       {Title: named("Stop waiting for this mail for “%s”?"), Body: body("An answer no longer wakes the session. To wait again, the session has to watch it anew. The mail itself is not touched."), Yes: "Stop waiting"},
		desk.Leave:         {Title: named("Stop following “%s”?"), Body: body("You stay in the group, and the session stays open."), Yes: "Stop following", Danger: true},
		desk.Trust:         {Title: named("Trust “%s”?"), Body: body("The AI may agree to what they ask and do it without asking you." + stillAsksEn), Yes: "Trust"},
		desk.Free:          {Title: fixed("Switch on Free hand?"), Body: body("Every session then does what can be undone without asking you, including production releases, changes to test systems and access opened for a while. Each step is noted with how to undo it, and you get a summary at 9:00 and 21:00. Deleting data, spending, revoking a key in use and anything else that cannot be undone is left undone, without a message to you: it is in the same summary, and is done only if you say so. The session itself judges what can be undone. Requests that wait for you now go back to their sessions, to follow this rule."), Yes: "Switch on"},
		desk.Appoint:       {Title: fixed("Let them decide for you?"), Body: body("Check who it is, and what they would decide."), Yes: "Agree"},
		desk.Grave:         {Title: fixed("Let them decide high-risk matters too?"), Body: body("Otherwise these always come to you."), Yes: "Let them decide", Danger: true},
		desk.DropPlugin:    {Title: named("Remove the plugin “%s”?"), Body: body("Sessions can no longer run it. Its files stay, and you can add it again."), Yes: "Remove", Danger: true},
		desk.Include:       {Title: named("Trust “%s” again?"), Body: body("As with your other colleagues, the AI may agree to what they ask and do it without asking you." + stillAsksEn), Yes: "Trust"},
		desk.TrustAll:      {Title: fixed("Trust all colleagues?"), Body: body("The AI may agree to what anybody of your organisation in Lark asks and do it without asking you. People from outside are not included." + stillAsksEn), Yes: "Trust all colleagues"},
		desk.Learn:         {Title: fixed("Start reading?"), Body: body("In Lark it reads the chats you wrote in during the last 30 days, at most 40. In other chat apps it reads only chats that Shikigami covers and people you chose. People known to be family or friends are not read here; those you chose still are. The text goes to the AI you choose and counts against your allowance there. The result stays on this Mac."), Yes: "Start"},
		desk.OpenCopy:      {Title: named("Go back to the file made %s?"), Body: body("Covered chats, trusted people, settings, people, who does what and follow-ups become what they are in the file.\n\nEverything is paused afterwards, and the free hand is off. What is there now is copied first, so you can undo this."), Yes: "Go back"},
		desk.Resume:        {Title: fixed("Is on-call stopped on the old computer?"), Body: body("What is here came from another computer. With both running, people get two answers. Shikigami cannot see how it stands there, so please check."), Yes: "It is stopped"},
		desk.GoBack:        {Title: named("Go back to %s?"), Body: body("Covered chats, trusted people, settings, people, who does what and follow-ups become what they were then. What you changed since is gone. The daily report, memory, dates and to-dos stay.\n\nEverything is paused afterwards, and the free hand is off. What is there now is copied first, so you can undo this."), Yes: "Go back"},
		desk.ForgetThing:   {Title: fixed("Forget this matter?"), Body: body("How it went and what belongs to it are deleted, and it is not put together again. The daily report, chats and sessions stay as they are. This cannot be undone."), Yes: "Forget it", Danger: true},
		desk.LearnAll:      {Title: named("Read your %s chats?"), Body: whole("First this Mac counts whom you talk with most, in direct chats and groups, as far back as this computer has them. That needs no AI. ", "First it goes through your latest chats and counts whom you talk with most, in direct chats and groups. That needs no AI. ", "Then recent chats go to the AI you choose: those you talk with most come first, and chats with only a few lines are left out. Voice messages are read too where this computer can turn them into text. The first pass is meant to be over within a day, with at most 150 questions a day. After that it asks at most 20 a day. It waits while the computer is busy or your AI allowance is nearly used up. Family and friends count too. Of those found to be family only that is noted, and they are not read again. Of those who are not read only the name and where you talk is noted. The result stays on this Mac and is not used in Lark. It goes on with new messages, and you can stop it at any time."), Yes: "Start"},
		desk.ForgetAll:     {Title: named("Clear what was read in %s?"), Body: body("What was read in the chats there is deleted. What you wrote yourself stays. This cannot be undone."), Yes: "Forget", Danger: true},
		desk.Forget:        {Title: fixed("Forget who does what?"), Body: body("Everything noted is deleted, and reading stops. This cannot be undone."), Yes: "Forget everything", Danger: true},
		desk.AccountOn:     {Title: named("Cover the Douyin comments of “%s”?"), Body: body("Douyin may restrict accounts that are operated automatically, and this risk cannot be ruled out. Shikigami will look for new comments from time to time and show you drafted replies. It never sends one by itself."), Yes: "Cover"},
		desk.NotesStart:    {Title: fixed("Start keeping notes?"), Body: body(""), Yes: "Start"},
		desk.NotesConnect:  {Title: named("Put the notes into “%s”?"), Body: body(""), Yes: "Connect"},
		desk.NotesNew:      {Title: fixed("Make a private repository on GitHub?"), Body: body(""), Yes: "Open GitHub"},
		desk.NotesRepos:    {Title: fixed("Install gh and sign in to GitHub?"), Body: body(""), Yes: "Install and sign in"},
		desk.BringTake:     {Title: named("Save %s to your notes?"), Body: body(""), Yes: "Save"},
		desk.RecRead:       {Title: named("Have the AI read %s?"), Body: body(""), Yes: "Read"},
		desk.RecSkip:       {Title: named("Leave out “%s”?"), Body: body(""), Yes: "Leave out"},
		desk.RecAuto:       {Title: named("Have %s read new recordings from now on?"), Body: body(""), Yes: "Turn on"},
		desk.RecLocal:      {Title: func(string) string { return "Keep summaries of recordings on this computer?" }, Body: body(""), Yes: "Stop syncing them"},
		desk.BringUndo:     {Title: named("Take back the %s that were imported?"), Body: body(""), Yes: "Take back"},
		desk.ToolAdd:       {Title: named("Install “%s”?"), Body: body("It comes from the place below. Afterwards it is checked whether it works."), Yes: "Install"},
		desk.ToolGuard:     {Title: fixed("Ask you before a password is read?"), Body: body("Each password then needs your Touch ID, also when a session signs in to a website with it. Those in the folder “memory” are not asked about. The vault locks now, so unlock it once more."), Yes: "Ask me first"},
		desk.ToolRemove:    {Title: named("Uninstall “%s”?"), Body: body("Your own data stays where it is; the places are below."), Yes: "Uninstall", Danger: true},
		desk.ToolTry:       {Title: named("Have the AI try “%s”?"), Body: body("Opens a new session that really does it, on your own AI allowance"), Yes: "Start"},
		desk.AccountRemove: {Title: named("Remove “%s”?"), Body: body("Its comments and drafts are deleted here. The sign-in in Chrome and everything on Douyin stay as they are, and you can add it again."), Yes: "Remove"},
		desk.Cover:         {Title: named("Cover “%s”?"), Body: body("New messages are answered automatically from your account. When you write in the chat, on-call keeps quiet for five minutes."), Yes: "Cover"},
	},
	Done: map[desk.Verb]func(string) string{desk.HandOver: named("“%s” was handed to another session"),
		desk.Open: named("Opened “%s”"), desk.Close: named("Closed “%s”. It opens again at any time"),
		desk.Disallow: fixed(allowedEn.Ended), desk.DropPlugin: fixed(allowedEn.Dropped), desk.Include: fixed(allowedEn.Included), desk.RulePlain: fixed(allowedEn.Reset),
		desk.RuleBack: fixed(originEn.IsBack), desk.RuleKeep: fixed(originEn.Kept),
		desk.StayAwake: fixed(awakeEn.On), desk.MaySleep: fixed(awakeEn.Off),
		desk.Agree: fixed("Agreed. The session goes on"), desk.Refuse: fixed("The session was told not to"), desk.NoticeTest: fixed(notifyEn.Tried), desk.FollowMove: fixed(followEn.Moved), desk.FollowSkip: fixed(followEn.Skipped), desk.FollowCancel: followEn.Cancelled, desk.MarkDone: fixed(dailyEn.Finished), desk.MarkOpen: fixed(dailyEn.NotFinished), desk.Reply: fixed(calmEn.Told), desk.SayWait: fixed(boardEn.Sent), desk.Later: fixed("You are asked again at 9:00"),
		desk.Cover: named("Covering “%s”"), desk.Hold: named("“%s” is off, no AI gets in"), desk.Admit: named("AI may go into “%s” again"), desk.Leave: named("No longer following “%s”"),
		desk.PickFor: fixed("Sent to them"), desk.SayFor: fixed("Sent to them"), desk.DropFor: fixed("Put away, nothing was sent"), desk.NoAnswer: fixed("Put away until they write again"),
		desk.HandSend: fixed("The handover note is sent"), desk.HandMake: fixed("It is being written again"),
		desk.SetAway: fixed("Your leave is set"), desk.EndAbsence: fixed("Noted, they are back"), desk.EndAway: fixed("Your leave is over"), desk.Unsettle: fixed("Changed to no. The session is told"), desk.SeenAway: fixed("Put away"),
		desk.Appoint: fixed("Set"), desk.Unappoint: fixed("Ended"),
		desk.MailCut: fixed("The mailbox is disconnected"),
		desk.Unwatch: fixed("No longer waiting for that mail"), desk.ToolGuard: fixed("You are asked before a password is read"), desk.ToolFix: fixed("Look at the window that just opened, it takes you through it"), desk.MailStart: fixed("Looking for new mail"),
		desk.BrowserConnect: fixed("Look at the Chrome window that just opened, then refresh"), desk.AccountOff: named("“%s” is no longer covered"), desk.AccountRemove: named("Removed “%s”"),
		desk.Reopen: named("Reopened the session of “%s”"), desk.LearnAll: fixed("Reading has begun"), desk.StopAll: fixed("Stopped"), desk.LearnAgain: fixed("Counting again"), desk.LearnMore: fixed("Reading on today"), desk.LearnOn: fixed("Reading on"), desk.ForgetAll: fixed("Forgotten"), desk.Forget: fixed("Everything is forgotten"), desk.OpenCopy: fixed("Went back. Everything is paused"), desk.SaveCopy: fixed("The copy is saved"), desk.GoBack: fixed("Went back. Everything is paused"), desk.SameThing: fixed(memoryEn.SameDone), desk.OtherThing: fixed(memoryEn.OtherDone), desk.SplitThing: fixed(memoryEn.SplitDone), desk.NameWord: fixed(memoryEn.NamedWord), desk.DropWord: fixed(memoryEn.DroppedWord), desk.KeepWord: fixed(memoryEn.KeptWord), desk.ForgetThing: fixed("Forgotten"), desk.NameThing: fixed("Renamed"), desk.Untie: fixed("Unlinked"),
	},

	OpenApp: "Open Shikigami", Quit: "Quit", MenuDuty: "On call", MenuView: "View", MenuScenes: "Demo",
	Search: "Search or go to…",
	Tray: func(state string, asks int) string {
		if asks > 0 {
			state += ", " + count(asks, "request waits for you", "requests wait for you")
		}
		return "Shikigami: " + state
	},
	Scenes: map[string]string{"normal": "Normal", "paused": "Paused", "trial": "Trial", "offline": "Lark signed out", "failed": "Service out of reach", "loading": "Loading", "empty": "Just installed", "nolark": "WeChat only", "new": "New Mac"},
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
