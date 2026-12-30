package words

// Calendars is what the app says of the days of colleagues. What stands in them
// is put into words by the service.
type Calendars struct {
	Title, Sub, Today string
	Add, Drop, Whole  string
	// Nobody stands where only the user's own day shows.
	Nobody string
	// Taken is a time without a title.
	Taken string
	// Shelf is which calendar of this Mac is theirs.
	Shelf, NoShelf string
}

var calendarsZh = Calendars{
	Title: "今天谁在忙", Sub: "只有对方本来就对你开放的，才看得到。有颜色的时段是有安排", Today: "今天",
	Add: "加一位同事…", Drop: "不再显示", Whole: "全天", Nobody: "常联系的同事，日历上有安排的会出现在这里。也可以自己加", Taken: "有安排",
	Shelf: "Mac 上的共享日历", NoShelf: "没有",
}

var calendarsEn = Calendars{
	Title: "Who is busy today", Sub: "Only what they already let you see. The coloured parts are taken", Today: "Today",
	Add: "Add a colleague…", Drop: "Stop showing", Whole: "All day", Nobody: "Colleagues you talk to often appear here when their calendar has something in it. You can also add them", Taken: "Taken",
	Shelf: "Shared on this Mac", NoShelf: "None",
}

var calendarsJa = Calendars{
	Title: "今日の空き状況", Sub: "相手があなたに公開している範囲だけです。色のついた部分は予定あり", Today: "今日",
	Add: "同僚を追加…", Drop: "表示しない", Whole: "終日", Nobody: "よく話す同僚のうち、カレンダーに予定がある人がここに出ます。自分で追加もできます", Taken: "予定あり",
	Shelf: "Mac の共有カレンダー", NoShelf: "なし",
}

var calendarsEs = Calendars{
	Title: "Quién está ocupado hoy", Sub: "Solo lo que ya te dejan ver. Lo coloreado está ocupado", Today: "Hoy",
	Add: "Añadir a alguien…", Drop: "Dejar de mostrar", Whole: "Todo el día", Nobody: "Aquí salen los compañeros con quienes más hablas si su calendario tiene algo. También puedes añadirlos", Taken: "Ocupado",
	Shelf: "Compartido en este Mac", NoShelf: "Ninguno",
}
