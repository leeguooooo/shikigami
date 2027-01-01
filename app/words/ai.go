package words

import (
	"fmt"
	"strings"
)

// AI is what the app says of the program that reads and writes for the user.
type AI struct {
	// Which asks for one, Sub says what that means.
	Which, Sub                    string
	Ready, SignedOut, Here, Relay string
	None, NoneSub, Again          string
	// Others takes the place of NoneSub where one can be installed right there.
	Others string
	// Missing says on the overview that there is none to use, NoReplies what
	// that means, MissingSub what helps.
	Missing, NoReplies, MissingSub string
	// QuotaSub is for so many chats that got no reply since the allowance is used up.
	QuotaSub                     func(n int) string
	Model, Use                   string
	Setting, SettingSub, Changed string
	// Lacks says what keeps one from being used and what to do, by its Why.
	Lacks map[string]string
	// Old is the version of one that is too old, and the least that would do.
	// It takes the place of {OLD}.
	Old func(version, least string) string
	// HowTo leads there from where it failed.
	HowTo string
	// Small has a smaller model sort and find.
	Small    string
	SmallSub func(model string) string
	// Tidy is who sorts and finds. Own is the model set in the program itself,
	// with its name where that is known, Same the one that writes the replies,
	// Auto the small one. Kinds say in a few words how good a model is, and
	// Refused that the account may not use the one that was picked.
	Tidy, TidySub, Same string
	Own, Refused        func(ai, model string) string
	Auto                func(model string) string
	Kinds               map[string]string
	// Spare is the second AI, for while the allowance of the first is used up,
	// SpareOff none, SpareNow that it writes just now. SpareChat lets it write in
	// one chat, and SpareChatSub says what it means not to.
	Spare, SpareOff, SpareSub         string
	SpareNow, SpareChat, SpareChatSub func(name string) string
	// Sort is whom a message goes to where no rule says it; Sorts are its
	// choices: given to that session, only said, not asked.
	Sort, SortSub string
	Sorts         [3]string
	// Spent is what the AI was asked in the background: SpentSub for today,
	// with the feature that took most, SpentNone when nothing was asked yet.
	// SpentNote says what is not counted.
	Spent, SpentNone, Week, SpentNote string
	SpentSub                          func(sum, top string) string
	// Times is so many questions, Unsaid so many of which the AI did not say
	// what they took.
	Times, Unsaid func(n int) string
	// Unknown takes the place of the number where it said so for none.
	Unknown string
	Tokens  func(n int) string
	// For names the features.
	For map[string]string
}

// Took says what questions took: roughly, or that the AI does not tell.
func (x AI) Took(tokens, unknown, n int) string {
	switch {
	case unknown == 0:
		return x.Tokens(tokens)
	case unknown >= n:
		return x.Unknown
	}
	return x.Tokens(tokens) + x.Unsaid(unknown)
}

// Purpose names a feature; one that is not known here is something else.
func (x AI) Purpose(of string) string {
	if s, ok := x.For[of]; ok {
		return s
	}
	return x.For["other"]
}

// inTenThousands rounds to 100, and from 10,000 on to a tenth of 万.
func inTenThousands(n int, unit string) string {
	switch {
	case n < 1000:
		return fmt.Sprint(n)
	case n < 9950:
		return fmt.Sprint((n + 50) / 100 * 100)
	case n < 99500:
		return strings.TrimSuffix(fmt.Sprintf("%.1f", float64(n)/1e4), ".0") + " " + unit
	}
	return fmt.Sprint((n+5000)/10000) + " " + unit
}

// inThousands does with K and M, or the words for them.
func inThousands(n int, k, m string) string {
	switch {
	case n < 1000:
		return fmt.Sprint(n)
	case n < 999500:
		return fmt.Sprint((n+500)/1000) + k
	}
	return strings.TrimSuffix(fmt.Sprintf("%.1f", float64(n)/1e6), ".0") + m
}

// Lack says why an AI is not ready, and what helps.
func (x AI) Lack(why, name, key string) string {
	s, ok := x.Lacks[why]
	if !ok {
		s = x.Lacks["signin"]
	}
	return strings.ReplaceAll(Named(s, name), "{KEY}", key)
}

// Named puts the name of the AI where a text speaks of it. Without a name it
// is just AI. Nothing is known of its version here.
func Named(text, ai string) string {
	if ai == "" {
		ai = "AI"
	}
	return strings.NewReplacer("{AI}", ai, "{OLD}", "").Replace(text)
}

// old puts the least version behind the one there is, where it is known.
func old(now, both string) func(version, least string) string {
	return func(version, least string) string {
		if least == "" {
			return fmt.Sprintf(now, version)
		}
		return fmt.Sprintf(both, version, least)
	}
}

var aiZh = AI{
	Others:  "已经在用 Claude Code、OpenCode、Pi、Ollama、LM Studio 或 magpie 的，打开或登录以后点「重新找」。",
	Missing: "还没有能用的 AI", NoReplies: "现在写不了回复。", MissingSub: "装好并登录一个就行，设置里写着怎么装。",
	QuotaSub: func(n int) string {
		return fmt.Sprintf("有 %d 个聊天因此没有回。额度恢复后会自动接着回。超过半小时的消息不补，要你自己回。也可以现在到设置里换一个 AI。", n)
	},
	Which: "用哪个 AI 来读？", Sub: "聊天内容会交给它，用的是你在那里的额度。它只能读和回答，动不了你的电脑。",
	Ready: "已登录", SignedOut: "装了，还没登录", Here: "正在这台 Mac 上运行", Relay: "内容会转给下面选的模型",
	None: "没找到能用的 AI", NoneSub: "装好并登录 Claude Code、Codex、OpenCode、Pi 中的任何一个，或者打开 Ollama、LM Studio、magpie，再点「重新找」。", Again: "重新找",
	Model: "模型", Use: "就用它",
	Setting: "回复用哪个 AI", SettingSub: "拟回复、跟进，还有平时从新消息里认人，都用它。选 Claude Code 或 Codex 时，工具和邮件里新开的会话也用它，会话的模型照那个程序自己的设置", Changed: "已经换好",
	Lacks: map[string]string{
		"signin":   "{AI} 装了，还没登录。登录后点「重新找」。",
		"key":      "{AI} 缺 key：它的设置要从环境变量 {KEY} 里读，在你的登录 shell 里没找到。把它写进 shell 的启动文件（zsh 是 ~/.zshrc），再点「重新找」。",
		"keychain": "{AI} 现在的登录，式神用不了。单独给式神登录一次就行，你原来的登录不变。登录后点「重新找」。",
		"failed":   "没查出 {AI} 登录了没有，它报错了：{KEY}。处理后点「重新找」。",
	},
	HowTo: "去设置",
	Small: "整理的活用小模型", SmallSub: func(m string) string {
		return "日报、认日程和看邮件用 " + m + "，省额度，偶尔会把「等对方回」记成「还在做」。替你回聊天的模型不变"
	},
	Tidy: "整理用哪个 AI", TidySub: "第一遍梳理人脉、日报、认日程和看邮件用它。小模型省额度，偶尔会把「等对方回」记成「还在做」", Same: "和回复用的一样",
	Own: func(ai, model string) string {
		if model == "" {
			return "跟你在 " + ai + " 里的设置一样"
		}
		return "现在是 " + model + "，跟你在 " + ai + " 里的设置一样"
	},
	Refused: func(ai, model string) string {
		return "你的账号现在用不了 " + model + "，先用 " + ai + " 平常的模型，没有停。明天会再试。"
	},
	Auto:  func(model string) string { return "省额度的小模型（" + model + "）" },
	Kinds: map[string]string{"top": "最强，也最费额度", "strong": "强，难的也行", "even": "够用，也比较快", "quick": "快，省额度"},
	Spare: "额度用完时回复换用", SpareOff: "不换", SpareSub: "上面那家的额度用完后，由这里选的 AI 接着写回复，恢复了自动换回来，每次换都通知你。那段时间的聊天内容会交给它。选「不换」就等额度恢复",
	SpareNow: func(n string) string { return "正在由 " + n + " 写回复" }, SpareChat: func(n string) string { return "额度用完时让 " + n + " 回" },
	SpareChatSub: func(n string) string {
		return "关掉后，这个对话的内容不会交给 " + n + "，额度恢复了再回"
	},
	Sort: "消息交给哪个会话", SortSub: "飞书私聊里，规则定不了的消息让 AI 看是哪个会话的事。私人聊天不会交给工作会话",
	Sorts: [3]string{"自动送", "只提示", "关"},
	Old:   old("（现在 %s）", "（现在 %s，最低 %s）"),
	Spent: "今天用了多少", SpentNone: "今天还没有问过 AI", Week: "最近 7 天",
	SpentNote: "只算式神在后台问 AI 的次数。新开和叫醒的会话不算，从缓存里读的也不算。",
	SpentSub:  func(sum, top string) string { return sum + "，最多的是" + top },
	Times:     func(n int) string { return fmt.Sprintf("%d 次", n) },
	Unsaid:    func(n int) string { return fmt.Sprintf("，另有 %d 次不知道", n) },
	Unknown:   "用量不知道", Tokens: func(n int) string { return "约 " + inTenThousands(n, "万") + " token" },
	For: map[string]string{"reply": "写回复", "learn": "梳理人脉", "follow": "跟进", "daily": "日报", "dates": "认日程", "mail": "看邮件", "memory": "记忆", "sort": "分消息给会话", "assistant": "助手", "front": "群前台", "other": "其他"},
}

var aiEn = AI{
	Others:  "If you already use Claude Code, OpenCode, Pi, Ollama, LM Studio or magpie, open it or sign in, then look again.",
	Missing: "No AI to use yet", NoReplies: "Replies cannot be written for now.", MissingSub: "Install one and sign in. The settings say how.",
	QuotaSub: func(n int) string {
		return fmt.Sprintf("Chats without a reply because of it: %d. Replies go on by themselves once the allowance resets. Messages older than half an hour are left to you. Or choose another AI in the settings now.", n)
	},
	Which: "Which AI should read them?", Sub: "It gets the text of the chats, and your allowance there is used. It can only read and answer, and cannot touch your computer.",
	Ready: "Signed in", SignedOut: "Installed, not signed in", Here: "Running on this Mac", Relay: "Passes the text on to the model chosen below",
	None: "No AI found to use", NoneSub: "Install and sign in to any of Claude Code, Codex, OpenCode and Pi, or open Ollama, LM Studio or magpie. Then look again.", Again: "Look again",
	Model: "Model", Use: "Use it",
	Setting: "AI for replies", SettingSub: "It drafts replies and follow-ups, and gets to know people from new messages. Claude Code or Codex also runs the sessions opened from Tools and Mail, with the model set in that program", Changed: "Changed",
	Lacks: map[string]string{
		"signin":   "{AI} is installed and not signed in. Sign in, then look again.",
		"key":      "{AI} has no key: its settings take it from the variable {KEY}, which your login shell does not set. Put it into the file your shell starts with (~/.zshrc for zsh), then look again.",
		"keychain": "Shikigami cannot use the sign-in of {AI} that is there. Sign in once more for Shikigami alone; your own sign-in stays as it is. Then look again.",
		"failed":   "Whether {AI} is signed in could not be found out. It says: {KEY}. See to that, then look again.",
	},
	HowTo: "Go to Settings",
	Small: "Small model for sorting", SmallSub: func(m string) string {
		return "The daily report, dates and mail use " + m + ". It saves allowance, and now and then notes “waiting for them” as “still going on”. Chat replies keep your model"
	},
	Tidy: "AI for sorting", TidySub: "It does the first pass over your chats, the daily report, dates and mail. A small model saves allowance, and now and then notes “waiting for them” as “still going on”", Same: "Same as for replies",
	Own: func(ai, model string) string {
		if model == "" {
			return "As set in " + ai
		}
		return "Now " + model + ", as set in " + ai
	},
	Refused: func(ai, model string) string {
		return "Your account cannot use " + model + " now. The usual model of " + ai + " does the work, nothing stopped. It is tried again tomorrow."
	},
	Auto:  func(model string) string { return "Small model, saves allowance (" + model + ")" },
	Kinds: map[string]string{"top": "strongest, uses the most", "strong": "strong, for hard things too", "even": "good enough, fairly quick", "quick": "quick, saves allowance"},
	Spare: "For replies when the allowance is used up", SpareOff: "Wait", SpareSub: "This one then writes the replies until the allowance is back, and you are told of each change. What is said in the chats goes to it too. With Wait, replies wait for the allowance",
	SpareNow: func(n string) string { return n + " writes the replies now" }, SpareChat: func(n string) string { return "Let " + n + " reply when the allowance is used up" },
	SpareChatSub: func(n string) string {
		return "When off, nothing of this chat goes to " + n + ". Replies wait until the allowance is back"
	},
	Sort: "Whose message it is", SortSub: "Where no rule says which session a direct Lark message is for, the AI does. Private chats never go to a work session",
	Sorts: [3]string{"Hand over", "Only say", "Off"},
	Old:   old(" (it is %s)", " (it is %s, the lowest that works is %s)"),
	Spent: "Used today", SpentNone: "The AI was not asked yet today", Week: "Last 7 days",
	SpentNote: "Only what Shikigami asks the AI in the background. Sessions that it opens or wakes are not in it, nor is what came out of the cache.",
	SpentSub:  func(sum, top string) string { return sum + ", most of it for " + top },
	Times:     func(n int) string { return count(n, "question", "questions") },
	Unsaid:    func(n int) string { return fmt.Sprintf(", unknown for %d more", n) },
	Unknown:   "use unknown", Tokens: func(n int) string { return "about " + inThousands(n, "K", "M") + " tokens" },
	For: map[string]string{"reply": "replies", "learn": "knowing people", "follow": "follow-ups", "daily": "the daily report", "dates": "dates", "mail": "mail", "memory": "memory", "sort": "whose a message is", "assistant": "the assistant", "front": "the group front desk", "other": "other things"},
}

var aiJa = AI{
	Others:  "Claude Code、OpenCode、Pi、Ollama、LM Studio、magpie をお使いなら、開くかログインしてから、もう一度探してください。",
	Missing: "AI がまだありません", NoReplies: "今は返信を作成できません。", MissingSub: "どれか 1 つを入れてログインしてください。入れ方は設定にあります。",
	QuotaSub: func(n int) string {
		return fmt.Sprintf("そのため %d 件のチャットに返信していません。利用枠が回復すると、自動で返信を続けます。30 分を過ぎたメッセージには返信しないので、ご自分で返信してください。設定で別の AI に替えることもできます。", n)
	},
	Which: "どの AI で読みますか？", Sub: "チャットの内容はその AI に渡り、そちらの利用枠を使います。読んで答えるだけで、パソコンの操作はできません。",
	Ready: "ログイン済み", SignedOut: "インストール済み、未ログイン", Here: "この Mac で動作中", Relay: "内容を下で選んだモデルに渡します",
	None: "使える AI が見つかりません", NoneSub: "Claude Code、Codex、OpenCode、Pi のどれかを入れてログインするか、Ollama、LM Studio、magpie を開いてから、もう一度探してください。", Again: "もう一度探す",
	Model: "モデル", Use: "これを使う",
	Setting: "返信に使う AI", SettingSub: "返信の下書きとフォローアップ、新しいメッセージから人を覚えるのに使います。Claude Code か Codex なら、ツールとメールから開くセッションにも使い、そのモデルは各プログラムの設定に従います", Changed: "切り替えました",
	Lacks: map[string]string{
		"signin":   "{AI} は入っていますが、ログインしていません。ログインしてから、もう一度探してください。",
		"key":      "{AI} のキーがありません。設定では環境変数 {KEY} から読みますが、ログインシェルにありません。シェルの起動ファイル（zsh なら ~/.zshrc）に書いてから、もう一度探してください。",
		"keychain": "{AI} の今のログインは、式神からは使えません。式神専用にもう一度ログインしてください。元のログインはそのままです。終わったら、もう一度探してください。",
		"failed":   "{AI} にログインしているか確認できませんでした。エラー：{KEY}。解決してから、もう一度探してください。",
	},
	HowTo: "設定を開く",
	Small: "整理は小さいモデルで", SmallSub: func(m string) string {
		return "日報、予定の検出、メールの確認に " + m + " を使います。利用枠を節約できますが、「相手の返事待ち」を「進行中」とすることがあります。チャットの返信のモデルは変わりません"
	},
	Tidy: "整理に使う AI", TidySub: "チャットの最初の読み込み、日報、予定、メールの確認に使います。小さいモデルは利用枠を節約できますが、「相手待ち」を「進行中」と記録することがあります", Same: "返信と同じ",
	Own: func(ai, model string) string {
		if model == "" {
			return ai + " の設定と同じ"
		}
		return "今は " + model + "。" + ai + " の設定と同じ"
	},
	Refused: func(ai, model string) string {
		return "今このアカウントでは " + model + " を使えないため、" + ai + " のいつものモデルで続けています。明日もう一度試します。"
	},
	Auto:  func(model string) string { return "枠を節約する小さいモデル（" + model + "）" },
	Kinds: map[string]string{"top": "最も賢いが、枠を一番使う", "strong": "賢い。難しい内容も", "even": "十分で、わりと速い", "quick": "速くて、枠を節約"},
	Spare: "利用枠がなくなったら返信に使う AI", SpareOff: "待つ", SpareSub: "枠が回復するまで、ここで選んだ AI が返信を書きます。切り替わるたびにお知らせします。その間、チャットの内容はこの AI にも渡ります。「待つ」なら回復まで返信しません",
	SpareNow: func(n string) string { return "いまは " + n + " が返信を書いています" }, SpareChat: func(n string) string { return "枠を使い切ったら " + n + " が返信" },
	SpareChatSub: func(n string) string {
		return "オフにすると、このチャットの内容は " + n + " に渡りません。枠が回復してから返信します"
	},
	Sort: "メッセージの担当", SortSub: "Lark の個人チャットでルールでは決まらないとき、どのセッションの件か AI が判断します。私的なチャットは仕事のセッションに渡しません",
	Sorts: [3]string{"自動で渡す", "知らせる", "オフ"},
	Old:   old("（今は %s）", "（今は %s、%s 以降が必要）"),
	Spent: "今日の使用量", SpentNone: "今日はまだ AI に聞いていません", Week: "この 7 日間",
	SpentNote: "式神が裏で AI に聞いた分だけです。新しく開いたセッションや起こしたセッション、キャッシュから読んだ分は含みません。",
	SpentSub:  func(sum, top string) string { return sum + "、いちばん多いのは" + top },
	Times:     func(n int) string { return fmt.Sprintf("%d 回", n) },
	Unsaid:    func(n int) string { return fmt.Sprintf("、ほかに %d 回は不明", n) },
	Unknown:   "使用量は不明", Tokens: func(n int) string { return "約 " + inTenThousands(n, "万") + "トークン" },
	For: map[string]string{"reply": "返信", "learn": "人脈の読み取り", "follow": "フォローアップ", "daily": "日報", "dates": "予定の検出", "mail": "メールの確認", "memory": "記憶", "sort": "メッセージの担当", "assistant": "アシスタント", "front": "グループ受付", "other": "その他"},
}

var aiEs = AI{
	Others:  "Si ya usas Claude Code, OpenCode, Pi, Ollama, LM Studio o magpie, ábrelo o inicia sesión y busca otra vez.",
	Missing: "Falta una IA", NoReplies: "Por ahora no se pueden redactar respuestas.", MissingSub: "Instala una e inicia sesión. En Ajustes se explica cómo.",
	QuotaSub: func(n int) string {
		return fmt.Sprintf("Chats sin respuesta por eso: %d. Cuando se renueve la cuota, se sigue respondiendo solo. Los mensajes de hace más de media hora quedan para ti. O elige ya otra IA en Ajustes.", n)
	},
	Which: "¿Qué IA debe leerlos?", Sub: "Recibe el texto de los chats y gasta tu cuota allí. Solo puede leer y responder; no puede tocar tu ordenador.",
	Ready: "Sesión iniciada", SignedOut: "Instalada, sin sesión", Here: "En marcha en este Mac", Relay: "Pasa el texto al modelo elegido abajo",
	None: "No se encontró ninguna IA", NoneSub: "Instala Claude Code, Codex, OpenCode o Pi e inicia sesión, o abre Ollama, LM Studio o magpie. Después busca otra vez.", Again: "Buscar otra vez",
	Model: "Modelo", Use: "Usarla",
	Setting: "IA para las respuestas", SettingSub: "Redacta respuestas y seguimientos, y conoce a la gente por los mensajes nuevos. Claude Code o Codex lleva también las sesiones abiertas desde Herramientas y Correo, con el modelo de ese programa", Changed: "Cambiada",
	Lacks: map[string]string{
		"signin":   "{AI} está instalada, sin sesión iniciada. Inicia sesión y busca otra vez.",
		"key":      "A {AI} le falta la clave: su configuración la toma de la variable {KEY}, que tu shell de inicio no define. Ponla en el archivo de arranque del shell (~/.zshrc en zsh) y busca otra vez.",
		"keychain": "Shikigami no puede usar la sesión actual de {AI}. Inicia sesión otra vez solo para Shikigami; la tuya no cambia. Después busca otra vez.",
		"failed":   "No se pudo saber si {AI} tiene la sesión iniciada. Dice: {KEY}. Resuélvelo y busca otra vez.",
	},
	HowTo: "Ir a Ajustes",
	Small: "Modelo pequeño para ordenar", SmallSub: func(m string) string {
		return "El informe diario, las fechas y el correo usan " + m + ". Ahorra cuota; a veces anota «a la espera de respuesta» como «en curso». Las respuestas de chat siguen con tu modelo"
	},
	Tidy: "IA para ordenar", TidySub: "Hace la primera lectura de tus chats, el informe diario, las fechas y el correo. Un modelo pequeño ahorra cuota, y a veces anota «espera respuesta» como «sigue en marcha»", Same: "El mismo de las respuestas",
	Own: func(ai, model string) string {
		if model == "" {
			return "Como en los ajustes de " + ai
		}
		return "Ahora " + model + ", como en los ajustes de " + ai
	},
	Refused: func(ai, model string) string {
		return "Tu cuenta no puede usar " + model + " ahora. Sigue el modelo habitual de " + ai + "; nada se detuvo. Mañana se prueba de nuevo."
	},
	Auto:  func(model string) string { return "Modelo pequeño, ahorra cuota (" + model + ")" },
	Kinds: map[string]string{"top": "el más capaz, el que más gasta", "strong": "capaz, también para lo difícil", "even": "suficiente y bastante rápido", "quick": "rápido, ahorra cuota"},
	Spare: "Para responder cuando se agote la cuota", SpareOff: "Esperar", SpareSub: "Esta IA escribe entonces las respuestas hasta que vuelva el cupo, y se te avisa de cada cambio. Lo que se dice en los chats le llega también a ella. Con «Esperar», las respuestas esperan al cupo",
	SpareNow: func(n string) string { return "Ahora " + n + " escribe las respuestas" }, SpareChat: func(n string) string { return "Que responda " + n + " si se agota el cupo" },
	SpareChatSub: func(n string) string {
		return "Si lo desactivas, nada de este chat llega a " + n + ". Se responde cuando vuelva el cupo"
	},
	Sort: "De quién es el mensaje", SortSub: "Si ninguna regla dice a qué sesión toca un mensaje directo de Lark, lo decide la IA. Los chats privados nunca van a una sesión de trabajo",
	Sorts: [3]string{"Entregar", "Avisar", "No"},
	Old:   old(" (es la %s)", " (es la %s; hace falta la %s o posterior)"),
	Spent: "Consumo de hoy", SpentNone: "Hoy aún no se ha preguntado a la IA", Week: "Últimos 7 días",
	SpentNote: "Solo lo que Shikigami pregunta a la IA en segundo plano. No cuenta las sesiones que abre o despierta ni lo leído de la caché.",
	SpentSub:  func(sum, top string) string { return sum + ", sobre todo en " + top },
	Times:     func(n int) string { return count(n, "pregunta", "preguntas") },
	Unsaid:    func(n int) string { return fmt.Sprintf(", sin datos de otras %d", n) },
	Unknown:   "consumo desconocido", Tokens: func(n int) string { return "unos " + inThousands(n, " mil", " M") + " tokens" },
	For: map[string]string{"reply": "respuestas", "learn": "conocer a tu gente", "follow": "seguimientos", "daily": "el informe diario", "dates": "fechas", "mail": "correo", "memory": "memoria", "sort": "asignar mensajes", "assistant": "el asistente", "front": "la recepción de grupos", "other": "otras cosas"},
}
