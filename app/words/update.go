package words

import (
	"regexp"
	"slices"
	"strconv"
	"strings"
	"unicode"

	"github.com/leeguooooo/shikigami/app/desk"
)

// Update is what is said about new versions. The app and shikigami are one
// thing to the user.
type Update struct {
	Title, Auto, AutoSub string
	// Where it stands, and what is behind that.
	Latest, Never, Is, Self          string
	Ready, ReadySub, ReadyLong       string
	Failed                           string
	Why                              map[string]string // net, space, place or other
	Undone, UndoneSub                string
	Checking                         string
	Loading                          func(percent int) string
	Looked                           func(ago string) string
	Found                            func(version string) string
	Check, Restart, Do, Again, Close string
	Download                         string
	// Fresh is said once after an update.
	Fresh, What, See, This string
	// Brew is said where Homebrew could look after the updates.
	Brew, BrewSub, Brewing, Brewed, BrewFailed string
	// News is what a version of the app brought, a line for each thing, the
	// best first: "chats: Groups in DingTalk can be covered", with the page to
	// try it on. Every language has the same lines. What is merged before its
	// version is known stands under "next". Old versions have a paragraph.
	News map[string]string
}

// Item is one thing that a version brought. Page is where to try it, or "".
type Item struct{ Page, Text string }

var onPage = regexp.MustCompile(`^([a-z]+): +(.+)$`)

// Items are the news of a version, those of an old paragraph sentence by
// sentence.
func (u *Update) Items(version string) (out []Item) {
	all := u.News[version]
	if all == "" {
		return nil
	}
	lines := strings.Split(all, "\n")
	if len(lines) == 1 && !onPage.MatchString(all) {
		lines = sentences(all)
	}
	for _, x := range lines {
		if x = strings.TrimSpace(x); x == "" {
			continue
		}
		if m := onPage.FindStringSubmatch(x); m != nil {
			out = append(out, Item{m[1], m[2]})
		} else {
			out = append(out, Item{"", x})
		}
	}
	return out
}

// sentences keeps "0.84" and "Shikigami.app" whole.
func sentences(text string) (out []string) {
	r, from := []rune(text), 0
	for i, c := range r {
		if c == '。' || (c == '.' || c == '!' || c == '?') && i+2 < len(r) && r[i+1] == ' ' && unicode.IsUpper(r[i+2]) {
			out, from = append(out, string(r[from:i+1])), i+1
		}
	}
	if from < len(r) {
		out = append(out, string(r[from:]))
	}
	return out
}

// About is where the news of a version stand: a version that came out by
// itself has none of its own.
func (u *Update) About(version string) string {
	if u.News[version] != "" {
		return version
	}
	return "next"
}

// Versions are those with news, the newest first.
func (u *Update) Versions() (out []string) {
	for v := range u.News {
		out = append(out, v)
	}
	slices.SortFunc(out, func(a, b string) int {
		switch {
		case a == b:
			return 0
		case a == "next" || b != "next" && desk.Older(b, a):
			return -1
		}
		return 1
	})
	return out
}

func percent(n int) string { return strconv.Itoa(n) + "%" }

var updateEn = Update{
	Title: "Updates", Auto: "Update automatically", AutoSub: "New versions of the app, of Shikigami and of what you installed under Tools are installed by themselves, when nothing is being written or sent.",
	Latest: "Up to date", Never: "Not checked yet", Is: "A newer version is out", Self: "It installs itself, there is nothing to do",
	Ready: "The new version is installed", ReadySub: "It takes over by itself in a quiet moment", ReadyLong: "Reopen to use it. You come back to this page",
	Failed: "The update did not work",
	Why: map[string]string{
		"net":   "GitHub cannot be reached. Check the network; this version goes on working",
		"space": "The disk is full. Free some space first; this version goes on working",
		"place": "The app may not be changed where it is. Download it and put it into Applications",
		"other": "Something went wrong. This version goes on working",
	},
	Undone: "Back to the version before", UndoneSub: "The new one did not start. The next one comes by itself",
	Checking: "Checking and updating…", Loading: func(n int) string { return "Downloading " + percent(n) },
	Looked: func(ago string) string { return "checked " + ago }, Found: func(v string) string { return v + " is out" },
	Check: "Check now", Restart: "Reopen", Do: "Update", Again: "Try again", Close: "Close", Download: "Download",
	Fresh: "Updated", What: "What this version brought", See: "Show", This: "This version",
	Brew: "Switch", BrewSub: "Homebrew is on this Mac. It can keep Shikigami and the app up to date. Settings and covered chats stay; on-call restarts once.", Brewing: "Switching to Homebrew…", Brewed: "Homebrew looks after the updates now", BrewFailed: "That did not work. Updates go on as before",
	News: map[string]string{
		"next":   "chats: Two sessions can ask the same person: each answer goes to the one that asked, and the chat stays with its session\nchats: See who answers in each chat with its last message, and drag a chat to another session. Looking for a session is behind the magnifier there\nchats: Two sessions can ask the same person, one matter after the other. Each answer goes to the one that asked\nchats: While a session waits for an answer in a covered chat, on-call answers whatever else comes up there\nsettings: The anonymous count asks you first and lists every item. Everything works without it\nchats: Each chat says what became of the last message: answered, not answered and why, or that it needs you. Press it for the steps, press twice to open the chat",
		"0.35.0": "daily: The report reads from top to bottom, one full sentence for each matter and how far it got. A week can be shown too\nassist: Ask the assistant about one person, group or app, how far something is, what was done yesterday, who somebody is, or how to use Shikigami\nhome: Sessions that stopped to wait for you are listed, with what they need",
		"0.34.0": "dates: Your week and your day in one place: your Lark calendar, what Shikigami will ask for you, dates from messages, and who is on leave\ndates: Drag a question to another time, and undo it\ndates: Up to five colleagues beside your own time, where Lark or DingTalk tells when they are busy",
		"0.33.2": "settings: Install no longer waits when Homebrew stands still; the installer takes over",
		"0.33.1": "people: Learning says when it is paused, waits or found nothing new, and leads to the guesses you can confirm",
		"0.33.0": "memory: A date is linked to the matter it is about, also when it was agreed in another chat" + "\n" +
			"memory: What nothing was heard of for a week stands below the rest, and is not taken for done" + "\n" +
			"memory: A matter that was called something else on another day is joined. A wrong join can be split off" + "\n" +
			"settings: A backup file takes Lark colleagues along to a new computer",
		"0.32.0": "settings: Backup keeps a copy every day and before each update. Go back to any of them, and undo that" + "\n" +
			"settings: Take everything to another computer in one file with a password",
		"0.31.1": "chats: Under “…”, How to reply has three levels: Careful shows you every message first, Normal is as before, Small talk joins in now and then in a group" + "\n" +
			"chats: Set the AI mark and the most messages an hour for one chat, on a phone too" + "\n" +
			"chats: Below a message that waits for you stands which session got it, when, and whether it is working now" + "\n" +
			"dates: See whom Shikigami will ask what and when, in every chat app, and how it ended. Change the time or drop it there, on a phone too" + "\n" +
			"assist: Up to three sentences to tap, picked by how things are now" + "\n" +
			"settings: See roughly what your AI used in the background today and which feature took most" + "\n" +
			"sessions: Without Rex, a new session from Tools opens in the terminal you use for sessions: Terminal, iTerm or Ghostty",
		"0.31.0": "assist: Say who to stop covering, pause everything or ask who is waiting, on the Mac or on a phone. Undo stands beside it" + "\n" +
			"chats: On-call goes on by itself when the AI allowance or the hourly limit is back" + "\n" +
			"people: People of WeChat are grouped by what they are to you. Confirm or change a guess with one click" + "\n" +
			"settings: Connect your other Macs and switch between them at the top left. Both sides have to agree once" + "\n" +
			"home: Put another Mac on call in one step. It goes on with the same chats and the messages without an answer" + "\n" +
			"settings: When no rule says which session a Lark message is for, the AI says which one works on it. In Settings you can let it hand the message over" + "\n" +
			"sessions: Open a session from a request or from its chat in any terminal it runs in, not only Rex",
		"0.30.1": "people: Who does what is worked out from any chat app, not only Lark. Change or confirm it on the card of a person" + "\n" +
			"sessions: A covered chat can have a session before anybody writes there",
		"0.30.0": "daily: The report is by project, person or group. Each has a report of its own" + "\n" +
			"people: Learn from all of WeChat once, about the people you talk with most, in groups too. Nothing starts before you agree" + "\n" +
			"sessions: Opening a session goes to its tab in Terminal, iTerm and Ghostty. macOS asks once for each" + "\n" +
			"settings: With the AI mark others can tell you and the AI apart. Without it, replies are written as you. Pick one for everybody, or for one person or group",
		"0.29.0": "chats: Who waits for you, from all your chat apps, in one list. The AI drafts a reply, you change it and send it from here" + "\n" +
			"chats: Switch a chat off and no AI gets in, on-call or session, until you switch it on again. In the “…” menu for chats that no AI has touched too" + "\n" +
			"people: People of the groups you handed over appear by themselves, and colleagues you never wrote with are found" + "\n" +
			"chats: The row of a chat says which session has it. Press it to go there",
		"0.28.0": "memory: What was settled, with whom and in which session: ask in your own words, or open it from somebody's card" + "\n" +
			"todos: What a mail wants you to do is noted here, and in Apple Reminders if you like" + "\n" +
			"settings: The daily report, dates and mail use a small model, which saves allowance. You can switch back" + "\n" +
			"people: Choose he, she or neither for the people you mention, for several at once if you like. What you wrote about them yourself counts too" + "\n" +
			"settings: Lark connects in this app now, with a link or a code to scan. Terminal is no longer needed",
		"0.27.0": "tools: Recommended programs, such as Rex and what your chat apps need, are installed with one press" + "\n" +
			"dates: Set your own leave and those of colleagues here" + "\n" +
			"settings: Slack, Telegram and WhatsApp connect step by step (beta)" + "\n" +
			"home: The pages have a new order, and ⌘1 to ⌘9 follow it" + "\n" +
			"home: It says which chat app cannot be read, and signs you in again" + "\n" +
			"settings: Drafted replies can take their voice from a Skill of yours" + "\n" +
			"home: A count without names, once a day at most. It starts only after you say “Got it”",
		"0.26.0": "More works without Lark now: the daily report, your own leave, who does what. Slack is connected here in the app, and groups in DingTalk can be covered. When on-call has no answer, it stays silent and tells you, instead of writing that you will get back to them.",
		"0.25.0": "A new Tools page shows what else your AI can learn, such as using your own Chrome, your phone or your mail. It says what comes with a tool, what it can see and which step is missing, and removes it again. Homebrew can keep Shikigami and the app up to date.",
		"0.24.0": "Before a leave you get a handover note that you check and send. Meetings from your chats go into a private Lark calendar, and colleagues' leave is noted. Sessions that only wait can be put away to free memory. New users start in the app with one press.",
		"0.23.0": "What cannot go on without you now comes down from the top of the screen. You can go on leave and name who decides meanwhile. It works without Lark too. The app and Shikigami keep themselves up to date.",
	},
}

var updateZh = Update{
	Title: "更新", Auto: "自动更新", AutoSub: "App、式神和工具页里装的工具有新版就自己装好，会避开正在写稿和发消息的时候。",
	Latest: "已是最新", Never: "还没查过", Is: "有新版", Self: "会自己装好，不用管",
	Ready: "新版装好了", ReadySub: "你不用的时候会自动换上", ReadyLong: "重新打开就能用，还是回到这一页",
	Failed: "没更新成",
	Why: map[string]string{
		"net":   "连不上 GitHub，看看网络。现在的版本照常能用",
		"space": "磁盘满了，先腾点地方。现在的版本照常能用",
		"place": "App 放的位置改不了。下载新版，拖进「应用程序」",
		"other": "中间出了点问题。现在的版本照常能用",
	},
	Undone: "已换回原来的版本", UndoneSub: "新版没能打开。下一版出来会自己更新",
	Checking: "正在检查和更新…", Loading: func(n int) string { return "正在下载 " + percent(n) },
	Looked: func(ago string) string { return ago + "检查过" }, Found: func(v string) string { return "有新版 " + v },
	Check: "检查更新", Restart: "重新打开", Do: "更新", Again: "再试一次", Close: "关闭", Download: "去下载",
	Fresh: "更新好了", What: "这一版多了什么", See: "查看", This: "这一版",
	Brew: "换过去", BrewSub: "这台 Mac 装了 Homebrew，可以改由它更新式神和 App。设置和接管范围不变，值班会重启一次。", Brewing: "正在换到 Homebrew…", Brewed: "换好了，以后由 Homebrew 更新", BrewFailed: "没换成，还是照原来的方式更新，不影响使用",
	News: map[string]string{
		"next":   "chats: 两个会话可以同时问同一个人：谁问的，回答就给谁，聊天归谁不变\nchats: 每个聊天写着最后一句话和现在由谁回，拖到左边的会话上就换过去，也能撤销。找会话点左上的放大镜\nchats: 两个会话可以找同一个人：说完一件再说下一件，谁问的，回答就给谁\nchats: 接管的聊天里有会话在等回答时，对方说起别的新事，值班照样会回\nsettings: 匿名统计先问你愿不愿意，要报什么逐项列出来，不愿意也什么都能用\nchats: 每个聊天写明最后一条回了没有，没回是为什么，还是在等你。点一下看经过，点两下直接打开聊天",
		"0.35.0": "daily: 日报能从头读到尾：每件事一句完整的话，写明到哪一步了，也能看一周\nassist: 助手能答问题了：某个人、群或软件接管没有，某件事到哪了，昨天办了什么，某人是谁，怎么用式神\nhome: 停下来等你的会话会列出来，写明等什么",
		"0.34.0": "dates: 日程可以按周、按天看：你的飞书日程、式神到点要问的事、消息里约好的时间、谁在休假，都在里面\ndates: 式神到点要问的事，拖一下就能改时间，也能撤销\ndates: 连了飞书或钉钉的，可以在旁边看最多 5 位同事的忙闲",
		"0.33.2": "settings: 点「安装」时 Homebrew 卡住，会改用安装脚本装上",
		"0.33.1": "people: 学习停着、在等，或者没什么新的，都会写明原因；等你确认的猜测点一下就能看",
		"0.33.0": "memory: 换个聊天约好的日期，也会挂到同一件事上" + "\n" +
			"memory: 一周没动静的事沉到最下面，不当成办完" + "\n" +
			"memory: 同一件事换了说法也能接上。拿不准才问你一句，合错了点「拆开」" + "\n" +
			"settings: 换电脑时，备份文件会带上飞书同事的资料",
		"0.32.0": "settings: 「备份」每天自动留一份，更新前也留一份，点一下就能回到那天，也能退回去" + "\n" +
			"settings: 换电脑时，存成一个带密码的文件，在新电脑上恢复",
		"0.31.1": "chats: 对话「…」里的「怎么回」有三档：谨慎，每条先给你看；正常，和以前一样；闲聊群，偶尔也接一句" + "\n" +
			"chats: 带不带 AI 标记、一小时最多发几条，可以给一个对话单独设，手机上也能改" + "\n" +
			"chats: 「等你回」的消息交给了哪个会话、几点、现在在不在干活，下面写着" + "\n" +
			"dates: 到点要帮你问谁、问什么、问出了什么结果，都列在日程里，哪个聊天软件的都有。改时间、不问了，点一下就行，手机上也能" + "\n" +
			"assist: 助手输入框上面有几句现成的话，照眼下的情况挑，点一下就办" + "\n" +
			"settings: 能看到式神在后台问 AI 今天大约用了多少，哪个功能最多" + "\n" +
			"sessions: 没装 Rex 时，从「工具」新开的会话会开在你平时开会话的终端里，认得「终端」、iTerm 和 Ghostty",
		"0.31.0": "assist: 说一句就能停掉接管、全部暂停，或者问谁在等你，手机和 Mac 都行，旁边有「撤销」" + "\n" +
			"chats: AI 额度恢复，或者过了每小时条数，值班会自己接着回" + "\n" +
			"people: 微信里的人按关系分组。猜的关系点一下就能确认或改掉" + "\n" +
			"settings: 连接你的另一台 Mac，在窗口左上角来回切换。两边各同意一次就行" + "\n" +
			"home: 换一台 Mac 值班，一步就行。接管的对话和还没回的消息会一起交过去" + "\n" +
			"settings: 飞书消息规则定不了归谁时，AI 会提示是哪个会话在做的事。想让它直接送过去，在设置里选" + "\n" +
			"sessions: 从「等你决定」或聊天那一行打开会话，会话开在「终端」、iTerm、Ghostty 或 Orca 里也能跳过去，不用装 Rex",
		"0.30.1": "people: 谁负责什么，从哪个聊天软件都能整理，不再只认飞书。在人脉卡片上可以改和确认" + "\n" +
			"sessions: 接管的聊天还没人说话，也能先开会话",
		"0.30.0": "daily: 日报按项目、人或群分着看，每个都有自己的日报" + "\n" +
			"people: 微信可以「全部学一次」，学和你聊得多的人，群里常聊的也算。你同意了才开始" + "\n" +
			"sessions: 打开会话会直接切到它在「终端」、iTerm 或 Ghostty 里的标签。macOS 会对每个程序问一次" + "\n" +
			"settings: 替你发的消息分两种：带标记，对方分得清是你还是 AI；不带标记，就用你本人的口气说。可以统一选，也能给某个人、某个群单独选",
		"0.29.0": "chats: 几个聊天软件里谁在等你回，一栏看完。点「帮我写」，AI 写好草稿，你改好就从这里发" + "\n" +
			"chats: 关掉一个聊天，AI 就进不去了，值班和会话都不行，直到你自己打开。还没有 AI 碰过的聊天，在「…」里也能先挡住" + "\n" +
			"people: 交出去接管的群，聊过的人会自动进来；没聊过的同事也搜得到了" + "\n" +
			"chats: 聊天那一行写明是哪个会话在管，点一下就过去",
		"0.28.0": "memory: 新的「记忆」页：直接问一句，就能找到什么事定了什么、跟谁、在哪个会话；人脉资料里也能点过去" + "\n" +
			"todos: 邮件里要你办的事会记到这里，也能同步到「提醒事项」" + "\n" +
			"settings: 日报、认日程和看邮件改用小模型，省额度，可以换回来" + "\n" +
			"people: 人脉里可以选提到一个人时用「他」「她」还是不指定，也能几个人一起选；你自己发的消息里写清楚了，会自动填上" + "\n" +
			"settings: 飞书可以直接在 App 里连，点链接或者扫码都行，不用再去终端",
		"0.27.0": "tools: 推荐的程序点一下就都装好，像 Rex 和聊天软件要用的工具" + "\n" +
			"dates: 自己和同事的休假，在这里就能设" + "\n" +
			"settings: Slack、Telegram、WhatsApp 跟着步骤就能连（试用）" + "\n" +
			"home: 侧栏重新排过，⌘1 到 ⌘9 跟着变了" + "\n" +
			"home: 哪个聊天软件读不到会写明，点一下就去登录" + "\n" +
			"settings: 代写回复可以用你自己的 Skill 定口吻" + "\n" +
			"home: 每天最多报一次匿名统计，你点了「知道了」才开始，随时能关",
		"0.26.0": "没有飞书，现在也能看日报、设自己的休假、记谁负责什么。Slack 可以直接在 App 里连接，钉钉的群也能逐个接管。值班答不了的，不再替你回「我确认一下」，会先告诉你，你定了再回对方。",
		"0.25.0": "新的「工具」页列出你的 AI 还能多会些什么，比如用你自己的 Chrome 办事、操作手机、查邮件。装之前说清会装什么、能看到什么，装好了告诉你还差哪一步，不要了也能在这里卸载。也可以改由 Homebrew 更新式神和 App。",
		"0.24.0": "休假前会写好交接单，你看过、点发送才发出去。聊天里定下的会自动记进飞书日历，只有你看得到。同事说了哪天休假也会记下来。只在等消息的会话可以收起，省内存。新用户装好 App 点一下就能开始。",
		"0.23.0": "要你定的事会从屏幕顶上展开。休假时可以指定谁替你定，回来能看到都定了什么。不用飞书也能用了。App 和式神以后自己保持最新。",
	},
}

var updateJa = Update{
	Title: "アップデート", Auto: "自動アップデート", AutoSub: "アプリ、式神、「ツール」で入れたものの新しい版を自動で入れます。返信の作成中や送信中は避けます。",
	Latest: "最新です", Never: "まだ確認していません", Is: "新しい版があります", Self: "自動で入るので、何もしなくて大丈夫です",
	Ready: "新しい版が入りました", ReadySub: "使っていないときに自動で切り替わります", ReadyLong: "開き直すと使えます。このページに戻ります",
	Failed: "更新できませんでした",
	Why: map[string]string{
		"net":   "GitHub につながりません。ネットワークをご確認ください。今の版はそのまま使えます",
		"space": "ディスクがいっぱいです。先に空きを作ってください。今の版はそのまま使えます",
		"place": "今の場所ではアプリを書き換えられません。ダウンロードして「アプリケーション」に入れてください",
		"other": "途中で問題が起きました。今の版はそのまま使えます",
	},
	Undone: "前の版に戻しました", UndoneSub: "新しい版を開けませんでした。次の版は自動で入ります",
	Checking: "確認して更新しています…", Loading: func(n int) string { return "ダウンロード中 " + percent(n) },
	Looked: func(ago string) string { return ago + "に確認" }, Found: func(v string) string { return v + " が出ています" },
	Check: "今すぐ確認", Restart: "開き直す", Do: "アップデート", Again: "もう一度試す", Close: "閉じる", Download: "ダウンロードへ",
	Fresh: "更新しました", What: "この版で増えたこと", See: "見る", This: "この版",
	Brew: "切り替える", BrewSub: "この Mac には Homebrew があります。式神とアプリの更新を任せられます。設定と対応範囲はそのままで、当番が一度だけ再起動します。", Brewing: "Homebrew に切り替えています…", Brewed: "切り替えました。これからは Homebrew が更新します", BrewFailed: "切り替えられませんでした。更新は今までどおり続きます",
	News: map[string]string{
		"next":   "chats: 2 つのセッションが同じ人に質問できます。返事は質問したほうに届き、チャットの担当は変わりません\nchats: チャットごとに最後のメッセージと担当が見えます。左のセッションにドラッグすると担当が変わり、取り消しもできます。セッションは虫めがねから探せます\nchats: 2 つのセッションが同じ人に質問できます。1 件ずつ順番に送り、返事は質問したほうに届きます\nchats: 任せたチャットでセッションが返事を待っている間も、別の新しい話には当番が答えます\nsettings: 匿名の集計は、送る項目を並べて先に確認します。断ってもすべて使えます\nchats: 最後のメッセージに返信したか、しなかった理由、あなた待ちかが見えます。押すと経過、2 回押すとチャットが開きます",
		"0.35.0": "daily: 日報を上から順に読めます。1 件を 1 文で、どこまで進んだかも書きます。1 週間でも見られます\nassist: アシスタントに聞けることが増えました。人やグループへの対応、件の進み具合、昨日したこと、この人は誰か、式神の使い方\nhome: あなたを待って止まっているセッションが、必要な内容とともに並びます",
		"0.34.0": "dates: 予定を週・日で表示。自分の Lark カレンダー、式神が聞くこと、メッセージの予定、休暇中の人がまとまっています\ndates: 式神が聞く時刻は、ドラッグで変更でき、元に戻せます\ndates: Lark か DingTalk がつながっていれば、同僚の空き状況を 5 人まで並べて見られます",
		"0.33.2": "settings: インストール中に Homebrew が止まったら、インストーラーに切り替えます",
		"0.33.1": "people: 学習が停止中か、待っているか、新しい内容がないかを表示し、確認待ちの推測もすぐ開けます",
		"0.33.0": "memory: 別のチャットで決めた予定も、同じ件につながります" + "\n" +
			"memory: 1 週間動きのない件は一番下に移ります。完了扱いにはしません" + "\n" +
			"memory: 呼び方が変わった件も 1 つにまとめます。間違いは切り離せます" + "\n" +
			"settings: バックアップファイルで Lark の同僚の情報も引き継げます",
		"0.32.0": "settings: 「バックアップ」が毎日と更新の前に自動で保存します。選べばその時点に戻せ、取り消しもできます" + "\n" +
			"settings: パスワード付きのファイル 1 つで、別のパソコンに引き継げます",
		"0.31.1": "chats: チャットの「…」の「返信のしかた」が 3 段階に。慎重はすべて先に見せ、標準は今までどおり、雑談はグループで時々ひとこと参加します" + "\n" +
			"chats: AI の印と 1 時間の上限をチャットごとに決められます。スマホでもできます" + "\n" +
			"chats: 返信待ちのメッセージの下に、どのセッションにいつ渡し、今作業中かを表示します" + "\n" +
			"dates: 時間になったら誰に何を聞くか、その結果まで、すべてのチャットアプリの分を予定に表示します。時刻の変更や取り消しもでき、スマートフォンでも使えます" + "\n" +
			"assist: 入力欄の上に、今の状況に合わせた例文が最大 3 つ出ます。タップするだけで頼めます" + "\n" +
			"settings: 式神が裏で AI に聞いて今日どれくらい使ったか、どの機能がいちばん多いかが分かります" + "\n" +
			"sessions: Rex がないとき、「ツール」から始めるセッションは、ふだんセッションを開くターミナル、iTerm、Ghostty で開きます",
		"0.31.0": "assist: ひとこと言えば、担当を止める、すべて一時停止する、待っている人を聞くことができます。Mac でもスマホでも使え、元に戻せます" + "\n" +
			"chats: AI の利用枠や 1 時間の上限が戻ると、当番が自動で返信を続けます" + "\n" +
			"people: WeChat の相手が間柄ごとに並びます。推測はクリックで確認、変更できます" + "\n" +
			"settings: 別の Mac をつなぎ、ウインドウの左上で切り替えられます。両方で一度ずつ同意します" + "\n" +
			"home: 当番の Mac を 1 回の操作で切り替えられます。対応中のチャットと未返信のメッセージも引き継ぎます" + "\n" +
			"settings: Lark のメッセージの担当がルールで決まらないとき、AI がどのセッションの件か知らせます。設定で自動で渡すこともできます" + "\n" +
			"sessions: 確認の依頼やチャットの行からセッションへ、Rex 以外のターミナルでも移動できます",
		"0.30.1": "people: 誰が何の担当かを、Lark だけでなくどのチャットアプリからもまとめます。人のカードで直す、確認することもできます" + "\n" +
			"sessions: 任せたチャットは、まだ誰も書いていなくてもセッションを作れます",
		"0.30.0": "daily: 日報をプロジェクト、人、グループで分けて見られます。それぞれの日報もあります" + "\n" +
			"people: WeChat 全体から一度に学べます。グループも含め、よく話す人が対象です。同意するまで始まりません" + "\n" +
			"sessions: セッションを開くと、ターミナル、iTerm、Ghostty の該当するタブに切り替わります。macOS がアプリごとに 1 回確認します" + "\n" +
			"settings: AI の印を付けると、あなたと AI を相手が見分けられます。付けないと、あなた自身の言葉として書きます。全体でも、人やグループごとでも選べます",
		"0.29.0": "chats: すべてのチャットアプリの返信待ちを 1 つの一覧に。AI に下書きを頼み、直してここから送れます" + "\n" +
			"chats: チャットをオフにすると、オンに戻すまで当番もセッションも AI は入れません。まだ AI が触れていないチャットも「…」で止められます" + "\n" +
			"people: 任せたグループで話した人が自動で入り、やり取りのない同僚も探せます" + "\n" +
			"chats: チャットの行に担当のセッションが出ます。押すと開きます",
		"0.28.0": "memory: 何が、誰と、どのセッションで決まったかを、ふつうの言葉で探せます。人のカードからも開けます" + "\n" +
			"todos: メールで頼まれたことをここに記録します。リマインダーにも入れられます" + "\n" +
			"settings: 日報、予定、メールは小さいモデルで利用枠を節約します。元に戻せます" + "\n" +
			"people: 人を話に出すときに「彼」「彼女」を使うか、指定しないかを選べます。何人かまとめて選ぶこともでき、自分で送ったメッセージから分かれば自動で入ります" + "\n" +
			"settings: Lark もこのアプリの中で接続できます。リンクかコードの読み取りで進み、ターミナルは不要です",
		"0.27.0": "tools: Rex やチャットアプリに必要なものなど、おすすめをまとめて入れられます" + "\n" +
			"dates: 自分と同僚の休暇をここで設定できます" + "\n" +
			"settings: Slack、Telegram、WhatsApp に手順どおりでつながります（ベータ）" + "\n" +
			"home: ページと ⌘1〜⌘9 の順が変わりました" + "\n" +
			"home: 読めないアプリから、すぐログインへ" + "\n" +
			"settings: 返信の下書きの口調を自分の Skill で決められます" + "\n" +
			"home: 匿名の集計を 1 日 1 回まで送ります。「わかりました」を押すまで始まりません",
		"0.26.0": "Lark がなくても、日報、自分の休暇、担当の記録が使えます。Slack はアプリから接続でき、DingTalk のグループにも対応します。当番が答えられないときは「確認します」と返さず、先にあなたへ知らせます。",
		"0.25.0": "新しい「ツール」ページで、AI にできることを増やせます。いつもの Chrome、スマホ、メールなどです。何が入り、何が見えるかを先に示し、足りない手順も伝えます。不要になればここで削除できます。式神とアプリの更新は Homebrew にも任せられます。",
		"0.24.0": "休暇前に引き継ぎメモを用意し、確認して送信を押すまで送りません。チャットで決まった予定は自分だけの Lark カレンダーに入ります。同僚の休暇も記録します。メッセージ待ちのセッションは閉じてメモリを空けられます。初めての方はアプリから始められます。",
		"0.23.0": "あなたの判断が要ることは画面の上端に出ます。休暇中に代わりに決める人を指定できます。Lark がなくても使えます。アプリと式神は自動で最新に保たれます。",
	},
}

var updateEs = Update{
	Title: "Actualizaciones", Auto: "Actualizar automáticamente", AutoSub: "Las versiones nuevas de la app, de Shikigami y de lo que instalaste en Herramientas se instalan solas, cuando no se está escribiendo ni enviando nada.",
	Latest: "Al día", Never: "Sin comprobar todavía", Is: "Hay una versión nueva", Self: "Se instala sola, no hay que hacer nada",
	Ready: "La versión nueva está instalada", ReadySub: "Empieza sola cuando no uses la app", ReadyLong: "Reabre para usarla. Vuelves a esta página",
	Failed: "No se pudo actualizar",
	Why: map[string]string{
		"net":   "No se llega a GitHub. Revisa la red; esta versión sigue funcionando",
		"space": "El disco está lleno. Libera espacio primero; esta versión sigue funcionando",
		"place": "La app no se puede cambiar donde está. Descárgala y ponla en Aplicaciones",
		"other": "Algo salió mal. Esta versión sigue funcionando",
	},
	Undone: "De vuelta a la versión anterior", UndoneSub: "La nueva no se abrió. La siguiente llega sola",
	Checking: "Buscando y actualizando…", Loading: func(n int) string { return "Descargando " + percent(n) },
	Looked: func(ago string) string { return "comprobado " + ago }, Found: func(v string) string { return "Ya salió la " + v },
	Check: "Buscar ahora", Restart: "Reabrir", Do: "Actualizar", Again: "Reintentar", Close: "Cerrar", Download: "Descargar",
	Fresh: "Actualizada", What: "Qué trae esta versión", See: "Ver", This: "Esta versión",
	Brew: "Cambiar", BrewSub: "Este Mac tiene Homebrew, que puede mantener al día Shikigami y la app. Los ajustes y los chats cubiertos no cambian; la guardia se reinicia una vez.", Brewing: "Cambiando a Homebrew…", Brewed: "Ahora Homebrew se encarga de actualizar", BrewFailed: "No se pudo cambiar. Las actualizaciones siguen como antes",
	News: map[string]string{
		"next":   "chats: Dos sesiones pueden preguntar a la misma persona: cada respuesta llega a la que preguntó y el chat sigue con la suya\nchats: Cada chat muestra su último mensaje y quién responde. Arrástralo a otra sesión para cambiarlo, y deshazlo si quieres. Las sesiones se buscan con la lupa\nchats: Dos sesiones pueden preguntar a la misma persona, un asunto tras otro. Cada respuesta llega a la que preguntó\nchats: Mientras una sesión espera respuesta en un chat cubierto, la guardia responde a lo demás que surja\nsettings: El recuento anónimo pregunta antes y enumera cada dato. Todo funciona igual si prefieres que no\nchats: Cada chat dice qué pasó con el último mensaje: respondido, sin responder y por qué, o si te espera. Púlsalo para ver los pasos, dos veces para abrir el chat",
		"0.35.0": "daily: El informe se lee de arriba abajo: una frase completa por asunto y hasta dónde llegó. También por semana\nassist: Pregunta al asistente por una persona, un grupo o una aplicación, cómo va un asunto, qué se hizo ayer, quién es alguien o cómo se usa Shikigami\nhome: Se listan las sesiones paradas que te esperan, con lo que necesitan",
		"0.34.0": "dates: Tu semana y tu día en un solo sitio: tu calendario de Lark, lo que Shikigami preguntará por ti, las fechas de los mensajes y quién está de vacaciones\ndates: Arrastra una pregunta a otra hora; se puede deshacer\ndates: Hasta cinco compañeros junto a tu horario, si Lark o DingTalk dicen cuándo están ocupados",
		"0.33.2": "settings: Si Homebrew se queda parado al instalar, sigue el instalador",
		"0.33.1": "people: El aprendizaje dice si está en pausa, si espera o si no hay nada nuevo, y lleva a las suposiciones por confirmar",
		"0.33.0": "memory: Una fecha se une a su asunto aunque se acordara en otro chat" + "\n" +
			"memory: Lo que lleva una semana sin novedades baja al final, sin darse por terminado" + "\n" +
			"memory: Se une un asunto que otro día se llamó de otra forma, y lo mal unido se puede separar" + "\n" +
			"settings: El archivo de copia lleva también a tus colegas de Lark",
		"0.32.0": "settings: Copia de seguridad guarda una cada día y antes de cada actualización. Vuelve a cualquiera, y también puedes deshacerlo" + "\n" +
			"settings: Llévate todo a otro ordenador en un archivo con contraseña",
		"0.31.1": "chats: En «…», Cómo responder tiene tres niveles: Con cuidado te enseña antes cada mensaje, Normal sigue igual y Charla comenta algo de vez en cuando en un grupo" + "\n" +
			"chats: Fija la marca de IA y el máximo de mensajes por hora de un solo chat, también en el teléfono" + "\n" +
			"chats: Bajo cada mensaje que espera respuesta se ve qué sesión lo recibió, cuándo y si trabaja ahora" + "\n" +
			"dates: Ve a quién preguntará Shikigami, qué y cuándo, en todas las aplicaciones de chat, y en qué quedó. Cambia la hora o quítalo ahí mismo, también en el teléfono" + "\n" +
			"assist: Hasta tres frases para tocar, según cómo esté todo ahora" + "\n" +
			"settings: Mira cuánto ha usado hoy tu IA en segundo plano, más o menos, y qué función ha gastado más" + "\n" +
			"sessions: Sin Rex, una sesión nueva desde Herramientas se abre en la terminal que usas para tus sesiones: Terminal, iTerm o Ghostty",
		"0.31.0": "assist: Dile a quién dejar de cubrir, que lo pause todo o pregunta quién te espera, en el Mac o en el teléfono. Se puede deshacer" + "\n" +
			"chats: La guardia sigue sola cuando vuelve la cuota de la IA o pasa el límite por hora" + "\n" +
			"people: Las personas de WeChat se agrupan por relación. Confirma o cambia una suposición con un clic" + "\n" +
			"settings: Conecta tus otros Mac y cambia entre ellos arriba a la izquierda. Hay que aceptar una vez en cada uno" + "\n" +
			"home: Pasa la guardia a otro Mac en un paso. Sigue con los mismos chats y los mensajes sin respuesta" + "\n" +
			"settings: Si ninguna regla dice de qué sesión es un mensaje de Lark, la IA indica cuál trabaja en eso. En Ajustes puedes hacer que se lo entregue" + "\n" +
			"sessions: Desde una petición o su chat se abre la sesión en la terminal en la que esté, no solo en Rex",
		"0.30.1": "people: Quién hace qué se deduce de cualquier app de chat, no solo de Lark. Se cambia o confirma en la ficha de cada persona" + "\n" +
			"sessions: Un chat encargado puede tener sesión antes de que nadie escriba",
		"0.30.0": "daily: El informe va por proyecto, persona o grupo, y cada uno tiene el suyo" + "\n" +
			"people: Aprende una vez de todo WeChat, de las personas con las que más hablas, también en grupos. No empieza hasta que aceptas" + "\n" +
			"sessions: Abrir una sesión lleva a su pestaña en Terminal, iTerm y Ghostty. macOS pregunta una vez por cada uno" + "\n" +
			"settings: Con la marca, los demás distinguen entre tú y la IA. Sin ella, se escribe como si fueras tú. Elige para todos o para una persona o un grupo",
		"0.29.0": "chats: Quién espera tu respuesta, de todas tus apps, en una lista. La IA redacta, tú lo cambias y lo envías desde aquí" + "\n" +
			"chats: Apaga un chat y ninguna IA entra, ni la guardia ni una sesión, hasta que lo enciendas. También en «…» para chats que ninguna IA ha tocado" + "\n" +
			"people: Las personas de los grupos que cediste aparecen solas, y se encuentran colegas con quienes nunca escribiste" + "\n" +
			"chats: La fila de un chat dice qué sesión lo lleva. Púlsala para ir",
		"0.28.0": "memory: Qué se decidió, con quién y en qué sesión: pregunta con tus palabras o ábrelo desde la ficha de una persona" + "\n" +
			"todos: Lo que un correo te pide hacer se anota aquí y, si quieres, en Recordatorios" + "\n" +
			"settings: El informe, las fechas y el correo usan un modelo pequeño que ahorra cuota. Puedes volver atrás" + "\n" +
			"people: Elige si al mencionar a alguien se escribe él, ella o ninguno, también para varias personas a la vez. Cuenta además lo que tú hayas escrito" + "\n" +
			"settings: Lark se conecta aquí mismo, con un enlace o un código. Ya no hace falta Terminal",
		"0.27.0": "tools: Los programas recomendados, como Rex y lo que piden tus apps de chat, se instalan de una vez" + "\n" +
			"dates: Pon aquí tus vacaciones y las de tus colegas" + "\n" +
			"settings: Slack, Telegram y WhatsApp se conectan paso a paso (beta)" + "\n" +
			"home: Las páginas tienen otro orden, y ⌘1 a ⌘9 lo siguen" + "\n" +
			"home: Dice qué app de chat no se puede leer y te lleva a entrar" + "\n" +
			"settings: Los borradores pueden tomar su voz de una Skill tuya" + "\n" +
			"home: Un recuento anónimo, como mucho una vez al día. Empieza solo si pulsas «Entendido»",
		"0.26.0": "Ahora funciona más sin Lark: el informe diario, tus vacaciones y quién lleva qué. Slack se conecta aquí en la app y se pueden cubrir grupos de DingTalk. Si la guardia no sabe responder, no escribe nada y te avisa a ti.",
		"0.25.0": "La nueva página Herramientas muestra qué más puede aprender tu IA, como usar tu Chrome, tu móvil o tu correo. Dice qué se instala, qué puede ver y qué paso falta, y también lo desinstala. Homebrew puede mantener al día Shikigami y la app.",
		"0.24.0": "Antes de unas vacaciones tienes una nota de traspaso que revisas y envías tú. Las reuniones de tus chats van a un calendario privado de Lark, y se anotan las ausencias de colegas. Las sesiones que solo esperan se pueden cerrar para liberar memoria. Quien empieza lo hace desde la app.",
		"0.23.0": "Lo que no puede seguir sin ti baja desde el borde superior de la pantalla. En vacaciones puedes indicar quién decide por ti. También funciona sin Lark. La app y Shikigami se mantienen al día por su cuenta.",
	},
}
