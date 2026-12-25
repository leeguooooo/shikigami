package words

import (
	"fmt"
	"time"

	"github.com/leeguooooo/shikigami/app/desk"
)

const stillAsksJa = "本番リリース、データ削除、お金、権限や秘密情報は引き続き確認します。"

var ja = Text{
	Locale: "ja", AppName: "式神",
	AllTab: "すべて", Covered: "追加済み", NotCovered: "ほかのチャット", SomeChats: "個別に対応", Trusted: "信頼済み", TrustIt: "頼まれごとを信頼する",
	Sessions2: "セッション", SearchSessions: "タイトル、フォルダ、会話の内容を検索", NoSessions: "セッションがありません", NoSessionsSub: "この Mac で使った Claude Code と Codex のセッションがここに並びます",
	SessionsSub: "閉じたセッションは、いつでもここから同じ会話の続きとして開けます。記録は消えません。", ReadingSessions: "この Mac のセッションを読み込んでいます。読めたものから表示します", DirGone: "フォルダが削除済みで開けません",
	GoTo: "移動", CloseSession: "閉じる", Pin: "ピン留め", Unpin: "ピン留めを外す", Pinned: "ピン留め",
	ShowAll: "すべて表示", ShowFewer: "表示を減らす", ShownAll: "スクリプトが動かしたものや、ほぼ空のものも含めて、すべて表示しています",
	Older:         func(n int) string { return fmt.Sprintf("ほか %d 件", n) },
	OlderProjects: func(n int) string { return fmt.Sprintf("1 週間使っていないプロジェクト %d 件", n) },
	HiddenSessions: func(n int) string {
		return fmt.Sprintf("ほかに %d 件あります。スクリプトが動かしたものか、ほぼ空のものです。検索では見つかります", n)
	},
	MoreSessions: func(n int) string {
		return fmt.Sprintf("さらに古いものが %d 件あります。検索で探してください", n)
	},
	In: named("%s で使用中"),
	Moved: func(dir string) string {
		if dir == "" {
			return "元のフォルダが分からないため、開けません"
		}
		return "元のフォルダが削除されているため、開けません: " + dir
	},
	Elsewhere: func(app, tty string) string {
		if app == "" {
			app = "別のアプリ"
		}
		if tty != "" {
			tty = "（" + tty + "）"
		}
		return "すでに " + app + tty + " で開いています。二重には開きませんでした"
	},
	CloseWhy: func(why, chat string) string {
		if chat != "" {
			chat = "「" + chat + "」を担当しています。閉じると、担当するセッションがなくなります。"
		}
		switch why {
		case "working":
			return "作業中です。閉じると中断します。" + chat
		case "unknown":
			return "作業中かどうか分かりません。" + chat
		}
		return chat
	},
	Open: "開く", OpenAgain: "開き直す", Follows: named("「%s」を担当"),
	Mail: "メール", MailWaits: "返信待ち", MailSub: "返信が届くと、そのセッションが再開します。メールの本文はここには表示しません。",
	NoMail: "待っているメールはありません", NoMailSub: "セッションに「メールで聞いて、返信が来たら続けて」\nなどと頼むと、ここに並びます",
	NoSubject: "メール", MailStopped: "新着メールを確認していません。返信が届いてもセッションは再開しません。", MailStart: "確認を始める",
	MailUnread: "メールボックスを読めません。パスワードの期限切れかもしれません。セッションに mail-use のログイン確認を頼んでください。", MailNone: "返信はまだありません", MailNotYet: "まだ届いていません", MailStop: "待つのをやめる…",
	NewMail: func(from, subject string) string {
		switch {
		case subject == "":
			return from + " からの新着メール"
		case from == "":
			return "件名に「" + subject + "」を含む新着メール"
		}
		return from + " からの、件名に「" + subject + "」を含む新着メール"
	},
	MailWith: named("%s とのメール"), MailWakes: named("「%s」を再開"), MailOnce: named("%s、1 通届くまで"),
	MailCame: func(n int, ago string) string { return fmt.Sprintf("%d 通届きました、最新は%s", n, ago) },
	MailLeft: func(d time.Duration) string {
		switch h := int(d.Hours()); {
		case h >= 48:
			return fmt.Sprintf("あと %d 日", h/24)
		case h >= 1:
			return fmt.Sprintf("あと %d 時間", h)
		}
		return "あと 1 時間以内"
	},
	Home: "ホーム", Chats: "チャット", People: "人とタグ", Settings: "設定",

	OnDuty: "当番中", PausedAll: "すべて一時停止中", Standby: "待機中", FaultTitle: "当番が止まっています", Trying: "試し書き中",
	LookingAfter:    func(n int) string { return fmt.Sprintf("%d 件のチャットに対応中", n) },
	LookingAfterAll: "Lark 全体に対応中",
	PausedSub:       "新着に自動返信しません。再開すると、元のチャットへの対応に戻ります",
	StandbySub:      "対応中のチャットはまだありません",
	TryingSub:       "下書きだけで送信しません",
	Checked:         named("%sに新着を確認"),
	FaultBody: map[desk.Fault]string{
		desk.LarkOffline: "Lark を読めません。ログインの期限切れと思われます。今は新着に返信できません。",
		desk.Stopped:     "当番のサービスが動いていません。今は新着に返信できません。",
	},
	FaultFix: map[desk.Fault]string{desk.LarkOffline: "Lark にログインし直す", desk.Stopped: "当番を始める"},
	PauseAll: "すべて一時停止", ResumeAll: "再開",

	Loading: "当番の状況を読み込んでいます",
	Failures: map[desk.Fault]Failure{
		desk.Missing:  {"この Mac には式神が入っていません", "このアプリはスイッチだけです。実際の仕事はコマンドの shikigami がします。\n説明のとおりにインストールしてから、もう一度確認してください。", "もう一度確認"},
		desk.NotSetUp: {"当番の準備がまだです", "Lark のコマンドラインにログインし、説明のとおりに一度だけ設定してください。\n終わると自動でここに表示されます。アプリを開き直す必要はありません。", "もう一度確認"},
		desk.TooOld:   {"式神のバージョンが古すぎます", "このアプリには新しいバージョンが必要です。\n当番は自動で新しいバージョンに移り、対応中のチャットは変わりません。", "式神をアップデート"},
		desk.AppOld:   {"アプリのバージョンが古すぎます", "式神が新しくなり、このアプリでは扱えません。\n新しいアプリを入れてください。当番はそのまま続きます。", "もう一度確認"},
		desk.Silent:   {"式神につながりません", "アップデート中かもしれません。アプリが自動でつなぎ直します。\nターミナルの当番タブには影響しません。", "再試行"},
		desk.Far:      {"Mac につながりません", "Mac が起動していてネットにつながっているか、式神のアプリが動いているか確認してください。\nMac でこのスマホを削除した場合は、もう一度ペアリングしてください。", "再試行"},
		desk.Unpaired: {"Mac につなぐ", "Mac で式神を開き、「設定 > スマホ」の「コードを表示」を押してから、ここで読み取ってください。Mac のそばにいないときは、セッションに「スマホのログインリンクを送って」と伝えて、届いたリンクを開いてください。", "読み取る"},
	},
	HowTo:  "インストール方法",
	Failed: "変更されていません。もう一度お試しください", Expired: "状況が変わりました。もう一度確認してください",
	Blocked: "Rex が切り替えを拒否しました。Rex の設定 > General > Client Info で Remote Control をオンにしてください", Gone: "開けません。終了したか、なくなった可能性があります", Unsure: "すでに開いているか分からないため、開きませんでした", Copied: "コピーしました。ターミナルに貼り付けて実行してください",
	ReadOnly: "このアプリはテスト版のため、見るだけで変更できません", ReadOnlySub: "正式な署名のないテスト版です。当番の状況を見るだけで、変更はできません。操作はターミナルの当番タブでしてください。",
	DemoOpen: "デモ用のデータなので、開くものがありません", CopyCommand: "再開用のコマンドをコピー",

	ForYou: "判断待ち", NothingWaits: "判断待ちはありません", NothingWaitsSub: "リリースやデータ削除などの前に、セッションがここで確認します",
	WantsTo: named("%sから確認"),
	WantsToSend: func(who, chat string) string {
		return fmt.Sprintf("%sが「%s」に送信しようとしています", who, chat)
	},
	Refuse: "却下", AgreeDots: "承認…", AskTomorrow: "明日の朝に確認", WaitForYou: "返答待ちのセッション", InBackground: "コマンドが実行中",
	AsksAgain: func(t time.Time) string { return since("ja", t) + " にもう一度確認" },
	Look:      "要確認",

	CoverChat: "チャットを選ぶ", SearchChats: "人やグループを検索", Searching: "ほかのチャットを探しています", NoMatch: "見つかりません",

	Yours: "本人が対応",
	Reasons: map[desk.Reason]string{
		desk.ReasonUnread: "画像かファイルです。ご確認ください", desk.ReasonChecks: "下書きが確認を通らず、未送信",
		desk.ReasonUnsure: "返信が届いたか不明", desk.ReasonOffline: "セッションが閉じています",
		desk.ReasonGap: "新着が多く、すべて読めていません", desk.ReasonRun: "下書きを作成できませんでした", desk.ReasonSender: "送信者を確認できません",
		desk.ReasonLimit: "1 時間に 10 件返信済み", desk.ReasonLong: "メッセージが長すぎます", desk.ReasonFront: "WeChat が前面にあり、送信できませんでした",
		desk.ReasonOpen: "返信していません。相手が待っているかもしれません", desk.ReasonLook: "「確認します」と返しました。ご確認ください", desk.ReasonTag: "タグにより送信していません。ご自身で返信してください",
	},

	Sessions: map[desk.Session]string{desk.NoSession: "セッションなし", desk.Idle: "待機中", desk.Waiting: "返答待ち", desk.Working: "作業中", desk.Closed: "終了"},

	Kind: func(app desk.App, scope desk.Scope) string {
		return map[desk.App]string{desk.Lark: "Lark", desk.WeChat: "WeChat"}[app] + map[desk.Scope]string{desk.Person: " 個人チャット", desk.Group: " グループ"}[scope]
	},
	OpenSession: "セッションを開く", Reopen: "セッションを開き直す",
	OpenChat: map[desk.App]string{desk.Lark: "Lark を開く", desk.WeChat: "WeChat を開く"},
	Resume:   "再開", TurnOff: "対応を終了", Leave: "担当を終了…", Cover: "対応",

	Review:      "先に見せて",
	TrustPerson: "この人を信頼する",

	More: "その他",

	PersonTab: "個人", GroupTab: "グループ",

	PeopleTab: "人", RulesTab: "タグのルール", SearchPeople: "人やタグを検索",
	Tags: "タグ", OwnTag: "新しいタグ（return で追加）", Guess: "AI の推測", Guessed: named("%s？"),
	Right: "正しい", Wrong: "違う", Remove: "削除",

	RulesSub:   "セッションがこの人たちに送る前に、先に見せるかどうかを決めます",
	RulesNote:  "タグが複数あるときは、いちばん厳しいものに従います。AI が推測したタグも含みます。",
	Rules:      map[desk.Rule]string{desk.RuleOff: "通常どおり送る", desk.RuleAsks: "依頼は先に見せて", desk.RuleAll: "全部先に見せて"},
	RuleCount:  func(n int) string { return fmt.Sprintf("%d 人", n) },
	PresetTags: []string{"上司", "同僚", "部下", "顧客", "取引先", "友人"},

	Scope: "対応する範囲", AllLark: "Lark 全体に対応", AllLarkSub: "すべての個人チャットとグループの新着に自動で返信します",
	AllWeChat: "WeChat の個人チャットに対応", AllWeChatSub: "発言したことのある相手だけに返信します。公式アカウントと知らない人には返信せず、グループは個別に選びます",
	TrialMode: "試し書き", TrialModeSub: "下書きだけで送信しません",
	FreeHand: "おまかせ", FreeSub: "元に戻せる作業は、確認なしで進めます",
	FreeDone: func(n int) string {
		return "オン、" + fmt.Sprint(n) + " 件実行。元に戻せないことは引き続き確認します"
	},
	TrustSection: "信頼", TrustAll: "同僚全員を信頼", TrustAllSub: "Lark の自社の同僚全員。社外の人は含みません",
	TrustedList: "信頼する人とグループ", NobodyTrusted: "まだいません。ほかの人への約束は先に確認します",
	DelegateSection: "代わりに決める人", NoDelegates: "まだいません。セッションに「このグループのことは○○さんに聞いて」と伝えると提案が出るので、ここで確認してください",
	GraveToo: "高リスクのことも任せる", GraveSub: "元に戻せないこと、本番、データ削除、支払い、権限や秘密情報。オフの間はあなたに確認します",
	EndIt: "解除", LookAt: "確認…", NotThem: "不要",
	ScopeName: func(scope, name string) string {
		switch scope {
		case "group":
			return fmt.Sprintf("グループ「%s」", name)
		case "project":
			return fmt.Sprintf("プロジェクト「%s」", name)
		}
		return "すべて"
	},
	SuggestedBy: named("「%s」からの提案、確認待ち"), WaitsFor: named("%s の返事待ち"),
	LearnSection: "誰が何を担当", KeepLearning: "Lark のチャットから学ぶ", LearnOff: "学習は停止中。記録は残っています", LearnSoon: "まもなく始まります",
	ForgetAll: "すべて忘れる", ForgetSub: "担当の記録を消し、学習を停止します", Forget: "忘れる…",
	Learned: named("%sに学習。新着があれば続けて学びます"),
	Reading: func(done, total int) string {
		return fmt.Sprintf("チャットを読んでいます %d/%d", done, total)
	},
	Look2: "一般", Appearance: "外観", Appearances: [3]string{"システムに合わせる", "ライト", "ダーク"},
	Language: "言語",
	About:    "情報", AppVersion: "アプリのバージョン", CheckUpdates: "アップデートを確認…", Version: "当番サービスのバージョン", Running: "稼働", Health: "直近 24 時間の稼働率", Demo: "デモ用のデータです。Lark にも WeChat にもつながりません",
	Since: func(t time.Time) string { return since("ja", t) + " から" },

	PhoneSection:    "スマホ",
	ConnectPhone:    "スマホをつなぐ",
	ConnectPhoneSub: "スマホから当番を切り替えたり、確認依頼に答えたりできます。Mac の電源が入っていて、このアプリが動いている必要があります。",
	ShowCode:        "コードを表示",
	ScanTitle:       "スマホの式神で読み取ってください",
	ScanSub:         "30 分間、1 台だけ使えます。読み取ると、両方に同じ数字が出ます。",
	CopyLink:        "リンクをコピー",
	LinkCopied:      "コピーしました。自分のスマホにだけ送ってください",
	AsksToPair:      named("「%s」がこの Mac につなごうとしています"),
	SameCode:        "スマホに同じ数字が出ているときだけ許可してください。許可すると、当番の切り替えや依頼への同意ができるようになります。",
	Allow:           "許可",
	TurnAway:        "拒否",
	Online:          "接続中",
	PhoneTrouble:    "スマホ用の接続を開けませんでした。ネットワークを確認して、もう一度お試しください",
	PairedAgo:       named("%sにペアリング"),
	ScanCode:        "読み取る",
	PasteLink:       "リンクを貼り付け",
	NotALink:        "式神のペアリング用リンクではありません",
	NoCamera:        "カメラを使えません。Mac で「リンクをコピー」を押し、ここに貼り付けてください",
	Connecting:      "接続しています…",
	CompareTitle:    "数字を確かめる",
	CompareSub:      "Lark に届いた数字か Mac の数字と同じなら、そちらで許可してください。Lark を開いている間も、この画面は待っています。",
	TurnedAway:      "このスマホの接続は許可されませんでした",
	NoAnswer:        "Mac につながりません。コードかリンクの期限が切れたかもしれません。新しいものを取得してください",
	MacSection:      "ペアリング済みの Mac",
	Unpair:          "ペアリングを解除",
	UnpairSub:       "解除すると、このスマホから当番を切り替えられなくなります",
	PairAgain:       "もう一度ペアリング",
	AlreadyPaired:   named("すでに「%s」につながっています。別の Mac にするには、先に設定でペアリングを解除してください"),

	Cancel: "キャンセル", Undo: "取り消す",
	Ask: map[desk.Verb]Question{
		desk.Close: {Title: named("「%s」を閉じますか？"), Body: body("会話の記録は残り、いつでもここから開き直せます。"), Yes: "閉じる"},
		desk.Open:  {Title: named("「%s」を標準のオプションで開きますか？"), Body: body("起動時のオプションに、ここでは扱えないものがあるため、元のとおりには開けません。会話は続きから始まります。"), Yes: "開く"},
		desk.Agree: {Title: fixed("実行させますか？"), Body: body("今回だけ有効です。やり方が変わるときは、あらためて確認します。"), Yes: "承認"},
		desk.CoverAll: {Title: fixed("すべてに対応しますか？"), Body: func(a desk.App) string {
			if a == desk.WeChat {
				return "WeChat の個人チャットに、本人のアカウントで自動返信します。発言したことのある相手だけです。グループは個別に選びます。"
			}
			return "これから、Lark のすべての個人チャットとグループの新着に、本人のアカウントで自動返信します。"
		}, Yes: "対応する"},
		desk.GoLive:   {Title: fixed("実際に返信しますか？"), Body: body("これから、新着メッセージに本人のアカウントで自動返信します。"), Yes: "本番で返信"},
		desk.Unwatch:  {Title: named("「%s」のためにこのメールを待つのをやめますか？"), Body: body("返信が届いてもセッションは再開しません。もう一度待つには、セッションに頼み直してください。メール自体は変わりません。"), Yes: "やめる"},
		desk.Leave:    {Title: named("「%s」の担当を終了しますか？"), Body: body("グループには残り、セッションも閉じません。"), Yes: "担当を終了", Danger: true},
		desk.Trust:    {Title: named("「%s」を信頼しますか？"), Body: body("頼まれたことを、AI が確認なしで引き受けて実行できます。" + stillAsksJa), Yes: "信頼する"},
		desk.Free:     {Title: fixed("「おまかせ」をオンにしますか？"), Body: body("すべてのセッションが、元に戻せる作業を確認なしで行います。本番リリース、テスト環境の変更、一時的な権限の開放も含みます。戻し方を先に記録し、9 時と 21 時にまとめて知らせます。データ削除、支払い、使用中の鍵の無効化など、元に戻せないことは実行せず、確認のメッセージも送りません。同じまとめに載せ、あなたの返事があったときだけ行います。戻せるかどうかはセッションが判断します。いま判断待ちの依頼は差し戻し、この規則でやり直させます。"), Yes: "オンにする"},
		desk.Appoint:  {Title: fixed("この人に決めてもらいますか？"), Body: body("誰が、何を決めるのかを確認してください。"), Yes: "同意する"},
		desk.Grave:    {Title: fixed("高リスクのことも任せますか？"), Body: body("ふだんは必ずあなたに確認します。"), Yes: "任せる", Danger: true},
		desk.TrustAll: {Title: fixed("同僚全員を信頼しますか？"), Body: body("Lark の自社の同僚から頼まれたことを、AI が確認なしで引き受けて実行できます。社外の人は含みません。" + stillAsksJa), Yes: "同僚全員を信頼"},
		desk.Learn:    {Title: fixed("Lark のチャットから学びますか？"), Body: body("直近 30 日に発言したチャットを、最大 40 件読みます。内容は下書きを書くモデルに渡され、結果はこの Mac だけに保存します。"), Yes: "学習を始める"},
		desk.Forget:   {Title: fixed("担当の記録をすべて忘れますか？"), Body: body("記録をすべて消し、学習を停止します。元に戻せません。"), Yes: "すべて忘れる", Danger: true},
		desk.Cover:    {Title: named("「%s」に対応しますか？"), Body: body("新着メッセージに本人のアカウントで自動返信します。チャットに書き込むと、本人の対応に戻ります。"), Yes: "対応する"},
	},
	Done: map[desk.Verb]func(string) string{
		desk.Open: named("「%s」を開きました"), desk.Close: named("「%s」を閉じました。いつでも開き直せます"),
		desk.Agree: fixed("承認しました。セッションが続けます"), desk.Refuse: fixed("実行しないよう伝えました"), desk.Later: fixed("明日の朝 9 時にもう一度確認します"),
		desk.Cover: named("「%s」の対応を始めました"), desk.Hold: named("「%s」を一時停止しました"), desk.TurnOff: named("「%s」の対応を終了しました"), desk.Leave: named("「%s」の担当を終了しました"),
		desk.Appoint: fixed("設定しました"), desk.Unappoint: fixed("解除しました"),
		desk.Unwatch: fixed("このメールを待つのをやめました"), desk.MailStart: fixed("新着メールの確認を始めました"),
		desk.Reopen: named("「%s」のセッションを開き直しました"), desk.Forget: fixed("すべて忘れました"),
	},

	OpenApp: "式神を開く", Quit: "終了", MenuDuty: "当番", MenuView: "表示", MenuScenes: "デモ",
	Search: "検索または移動…",
	Tray: func(state string, asks int) string {
		if asks > 0 {
			state += fmt.Sprintf("、判断待ち %d 件", asks)
		}
		return "式神: " + state
	},
	Scenes: map[string]string{"normal": "通常", "paused": "一時停止中", "trial": "試し書き中", "offline": "Lark のログイン切れ", "failed": "サービスにつながらない", "loading": "読み込み中", "empty": "インストール直後"},
	ToChat: named("「%s」に送る内容:"),

	Ago: func(d time.Duration) string {
		switch {
		case d < 10*time.Second:
			return "たった今"
		case d < time.Minute:
			return fmt.Sprintf("%d 秒前", int(d.Seconds()))
		case d < time.Hour:
			return fmt.Sprintf("%d 分前", int(d.Minutes()))
		case d < 24*time.Hour:
			return fmt.Sprintf("%d 時間前", int(d.Hours()))
		}
		return fmt.Sprintf("%d 日前", int(d.Hours()/24))
	},
}
