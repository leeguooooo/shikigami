package words

import (
	"fmt"
	"time"

	"github.com/leeguooooo/shikigami/app/desk"
)

func fixed(s string) func(string) string  { return func(string) string { return s } }
func body(s string) func(desk.App) string { return func(desk.App) string { return s } }
func named(format string) func(string) string {
	return func(n string) string { return fmt.Sprintf(format, n) }
}

const stillAsks = "发生产、删数据、花钱、给权限或密钥，仍然先问你。"

var zh = Text{
	Locale: "zh-Hans", AppName: "式神",
	AllTab: "全部", Covered: "已添加", NotCovered: "其他对话", SomeChats: "单独接管", Trusted: "已信任", TrustIt: "信任对方托的事",
	Sessions2: "会话", SearchSessions: "搜标题、目录或聊过的内容", NoSessions: "没有会话", NoSessionsSub: "在这台 Mac 上用过的 Claude Code 和 Codex 会话会列在这里",
	SessionsSub: "关掉的会话随时能从这里开回来，接着原来的对话。记录不会删。", ReadingSessions: "正在读这台 Mac 上的会话记录，先列出已经读到的", DirGone: "目录已经删掉，打不开",
	GoTo: "跳过去", CloseSession: "关闭", Pin: "置顶", Unpin: "取消置顶", Pinned: "置顶",
	ShowAll: "显示全部", ShowFewer: "收起", ShownAll: "现在列出的是全部会话，包括脚本跑的和几乎没内容的",
	Older:         func(n int) string { return fmt.Sprintf("另外 %d 个", n) },
	OlderProjects: func(n int) string { return fmt.Sprintf("一周没动过的项目 %d 个", n) },
	HiddenSessions: func(n int) string {
		return fmt.Sprintf("还有 %d 个没列出：脚本跑的，或者几乎没内容。搜得到", n)
	},
	MoreSessions: func(n int) string { return fmt.Sprintf("还有 %d 个更早的没列出，请用搜索找", n) },
	In:           func(app string) string { return "在 " + app + " 里" },
	Moved: func(dir string) string {
		if dir == "" {
			return "不知道它原来的目录，打不开"
		}
		return "打不开，原来的目录已经删掉了：" + dir
	},
	Elsewhere: func(app, tty string) string {
		if app == "" {
			app = "别的程序"
		}
		if tty != "" {
			tty = "（" + tty + "）"
		}
		return "它开在" + app + "里" + tty + "，没有再开第二个"
	},
	CloseWhy: func(why, chat string) string {
		if chat != "" {
			chat = "它在跟进「" + chat + "」，关掉后那里没有会话跟进。"
		}
		switch why {
		case "working":
			return "它正在干活，关掉会中断手上的事。" + chat
		case "unknown":
			return "看不出它是不是正在干活。" + chat
		}
		return chat
	},
	Open: "打开", OpenAgain: "重新打开", Follows: named("跟进「%s」"),
	Mail: "邮件", MailWaits: "在等的邮件", MailSub: "对方一回信，就会叫醒那个会话。这里不显示邮件正文。",
	NoMail: "没有在等的邮件", NoMailSub: "跟会话说「发邮件问一下某某，等回信了接着做」，\n或者「某某来邮件就告诉我」，就会列在这里",
	NoSubject: "一封邮件", MailStopped: "现在没有在查新邮件，回信来了也不会叫醒会话。", MailStart: "开始查",
	MailUnread: "读不了邮箱，多半是授权码过期了。跟会话说一声「检查一下 mail-use 的登录」。", MailNone: "还没有回信", MailNotYet: "还没来", MailStop: "不等了…",
	NewMail: func(from, subject string) string {
		switch {
		case subject == "":
			return from + " 发来的新邮件"
		case from == "":
			return "标题有「" + subject + "」的新邮件"
		}
		return from + " 发来的、标题有「" + subject + "」的新邮件"
	},
	MailWith: named("和 %s 的邮件"), MailWakes: named("叫醒「%s」"), MailOnce: named("%s，来一封就停"),
	MailCame: func(n int, ago string) string { return fmt.Sprintf("来了 %d 封，最近一封 %s", n, ago) },
	MailLeft: func(d time.Duration) string {
		switch h := int(d.Hours()); {
		case h >= 48:
			return fmt.Sprintf("再等 %d 天", h/24)
		case h >= 1:
			return fmt.Sprintf("再等 %d 小时", h)
		}
		return "不到 1 小时后停"
	},
	Home: "总览", Chats: "对话", People: "人和标签", Settings: "设置",

	OnDuty: "正在值班", PausedAll: "已全部暂停", Standby: "待命中", FaultTitle: "值班中断了", Trying: "试写中",
	LookingAfter:    func(n int) string { return fmt.Sprintf("正在接管 %d 个对话", n) },
	LookingAfterAll: "正在接管整个飞书",
	PausedSub:       "新消息不会自动回复，恢复后接着管原来的对话",
	StandbySub:      "还没有接管对话",
	TryingSub:       "只写草稿，不会发出去",
	Checked:         func(ago string) string { return ago + "检查过新消息" },
	FaultBody: map[desk.Fault]string{
		desk.LarkOffline: "读不到飞书，多半是登录过期了。新消息暂时没有人回。",
		desk.Stopped:     "值班服务没有在运行，新消息暂时没有人回。",
	},
	FaultFix: map[desk.Fault]string{desk.LarkOffline: "重新登录飞书", desk.Stopped: "启动值班"},
	PauseAll: "全部暂停", ResumeAll: "恢复值班",

	Loading: "正在读取值班状态",
	Failures: map[desk.Fault]Failure{
		desk.Missing:  {"这台 Mac 还没装式神", "App 只是开关，值班由式神的命令行程序来做。\n照安装说明装好以后，回到这里点「再看一次」。", "再看一次"},
		desk.NotSetUp: {"还没有开通值班", "登录飞书命令行以后，照说明开通一次。\n开通后会自动显示在这里，不用重开 App。", "再看一次"},
		desk.TooOld:   {"式神的版本太旧", "这个 App 需要更新的版本。\n更新时，值班会自动换到新版本，接管的对话不变。", "更新式神"},
		desk.AppOld:   {"App 的版本太旧", "式神已经更新，这个 App 还不认识它。\n请装新版 App。值班照常，不受影响。", "再看一次"},
		desk.Silent:   {"连不上式神", "可能正在更新。App 会自己重试。\n终端里的值班标签不受影响。", "重试"},
		desk.Far:      {"连不上你的 Mac", "看看 Mac 是不是开着、联着网，式神 App 有没有在运行。\n如果在 Mac 上移除过这台手机，请重新配对。", "重试"},
		desk.Unpaired: {"连接你的 Mac", "在 Mac 上打开式神，到「设置 > 手机」点「显示二维码」，再用这里扫一下。人不在 Mac 旁边，就跟会话说「给我手机的登录链接」，再点开它。", "扫码"},
	},
	HowTo:  "看安装说明",
	Failed: "没有改动，请再试一次", Expired: "情况有变化，请重新确认",
	Blocked: "Rex 不让切换。请在 Rex 设置 > General > Client Info 打开 Remote Control", Gone: "打不开，可能已经关了或不在了", Unsure: "判断不了它是不是已经开着，所以没有打开", Copied: "已复制，粘贴到终端里运行",
	ReadOnly: "这个 App 是测试版，只能看，不能改", ReadOnlySub: "这是没有正式签名的测试版，只能看，不能改值班。要操作，请用终端里的值班标签。",
	DemoOpen: "演示数据，没有内容可以打开", CopyCommand: "复制恢复命令",

	ForYou: "等你决定", NothingWaits: "没有事等你决定", NothingWaitsSub: "会话要发版、删数据这类事，会先来这里问你",
	WantsTo:     named("%s 想做一件事"),
	WantsToSend: func(who, chat string) string { return fmt.Sprintf("%s 想在「%s」发消息", who, chat) },
	Refuse:      "不同意", AgreeDots: "同意…", AskTomorrow: "明早再问我", WaitForYou: "等你回答的会话", InBackground: "后台还有命令在跑",
	AsksAgain: func(t time.Time) string { return since("zh-Hans", t) + " 再问你" },
	Look:      "需要你看一下",

	CoverChat: "去选对话", SearchChats: "搜索人或群", Searching: "正在找其他对话", NoMatch: "没有找到",

	Yours: "你在处理",
	Reasons: map[desk.Reason]string{
		desk.ReasonUnread: "有图片或文件，读不了", desk.ReasonChecks: "草稿没通过检查，没有发",
		desk.ReasonUnsure: "不确定有没有发出去", desk.ReasonOffline: "会话关掉了",
		desk.ReasonGap: "新消息太多，没读全", desk.ReasonRun: "草稿没写出来", desk.ReasonSender: "不确定是谁发的",
		desk.ReasonLimit: "一小时已经回了 10 条", desk.ReasonLong: "消息太长", desk.ReasonFront: "微信窗口一直在最前面，没发出去",
		desk.ReasonOpen: "没有回，对方可能还在等", desk.ReasonLook: "已经应了一声，要你去处理", desk.ReasonTag: "按标签要你先看，请你来回",
	},

	Sessions: map[desk.Session]string{desk.NoSession: "没有开会话", desk.Idle: "空闲", desk.Waiting: "等你回答", desk.Working: "正在忙", desk.Closed: "已关闭"},

	Kind: func(app desk.App, scope desk.Scope) string {
		return map[desk.App]string{desk.Lark: "飞书", desk.WeChat: "微信"}[app] + map[desk.Scope]string{desk.Person: "私聊", desk.Group: "群"}[scope]
	},
	OpenSession: "打开会话", Reopen: "重新打开会话",
	OpenChat: map[desk.App]string{desk.Lark: "打开飞书", desk.WeChat: "打开微信"},
	Resume:   "恢复", TurnOff: "关闭接管", Leave: "不再跟进…", Cover: "接管",

	Review:      "先给我看",
	TrustPerson: "信任这个人",

	More: "更多",

	PersonTab: "人", GroupTab: "群",

	PeopleTab: "人", RulesTab: "标签规则", SearchPeople: "搜索人或标签",
	Tags: "标签", OwnTag: "新标签，回车添加", Guess: "AI 猜的", Guessed: named("%s？"),
	Right: "对", Wrong: "不对", Remove: "删掉",

	RulesSub:   "决定会话给这些人发消息前，要不要先给你看",
	RulesNote:  "一个人有几个标签时，按最严的那条算。AI 猜的标签也算在内。",
	Rules:      map[desk.Rule]string{desk.RuleOff: "正常发", desk.RuleAsks: "要东西时先给我看", desk.RuleAll: "每条都先给我看"},
	RuleCount:  func(n int) string { return fmt.Sprintf("%d 人", n) },
	PresetTags: []string{"老板", "同事", "下属", "客户", "供应商", "朋友"},

	Scope: "接管范围", AllLark: "接管整个飞书", AllLarkSub: "所有私聊和群的新消息都自动回复",
	AllWeChat: "接管微信私聊", AllWeChatSub: "只回你说过话的人，公众号和陌生人不回，群要单独接管",
	TrialMode: "试写", TrialModeSub: "只写草稿，不发出去",
	FreeHand: "放手做", FreeSub: "能撤回的事，会话直接做，不再问你",
	FreeDone: func(n int) string {
		return "开着，已经做了 " + fmt.Sprint(n) + " 件。撤不回的仍然先问你"
	},
	TrustSection: "信任", TrustAll: "信任所有同事", TrustAllSub: "飞书里本公司的同事，不含外部的人",
	TrustedList: "单独信任", NobodyTrusted: "还没有。没信任的人要你答应什么，都会先问你",
	DelegateSection: "替你决定的人", NoDelegates: "还没有。跟会话说「这个群的事问某某」，它提出来，你在这里确认",
	GraveToo: "高风险的也由 TA 定", GraveSub: "撤不回的事、发生产、删数据、花钱、给权限或密钥。关着时仍然问你",
	EndIt: "撤掉", LookAt: "看一下…", NotThem: "不用",
	ScopeName: func(scope, name string) string {
		switch scope {
		case "group":
			return fmt.Sprintf("群「%s」", name)
		case "project":
			return fmt.Sprintf("项目「%s」", name)
		}
		return "全局"
	},
	SuggestedBy: named("「%s」提的，等你确认"), WaitsFor: named("在等 %s 答复"),
	LearnSection: "熟悉分工", KeepLearning: "从飞书聊天里学习", LearnOff: "没有在学习。记住的会保留", LearnSoon: "马上开始",
	ForgetAll: "全部忘掉", ForgetSub: "删掉记住的分工，并停止学习", Forget: "忘掉…",
	Learned: func(ago string) string { return ago + "学过一次，有新消息会接着学" },
	Reading: func(done, total int) string { return fmt.Sprintf("正在读聊天 %d/%d", done, total) },
	Look2:   "通用", Appearance: "外观", Appearances: [3]string{"跟随系统", "浅色", "深色"},
	Language: "语言",
	About:    "关于", AppVersion: "App 版本", CheckUpdates: "检查更新…", Version: "值班服务版本", Running: "运行时间", Health: "过去 24 小时正常", Demo: "演示数据，不会连接飞书或微信",
	Since: func(t time.Time) string { return since("zh-Hans", t) + " 启动" },

	PhoneSection:    "手机",
	ConnectPhone:    "连接手机",
	ConnectPhoneSub: "在手机上开关值班、处理请示。Mac 要开着，这个 App 也要在运行。",
	ShowCode:        "显示二维码",
	ScanTitle:       "用手机上的式神扫码",
	ScanSub:         "30 分钟内有效，只能连一台手机。扫完以后，两边会显示同一组数字。",
	CopyLink:        "复制链接",
	LinkCopied:      "已复制。只发给你自己的手机",
	AsksToPair:      named("「%s」想连接这台 Mac"),
	SameCode:        "手机上是同一组数字，才点「允许」。允许以后，它可以开关值班、同意请示。",
	Allow:           "允许",
	TurnAway:        "拒绝",
	Online:          "已连接",
	PhoneTrouble:    "没能打开手机连接。请检查网络，再试一次",
	PairedAgo:       named("%s配对"),
	ScanCode:        "扫码",
	PasteLink:       "粘贴链接",
	NotALink:        "这不是式神的配对链接",
	NoCamera:        "用不了相机。可以在 Mac 上点「复制链接」，再到这里粘贴",
	Connecting:      "正在连接…",
	CompareTitle:    "核对数字",
	CompareSub:      "和你飞书里收到的、或者 Mac 上显示的是同一组数字，就在那里同意。去飞书时这里会等着。",
	TurnedAway:      "没有同意连接这台手机",
	NoAnswer:        "连不上 Mac。二维码或链接可能过期了，请重新取一个",
	MacSection:      "已配对的 Mac",
	Unpair:          "断开配对",
	UnpairSub:       "断开后，这台手机不能再开关值班",
	PairAgain:       "重新配对",
	AlreadyPaired:   named("已经连着「%s」了。要换一台，先在设置里断开配对"),

	Cancel: "取消", Undo: "撤销",
	Ask: map[desk.Verb]Question{
		desk.Close: {Title: named("关闭「%s」？"), Body: body("对话记录会留着，随时能从这里开回来。"), Yes: "关闭"},
		desk.Open:  {Title: named("用默认参数打开「%s」？"), Body: body("它原来启动时带的参数这里不认识，没法照原样打开。对话会接着原来的。"), Yes: "打开"},
		desk.Agree: {Title: fixed("同意让它这样做？"), Body: body("只对这一次有效。做法变了，它会重新来问。"), Yes: "同意"},
		desk.CoverAll: {Title: fixed("接管全部？"), Body: func(a desk.App) string {
			if a == desk.WeChat {
				return "会用你的微信账号自动回复私聊。只回你说过话的人，群要单独接管。"
			}
			return "从现在起，飞书里所有私聊和群的新消息都会用你的账号自动回复。"
		}, Yes: "接管"},
		desk.GoLive:   {Title: fixed("开始正式代答？"), Body: body("从现在起，新消息会用你的账号自动回复。"), Yes: "正式代答"},
		desk.Unwatch:  {Title: named("不再为「%s」等这封邮件？"), Body: body("来了回信也不会叫醒它。要接着等，得让会话重新盯。邮件本身不动。"), Yes: "不等了"},
		desk.Leave:    {Title: named("不再跟进「%s」？"), Body: body("你仍在群里，会话也不会关。"), Yes: "不再跟进", Danger: true},
		desk.Trust:    {Title: named("信任「%s」？"), Body: body("对方托的事，AI 可以直接替你答应、直接做。" + stillAsks), Yes: "信任"},
		desk.Free:     {Title: fixed("打开「放手做」？"), Body: body("所有会话，能撤回的事都直接做，不再问你，包括发生产、改测试环境、临时放开权限。每件先记下怎么撤回，9 点和 21 点汇总给你。删数据、花钱、作废正在用的密钥，还有别的撤不回的事，会话不做，也不发消息问你，写进同一份汇总，你说一声才做。能不能撤回由会话自己判断。现在等你决定的请示会退回给会话，按这个规则重来。"), Yes: "打开"},
		desk.Appoint:  {Title: fixed("由 TA 替你决定？"), Body: body("看清下面写的是哪些人、管哪些事。"), Yes: "同意"},
		desk.Grave:    {Title: fixed("高风险的也由 TA 定？"), Body: body("平时这些事都要问你本人。"), Yes: "交给 TA", Danger: true},
		desk.TrustAll: {Title: fixed("信任所有同事？"), Body: body("飞书里本公司的同事托的事，AI 可以直接替你答应、直接做，外部的人除外。" + stillAsks), Yes: "信任所有同事"},
		desk.Learn:    {Title: fixed("从飞书聊天里学习？"), Body: body("会读你最近 30 天说过话的聊天，最多 40 个。内容交给写草稿的模型处理，结果只存在这台 Mac。"), Yes: "开始学习"},
		desk.Forget:   {Title: fixed("忘掉所有分工？"), Body: body("记住的内容会删掉，学习也会停。这一步不能撤销。"), Yes: "全部忘掉", Danger: true},
		desk.Cover:    {Title: named("接管「%s」？"), Body: body("新消息会用你的账号自动回复。你在聊天里一开口，就由你接手。"), Yes: "接管"},
	},
	Done: map[desk.Verb]func(string) string{
		desk.Open: named("已打开「%s」"), desk.Close: named("已关闭「%s」，随时能开回来"),
		desk.Agree: fixed("已同意，会话会接着做"), desk.Refuse: fixed("已告诉会话不要做"), desk.Later: fixed("明早 9 点再问你"),
		desk.Cover: named("已接管「%s」"), desk.Hold: named("已暂停「%s」"), desk.TurnOff: named("已关闭「%s」"), desk.Leave: named("不再跟进「%s」"),
		desk.Appoint: fixed("设好了"), desk.Unappoint: fixed("撤掉了"),
		desk.Unwatch: fixed("不等这封邮件了"), desk.MailStart: fixed("开始查新邮件了"),
		desk.Reopen: named("「%s」的会话已重新打开"), desk.Forget: fixed("已全部忘掉"),
	},

	OpenApp: "打开式神", Quit: "退出", MenuDuty: "值班", MenuView: "显示", MenuScenes: "演示",
	Search: "搜索或跳转…",

	Tray: func(state string, asks int) string {
		if asks > 0 {
			state += fmt.Sprintf("，%d 件事等你决定", asks)
		}
		return "式神：" + state
	},
	Scenes: map[string]string{"normal": "平常", "paused": "已暂停", "trial": "试写中", "offline": "飞书掉线", "failed": "连不上服务", "loading": "读取中", "empty": "刚装好"},
	ToChat: named("要发到「%s」："),

	Ago: func(d time.Duration) string {
		switch {
		case d < 10*time.Second:
			return "刚刚"
		case d < time.Minute:
			return fmt.Sprintf("%d 秒前", int(d.Seconds()))
		case d < time.Hour:
			return fmt.Sprintf("%d 分钟前", int(d.Minutes()))
		case d < 24*time.Hour:
			return fmt.Sprintf("%d 小时前", int(d.Hours()))
		}
		return fmt.Sprintf("%d 天前", int(d.Hours()/24))
	},
}
