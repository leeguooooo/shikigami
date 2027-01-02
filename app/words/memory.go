package words

import (
	"strconv"
	"strings"
)

// Memory is what the page of it says: matters, and what belongs to them.
type Memory struct {
	PreviousPage, NextPage, HistoryTotal, HistoryLimited             string
	ActivityDate, ThisMonth, LastMonth, AllDates, PickDates, NoDates string
	PhoneSearch, PhoneWaiting                                        string
	PhoneAsk, PhoneScope, PhoneFind                                  string
	Title, Ask, Open, Settled, Where                                 string
	None, NoneSub, NoneWith                                          string
	With                                                             func(name string) string
	All                                                              string
	Waits                                                            func(name string) string
	Done, Going, Quiet                                               string
	Same, SameYes, SameNo, Split                                     string
	SplitDone, SameDone, OtherDone                                   string
	Came, Steps, People, Places                                      string
	ChatNewer, MeetingNewer, Related                                 string
	ChatChanged, MeetingChanged                                      string
	Sessions, Notes                                                  string
	Why                                                              map[string]string
	Kind                                                             map[string]string
	Cut, Rename, NewName, Save                                       string
	Forget, Back                                                     string
	Answer, Answering, NoAnswer                                      string
	From, Found, Weak, NotFound                                      string
	NoSecrets                                                        string
	Dates                                                            string
	OffAI, OffPaused, ChooseAI                                       string // why nothing new comes in
	// The map. Alone says why something has nothing around it, by its kind.
	Mention, Recent, Yours, Empty, Grows string
	More                                 func(n int) string
	Rest, Linked, FoundToo, Words        string
	Together                             func(n int) string
	In                                   func(n int, ago string) string
	Often                                func(with []string) string
	Story, CopyPath                      string
	NameWord, NameWordSub, DropWord      string
	AlsoCalled, PartWord                 string
	Dropped, PutBack                     string
	NamedWord, DroppedWord, KeptWord     string
	Alone                                map[string]string
	// On somebody's card: the way to the map, and why there is none. Sieves are
	// the kinds that the map can show alone, in the order of view.sieves.
	OpenMap, NoMap, Sieve string
	Sieves                [5]string
	Whence                Whence
}

// Whence says where something comes from. Heard is for what an AI made of a
// recording, and Nowhere for one without a place.
type Whence struct {
	From, Me, Nowhere, Heard, Report, Brought string
	Made                                      map[string]string
	About                                     func(at string) string
	More                                      func(n int) string
}

var memoryZh = Memory{
	PreviousPage: "上一页", NextPage: "下一页", HistoryTotal: "共 %d 件", HistoryLimited: "仅显示 %d / %d 件，更新式神可翻页", ActivityDate: "最近进展日期", ThisMonth: "本月", LastMonth: "上月", AllDates: "全部日期", PickDates: "选择起止日期。只看一天就点两次同一天。", NoDates: "这段时间没有进展",
	PhoneFind: "搜索", PhoneAsk: "搜索与提问", PhoneScope: "只查摘要，不传原话和录音。",
	PhoneSearch: "搜索事项和进展", PhoneWaiting: "等回复",
	Title: "记忆", Ask: "问一句，比如「退款那个超时最后怎么定的」", Open: "还没完的", Settled: "最近定下来的", Where: "每天从日报整理一次，只存在这台电脑上。",
	None: "还没有记下的事", NoneSub: "式神日报每天整理一次，有了日报，这里就会有。", NoneWith: "还没有相关的事",
	With: func(n string) string { return "和 " + n + " 有关的事" }, All: "看全部",
	Waits: func(n string) string { return "等 " + n }, Done: "办完了", Going: "还没完", Quiet: "有一阵没动静",
	Same: "这两件是同一件事吗？", SameYes: "是同一件", SameNo: "不是", Split: "拆开", SplitDone: "拆成两件了", SameDone: "合成一件了", OtherDone: "记住了，是两件事",
	ChatChanged: "同一项的说法有变化，以较晚的聊天为准。", MeetingChanged: "同一项的说法有变化，以较晚的会议纪要为准。",
	ChatNewer: "聊天在会后有了新进展，请核对两处说法。", MeetingNewer: "会议在聊天之后召开，请核对两处说法。", Related: "相关会议与聊天",
	Came: "定了什么", Steps: "来龙去脉", People: "涉及的人", Places: "在哪聊的", Sessions: "会话", Notes: "相关笔记",
	Why:  map[string]string{"attended": "纪要列为参会人", "assigned": "纪要里写的负责人", "with": "跟这个人聊的", "asked": "在这里聊过", "named": "这个人在聊天里", "worked": "是它做的", "cited": "会话里写到了这条笔记", "agreed": "在同一个聊天里说定的", "about": "说的是同一件事", "topic": "日报归在这一类", "given": "日报里说到", "project": "是这个项目的", "titled": "标题里就有", "written": "结果里写到"},
	Kind: map[string]string{"matter": "事", "person": "人", "session": "会话", "note": "笔记", "date": "日程", "word": "词", "project": "项目", "chat": "聊天", "recording": "录音"},
	Cut:  "断开", Rename: "改名", NewName: "新名字", Save: "保存", Forget: "忘掉", Back: "返回",
	Answer: "用一句话回答", Answering: "正在写…", NoAnswer: "找到的内容答不了这个问题。", From: "出自", Found: "找到的", Weak: "可能有关", NotFound: "没找到", NoSecrets: "密码和密钥不会记在这里。",
	Dates: "日程", OffAI: "日报没有开：还没有能用的 AI，所以这里不会更新。", OffPaused: "已全部暂停，日报也停了，这里不会更新。", ChooseAI: "选一个 AI",
	Mention: "提一件事，比如：退款超时", Recent: "记忆线索", Yours: "你的记忆", Empty: "这里还没有事。写好第一份日报后会有第一件，以后越连越多。", Grows: "每天的日报写好后，这里会多几件事和几个词。",
	More: func(n int) string { return "还有 " + strconv.Itoa(n) + " 个" }, Rest: "图上没画的", Linked: "连着的，和原因", FoundToo: "还找到这些", Words: "词",
	Together: func(n int) string { return "一起出现在 " + strconv.Itoa(n) + " 件事里" }, In: func(n int, ago string) string {
		return "在 " + strconv.Itoa(n) + " 件事里，最近一次是" + ago + "。"
	}, Often: func(w []string) string { return "常和「" + strings.Join(w, "」「") + "」一起出现。" },
	Story: "看经过", CopyPath: "复制路径", NameWord: "换个叫法", NameWordSub: "写成另一个已有的词，两个就并成一个。", DropWord: "不要这个词", AlsoCalled: "也叫", PartWord: "分开", Dropped: "不要的词", PutBack: "放回来",
	NamedWord: "换好了", DroppedWord: "以后不再出现", KeptWord: "已恢复",
	OpenMap: "打开图", NoMap: "日报里还没有跟这个人有关的事，有了就会画在这里。", Sieve: "只看", Sieves: [5]string{"全部", "没完的", "事", "人", "聊天和会话"},
	Alone: map[string]string{"matter": "这件事只有它自己：日报没写跟谁有关，别的事里也没有同样的词。", "person": "日报里还没有跟这个人有关的事，所以只有一个人。", "session": "日报里还没有这个会话做的事，所以只有它自己。", "note": "还没有会话写到过这条笔记，所以只有它自己。", "date": "还没有对得上这个日程的事，所以只有它自己。", "recording": "还没有跟这段录音连着的事，所以只有它自己。"},
	Whence: Whence{From: "来自", Me: "你", Nowhere: "不知道地点", Heard: "录音转文字后整理", Report: "式神日报", Brought: "导入",
		Made: map[string]string{"said": "原话", "ai": "AI 整理", "user": "你自己写的"}, About: func(at string) string { return at + " 左右" }, More: func(n int) string { return "另有 " + strconv.Itoa(n) + " 处" }},
}

var memoryEn = Memory{
	PreviousPage: "Previous", NextPage: "Next", HistoryTotal: "Total %d", HistoryLimited: "Showing %d of %d. Update Shikigami to see more.", ActivityDate: "Last activity", ThisMonth: "This month", LastMonth: "Last month", AllDates: "All dates", PickDates: "Choose a start and end date. For one day, select it twice.", NoDates: "No activity in this period",
	PhoneFind: "Search", PhoneAsk: "Search or ask", PhoneScope: "Only summaries are searched. Quotes and recordings stay on the Mac.",
	PhoneSearch: "Search topics and progress", PhoneWaiting: "Waiting",
	Title: "Memory", Ask: "Ask, such as “what did we decide about the refund timeout”", Open: "Still open", Settled: "Settled lately", Where: "Put together once a day from the daily report. It stays on this computer.",
	None: "Nothing kept yet", NoneSub: "It comes from the daily report, once a day.", NoneWith: "Nothing with them yet",
	With: func(n string) string { return "With " + n }, All: "See all",
	Waits: func(n string) string { return "Waiting for " + n }, Done: "Done", Going: "Still open", Quiet: "Nothing heard for a while",
	Same: "Are these the same matter?", SameYes: "The same", SameNo: "No, two", Split: "Split off", SplitDone: "It is a matter of its own now", SameDone: "They are one matter now", OtherDone: "Noted: two matters",
	ChatChanged: "The value changed. Use the later chat.", MeetingChanged: "The value changed. Use the later meeting notes.",
	ChatNewer: "The chat is more recent. Check how it differs from the meeting notes.", MeetingNewer: "The meeting is more recent. Check how its notes differ from the chat.", Related: "Related meetings and chat",
	Came: "What was decided", Steps: "How it went", People: "People", Places: "Where it was talked about", Sessions: "Sessions", Notes: "Notes",
	Why:  map[string]string{"attended": "Listed as attending", "assigned": "Named on a task in the meeting notes", "with": "You talked with them", "asked": "It was talked about here", "named": "They were in the chat", "worked": "It did the work", "cited": "A session wrote about this note", "agreed": "Agreed in the same chat", "about": "It is about the same thing", "topic": "The daily report files it under this", "given": "Named in the daily report", "project": "Part of this project", "titled": "In the title", "written": "In what came of it"},
	Kind: map[string]string{"matter": "Matter", "person": "Person", "session": "Session", "note": "Note", "date": "Date", "word": "Word", "project": "Project", "chat": "Chat", "recording": "Recording"},
	Cut:  "Unlink", Rename: "Rename", NewName: "New name", Save: "Save", Forget: "Forget", Back: "Back",
	Answer: "Answer in one sentence", Answering: "Writing…", NoAnswer: "What was found does not answer this.", From: "From", Found: "Found", Weak: "May be related", NotFound: "Nothing found", NoSecrets: "Passwords and keys are never kept here.",
	Dates: "Dates", OffAI: "The daily report is not on: there is no AI to use. Nothing new comes in here.", OffPaused: "Everything is paused, the daily report too. Nothing new comes in here.", ChooseAI: "Choose an AI",
	Mention: "Mention something, such as: refund timeout", Recent: "On your mind", Yours: "Your memory", Empty: "Nothing here yet. The first daily report brings the first matter, and more get linked from then on.", Grows: "Every daily report adds a few matters and words here.",
	More: func(n int) string { return strconv.Itoa(n) + " more" }, Rest: "Not on the map", Linked: "Linked, and why", FoundToo: "Found as well", Words: "Words",
	Together: func(n int) string { return "Together in " + strconv.Itoa(n) + " matters" }, In: func(n int, ago string) string {
		if n == 1 {
			return "In 1 matter, " + ago + "."
		}
		return "In " + strconv.Itoa(n) + " matters, last " + ago + "."
	}, Often: func(w []string) string { return "Often together with “" + strings.Join(w, "” and “") + "”." },
	Story: "How it went", CopyPath: "Copy path", NameWord: "Another name", NameWordSub: "Type another word that is here, and the two become one.", DropWord: "Drop this word", AlsoCalled: "Also called", PartWord: "Part", Dropped: "Words you dropped", PutBack: "Put back",
	NamedWord: "Renamed", DroppedWord: "It will not come up again", KeptWord: "Put back",
	OpenMap: "Open the map", NoMap: "No daily report has a matter with this person yet. Once one does, it is drawn here.", Sieve: "Show", Sieves: [5]string{"All", "Open", "Matters", "People", "Chats and sessions"},
	Alone: map[string]string{"matter": "It stands alone: the daily report names nobody with it, and no other matter has the same words.", "person": "No daily report has a matter with this person yet, so nothing is linked.", "session": "No daily report has work of this session yet, so nothing is linked.", "note": "No session has written about this note yet, so nothing is linked.", "date": "No matter fits this date yet, so nothing is linked.", "recording": "Nothing is linked to this recording yet."},
	Whence: Whence{From: "Where it comes from", Me: "you", Nowhere: "place not known", Heard: "from a recording, by AI", Report: "Daily report", Brought: "imported",
		Made: map[string]string{"said": "their words", "ai": "put together by AI", "user": "written by you"}, About: func(at string) string { return "about " + at }, More: func(n int) string { return strconv.Itoa(n) + " more" }},
}

var memoryJa = Memory{
	PreviousPage: "前のページ", NextPage: "次のページ", HistoryTotal: "全%d件", HistoryLimited: "%d件を表示中（全%d件）。続きを見るには式神を更新してください。", ActivityDate: "最終更新日", ThisMonth: "今月", LastMonth: "先月", AllDates: "全期間", PickDates: "開始日と終了日を選びます。1日だけなら同じ日を2回選びます。", NoDates: "この期間に更新はありません",
	PhoneFind: "検索", PhoneAsk: "検索・質問", PhoneScope: "要約だけを検索します。発言の原文や録音は送信しません。",
	PhoneSearch: "件名や経過を検索", PhoneWaiting: "返答待ち",
	Title: "記憶", Ask: "例：「返金のタイムアウトは結局どうなった？」", Open: "続いている件", Settled: "最近決まったこと", Where: "日報から 1 日 1 回まとめます。このパソコンにだけ保存します。",
	None: "まだ記録がありません", NoneSub: "日報ができると、ここに表示されます。", NoneWith: "この人に関する件はまだありません",
	With: func(n string) string { return n + "さんに関する件" }, All: "すべて見る",
	Waits: func(n string) string { return n + "待ち" }, Done: "完了", Going: "継続中", Quiet: "しばらく動きなし",
	Same: "この 2 つは同じ件ですか？", SameYes: "同じ件", SameNo: "別の件", Split: "切り離す", SplitDone: "別の件に分けました", SameDone: "1 つの件にまとめました", OtherDone: "別の件として覚えました",
	ChatChanged: "内容が変わりました。新しいチャットを優先してください。", MeetingChanged: "内容が変わりました。新しい議事録を優先してください。",
	ChatNewer: "チャットの方が新しいです。議事録との違いを確認してください。", MeetingNewer: "会議の方が新しいです。チャットとの違いを確認してください。", Related: "関連する会議とチャット",
	Came: "決まったこと", Steps: "これまでの流れ", People: "関係する人", Places: "話した場所", Sessions: "セッション", Notes: "関連するメモ",
	Why:  map[string]string{"attended": "参加者として記載", "assigned": "議事録に記載された担当者", "with": "この人と話しました", "asked": "ここで話しました", "named": "チャットにいました", "worked": "作業をしました", "cited": "セッションがこのメモに触れました", "agreed": "同じチャットで決まりました", "about": "同じ件についてです", "topic": "日報でこの分類です", "given": "日報に出てきました", "project": "このプロジェクトの件です", "titled": "件名に入っています", "written": "結果に書いてあります"},
	Kind: map[string]string{"matter": "件名", "person": "ひと", "session": "セッション", "note": "メモ", "date": "予定", "word": "言葉", "project": "プロジェクト", "chat": "チャット", "recording": "録音"},
	Cut:  "つながりを外す", Rename: "名前を変える", NewName: "新しい名前", Save: "保存する", Forget: "忘れる", Back: "戻る",
	Answer: "一文で答える", Answering: "書いています…", NoAnswer: "見つかった内容では答えられません。", From: "出典", Found: "見つかったもの", Weak: "関係がありそうなもの", NotFound: "見つかりませんでした", NoSecrets: "パスワードや鍵は、ここには記録しません。",
	Dates: "予定", OffAI: "日報はオンになっていません。使える AI がないため、ここは更新されません。", OffPaused: "すべて一時停止中です。日報も止まり、ここは更新されません。", ChooseAI: "AI を選ぶ",
	Mention: "思い出したいこと。例：返金のタイムアウト", Recent: "記憶の手がかり", Yours: "あなたの記憶", Empty: "まだ何もありません。最初の日報ができると 1 件目が入り、その後つながっていきます。", Grows: "日報ができるたびに、件と言葉が増えます。",
	More: func(n int) string { return "ほか " + strconv.Itoa(n) + " 件" }, Rest: "図にないもの", Linked: "つながりと理由", FoundToo: "ほかに見つかったもの", Words: "言葉",
	Together: func(n int) string { return strconv.Itoa(n) + " 件に一緒に出てきます" }, In: func(n int, ago string) string {
		return strconv.Itoa(n) + " 件に出てきます。最近は" + ago + "です。"
	}, Often: func(w []string) string {
		return "「" + strings.Join(w, "」「") + "」とよく一緒に出てきます。"
	},
	Story: "流れを見る", CopyPath: "パスをコピー", NameWord: "別の呼び方", NameWordSub: "すでにある言葉を入れると、1 つにまとまります。", DropWord: "この言葉を外す", AlsoCalled: "別の呼び方", PartWord: "分ける", Dropped: "外した言葉", PutBack: "戻す",
	NamedWord: "呼び方を変えました", DroppedWord: "今後は表示しません", KeptWord: "元に戻しました",
	OpenMap: "図を開く", NoMap: "この人に関する件は、まだ日報にありません。出てくると、ここに図で表示します。", Sieve: "表示", Sieves: [5]string{"すべて", "未完了", "件", "人", "チャットとセッション"},
	Alone: map[string]string{"matter": "この件だけです。日報に関係する人がなく、同じ言葉のある件もありません。", "person": "この人に関する件は、まだ日報にありません。", "session": "このセッションの作業は、まだ日報にありません。", "note": "このメモに触れたセッションは、まだありません。", "date": "この予定に合う件は、まだありません。", "recording": "この録音につながる件は、まだありません。"},
	Whence: Whence{From: "出典", Me: "あなた", Nowhere: "場所は不明", Heard: "録音の文字起こしから整理", Report: "式神日報", Brought: "取り込み",
		Made: map[string]string{"said": "発言のまま", "ai": "AI が整理", "user": "あなたが書いた"}, About: func(at string) string { return at + " ごろ" }, More: func(n int) string { return "ほか " + strconv.Itoa(n) + " か所" }},
}

var memoryEs = Memory{
	PreviousPage: "Anterior", NextPage: "Siguiente", HistoryTotal: "Total %d", HistoryLimited: "Se muestran %d de %d. Actualiza Shikigami para ver más.", ActivityDate: "Última actividad", ThisMonth: "Este mes", LastMonth: "Mes pasado", AllDates: "Todas las fechas", PickDates: "Elige el inicio y el fin. Para un solo día, selecciónalo dos veces.", NoDates: "Sin actividad en este período",
	PhoneFind: "Buscar", PhoneAsk: "Buscar o preguntar", PhoneScope: "Solo se consultan resúmenes. Las citas y grabaciones se quedan en el Mac.",
	PhoneSearch: "Buscar asuntos y avances", PhoneWaiting: "En espera",
	Title: "Memoria", Ask: "Pregunta, por ejemplo «¿qué decidimos sobre los reembolsos?»", Open: "Sin terminar", Settled: "Decidido hace poco", Where: "Se prepara una vez al día a partir del informe diario. No sale de este ordenador.",
	None: "Aún no hay nada guardado", NoneSub: "Sale del informe diario, una vez al día.", NoneWith: "Aún no hay nada con esta persona",
	With: func(n string) string { return "Con " + n }, All: "Ver todo",
	Waits: func(n string) string { return "Espera a " + n }, Done: "Terminado", Going: "Sin terminar", Quiet: "Sin novedades desde hace tiempo",
	Same: "¿Son el mismo asunto?", SameYes: "Es el mismo", SameNo: "No, son dos", Split: "Separar", SplitDone: "Ahora es un asunto aparte", SameDone: "Ahora son un solo asunto", OtherDone: "Anotado: son dos asuntos",
	ChatChanged: "El valor cambió. Usa el chat más reciente.", MeetingChanged: "El valor cambió. Usa las notas de la reunión más reciente.",
	ChatNewer: "El chat es más reciente. Revisa las diferencias con las notas de la reunión.", MeetingNewer: "La reunión es más reciente. Revisa las diferencias con el chat.", Related: "Reuniones y chat relacionados",
	Came: "Qué se decidió", Steps: "Cómo fue", People: "Personas", Places: "Dónde se habló", Sessions: "Sesiones", Notes: "Notas",
	Why:  map[string]string{"attended": "Figura como asistente", "assigned": "Responsable de una tarea según el acta", "with": "Se habló con esta persona", "asked": "Se habló aquí", "named": "Estaba en el chat", "worked": "Hizo el trabajo", "cited": "Una sesión escribió sobre esta nota", "agreed": "Se acordó en el mismo chat", "about": "Trata de lo mismo", "topic": "El informe diario lo clasifica así", "given": "Aparece en el informe diario", "project": "Es de este proyecto", "titled": "Está en el título", "written": "Está en el resultado"},
	Kind: map[string]string{"matter": "Asunto", "person": "Persona", "session": "Sesión", "note": "Nota", "date": "Fecha", "word": "Palabra", "project": "Proyecto", "chat": "Chat", "recording": "Grabación"},
	Cut:  "Separar", Rename: "Cambiar nombre", NewName: "Nombre nuevo", Save: "Guardar", Forget: "Olvidar", Back: "Volver",
	Answer: "Responder en una frase", Answering: "Escribiendo…", NoAnswer: "Lo encontrado no responde a esto.", From: "De", Found: "Encontrado", Weak: "Puede tener que ver", NotFound: "No se ha encontrado nada", NoSecrets: "Aquí nunca se guardan contraseñas ni claves.",
	Dates: "Fechas", OffAI: "El informe diario no está activo: no hay ninguna IA disponible. Aquí no entra nada nuevo.", OffPaused: "Todo está en pausa, también el informe diario. Aquí no entra nada nuevo.", ChooseAI: "Elegir una IA",
	Mention: "Menciona algo, por ejemplo: reembolsos", Recent: "Pistas de memoria", Yours: "Tu memoria", Empty: "Aún no hay nada. El primer informe diario trae el primer asunto, y a partir de ahí se van enlazando más.", Grows: "Cada informe diario añade aquí algunos asuntos y palabras.",
	More: func(n int) string { return strconv.Itoa(n) + " más" }, Rest: "Fuera del mapa", Linked: "Enlaces y motivo", FoundToo: "También encontrado", Words: "Palabras",
	Together: func(n int) string { return "Juntos en " + strconv.Itoa(n) + " asuntos" }, In: func(n int, ago string) string {
		if n == 1 {
			return "En 1 asunto, " + ago + "."
		}
		return "En " + strconv.Itoa(n) + " asuntos, el último " + ago + "."
	}, Often: func(w []string) string { return "A menudo junto a «" + strings.Join(w, "» y «") + "»." },
	Story: "Cómo fue", CopyPath: "Copiar ruta", NameWord: "Otro nombre", NameWordSub: "Escribe otra palabra que ya esté aquí y las dos serán una.", DropWord: "Quitar palabra", AlsoCalled: "También llamado", PartWord: "Separar", Dropped: "Palabras quitadas", PutBack: "Recuperar",
	NamedWord: "Nombre cambiado", DroppedWord: "No volverá a aparecer", KeptWord: "Recuperado",
	OpenMap: "Abrir el mapa", NoMap: "Ningún informe diario tiene aún un asunto con esta persona. Cuando lo haya, se dibuja aquí.", Sieve: "Mostrar", Sieves: [5]string{"Todo", "Sin terminar", "Asuntos", "Personas", "Chats y sesiones"},
	Alone: map[string]string{"matter": "Está solo: el informe diario no nombra a nadie y ningún otro asunto tiene las mismas palabras.", "person": "Ningún informe diario tiene aún un asunto con esta persona.", "session": "Ningún informe diario tiene aún trabajo de esta sesión.", "note": "Ninguna sesión ha escrito aún sobre esta nota.", "date": "Ningún asunto encaja aún con esta fecha.", "recording": "Aún no hay nada enlazado con esta grabación."},
	Whence: Whence{From: "De dónde sale", Me: "tú", Nowhere: "lugar desconocido", Heard: "de una grabación, por IA", Report: "Informe diario", Brought: "importado",
		Made: map[string]string{"said": "palabras textuales", "ai": "resumido por IA", "user": "escrito por ti"}, About: func(at string) string { return "aprox. " + at }, More: func(n int) string { return strconv.Itoa(n) + " más" }},
}
