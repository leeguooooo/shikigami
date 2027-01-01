package words

import (
	"fmt"
	"time"

	"github.com/leeguooooo/shikigami/app/desk"
)

const stillAsksJa = "本番リリース、データ削除、お金、権限や秘密情報は引き続き確認します。"

var ja = Text{
	AI:       aiJa,
	Backup:   backupJa,
	Learn:    learnJa,
	Voice:    voiceJa,
	Stats:    statsJa,
	Problems: problemsJa,
	Made:     madeJa,
	Permits:  permitsJa,
	Locale:   "ja", AppName: "式神",
	AllTab: "すべて", Covered: "追加済み", NotCovered: "ほかのチャット", SomeChats: "個別に対応", Trusted: "代わりに承諾可", TrustIt: "頼まれごとを信頼する",
	Sessions2: "セッション", SearchSessions: "タイトル、フォルダ、会話の内容を検索", NoSessions: "セッションがありません", NoSessionsSub: "この Mac で使った Claude Code と Codex のセッションがここに並びます",
	SessionsFailedOld: "読み込めませんでした。下は前回の結果です", SessionsFailed: "セッションを読み込めませんでした", SessionsOld: "今は読めない会話の記録があります。その分は最新でない可能性があります",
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
	Douyin:    douyinJa,
	WeCom:     wecomJa,
	Front:     frontJa,
	Memory:    memoryJa,
	Notes:     notesJa,
	Bring:     bringJa,
	Rec:       recordingsJa,
	Net:       netJa,
	Tune:      tuneJa,
	Assist:    assistJa,
	Round:     roundJa,
	Board:     boardJa,
	Dates:     datesJa,
	Agenda:    agendaJa,
	Draft:     draftJa,
	Follow:    followJa,
	Folks:     folksJa,
	Todos:     todosJa,
	Tools:     toolsJa,
	Notify:    notifyJa,
	Leaves:    leaveJa,
	Seek:      seekJa,
	Calendars: calendarsJa,
	Pace:      paceJa,
	Away:      awayJa, Handover: handoverJa, Decide: decideJa, Waits: waitsJa, Greet: greetJa, Talks: talksJa, Prons: pronJa, Hide: hideJa, Fit: fitJa, Shelves: shelvesJa, Support: supportJa, Recall: recallJa,
	Heard:   heardJa,
	Stuck:   stuckJa,
	Origin:  originJa,
	Allowed: allowedJa, Same: sameJa, SignIn: signInJa, Seal: sealJa, Back: backJa,
	InForce: inForceJa, NoMore: noMoreJa, Receive: receiveJa,
	Calm: calmJa, WxNews: weChatJa, Awake: awakeJa, Folder: folderJa, Island: islandJa,
	Daily:  dailyJa,
	Year:   yearJa,
	Update: updateJa, Menu: menuJa, Macs: macsJa,
	Apps: appsJa, First: firstJa, Extras: extrasJa,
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
	Home: "ホーム", Chats: "チャット", People: "人脈", Settings: "設定",

	OnDuty: "当番中", PausedAll: "すべて一時停止中", Standby: "待機中", FaultTitle: "当番が止まっています", Trying: "試し書き中",
	LookingAfter:    func(n int) string { return fmt.Sprintf("%d 件のチャットに対応中", n) },
	LookingAfterAll: "Lark 全体に対応中",
	PausedSub:       "新着に自動返信しません。再開すると、元のチャットへの対応に戻ります",
	StandbySub:      "対応中のチャットはまだありません",
	TryingSub:       "下書きだけで送信しません",
	Checked:         named("%sに新着を確認"),
	FaultBody: map[desk.Fault]string{
		desk.Stopped: "当番のサービスが動いていません。今は新着に返信できません。",
	},
	FaultFix: map[desk.Fault]string{desk.LarkOffline: "Lark にログインし直す", desk.Stopped: "当番を始める"},
	PauseAll: "すべて一時停止", ResumeAll: "再開",

	Loading: "当番の状況を読み込んでいます",
	Failures: map[desk.Fault]Failure{
		desk.Missing:  {"この Mac には式神が入っていません", "このアプリはスイッチだけです。実際の仕事はコマンドの shikigami がします。\n説明のとおりにインストールしてから、もう一度確認してください。", "もう一度確認"},
		desk.NotSetUp: {"当番の準備がまだです", "「ターミナル」で一度だけ実行してください: shikigami oncall prepare\nどのチャットアプリでも、なくても使えます。終わると自動でここに表示されます。アプリを開き直す必要はありません。", "もう一度確認"},
		desk.TooOld:   {"式神のバージョンが古すぎます", "このアプリには新しいバージョンが必要です。\n当番は自動で新しいバージョンに移り、対応中のチャットは変わりません。", "式神をアップデート"},
		desk.AppOld:   {"アプリのバージョンが古すぎます", "式神が新しくなり、このアプリでは扱えません。\nアプリを更新してください。iPhone では TestFlight か App Store で更新できます。当番はそのまま続きます。", "もう一度確認"},
		desk.Silent:   {"式神につながりません", "アップデート中かもしれません。アプリが自動でつなぎ直します。\nターミナルの当番タブには影響しません。", "再試行"},
		desk.Far:      {"Mac につながりません", "Mac がスリープ中かオフライン、または再起動後にまだ誰もログインしていない可能性があります。ログインすれば、式神は自動で再開します。\nMac でこのスマホを削除した場合は、もう一度ペアリングしてください。", "再試行"},
		desk.Unpaired: {"Mac につなぐ", "Mac で式神を開き、「設定 > デバイスとバックアップ」の「コードとリンクを表示」を押してから、ここで読み取ってください。Mac のそばにいないときは、セッションに「スマホのログインリンクを送って」と伝えて、届いたリンクを開いてください。", "読み取る"},
	},
	HowTo:  "インストール方法",
	Failed: "変更されていません。もう一度お試しください",
	Maybe:  "結果を受け取れず、実行されたか分かりません。確認してからやり直してください", Late: "式神から時間内に応答がありませんでした", Lost: "式神との接続が切れました", Expired: "状況が変わりました。もう一度確認してください",
	Blocked: "Rex が切り替えを拒否しました。Rex の設定 > General > Client Info で Remote Control をオンにしてください", Gone: "開けません。終了したか、なくなった可能性があります", Unsure: "すでに開いているか分からないため、開きませんでした", Copied: "コピーしました。ターミナルに貼り付けて実行してください",
	Behind: "式神本体が古いため、一部の内容を表示できません", BehindNow: "自動で更新しています。当番と対応中のチャットは変わりません。", BehindSub: "更新するとすべて表示されます。当番と対応中のチャットは変わりません。", BehindWait: "今は入れられる新しい版がありません。数時間後にもう一度試します。ほかはいつもどおり使えます。", BehindDo: "式神をアップデート",
	ReadOnly: "このアプリはテスト版のため、見るだけで変更できません", ReadOnlySub: "正式な署名のないテスト版です。当番の状況を見るだけで、変更はできません。操作はターミナルの当番タブでしてください。",
	DemoOpen: "デモ用のデータなので、開くものがありません", CopyCommand: "再開用のコマンドをコピー",

	ForYou: "判断待ち", NothingWaits: "判断待ちはありません", NothingWaitsSub: "お金を使う、何かを削除するといったことは、先にここで確認します",
	Runs:    map[string]string{"starting": "起動中", "accepted": "起動済み、結果待ち", "completed": "完了", "failed": "失敗", "unknown": "起動したか不明"},
	WantsTo: named("%sから確認"),
	WantsToSend: func(who, chat string) string {
		return fmt.Sprintf("%sが「%s」に送信しようとしています", who, chat)
	},
	Refuse: "却下", AgreeDots: "承認…", AskTomorrow: "明日の朝に確認", WaitForYou: "返答待ちのセッション", InBackground: "コマンドが実行中",
	Listening: "メッセージ待ち", PutAway: "待つだけのセッションを閉じておく",
	PutAwaySub: func(n int) string {
		return fmt.Sprintf("Rex の Claude セッションは %d 分使わないと閉じてメモリを空けます。メッセージが届くと開きます", n)
	},
	AsksAgain: func(t time.Time) string { return since("ja", t) + " にもう一度確認" },
	Look:      "要確認",

	CoverChat: "チャットを選ぶ", SearchChats: "人やグループを検索", Searching: "ほかのチャットを探しています", NoMatch: "見つかりません",

	Yours: "本人が対応", OnHold: "オフにしました。AI は入れません", KeepOut: "AI を入れない",
	YoursUntil: func(t time.Time) string {
		return "あなたが発言したため " + clock(t) + " に自動返信を再開"
	},
	Reasons: map[desk.Reason]string{
		desk.ReasonQuota: "{AI} の利用枠を使い切ったため、作成していません", desk.ReasonModel: "{AI} の今のモデルが使えないため、作成していません", desk.ReasonKey: "{AI} のキーがないため、作成していません。足りないものは設定で確認できます", desk.ReasonNet: "{AI} がサーバーに接続できないため、作成していません。ネットワークとプロキシを確認してください", desk.ReasonSignIn: "{AI} にログインしていないため、作成していません", desk.ReasonStart: "{AI} を起動できないため、作成していません", desk.ReasonOld: "{AI} が古く{OLD}、制限付きで実行できません。先に更新してください",
		desk.ReasonUnread: "画像かファイルです。ご確認ください", desk.ReasonChecks: "下書きが確認を通らず、未送信",
		desk.ReasonUnsure: "返信が届いたか不明", desk.ReasonOffline: "セッションが閉じています",
		desk.ReasonGap: "新着が多く、すべて読めていません", desk.ReasonRun: "下書きを作成できませんでした", desk.ReasonSender: "送信者を確認できません",
		desk.ReasonLimit: "この 1 時間の送信件数が上限に達しました", desk.ReasonLong: "メッセージが長すぎます", desk.ReasonPace: "アカウントが制限されるおそれがあるため未送信。返信は通知にあります", desk.ReasonFront: "WeChat が前面にあり、送信できませんでした",
		desk.ReasonOpen: "返信していません。相手が待っているかもしれません", desk.ReasonLook: "「確認します」と返しました。ご確認ください", desk.ReasonRequest: "判断を求められています。代わりには答えていません", desk.ReasonShown: "返信の下書きができました。送信を押すと送られます", desk.ReasonTag: "タグにより送信していません。ご自身で返信してください",
	},

	Sessions: map[desk.Session]string{desk.NoSession: "セッションなし", desk.Idle: "待機中", desk.Waiting: "返答待ち", desk.Working: "作業中", desk.Closed: "終了"},

	Kind: func(app desk.App, scope desk.Scope) string {
		return map[desk.App]string{desk.Lark: "Lark", desk.WeChat: "WeChat", desk.DingTalk: "DingTalk（試用版）", desk.Slack: "Slack（試用版）", desk.Telegram: "Telegram（試用版）", desk.WhatsApp: "WhatsApp（試用版）"}[app] + map[desk.Scope]string{desk.Person: " 個人チャット", desk.Group: " グループ"}[scope]
	},
	OpenSession: "セッションを開く", NewSession: "セッションを作る：履歴を読み、一緒に対応します", Reopen: "セッションを開き直す",
	OpenChat: map[desk.App]string{desk.Lark: "Lark を開く", desk.WeChat: "WeChat を開く", desk.DingTalk: "DingTalk を開く", desk.Slack: "Slack を開く", desk.Telegram: "Telegram を開く", desk.WhatsApp: "WhatsApp を開く"},
	Resume:   "再開", Leave: "担当を終了…", Cover: "対応",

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
			return fmt.Sprintf("グループ「%s」（個人チャットは除く）", name)
		case "direct":
			return fmt.Sprintf("%s さんとの個人チャット", name)
		case "project":
			return fmt.Sprintf("プロジェクト「%s」", name)
		}
		return "すべて"
	},
	SuggestedBy: named("「%s」からの提案、確認待ち"), WaitsFor: named("%s の返事待ち"),
	LearnSection: "誰が何を担当", KeepLearning: "チャットから担当を記録する", LearnOff: "オフです。記録は残っています", LearnSoon: "チャットを数えています",
	ForgetAll: "すべて忘れる", ForgetSub: "担当の記録を消し、読み取りを停止します", Forget: "忘れる…",
	Learned: named("%sに読み取り。新着があれば続けて読みます"),
	Reading: func(done, total int) string {
		return fmt.Sprintf("チャットを読んでいます %d/%d", done, total)
	},
	Look2: "一般", Appearance: "外観", Appearances: [3]string{"システムに合わせる", "ライト", "ダーク"},
	Language: "言語",
	About:    "情報", AppVersion: "アプリのバージョン", CheckUpdates: "アップデートを確認…", Version: "当番サービスのバージョン", Running: "稼働", Health: "直近 24 時間の稼働率", Demo: "デモ用のデータです。Lark にも WeChat にもつながりません",
	Since: func(t time.Time) string { return since("ja", t) + " から" },

	ConnectPhone:    "スマホをつなぐ",
	ConnectPhoneSub: "スマホから当番を切り替えたり、確認依頼に答えたりできます。Mac の電源が入っていて、このアプリが動いている必要があります。",
	ScanTitle:       "スマホの式神で読み取ってください",
	ScanSub:         "30 分間、1 台だけ使えます。読み取ると、両方に同じ数字が出ます。",
	CopyLink:        "リンクをコピー",
	NoApp:           "iPhone にまだアプリがない場合",
	NoAppTitle:      "iPhone のカメラで読み取ってください",
	NoAppSub:        "Apple の TestFlight が開き、そこからインストールできます。公開テスト中で、App Store にはまだありません。",
	HaveApp:         "インストールしたので接続する",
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
	CompareSub:      "チャットアプリに届いた数字か Mac の数字と同じなら、そちらで許可してください。確認している間も、この画面は待っています。",
	TurnedAway:      "このスマホの接続は許可されませんでした",
	NoAnswer:        "Mac につながりません。コードかリンクの期限が切れたかもしれません。新しいものを取得してください",
	MacSection:      "ペアリング済みの Mac",
	Unpair:          "ペアリングを解除",
	UnpairSub:       "解除すると、このスマホから当番を切り替えられなくなります",
	PairAgain:       "もう一度ペアリング",
	TryDemo:         "デモを見る", LeaveDemo: "デモを終了", GetMac: "Mac 版を入手", Privacy: "プライバシーポリシー", ReadIt: "読む",
	AlreadyPaired: named("すでに「%s」につながっています。別の Mac にするには、先に設定でペアリングを解除してください"),

	Cancel: "キャンセル", Undo: "取り消す",
	Ask: map[desk.Verb]Question{
		desk.SetAway:   {Title: fixed("この内容で休暇にしますか？"), Body: body("内容を確認してください。あとから変更も、早めの終了もできます。"), Yes: "設定する"},
		desk.HandSend:  {Title: named("%s さんに引き継ぎメモを送りますか？"), Body: body("あなたの Lark から個別チャットに送ります。以下が全文です。送信後はここで変更できません。"), Yes: "送信"},
		desk.TodoLevel: {Title: fixed("新着メールを自動で確認しますか？"), Body: body("下のメールボックスに届いた直近 7 日間の新着を、30 分ごとに確認します。一斉送信のメールと返信済みのものはこのパソコンで除き、残りを選んだ AI に渡します。1 日 12 回までです。パスワードや認証コードに関わるメールの本文は渡しません。\n\n返信や対応が必要なものを「やること」に記録します。1 日 10 件までです。知らない相手からのものは一覧に出すだけです。reminders-use を入れて許可すると、記録したものの件名、日付、差出人、メールボックスを「リマインダー」に書き込み、iCloud を使っていればスマホにも届きます。\n\n返信も支払いもせず、メールボックスも変更しません。いつでもオフにできます。"), Yes: "オンにする"},
		desk.DatesOn:   {Title: fixed("メッセージから予定を見つけますか？"), Body: body("オンにすると、下の場所の新着を自動で確認します。チャットは 10 分ごと、メールは 30 分ごとです。日付を含むメッセージとその直前の数行を選んだ AI に渡します。パスワードや認証コードに関わるものは渡しません。決まった予定はそのまま記録し、変更や中止にも合わせます。どれも元に戻せます。決まっていないものは記録せず、確認もしません。同僚が自分で休暇の日を伝えたときも、理由は残さずに記録し、その間セッションは連絡せず、あなたに知らせます。時刻のあるものは Lark の専用カレンダー「式神」に書き込みます。最初の予定を書くときに作り、見られるのは自分だけです。Lark がなければ macOS のカレンダーに書きます。日付だけのものはリマインダーに入ります。書くのは用件、日時、出どころだけで、元の文面は書きません。返信はせず、メールボックスも変更しません。"), Yes: "オンにする"},
		desk.MailRound: {Title: fixed("AI にメールへ目を通してもらいますか？"), Body: body("下のメールボックスに直近 7 日間に届いたメールを読みます。内容は選んだ AI に渡し、結果はこの Mac にだけ残ります。パスワードや認証コードに関わるメールの本文は渡しません。送信はせず、メールボックスも変更しません。メールボックスが増えない限り、次回からは確認しません。"), Yes: "始める"},
		desk.HandOver: {Title: named("「%s」を別のセッションに渡しますか？"), Body: func(desk.App) string {
			return "今後の新しいメッセージは下のセッションに届き、今のセッションには届きません。グループで今のセッションに与えた信頼は引き継がれません。"
		}, Yes: "渡す"},
		desk.Close: {Title: named("「%s」を閉じますか？"), Body: body("会話の記録は残り、いつでもここから開き直せます。"), Yes: "閉じる"},
		desk.Open:  {Title: named("「%s」を標準のオプションで開きますか？"), Body: body("起動時のオプションに、ここでは扱えないものがあるため、元のとおりには開けません。会話は続きから始まります。"), Yes: "開く"},
		desk.Agree: {Title: fixed("実行させますか？"), Body: body("今回だけ有効です。やり方が変わるときは、あらためて確認します。"), Yes: "承認"},
		desk.CoverAll: {Title: fixed("すべてに対応しますか？"), Body: func(a desk.App) string {
			if a == desk.WeChat {
				return "WeChat の個人チャットに、本人のアカウントで自動返信します。発言したことのある相手だけです。グループは個別に選びます。"
			}
			return "これから、Lark のすべての個人チャットとグループの新着に、本人のアカウントで自動返信します。"
		}, Yes: "対応する"},
		desk.GoLive:        {Title: fixed("実際に返信しますか？"), Body: body("これから、新着メッセージに本人のアカウントで自動返信します。"), Yes: "本番で返信"},
		desk.MailCut:       {Title: named("%s を切断しますか？"), Body: body("mail-use から外すだけです。"), Yes: "切断", Danger: true},
		desk.Unwatch:       {Title: named("「%s」のためにこのメールを待つのをやめますか？"), Body: body("返信が届いてもセッションは再開しません。もう一度待つには、セッションに頼み直してください。メール自体は変わりません。"), Yes: "やめる"},
		desk.Leave:         {Title: named("「%s」の担当を終了しますか？"), Body: body("グループには残り、セッションも閉じません。"), Yes: "担当を終了", Danger: true},
		desk.Trust:         {Title: named("「%s」を信頼しますか？"), Body: body("頼まれたことを、AI が確認なしで引き受けて実行できます。" + stillAsksJa), Yes: "信頼する"},
		desk.Free:          {Title: fixed("「おまかせ」をオンにしますか？"), Body: body("すべてのセッションが、元に戻せる作業を確認なしで行います。本番リリース、テスト環境の変更、一時的な権限の開放も含みます。戻し方を先に記録し、9 時と 21 時にまとめて知らせます。データ削除、支払い、使用中の鍵の無効化など、元に戻せないことは実行せず、確認のメッセージも送りません。同じまとめに載せ、あなたの返事があったときだけ行います。戻せるかどうかはセッションが判断します。いま判断待ちの依頼は差し戻し、この規則でやり直させます。"), Yes: "オンにする"},
		desk.Appoint:       {Title: fixed("この人に決めてもらいますか？"), Body: body("誰が、何を決めるのかを確認してください。"), Yes: "同意する"},
		desk.Grave:         {Title: fixed("高リスクのことも任せますか？"), Body: body("ふだんは必ずあなたに確認します。"), Yes: "任せる", Danger: true},
		desk.DropPlugin:    {Title: named("プラグイン「%s」を外しますか？"), Body: body("セッションから実行できなくなります。ファイルは残り、あとで追加し直せます。"), Yes: "外す", Danger: true},
		desk.Include:       {Title: named("「%s」をもう一度信頼しますか？"), Body: body("ほかの同僚と同じく、頼まれたことを AI が確認なしで引き受けて実行できます。" + stillAsksJa), Yes: "信頼"},
		desk.TrustAll:      {Title: fixed("同僚全員を信頼しますか？"), Body: body("Lark の自社の同僚から頼まれたことを、AI が確認なしで引き受けて実行できます。社外の人は含みません。" + stillAsksJa), Yes: "同僚全員を信頼"},
		desk.Learn:         {Title: fixed("読み取りを始めますか？"), Body: body("Lark では、直近 30 日に発言したチャットを最大 40 件読みます。ほかのアプリでは、式神が担当するチャットと、自分で選んだ人だけを読みます。家族や友人と分かった人はここでは読みませんが、自分で選んだ人は読みます。内容は選んだ AI に渡され、その利用枠を使います。結果はこの Mac だけに保存します。"), Yes: "始める"},
		desk.OpenCopy:      {Title: named("%s に保存したファイルに戻しますか？"), Body: body("対応するチャット、信頼する人、設定、人の情報、担当、フォローアップがファイルの内容になります。\n\n復元後はすべて一時停止になり、「おまかせ」もオフになります。先に今のデータを保存するので、元に戻せます。"), Yes: "復元"},
		desk.Resume:        {Title: fixed("前のコンピューターの当番は止めましたか？"), Body: body("ここのデータは別のコンピューターのものです。両方動いていると、相手に返信が 2 回届きます。式神からは向こうの状態が見えないため、ご確認ください。"), Yes: "止めました"},
		desk.GoBack:        {Title: named("%s に戻しますか？"), Body: body("対応するチャット、信頼する人、設定、人の情報、担当、フォローアップがその時の状態に戻り、その後の変更は消えます。日報、記憶、予定、ToDo はそのままです。\n\n復元後はすべて一時停止になり、「おまかせ」もオフになります。先に今のデータを保存するので、元に戻せます。"), Yes: "復元"},
		desk.ForgetThing:   {Title: fixed("この件を忘れますか？"), Body: body("流れとつながりを消し、もう作り直しません。日報、チャット、セッションはそのまま残ります。元に戻せません。"), Yes: "忘れる", Danger: true},
		desk.LearnAll:      {Title: named("%s のチャットを読みますか？"), Body: whole("まず、よく話す人をこの Mac で数えます。個人チャットとグループが対象で、このパソコンにある記録をすべて見ます。ここでは AI を使いません。", "まず、最近のチャットを調べ、よく話す人を数えます。個人チャットとグループが対象です。ここでは AI を使いません。", "次に、最近のチャットを選んだ AI に渡します。よく話す人から順に読み、数行しかない相手は読みません。このパソコンで文字にできる音声メッセージも読みます。最初のひと通りは 1 日で終えることを目指し、質問は 1 日 150 回までです。その後は 1 日 20 回までです。パソコンが混み合っているときや AI の利用枠が残りわずかなときは待ちます。家族と友人も含みます。家族と分かった人は関係だけを記録し、その後は読みません。読まない人は、名前と話した場所だけを記録します。結果はこの Mac だけに保存し、Lark では使いません。新しいメッセージも続けて読み、いつでも停止できます。"), Yes: "始める"},
		desk.ForgetAll:     {Title: named("%s から読み取った内容を消しますか？"), Body: body("そのアプリのチャットから読み取った内容を消します。自分で書いた内容は残ります。元に戻せません。"), Yes: "忘れる", Danger: true},
		desk.Forget:        {Title: fixed("担当の記録をすべて忘れますか？"), Body: body("記録をすべて消し、読み取りを停止します。元に戻せません。"), Yes: "すべて忘れる", Danger: true},
		desk.AccountOn:     {Title: named("「%s」の Douyin コメントに対応しますか？"), Body: body("自動で操作されるアカウントは Douyin に制限されることがあり、この危険はなくせません。オンにすると、式神がときどき新しいコメントを確認し、返信の下書きを見せます。勝手に送信することはありません。"), Yes: "対応する"},
		desk.NotesStart:    {Title: fixed("メモを使い始めますか？"), Body: body(""), Yes: "始める"},
		desk.NotesConnect:  {Title: named("メモを「%s」に入れますか？"), Body: body(""), Yes: "つなげる"},
		desk.NotesNew:      {Title: fixed("GitHub で非公開リポジトリを作りますか？"), Body: body(""), Yes: "GitHub を開く"},
		desk.NotesRepos:    {Title: fixed("gh を入れて GitHub にログインしますか？"), Body: body(""), Yes: "入れてログイン"},
		desk.BringTake:     {Title: named("%s 件をメモに保存しますか？"), Body: body(""), Yes: "保存"},
		desk.RecRead:       {Title: named("%s 件の録音の要約を AI に読ませますか？"), Body: body(""), Yes: "読む"},
		desk.RecSkip:       {Title: named("「%s」を読まないようにしますか？"), Body: body(""), Yes: "読まない"},
		desk.RecAuto:       {Title: named("今後、新しい録音を %s に読ませますか？"), Body: body(""), Yes: "オンにする"},
		desk.RecLocal:      {Title: func(string) string { return "録音の要約をこのパソコンにだけ残しますか？" }, Body: body(""), Yes: "同期をやめる"},
		desk.BringUndo:     {Title: named("取り込んだ %s 件を取り消しますか？"), Body: body(""), Yes: "取り消す"},
		desk.ToolAdd:       {Title: named("「%s」を入れますか？"), Body: body("下に書いた場所から入手します。入れたあと、使えるかどうかを確かめます。"), Yes: "入れる"},
		desk.ToolGuard:     {Title: fixed("パスワードを読む前に確認しますか？"), Body: body("パスワードを読むたびに Touch ID が必要になります。セッションがサイトにログインするときも同じです。「memory」フォルダのものは確認しません。保管庫は一度ロックされるので、もう一度解除してください。"), Yes: "確認する"},
		desk.ToolRemove:    {Title: named("「%s」を削除しますか？"), Body: body("ご自分のデータはそのまま残ります。場所は下のとおりです。"), Yes: "削除", Danger: true},
		desk.ToolTry:       {Title: named("「%s」を AI に試してもらいますか？"), Body: body("新しいセッションが実際に行います。ご自分の AI の利用枠を使います"), Yes: "始める"},
		desk.AccountRemove: {Title: named("「%s」を削除しますか？"), Body: body("ここにあるコメントと下書きも消えます。Chrome のログインと Douyin 上の内容は変わらず、後でもう一度追加できます。"), Yes: "削除"},
		desk.Cover:         {Title: named("「%s」に対応しますか？"), Body: body("新着メッセージに本人のアカウントで自動返信します。チャットに書き込むと、5 分間は返信を控えます。"), Yes: "対応する"},
	},
	Done: map[desk.Verb]func(string) string{desk.HandOver: named("「%s」を別のセッションに渡しました"),
		desk.Open: named("「%s」を開きました"), desk.Close: named("「%s」を閉じました。いつでも開き直せます"),
		desk.Disallow: fixed(allowedJa.Ended), desk.DropPlugin: fixed(allowedJa.Dropped), desk.Include: fixed(allowedJa.Included), desk.RulePlain: fixed(allowedJa.Reset),
		desk.RuleBack: fixed(originJa.IsBack), desk.RuleKeep: fixed(originJa.Kept),
		desk.StayAwake: fixed(awakeJa.On), desk.MaySleep: fixed(awakeJa.Off),
		desk.Agree: fixed("承認しました。セッションが続けます"), desk.Refuse: fixed("実行しないよう伝えました"), desk.NoticeTest: fixed(notifyJa.Tried), desk.FollowMove: fixed(followJa.Moved), desk.FollowSkip: fixed(followJa.Skipped), desk.FollowCancel: followJa.Cancelled, desk.MarkDone: fixed(dailyJa.Finished), desk.MarkOpen: fixed(dailyJa.NotFinished), desk.Reply: fixed(calmJa.Told), desk.SayWait: fixed(boardJa.Sent), desk.Later: fixed("明日の朝 9 時にもう一度確認します"),
		desk.Cover: named("「%s」の対応を始めました"), desk.Hold: named("「%s」をオフにしました。AI は入れません"), desk.Admit: named("AI が「%s」に入れるようになりました"), desk.Leave: named("「%s」の担当を終了しました"),
		desk.PickFor: fixed("相手に返信しました"), desk.SayFor: fixed("相手に返信しました"), desk.DropFor: fixed("片付けました。返信はしていません"), desk.NoAnswer: fixed("片付けました。相手がまた書くと戻ります"),
		desk.HandSend: fixed("引き継ぎメモを送りました"), desk.HandMake: fixed("作り直しています"),
		desk.SetAway: fixed("休暇を設定しました"), desk.EndAbsence: fixed("復帰を記録しました"), desk.EndAway: fixed("休暇を終えました"), desk.Unsettle: fixed("却下に変えました。セッションに伝えます"), desk.SeenAway: fixed("片付けました"),
		desk.Appoint: fixed("設定しました"), desk.Unappoint: fixed("解除しました"),
		desk.MailCut: fixed("メールを切断しました"),
		desk.Unwatch: fixed("このメールを待つのをやめました"), desk.ToolGuard: fixed("パスワードを読む前に確認します"), desk.ToolFix: fixed("開いたウインドウを見てください。順番に案内します"), desk.MailStart: fixed("新着メールの確認を始めました"),
		desk.BrowserConnect: fixed("開いた Chrome のウインドウを確認し、接続できたら更新してください"), desk.AccountOff: named("「%s」の対応をやめました"), desk.AccountRemove: named("「%s」を削除しました"),
		desk.Reopen: named("「%s」のセッションを開き直しました"), desk.LearnAll: fixed("読み始めました"), desk.StopAll: fixed("停止しました"), desk.LearnAgain: fixed("数え直しています"), desk.LearnMore: fixed("今日も続けて読みます"), desk.LearnOn: fixed("続きを読んでいます"), desk.ForgetAll: fixed("忘れました"), desk.Forget: fixed("すべて忘れました"), desk.OpenCopy: fixed("復元しました。すべて一時停止中です"), desk.SaveCopy: fixed("バックアップを保存しました"), desk.GoBack: fixed("復元しました。すべて一時停止中です"), desk.SameThing: fixed(memoryJa.SameDone), desk.OtherThing: fixed(memoryJa.OtherDone), desk.SplitThing: fixed(memoryJa.SplitDone), desk.NameWord: fixed(memoryJa.NamedWord), desk.DropWord: fixed(memoryJa.DroppedWord), desk.KeepWord: fixed(memoryJa.KeptWord), desk.ForgetThing: fixed("忘れました"), desk.NameThing: fixed("名前を変えました"), desk.Untie: fixed("つながりを外しました"),
	},

	OpenApp: "式神を開く", Quit: "終了", MenuDuty: "当番", MenuView: "表示", MenuScenes: "デモ",
	Search: "検索または移動…",
	Tray: func(state string, asks int) string {
		if asks > 0 {
			state += fmt.Sprintf("、判断待ち %d 件", asks)
		}
		return "式神: " + state
	},
	Scenes: map[string]string{"normal": "通常", "paused": "一時停止中", "trial": "試し書き中", "offline": "Lark のログイン切れ", "failed": "サービスにつながらない", "loading": "読み込み中", "empty": "インストール直後", "nolark": "WeChat のみ", "new": "新しい Mac"},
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
