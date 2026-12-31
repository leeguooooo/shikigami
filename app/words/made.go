package words

import "strconv"

// Made is what the page about the programs and packages says.
type Made struct {
	Title, Sub, See, Back      string
	Ours, Others, Here, Absent string
	Tools, ToolsSub, OpenTools string
	Built, BuiltSub, Find      string
	BuiltN                     func(n int) string
	// In says where a package is, by app, phone and command.
	In                     map[string]string
	Page, Project, Changes string
	Report, Open           string
}

var madeZh = Made{
	Title: "用到的技术", Sub: "和式神一起干活的工具，还有内置的开源软件和许可", See: "看看", Back: "返回",
	Ours: "和式神一起干活的：我们做的", Others: "和式神一起干活的：别人做的", Here: "已装", Absent: "没装",
	Tools: "安装和更新", ToolsSub: "在「工具」页里装，也在那里更新", OpenTools: "去「工具」页",
	Built: "内置的开源软件", BuiltSub: "都是别人做的，点进去看每个的许可原文", Find: "搜名字或许可",
	BuiltN: func(n int) string { return "内置的开源软件 " + strconv.Itoa(n) + " 个" },
	In:     map[string]string{"app": "桌面 App", "phone": "手机 App", "command": "命令行"},
	Page:   "项目主页", Project: "式神的源码", Changes: "更新记录", Report: "报问题", Open: "打开",
}

var madeEn = Made{
	Title: "What it is made with", Sub: "The programs Shikigami works with, and the open source inside it with its licences", See: "Look", Back: "Back",
	Ours: "Works with: made by us", Others: "Works with: made by others", Here: "Installed", Absent: "Not installed",
	Tools: "Install and update", ToolsSub: "That is done on the Tools page", OpenTools: "Open Tools",
	Built: "Open source inside", BuiltSub: "All made by others. Each with its licence", Find: "Search by name or licence",
	BuiltN: func(n int) string { return "Open source inside: " + strconv.Itoa(n) },
	In:     map[string]string{"app": "desktop app", "phone": "phone app", "command": "command line"},
	Page:   "Project page", Project: "Source code of Shikigami", Changes: "Release notes", Report: "Report a problem", Open: "Open",
}

var madeJa = Made{
	Title: "使っている技術", Sub: "式神と一緒に動くツールと、組み込まれたオープンソースのライセンス", See: "見る", Back: "戻る",
	Ours: "一緒に動くツール：自作", Others: "一緒に動くツール：他の作者", Here: "インストール済み", Absent: "未インストール",
	Tools: "インストールと更新", ToolsSub: "「ツール」ページで行います", OpenTools: "「ツール」を開く",
	Built: "組み込みのオープンソース", BuiltSub: "すべて他の作者によるもので、それぞれライセンスの原文を読めます", Find: "名前かライセンスで検索",
	BuiltN: func(n int) string { return "組み込みのオープンソース " + strconv.Itoa(n) + " 個" },
	In:     map[string]string{"app": "デスクトップアプリ", "phone": "スマホアプリ", "command": "コマンド"},
	Page:   "プロジェクトのページ", Project: "式神のソースコード", Changes: "更新履歴", Report: "問題を報告", Open: "開く",
}

var madeEs = Made{
	Title: "Con qué está hecho", Sub: "Los programas con los que trabaja Shikigami y el código abierto que lleva dentro, con sus licencias", See: "Ver", Back: "Volver",
	Ours: "Trabaja con: hecho por nosotros", Others: "Trabaja con: hecho por otros", Here: "Instalado", Absent: "Sin instalar",
	Tools: "Instalar y actualizar", ToolsSub: "Se hace en la página Herramientas", OpenTools: "Abrir Herramientas",
	Built: "Código abierto incluido", BuiltSub: "Todo de otros autores, cada uno con su licencia", Find: "Buscar por nombre o licencia",
	BuiltN: func(n int) string { return "Paquetes de código abierto: " + strconv.Itoa(n) },
	In:     map[string]string{"app": "app de escritorio", "phone": "app del móvil", "command": "línea de comandos"},
	Page:   "Página del proyecto", Project: "Código fuente de Shikigami", Changes: "Novedades", Report: "Informar de un problema", Open: "Abrir",
}
