package words

import "fmt"

// Macs is what is said about the user's other Macs.
type Macs struct {
	Section, This                       string
	Connect, ConnectSub, ConnectMenu    string
	Let, LetSub, Show, ScanSub, Copied  string
	Same, Ours, OursSub, Match, Waiting string
	Refused, NoReply, Self, Old         string
	Paired, Unreached                   func(name string) string
	Rename, Save, Part, Switch          string
	NewName                             string
	Off, Joining                        string
	Last, OnThen                        func(ago string) string
	Looking, Back, Else                 func(name string) string
	Twice                               func(app string) string
	TwiceSub, TwiceOld                  string
	Only, Outdated, Unfit               func(name string) string
	Here, Alone                         string
	ChangeTo, ChangeSub, Changed, Kept  func(name string) string
	ChangeYes                           string
	Groups, Stays, NotThere             func(names string) string
	AloneTo, AloneSub                   func(name string) string
	AloneWhat, AloneYes, CoversAll      string
	Covers, CoversBut                   func(names string) string
	Moving, HalfLost                    func(name string) string
	MovingSub, Half, HalfSub            string
	Elsewhere, ElsewhereSub             string
	UnreachedSub, Gone, GoneSub         string
	Versions, VersionsSub               string
	None, NoneSub                       string
	// Everything is what a paired Mac may be let do. AllSub is the text that the
	// yes is about: with a wider one, pair.Everything gets a higher number.
	AllAsk func(name string) string
	// Prove stands in the panel of the system for Touch ID, after "Shikigami is
	// trying to".
	Prove                           func(name string) string
	AllSub, AllLet, AllBack, AllOff string
	AllOn                           func(ago string) string
	More                            string
	// Elsewhere2 is what is left with a Mac that allows everything.
	Elsewhere2, Elsewhere2Sub string
	OnThat                    func(name string) string
	// A session of another Mac: InThat when it is not in Rex, and what keeps the
	// Rex of this Mac from showing its tab. app may be empty.
	InThat                                       func(name, app string) string
	NoRexHere, RexApart, RexApartSub, RexJoinSub func(name string) string
	RexUnsure, RexShut, RexShutSub               string
	RexJoin, RexSettings                         string
	MoreSub, MoreSent                            func(name string) string
}

func inThat(without, with string) func(name, app string) string {
	return func(name, app string) string {
		if app == "" {
			return fmt.Sprintf(without, name)
		}
		return fmt.Sprintf(with, name, app)
	}
}

var macsZh = Macs{
	Section: "设备", This: "这台",
	Connect: "连接另一台 Mac", ConnectSub: "在那台的式神里打开「设置 > 设备和备份」，点「显示二维码和链接」，再点「复制链接」。回到这台点「粘贴链接」。两边数字一样，再在两边各点一次同意。", ConnectMenu: "连接另一台 Mac…",
	Let: "让别的设备连这台", LetSub: "手机扫码，另一台 Mac 用链接。30 分钟内有效，只能连一台。", Show: "显示二维码和链接",
	ScanSub: "手机扫码。另一台 Mac 用链接，在它的「设置 > 设备和备份」里粘贴。30 分钟内有效，只能连一台。", Copied: "已复制。只发给你自己的设备",
	Same: "那台 Mac 上是同一组数字，才点「允许」，而且只允许你自己的 Mac。允许以后，在那台上能看到这台的全部内容，也能做你在这台上能做的一切，包括信任谁。",
	Ours: "两台 Mac 上的数字一样吗？", OursSub: "只连你自己的 Mac，别人发来的链接不要点。数字一样，就在那台点「允许」，在这台点「数字一致」。连上以后能在这台上看那台。要不要让那台也看这台的全部，接着再问你。", Match: "数字一致", Waiting: "等那台点「允许」…",
	Refused: "那台 Mac 拒绝了", NoReply: "没连上。看看那台是不是开着，再重新复制一次链接", Self: "这是这台自己的链接，要到另一台上复制", Old: "两台的式神版本对不上，都更新一下再连",
	Paired: named("已连接「%s」"), Unreached: named("连不上「%s」"),
	Rename: "改名", Save: "保存", Part: "断开", Switch: "切过去", NewName: "名字",
	Off: "连不上", Joining: "正在连接",
	Last: named("上次连上是%s"), OnThen: named("%s还在值班。现在是不是还在回复，不知道"),
	Looking: named("现在看的是「%s」，点的都算在那台上"), Back: named("切回「%s」"), Else: named("「%s」正在值班，这台没有回复消息"),
	Twice:    named("两台都在值班，接的是同一个%s账号"),
	TwiceSub: "对方可能收到两条回复。留一台，另一台会先停下，再由留下的接着回。",
	TwiceOld: "对方可能收到两条回复。先暂停其中一台。两台都更新式神以后，可以在这里选留哪台。",
	Only:     named("只留「%s」"), Outdated: named("「%s」要更新式神才能换值班"), Unfit: named("「%s」现在不能值班：没登录，或者还在试写"),
	Here: "换成这台值班…", Alone: "仍让这台值班…",
	ChangeTo: named("让「%s」值班？"), ChangeSub: named("「%s」先停下，等正在发的发完，再由另一台从没回的消息接着回，最多往回 10 分钟。中间可能有一两分钟两台都不回。"),
	Changed: named("现在是「%s」在值班"), Kept: named("没换成，「%s」继续值班"), ChangeYes: "换过来",
	Groups: named("会话自己跟的群会跟着停：%s。那台重新值班后恢复。"), Stays: named("接手的那台没登录同一个账号，或者还在试写，这些留在原来那台：%s。"), NotThere: named("这些对话在那台上打不开，没有接管：%s"),
	AloneTo: named("仍让「%s」值班？"), AloneSub: named("连不上「%s」，不知道它是不是还在回复，对方可能收到两条。等它连上，会自动让它停下。"),
	AloneWhat: "从现在开始接，之前的消息不补。范围和最后一次看到的一样，不会多接。", CoversAll: "会接管全部对话。", Covers: named("会接管：%s。"), CoversBut: named("会接管全部对话，这些除外：%s。"), AloneYes: "让这台值班",
	Moving: named("正在换到「%s」"), MovingSub: "等正在发的发完就换，这期间两台都不回新消息。", Half: "换值班没做完，两台现在都没有回复",
	HalfSub: "两台都连得上，会自动接着换。", HalfLost: named("连不上「%s」。连上以后会自动接着换。"),
	Elsewhere: "这几页要到那台上看", ElsewhereSub: "会话、人脉、待办、日程、记忆、工具、邮件。信任谁、连接聊天软件也要在那台上改。",
	UnreachedSub: "看看那台是不是开着、联着网，式神 App 有没有在运行。\n连不上的时候，它可能还在回复消息。",
	Gone:         "那台已经断开了这台", GoneSub: "要再连，先在「设置 > 设备和备份」里断开，再重新配对。",
	Versions: "两台的版本对不上", VersionsSub: "把两台的式神都更新到最新版，就能看了。那台的值班不受影响。",
	None: "那台还没有开始值班", NoneSub: "先到那台上把式神设置好，再回来看。",
	Prove:  named("让「%s」在这台 Mac 上看全部、做全部"),
	AllAsk: named("让「%s」看全部、做全部？"), AllSub: "在那台上能看到这台的全部内容，也能做你在这台上能做的一切，包括信任谁。随时可以在「设置 > 设备和备份」里改回来。",
	AllLet: "允许全部…", AllBack: "改回一部分", AllOff: "在这台上只能看总览、对话和日报", AllOn: named("在这台上能看全部、做全部，%s同意的"),
	More: "去问一下", MoreSub: named("想在这里看全部、做全部，要在「%s」上点一下允许。"), MoreSent: named("到「%s」上点「允许」就行，30 分钟内有效"),
	Elsewhere2: "要在那台上做的", Elsewhere2Sub: "连接软件和登录、允许别的设备、系统权限，还有打开 Gmail、抖音网页、文件和不在 Rex 里的会话，要到那台上做。Rex 里的会话在这台的 Rex 里打开，聊天也在这台打开，微信、钉钉和 Telegram 的除外。", OnThat: named("这个要到「%s」上点"),
	InThat:    inThat("这个会话没开在 Rex 里，要到「%s」上看", "这个会话开在「%s」的 %s 里，要到那台上看"),
	NoRexHere: named("会话在「%s」的 Rex 里，这台没装 Rex。装上再点，或者到那台上看"),
	RexApart:  named("这台的 Rex 还没连「%s」"), RexApartSub: named("在这台 Rex 的命令面板里选「Add Remote Host…」，填「%s」的地址。平时用 ssh 连它的，填 ssh://用户名@主机。这个窗口开着，连上就会自动打开会话。"),
	RexJoinSub: named("点一下，Rex 就把「%s」加进它的主机列表，然后打开这个会话。以后不用再连。"), RexJoin: "连上并打开",
	RexUnsure: "几台电脑在 Rex 里用了同一个名字，分不清哪台是这台。在 Rex 设置 > General > Client Info 里改个名字再点",
	RexShut:   "Rex 不让别的程序切换标签", RexShutSub: "在这台 Rex 的设置 > General > Client Info 里打开 Remote Control。这个窗口开着，打开后会自动跳到会话。", RexSettings: "打开 Rex 设置",
}

var macsEn = Macs{
	Section: "Devices", This: "This Mac",
	Connect: "Connect another Mac", ConnectSub: "In Shikigami on that Mac, open Settings > Devices and backup, choose “Show code and link”, then “Copy link”. Come back here and choose “Paste link”. If both show the same number, agree on each of them.", ConnectMenu: "Connect another Mac…",
	Let: "Let a device connect here", LetSub: "A phone scans the code, another Mac takes the link. Works for 30 minutes and for one device.", Show: "Show code and link",
	ScanSub: "Scan it with a phone. On another Mac, paste the link in Settings > Devices and backup. Works for 30 minutes and for one device.", Copied: "Copied. Send it only to your own devices",
	Same: "Allow it only if that Mac is yours and shows the same number. From that Mac you can then see everything on this one and do all that you can do here, including whom to trust.",
	Ours: "Do both Macs show this number?", OursSub: "Connect only Macs of your own, never with a link that somebody sent you. If the numbers agree, choose “Allow” on that Mac and “Same number” here. You can then look at that Mac from this one. Whether it may see everything on this one is asked next.", Match: "Same number", Waiting: "Waiting for “Allow” on that Mac…",
	Refused: "That Mac turned this one away", NoReply: "Not connected. Check that the other Mac is awake and copy a new link there", Self: "This is this Mac's own link. Copy the one on the other Mac", Old: "The two Macs have versions of Shikigami that do not fit together. Update both, then connect",
	Paired: named("Connected to “%s”"), Unreached: named("Cannot reach “%s”"),
	Rename: "Rename", Save: "Save", Part: "Disconnect", Switch: "Switch to it", NewName: "Name",
	Off: "Not reachable", Joining: "Connecting",
	Last: named("Last connected %s"), OnThen: named("Was on call %s. Whether it still answers is not known"),
	Looking: named("You are looking at “%s”. What you click happens there"), Back: named("Back to “%s”"), Else: named("“%s” is on call, this one answers nobody"),
	Twice:    named("Both Macs are on call for the same %s account"),
	TwiceSub: "People may get two answers. Keep one: the other stops first, then this one goes on for both.",
	TwiceOld: "People may get two answers. Pause one of them. Once Shikigami is updated on both, you can choose here which one stays.",
	Only:     named("Keep only “%s”"), Outdated: named("Update Shikigami on “%s” to move on-call"), Unfit: named("“%s” cannot be on call now: not signed in, or only drafting"),
	Here: "Put this Mac on call…", Alone: "Put this Mac on call anyway…",
	ChangeTo: named("Put “%s” on call?"), ChangeSub: named("“%s” stops first and finishes what it is sending. The other one then goes on from the messages that have no answer yet, at most 10 minutes back. For a minute or two neither may answer."),
	Changed: named("“%s” is on call now"), Kept: named("Not changed. “%s” stays on call"), ChangeYes: "Change over",
	Groups: named("Groups that sessions follow pause too: %s. They go on when that Mac is on call again."), Stays: named("These stay where they are, because the other Mac is not signed in to the same account or only drafts: %s."), NotThere: named("These chats cannot be opened there and are not covered: %s"),
	AloneTo: named("Put “%s” on call anyway?"), AloneSub: named("“%s” cannot be reached and may still be answering, so people may get two answers. It is stopped by itself once it can be reached."),
	AloneWhat: "It starts from now, without earlier messages, and covers what was covered when last seen, no more.", CoversAll: "It covers every chat.", Covers: named("It covers: %s."), CoversBut: named("It covers every chat except: %s."), AloneYes: "Put on call",
	Moving: named("Moving on-call to “%s”"), MovingSub: "It moves once everything on its way is sent. Until then neither Mac answers new messages.", Half: "The change was cut off, and neither Mac answers now",
	HalfSub: "Both can be reached, so it goes on by itself.", HalfLost: named("“%s” cannot be reached. The change goes on by itself once it can."),
	Elsewhere: "Only on that Mac", ElsewhereSub: "Sessions, People, To-dos, Dates, Memory, Tools and Mail. Whom to trust and which chat apps are connected is changed there too.",
	UnreachedSub: "Check that it is awake and online, and that Shikigami is running there.\nIt may still be answering while it cannot be reached from here.",
	Gone:         "That Mac disconnected this one", GoneSub: "To connect again, disconnect it in Settings > Devices and backup first, then pair the two anew.",
	Versions: "The versions do not fit together", VersionsSub: "Update Shikigami on both Macs to look at it from here. On-call there goes on as before.",
	None: "Nobody is on call there yet", NoneSub: "Set up Shikigami on that Mac first.",
	Prove:  named("let “%s” see and do everything on this Mac"),
	AllAsk: named("Let “%s” see and do everything?"), AllSub: "From that Mac you can then see everything on this one and do all that you can do here, including whom to trust. You can take this back at any time under Settings > Devices and backup.",
	AllLet: "Allow everything…", AllBack: "Allow less", AllOff: "Here it has only the Overview, Chats and Daily report", AllOn: named("Sees and does everything here, allowed %s"),
	More: "Ask", MoreSub: named("To see and do everything from here, click Allow on “%s”."), MoreSent: named("Now click Allow on “%s”, within 30 minutes"),
	Elsewhere2: "Done on that Mac", Elsewhere2Sub: "Connecting and signing in to apps, letting other devices in, system permissions, and opening Gmail, Douyin pages, files and sessions that are not in Rex. Sessions in Rex open in the Rex of the Mac in front of you. So do chats in their apps, except in WeChat, DingTalk and Telegram.", OnThat: named("Click this on “%s” itself"),
	InThat:    inThat("This session is not in Rex. Look at it on “%s”", "This session is on “%s” in %s. Look at it there"),
	NoRexHere: named("The session is in Rex on “%s”, and this Mac has no Rex. Install it and click again, or look at it there"),
	RexApart:  named("Rex on this Mac is not connected to “%s” yet"), RexApartSub: named("In the command palette of Rex on this Mac, choose “Add Remote Host…” and enter the address of “%s”. If you reach it with ssh, enter ssh://user@host. Keep this window open: the session opens by itself once they are connected."),
	RexJoinSub: named("With one click Rex adds “%s” to its list of hosts and opens this session. You do this only once."), RexJoin: "Connect and open",
	RexUnsure: "Several computers have the same name in Rex, so it is not clear which one is this Mac. Change the name in Rex Settings > General > Client Info and click again",
	RexShut:   "Rex does not let other apps switch its tabs", RexShutSub: "Turn on Remote Control in Rex on this Mac, under Settings > General > Client Info. Keep this window open: the session then shows by itself.", RexSettings: "Open Rex settings",
}

var macsJa = Macs{
	Section: "デバイス", This: "この Mac",
	Connect: "別の Mac をつなぐ", ConnectSub: "つなぎたい Mac の式神で「設定 > デバイスとバックアップ」を開き、「コードとリンクを表示」、「リンクをコピー」の順に押します。この Mac に戻って「リンクを貼り付け」を押してください。両方に同じ数字が出たら、それぞれで同意します。", ConnectMenu: "別の Mac をつなぐ…",
	Let: "ほかのデバイスからつなぐ", LetSub: "スマホはコードを読み取り、別の Mac はリンクを使います。30 分間、1 台だけ使えます。", Show: "コードとリンクを表示",
	ScanSub: "スマホで読み取ってください。別の Mac では「設定 > デバイスとバックアップ」でリンクを貼り付けます。30 分間、1 台だけ使えます。", Copied: "コピーしました。自分のデバイスにだけ送ってください",
	Same: "自分の Mac で、同じ数字が出ているときだけ許可してください。許可すると、その Mac からこの Mac の内容をすべて見られ、信頼する人の設定を含め、ここでできることは何でもできるようになります。",
	Ours: "2 台の数字は同じですか？", OursSub: "つなぐのは自分の Mac だけにし、人から送られたリンクは使わないでください。数字が同じなら、相手の Mac で「許可」、この Mac で「数字は同じ」を押します。つながると、この Mac から相手を見られます。相手からこの Mac のすべてを見られるようにするかは、このあと確認します。", Match: "数字は同じ", Waiting: "相手の Mac での「許可」を待っています…",
	Refused: "相手の Mac に拒否されました", NoReply: "つながりませんでした。相手の Mac が起動しているか確認し、リンクをもう一度コピーしてください", Self: "この Mac 自身のリンクです。もう 1 台の Mac でコピーしてください", Old: "2 台の式神のバージョンが合いません。両方を更新してからつないでください",
	Paired: named("「%s」につながりました"), Unreached: named("「%s」につながりません"),
	Rename: "名前を変更", Save: "保存する", Part: "接続を解除", Switch: "切り替える", NewName: "名前",
	Off: "つながりません", Joining: "接続しています",
	Last: named("最後の接続は%s"), OnThen: named("%sは当番中でした。今も返信しているかは分かりません"),
	Looking: named("「%s」を表示中です。操作はその Mac で行われます"), Back: named("「%s」に戻る"), Else: named("「%s」が当番中です。この Mac は返信していません"),
	Twice:    named("2 台とも同じ %s アカウントで当番中です"),
	TwiceSub: "相手に返信が 2 通届くことがあります。1 台を残すと、もう 1 台が先に止まり、残した Mac が続きを引き受けます。",
	TwiceOld: "相手に返信が 2 通届くことがあります。どちらかを一時停止してください。両方の式神を更新すると、残す Mac をここで選べます。",
	Only:     named("「%s」だけ残す"), Outdated: named("当番を移すには「%s」の式神を更新してください"), Unfit: named("「%s」は今は当番にできません。ログインしていないか、下書きだけの状態です"),
	Here: "この Mac を当番にする…", Alone: "それでもこの Mac を当番にする…",
	ChangeTo: named("「%s」を当番にしますか？"), ChangeSub: named("「%s」が先に止まり、送信中の返信を送り終えます。そのあと、もう 1 台が未返信のメッセージから続けます。さかのぼるのは最大 10 分です。1、2 分ほど、どちらも返信しないことがあります。"),
	Changed: named("「%s」が当番になりました"), Kept: named("切り替えられませんでした。「%s」が当番を続けます"), ChangeYes: "切り替える",
	Groups: named("セッションが見ているグループも止まります: %s。その Mac が当番に戻ると再開します。"), Stays: named("もう 1 台が同じアカウントにログインしていないか、下書きだけの状態のため、次のアプリは元の Mac に残ります: %s。"), NotThere: named("次のチャットはその Mac で開けないため、対応していません: %s"),
	AloneTo: named("それでも「%s」を当番にしますか？"), AloneSub: named("「%s」につながらず、返信を続けているかどうか分かりません。相手に 2 通届くことがあります。つながったら自動で止めます。"),
	AloneWhat: "今からのメッセージだけに対応します。対象は最後に確認できたときと同じで、広がることはありません。", CoversAll: "すべてのチャットに対応します。", Covers: named("対応するチャット: %s。"), CoversBut: named("すべてのチャットに対応します。ただし次を除きます: %s。"), AloneYes: "当番にする",
	Moving: named("「%s」に当番を移しています"), MovingSub: "送信中の返信を送り終えたら切り替わります。それまで、どちらの Mac も新しいメッセージに返信しません。", Half: "当番の切り替えが途中で止まり、今はどちらも返信していません",
	HalfSub: "2 台ともつながっているので、自動で続けます。", HalfLost: named("「%s」につながりません。つながると自動で続けます。"),
	Elsewhere: "その Mac でだけ見られるもの", ElsewhereSub: "セッション、人脈、ToDo、予定、記憶、ツール、メール。信頼する人やチャットアプリの接続も、その Mac で変更します。",
	UnreachedSub: "電源が入っていてネットにつながっているか、式神のアプリが動いているか確認してください。\nつながらない間も、返信を続けている可能性があります。",
	Gone:         "相手の Mac が接続を解除しました", GoneSub: "もう一度つなぐには、「設定 > デバイスとバックアップ」で接続を解除してから、ペアリングし直してください。",
	Versions: "バージョンが合いません", VersionsSub: "両方の Mac の式神を更新すると表示できます。その Mac の当番はそのまま続きます。",
	None: "その Mac ではまだ当番が始まっていません", NoneSub: "先にその Mac で式神を設定してください。",
	Prove:  named("「%s」にこの Mac のすべてを許可"),
	AllAsk: named("「%s」にすべて許可しますか？"), AllSub: "その Mac からこの Mac の内容をすべて見られ、信頼する人の設定を含め、ここでできることは何でもできるようになります。いつでも「設定 > デバイスとバックアップ」で元に戻せます。",
	AllLet: "すべて許可…", AllBack: "一部に戻す", AllOff: "この Mac では概要、チャット、日報だけ見られます", AllOn: named("この Mac のすべてを見て操作できます。%sに許可"),
	More: "許可を求める", MoreSub: named("ここからすべてを見て操作するには、「%s」で許可してください。"), MoreSent: named("30 分以内に「%s」で「許可」を押してください"),
	Elsewhere2: "その Mac で行うこと", Elsewhere2Sub: "アプリの接続とログイン、ほかのデバイスの許可、システムの権限、Gmail、Douyin のページ、ファイル、Rex 以外のセッションを開くことは、その Mac で行います。Rex のセッションは目の前の Mac の Rex で開きます。チャットも目の前の Mac で開きます（WeChat、DingTalk、Telegram を除く）。", OnThat: named("これは「%s」で操作してください"),
	InThat:    inThat("このセッションは Rex で開いていません。「%s」で見てください", "このセッションは「%s」の %s で開いています。その Mac で見てください"),
	NoRexHere: named("セッションは「%s」の Rex にありますが、この Mac には Rex がありません。インストールしてからもう一度押すか、その Mac で見てください"),
	RexApart:  named("この Mac の Rex はまだ「%s」につながっていません"), RexApartSub: named("この Mac の Rex のコマンドパレットで「Add Remote Host…」を選び、「%s」のアドレスを入力してください。ssh で接続している場合は ssh://ユーザー名@ホスト です。このウィンドウを開いたままにすると、つながり次第セッションが開きます。"),
	RexJoinSub: named("押すと、Rex がホストの一覧に「%s」を追加して、このセッションを開きます。次からは不要です。"), RexJoin: "つないで開く",
	RexUnsure: "Rex で同じ名前のコンピューターが複数あり、どれがこの Mac か判断できません。Rex の設定 > General > Client Info で名前を変えてから、もう一度押してください",
	RexShut:   "Rex がほかのアプリからのタブ切り替えを許可していません", RexShutSub: "この Mac の Rex の設定 > General > Client Info で Remote Control をオンにしてください。このウィンドウを開いたままにすると、自動でセッションが表示されます。", RexSettings: "Rex の設定を開く",
}

var macsEs = Macs{
	Section: "Dispositivos", This: "Este Mac",
	Connect: "Conectar otro Mac", ConnectSub: "En Shikigami del otro Mac, abre Ajustes > Dispositivos y copias, pulsa «Mostrar código y enlace» y luego «Copiar enlace». Vuelve aquí y pulsa «Pegar enlace». Si los dos muestran el mismo número, acepta en cada uno.", ConnectMenu: "Conectar otro Mac…",
	Let: "Permitir que otro dispositivo se conecte", LetSub: "El teléfono escanea el código y el otro Mac usa el enlace. Vale 30 minutos y para un solo dispositivo.", Show: "Mostrar código y enlace",
	ScanSub: "Escanéalo con el teléfono. En otro Mac, pega el enlace en Ajustes > Dispositivos y copias. Vale 30 minutos y para un solo dispositivo.", Copied: "Copiado. Envíalo solo a tus propios dispositivos",
	Same: "Permítelo solo si ese Mac es tuyo y muestra el mismo número. Desde ese Mac podrás ver todo lo de este y hacer todo lo que puedes hacer aquí, también decidir en quién confiar.",
	Ours: "¿Muestran los dos Mac este número?", OursSub: "Conecta solo tus propios Mac, nunca con un enlace que te haya enviado otra persona. Si el número es el mismo, pulsa «Permitir» en el otro Mac y «Mismo número» aquí. Desde este podrás ver el otro. Si el otro puede verlo todo en este se pregunta después.", Match: "Mismo número", Waiting: "Esperando «Permitir» en el otro Mac…",
	Refused: "El otro Mac rechazó la conexión", NoReply: "No se conectó. Comprueba que el otro Mac está encendido y copia allí un enlace nuevo", Self: "Es el enlace de este mismo Mac. Copia el del otro", Old: "Las versiones de Shikigami de los dos Mac no encajan. Actualiza ambos y vuelve a conectar",
	Paired: named("Conectado a «%s»"), Unreached: named("No hay conexión con «%s»"),
	Rename: "Cambiar nombre", Save: "Guardar", Part: "Desconectar", Switch: "Cambiar a este", NewName: "Nombre",
	Off: "Sin conexión", Joining: "Conectando",
	Last: named("Última conexión: %s"), OnThen: named("Estaba de guardia %s. No se sabe si sigue respondiendo"),
	Looking: named("Estás viendo «%s». Lo que pulses ocurre allí"), Back: named("Volver a «%s»"), Else: named("«%s» está de guardia; este no responde a nadie"),
	Twice:    named("Los dos Mac están de guardia con la misma cuenta de %s"),
	TwiceSub: "Pueden llegar dos respuestas. Deja uno: el otro se detiene primero y el que queda sigue por los dos.",
	TwiceOld: "Pueden llegar dos respuestas. Pausa uno de los dos. Cuando Shikigami esté actualizado en ambos, podrás elegir aquí cuál se queda.",
	Only:     named("Dejar solo «%s»"), Outdated: named("Actualiza Shikigami en «%s» para pasar la guardia"), Unfit: named("«%s» no puede estar de guardia ahora: no ha iniciado sesión o solo hace borradores"),
	Here: "Pasar la guardia a este Mac…", Alone: "Poner este Mac de guardia igualmente…",
	ChangeTo: named("¿Poner «%s» de guardia?"), ChangeSub: named("«%s» se detiene primero y termina lo que está enviando. Luego el otro sigue desde los mensajes sin respuesta, como mucho de los últimos 10 minutos. Durante uno o dos minutos puede que no responda ninguno."),
	Changed: named("«%s» está ahora de guardia"), Kept: named("Sin cambios. «%s» sigue de guardia"), ChangeYes: "Pasar la guardia",
	Groups: named("También se pausan los grupos que siguen las sesiones: %s. Continúan cuando ese Mac vuelva a estar de guardia."), Stays: named("Estas apps se quedan donde están, porque el otro Mac no tiene abierta la misma cuenta o solo hace borradores: %s."), NotThere: named("Estos chats no se pueden abrir allí y no se cubren: %s"),
	AloneTo: named("¿Poner «%s» de guardia igualmente?"), AloneSub: named("No hay conexión con «%s» y puede que siga respondiendo, así que podrían llegar dos respuestas. Se detendrá solo cuando vuelva a haber conexión."),
	AloneWhat: "Empieza desde ahora, sin los mensajes anteriores, y cubre lo mismo que la última vez que se vio, nada más.", CoversAll: "Cubre todos los chats.", Covers: named("Cubre: %s."), CoversBut: named("Cubre todos los chats excepto: %s."), AloneYes: "Poner de guardia",
	Moving: named("Pasando la guardia a «%s»"), MovingSub: "Cambia cuando termine lo que se está enviando. Hasta entonces ninguno responde a mensajes nuevos.", Half: "El cambio quedó a medias y ahora no responde ningún Mac",
	HalfSub: "Hay conexión con los dos, así que sigue solo.", HalfLost: named("No hay conexión con «%s». El cambio seguirá solo cuando la haya."),
	Elsewhere: "Solo en ese Mac", ElsewhereSub: "Sesiones, Personas, Tareas, Fechas, Memoria, Herramientas y Correo. En quién confiar y qué apps de chat están conectadas también se cambia allí.",
	UnreachedSub: "Comprueba que está encendido y en línea, y que Shikigami está abierto allí.\nPuede que siga respondiendo aunque no haya conexión desde aquí.",
	Gone:         "Ese Mac desconectó este", GoneSub: "Para volver a conectar, desconéctalo primero en Ajustes > Dispositivos y copias y vincula los dos de nuevo.",
	Versions: "Las versiones no encajan", VersionsSub: "Actualiza Shikigami en los dos Mac para verlo desde aquí. La guardia de allí sigue como antes.",
	None: "Allí todavía no hay guardia", NoneSub: "Configura primero Shikigami en ese Mac.",
	Prove:  named("permitir que «%s» lo vea y haga todo en este Mac"),
	AllAsk: named("¿Permitir que «%s» lo vea y haga todo?"), AllSub: "Desde ese Mac podrás ver todo lo de este y hacer todo lo que puedes hacer aquí, también decidir en quién confiar. Puedes retirarlo cuando quieras en Ajustes > Dispositivos y copias.",
	AllLet: "Permitir todo…", AllBack: "Permitir menos", AllOff: "Aquí solo tiene el resumen, los chats y el informe diario", AllOn: named("Aquí lo ve y hace todo, permitido %s"),
	More: "Pedir permiso", MoreSub: named("Para verlo y hacerlo todo desde aquí, pulsa Permitir en «%s»."), MoreSent: named("Pulsa Permitir en «%s» antes de 30 minutos"),
	Elsewhere2: "Se hace en ese Mac", Elsewhere2Sub: "Conectar apps e iniciar sesión, dejar entrar otros dispositivos, los permisos del sistema, y abrir Gmail, páginas de Douyin, archivos y sesiones que no están en Rex. Las sesiones de Rex se abren en el Rex del Mac que tienes delante. Los chats también se abren en ese Mac, salvo los de WeChat, DingTalk y Telegram.", OnThat: named("Esto se pulsa en «%s»"),
	InThat:    inThat("Esta sesión no está en Rex. Mírala en «%s»", "Esta sesión está en «%s», en %s. Mírala allí"),
	NoRexHere: named("La sesión está en el Rex de «%s» y este Mac no tiene Rex. Instálalo y pulsa otra vez, o mírala allí"),
	RexApart:  named("El Rex de este Mac aún no está conectado a «%s»"), RexApartSub: named("En la paleta de comandos del Rex de este Mac, elige «Add Remote Host…» y escribe la dirección de «%s». Si llegas a él por ssh, escribe ssh://usuario@equipo. Deja esta ventana abierta: la sesión se abre sola en cuanto se conecten."),
	RexJoinSub: named("Con un clic, Rex añade «%s» a su lista de equipos y abre esta sesión. Solo hace falta una vez."), RexJoin: "Conectar y abrir",
	RexUnsure: "Varios equipos tienen el mismo nombre en Rex y no se sabe cuál es este Mac. Cambia el nombre en Rex, Settings > General > Client Info, y pulsa otra vez",
	RexShut:   "Rex no deja que otras apps cambien de pestaña", RexShutSub: "Activa Remote Control en el Rex de este Mac, en Settings > General > Client Info. Deja esta ventana abierta: la sesión aparece sola después.", RexSettings: "Abrir los ajustes de Rex",
}
