package words

import "fmt"

// Talks are the words of the page of chats: who answers where, and giving a
// chat to another session.
type Talks struct {
	All, OnCall, Nobody, NewHand, Waits, Working, Idle string
	Find, FindHand, FindOld, Filter                    string
	// Asks comes before what a session needs from the user, Need in its band.
	Asks                func(what string) string
	Need, Folded, Other string
	// Matter is one whose title this device does not get.
	Matter  func(n int) string
	TheyOwe func(name string) string
	WeOwe   string
	You     string
	// Head is who owns a group.
	Head            func(name string) string
	Paused, Careful string
	Closed          func(name string) string
	Reopen          string
	After           func(name string) string
	Now, Opening    string
	Gave            func(chat, to string) string
	// Same: it was theirs already.
	Same               func(chat, to string) string
	Told, Then, Mover  string
	Life               Question
	Apart              string
	Empty, EmptySub    string
	Copy, Rest, NewHow string
	Who                func(chat, name string) string
	// What became of the last message, and the steps that led there.
	Did, Not                              string
	Began, Anew, Kept, Sent, Quiet, Yours string
	Calm                                  string // it can wait, so it goes out a little later
	Lost, NoSteps, Reading                string
	Needed, NeededSub, Answer             string
}

var talksZh = Talks{
	All: "全部聊天", OnCall: "式神自己回", Nobody: "没人回", NewHand: "新会话", Waits: "等你", Working: "在做", Idle: "空着",
	Find: "搜聊天", FindHand: "搜会话", FindOld: "找会话，关掉的也在", Filter: "只看人或群",
	Asks: func(x string) string { return "等你：" + x }, Need: "要你答：", Folded: "空着的", Other: "其他事",
	Matter: func(n int) string { return fmt.Sprintf("第 %d 件", n) }, TheyOwe: func(n string) string { return "等" + setOff(n) + "回" }, WeOwe: "该我们回了",
	Head: named("群主 %s"),
	You:  "你：", Paused: "已暂停", Careful: "先给我看", Closed: func(n string) string { return n + " · 已关闭" }, Reopen: "重新打开",
	After: func(n string) string { return "回完就换给" + setOff(n) }, Now: "现在就换", Opening: "正在开新会话",
	Same: func(c, to string) string { return "「" + c + "」现在就归" + setOff(to) + "，没有改动" },
	Gave: func(c, to string) string { return "「" + c + "」换给" + setOff(to) + "了" }, Told: "撤销能换回来。已经告诉那个会话的内容收不回。", Then: "它正在忙，做完这一轮就换", Mover: "换会话",
	Life:  Question{Title: named("把和「%s」的私聊交给这个会话？"), Body: body("这是私人聊天，这个会话会读到里面的内容。也可以单独开一个会话来回。"), Yes: "交给它"},
	Apart: "单独开一个", Empty: "这里没有聊天", EmptySub: "把一个聊天拖到左边的会话上，就由它来回", Copy: "复制打开命令", Rest: "其他设置", NewHow: "把一个聊天拖到这里，会开一个新会话来回它",
	Who: func(c, n string) string { return c + "：" + n + "，点开可以换" },
	Did: "回了", Not: "没回", Began: "开始写回复", Anew: "聊天又有新内容，重新写", Kept: "暂时发不出去，过会儿再试", Calm: "不急，隔几分钟再发", Sent: "发出", Quiet: "不用回，没有发消息", Yours: "你自己回了，这里先不插话",
	Lost: "原文现在读不到", NoSteps: "这一条没有记录", Reading: "正在读聊天", Needed: "这条应该回", NeededSub: "写一份草稿给你看，不会直接发", Answer: "去回",
}

// setOff sets a name apart from the Chinese around it where it begins and ends
// in Latin letters or digits.
func setOff(n string) string {
	latin := func(r rune) bool { return r < 0x250 && r != ' ' }
	r := []rune(n)
	if len(r) == 0 {
		return n
	}
	if latin(r[0]) {
		n = " " + n
	}
	if latin(r[len(r)-1]) {
		n += " "
	}
	return n
}

var talksEn = Talks{
	All: "All chats", OnCall: "On-call", Nobody: "Nobody", NewHand: "New session", Waits: "Needs you", Working: "Working", Idle: "Idle",
	Find: "Search chats", FindHand: "Search sessions", FindOld: "Find a session, closed ones too", Filter: "Only people or groups",
	Asks: func(x string) string { return "Needs you: " + x }, Need: "Needs your answer: ", Folded: "Idle", Other: "Everything else",
	Matter: func(n int) string { return fmt.Sprintf("Matter %d", n) }, TheyOwe: func(n string) string { return "Waiting for " + n }, WeOwe: "Our turn to answer",
	Head: named("owned by %s"),
	You:  "You: ", Paused: "Paused", Careful: "Shown to you first", Closed: func(n string) string { return n + " · closed" }, Reopen: "Reopen",
	After: func(n string) string { return "Goes to " + n + " after this turn" }, Now: "Move now", Opening: "Opening a new session",
	Same: func(c, to string) string { return "“" + c + "” is with " + to + " already. Nothing changed" },
	Gave: func(c, to string) string { return "“" + c + "” went to " + to }, Told: "Undo moves it back. What that session was told stays with it.", Then: "The session is busy. The chat moves after this turn.", Mover: "Change session",
	Life:  Question{Title: named("Give your chat with “%s” to this session?"), Body: body("This is a private chat, and the session will read what is in it. You can also open a session just for this chat."), Yes: "Give it"},
	Apart: "Open a separate one", Empty: "No chats here", EmptySub: "Drag a chat onto a session on the left, and that session answers it", Copy: "Copy the command to open it", Rest: "Other settings", NewHow: "Drag a chat here to open a new session for it",
	Who: func(c, n string) string { return c + ", answered by " + n + ", press to change" },
	Did: "Answered", Not: "Not answered", Began: "A reply was begun", Anew: "The chat went on, so it was written again", Kept: "It could not go out yet, tried again later", Calm: "It can wait, so it goes out in a few minutes", Sent: "Sent", Quiet: "No answer needed, nothing was sent", Yours: "You answered yourself, on-call held back",
	Lost: "The original message cannot be read now", NoSteps: "Nothing is recorded for this message", Reading: "Reading the chat", Needed: "Should be answered", NeededSub: "Writes a draft for you to read. Nothing is sent", Answer: "Answer",
}

var talksJa = Talks{
	All: "すべてのチャット", OnCall: "式神が返信", Nobody: "担当なし", NewHand: "新しいセッション", Waits: "返答待ち", Working: "作業中", Idle: "待機中",
	Find: "チャットを検索", FindHand: "セッションを検索", FindOld: "セッションを探す（終了したものも）", Filter: "人かグループだけ表示",
	Asks: func(x string) string { return "返答待ち：" + x }, Need: "返答が必要：", Folded: "待機中", Other: "その他",
	Matter: func(n int) string { return fmt.Sprintf("%d 件目", n) }, TheyOwe: func(n string) string { return n + "さんの返信待ち" }, WeOwe: "こちらが返信する番",
	Head: named("オーナー：%s"),
	You:  "自分：", Paused: "一時停止", Careful: "送信前に確認", Closed: func(n string) string { return n + " · 終了" }, Reopen: "開き直す",
	After: func(n string) string { return "作業後に" + n + "へ" }, Now: "今すぐ変更", Opening: "新しいセッションを起動中",
	Same: func(c, to string) string {
		return "「" + c + "」の担当はすでに" + to + "です。何も変えていません"
	},
	Gave: func(c, to string) string { return "「" + c + "」の担当を" + to + "に変えました" }, Told: "取り消すと元に戻ります。そのセッションに伝えた内容は残ります。", Then: "作業中のため、この作業が終わると変わります", Mover: "担当を変更",
	Life:  Question{Title: named("「%s」との個人チャットをこのセッションに任せますか？"), Body: body("個人的なチャットです。このセッションが内容を読みます。専用のセッションを開くこともできます。"), Yes: "任せる"},
	Apart: "専用のものを開く", Empty: "チャットはありません", EmptySub: "チャットを左のセッションにドラッグすると、そのセッションが返信します", Copy: "開くコマンドをコピー", Rest: "その他の設定", NewHow: "チャットをここにドラッグすると、専用の新しいセッションが開きます",
	Who: func(c, n string) string { return c + "、担当は" + n + "、押すと変更" },
	Did: "返信済み", Not: "返信なし", Began: "返信を書き始めました", Anew: "会話が進んだため、書き直しました", Kept: "まだ送れないため、後でもう一度送ります", Calm: "急ぎではないため、数分後に送ります", Sent: "送信", Quiet: "返信は不要で、何も送っていません", Yours: "ご自身で返信したため、控えています",
	Lost: "元のメッセージは今は読めません", NoSteps: "この件の記録はありません", Reading: "チャットを読んでいます", Needed: "返信が必要", NeededSub: "下書きを作ってお見せします。送信はしません", Answer: "返信する",
}

var talksEs = Talks{
	All: "Todos los chats", OnCall: "Shikigami", Nobody: "Nadie", NewHand: "Sesión nueva", Waits: "Te espera", Working: "Trabajando", Idle: "Libre",
	Find: "Buscar chats", FindHand: "Buscar sesiones", FindOld: "Buscar una sesión, también cerradas", Filter: "Solo personas o grupos",
	Asks: func(x string) string { return "Te espera: " + x }, Need: "Falta tu respuesta: ", Folded: "Libres", Other: "Todo lo demás",
	Matter: func(n int) string { return fmt.Sprintf("Asunto %d", n) }, TheyOwe: func(n string) string { return "Falta que responda " + n }, WeOwe: "Nos toca responder",
	Head: named("de %s"),
	You:  "Tú: ", Paused: "En pausa", Careful: "Lo ves antes", Closed: func(n string) string { return n + " · cerrada" }, Reopen: "Reabrir",
	After: func(n string) string { return "Pasará a " + n + " al acabar" }, Now: "Cambiar ya", Opening: "Abriendo una sesión nueva",
	Same: func(c, to string) string { return "«" + c + "» ya está con " + to + ". No ha cambiado nada" },
	Gave: func(c, to string) string { return "«" + c + "» pasa a " + to }, Told: "Al deshacer vuelve atrás. Lo que ya se contó a esa sesión se queda en ella.", Then: "La sesión está ocupada. El chat cambia cuando acabe.", Mover: "Cambiar de sesión",
	Life:  Question{Title: named("¿Dar a esta sesión tu chat con «%s»?"), Body: body("Es un chat privado y la sesión leerá su contenido. También puedes abrir una sesión solo para este chat."), Yes: "Dárselo"},
	Apart: "Abrir una aparte", Empty: "Aquí no hay chats", EmptySub: "Arrastra un chat a una sesión de la izquierda y ella responderá", Copy: "Copiar el comando para abrirla", Rest: "Otros ajustes", NewHow: "Arrastra aquí un chat y se abrirá una sesión nueva para él",
	Who: func(c, n string) string { return c + ", responde " + n + ", pulsa para cambiar" },
	Did: "Respondido", Not: "Sin responder", Began: "Se empezó una respuesta", Anew: "El chat siguió y se escribió de nuevo", Kept: "Aún no se pudo enviar, se intenta más tarde", Calm: "No corre prisa: sale en unos minutos", Sent: "Enviado", Quiet: "No hacía falta responder y no se envió nada", Yours: "Respondiste tú, aquí no se interviene",
	Lost: "El mensaje original no se puede leer ahora", NoSteps: "No hay registro de este mensaje", Reading: "Leyendo el chat", Needed: "Debía responderse", NeededSub: "Escribe un borrador para que lo leas. No se envía nada", Answer: "Responder",
}
