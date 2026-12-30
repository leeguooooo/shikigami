package words

import "strings"

// AI is what the app says of the program that reads and writes for the user.
type AI struct {
	// Which asks for one, Sub says what that means.
	Which, Sub                    string
	Ready, SignedOut, Here, Relay string
	None, NoneSub, Again          string
	Model, Use                    string
	Setting, SettingSub, Changed  string
	// Lacks says what keeps one from being used and what to do, by its Why.
	Lacks map[string]string
	// HowTo leads there from where it failed.
	HowTo string
	// Small has a smaller model sort and find.
	Small    string
	SmallSub func(model string) string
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
// is just AI.
func Named(text, ai string) string {
	if ai == "" {
		ai = "AI"
	}
	return strings.ReplaceAll(text, "{AI}", ai)
}

var aiZh = AI{
	Which: "用哪个 AI 来学习？", Sub: "聊天内容会交给它，用的是你在那里的额度。它只能读和回答，动不了你的电脑。",
	Ready: "已登录", SignedOut: "装了，还没登录", Here: "正在这台 Mac 上运行", Relay: "内容会转给下面选的模型",
	None: "没找到能用的 AI", NoneSub: "装好并登录 Claude Code、Codex、OpenCode、Pi 中的任何一个，或者打开 Ollama、LM Studio、magpie，再点「重新找」。", Again: "重新找",
	Model: "模型", Use: "用它学习",
	Setting: "用哪个 AI", SettingSub: "学习、拟回复、看邮件和认日程都用它。选 Claude Code 或 Codex 时，工具和邮件里新开的会话也用它", Changed: "已经换好",
	Lacks: map[string]string{
		"signin":   "{AI} 装了，还没登录。登录后点「重新找」。",
		"key":      "{AI} 缺 key：它的设置要从环境变量 {KEY} 里读，在你的登录 shell 里没找到。把它写进 shell 的启动文件（zsh 是 ~/.zshrc），再点「重新找」。",
		"keychain": "{AI} 的登录存在钥匙串里，式神用不了。单独给式神登录一次就行，你原来的登录不变。登录后点「重新找」。",
	},
	HowTo: "去设置",
	Small: "整理的活用小模型", SmallSub: func(m string) string {
		return "日报、认日程和看邮件用 " + m + "，省额度，偶尔会把「等对方回」记成「还在做」。替你回聊天的模型不变"
	},
}

var aiEn = AI{
	Which: "Which AI should learn?", Sub: "It gets the text of the chats, and your allowance there is used. It can only read and answer, and cannot touch your computer.",
	Ready: "Signed in", SignedOut: "Installed, not signed in", Here: "Running on this Mac", Relay: "Passes the text on to the model chosen below",
	None: "No AI found to use", NoneSub: "Install and sign in to any of Claude Code, Codex, OpenCode and Pi, or open Ollama, LM Studio or magpie. Then look again.", Again: "Look again",
	Model: "Model", Use: "Learn with it",
	Setting: "Which AI", SettingSub: "It learns, drafts replies, goes through mail and finds dates. Claude Code or Codex also runs the sessions opened from Tools and Mail", Changed: "Changed",
	Lacks: map[string]string{
		"signin":   "{AI} is installed and not signed in. Sign in, then look again.",
		"key":      "{AI} has no key: its settings take it from the variable {KEY}, which your login shell does not set. Put it into the file your shell starts with (~/.zshrc for zsh), then look again.",
		"keychain": "The sign-in of {AI} is in the keychain, where Shikigami cannot use it. Sign in once more for Shikigami alone; your own sign-in stays as it is. Then look again.",
	},
	HowTo: "Go to Settings",
	Small: "Small model for sorting", SmallSub: func(m string) string {
		return "The daily report, dates and mail use " + m + ". It saves allowance, and now and then notes “waiting for them” as “still going on”. Chat replies keep your model"
	},
}

var aiJa = AI{
	Which: "どの AI で学びますか？", Sub: "チャットの内容はその AI に渡り、そちらの利用枠を使います。読んで答えるだけで、パソコンの操作はできません。",
	Ready: "ログイン済み", SignedOut: "インストール済み、未ログイン", Here: "この Mac で動作中", Relay: "内容を下で選んだモデルに渡します",
	None: "使える AI が見つかりません", NoneSub: "Claude Code、Codex、OpenCode、Pi のどれかを入れてログインするか、Ollama、LM Studio、magpie を開いてから、もう一度探してください。", Again: "もう一度探す",
	Model: "モデル", Use: "これで学ぶ",
	Setting: "使う AI", SettingSub: "学習、返信の下書き、メールの確認、予定の検出に使います。Claude Code か Codex を選ぶと、ツールとメールから開くセッションにも使います", Changed: "切り替えました",
	Lacks: map[string]string{
		"signin":   "{AI} は入っていますが、ログインしていません。ログインしてから、もう一度探してください。",
		"key":      "{AI} のキーがありません。設定では環境変数 {KEY} から読みますが、ログインシェルにありません。シェルの起動ファイル（zsh なら ~/.zshrc）に書いてから、もう一度探してください。",
		"keychain": "{AI} のログインはキーチェーンにあり、式神からは使えません。式神専用にもう一度ログインしてください。元のログインはそのままです。終わったら、もう一度探してください。",
	},
	HowTo: "設定を開く",
	Small: "整理は小さいモデルで", SmallSub: func(m string) string {
		return "日報、予定の検出、メールの確認に " + m + " を使います。利用枠を節約できますが、「相手の返事待ち」を「進行中」とすることがあります。チャットの返信のモデルは変わりません"
	},
}

var aiEs = AI{
	Which: "¿Con qué IA aprender?", Sub: "Recibe el texto de los chats y gasta tu cuota allí. Solo puede leer y responder; no puede tocar tu ordenador.",
	Ready: "Sesión iniciada", SignedOut: "Instalada, sin sesión", Here: "En marcha en este Mac", Relay: "Pasa el texto al modelo elegido abajo",
	None: "No se encontró ninguna IA", NoneSub: "Instala Claude Code, Codex, OpenCode o Pi e inicia sesión, o abre Ollama, LM Studio o magpie. Después busca otra vez.", Again: "Buscar otra vez",
	Model: "Modelo", Use: "Aprender con ella",
	Setting: "Qué IA usar", SettingSub: "Aprende, redacta respuestas, revisa el correo y detecta fechas. Claude Code o Codex también lleva las sesiones que se abren desde Herramientas y Correo", Changed: "Cambiada",
	Lacks: map[string]string{
		"signin":   "{AI} está instalada, sin sesión iniciada. Inicia sesión y busca otra vez.",
		"key":      "A {AI} le falta la clave: su configuración la toma de la variable {KEY}, que tu shell de inicio no define. Ponla en el archivo de arranque del shell (~/.zshrc en zsh) y busca otra vez.",
		"keychain": "La sesión de {AI} está en el llavero y Shikigami no puede usarla. Inicia sesión otra vez solo para Shikigami; la tuya no cambia. Después busca otra vez.",
	},
	HowTo: "Ir a Ajustes",
	Small: "Modelo pequeño para ordenar", SmallSub: func(m string) string {
		return "El informe diario, las fechas y el correo usan " + m + ". Ahorra cuota; a veces anota «a la espera de respuesta» como «en curso». Las respuestas de chat siguen con tu modelo"
	},
}
