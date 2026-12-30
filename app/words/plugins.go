package words

// Plugins is what the page of tools says of the programs that the user added.
type Plugins struct {
	Title, Ready, Off, OffSub, Broken, When string
	Runs, NoRuns, See, Hide, Loading        string
	// Theirs says whose words a result is, and Nothing that it has none.
	Theirs, Nothing, Damaged, Footer string
	States                           map[string]string
}

var pluginsZh = Plugins{
	Title: "我的插件", Ready: "可以用", Off: "已停用", OffSub: "它和你添加时不一样了。看过之后，在你自己的终端里重新添加。", Broken: "插件清单读不出来。在终端里运行 shikigami plugin list 看看原因。", When: "适用：",
	Runs: "最近运行", NoRuns: "还没有运行过。", See: "看结果", Hide: "收起", Loading: "正在读…",
	Theirs: "这是插件写的，式神没有核对过。", Nothing: "交回的结果是空的。", Damaged: "这条记录读不出来",
	Footer: "这里只能看。添加和删除在你自己的终端里：shikigami plugin。每次运行都会先问你。",
	States: map[string]string{"starting": "正在启动", "accepted": "等它交回", "completed": "做完了", "failed": "没做成", "unknown": "不确定有没有启动", "damaged": "记录坏了"},
}

var pluginsEn = Plugins{
	Title: "Your plugins", Ready: "Ready", Off: "Off", OffSub: "It is not what you added any more. Look at it, then add it again in your own terminal.", Broken: "The list of plugins cannot be read. Run shikigami plugin list in a terminal to see why.", When: "For: ",
	Runs: "Last runs", NoRuns: "It has not run yet.", See: "See the result", Hide: "Hide", Loading: "Reading…",
	Theirs: "Written by the plugin. Shikigami has not checked it.", Nothing: "What came back is empty.", Damaged: "This record cannot be read",
	Footer: "Only to look at. Add and remove them in your own terminal: shikigami plugin. Every run asks you first.",
	States: map[string]string{"starting": "Starting", "accepted": "No result yet", "completed": "Done", "failed": "Failed", "unknown": "Not clear whether it started", "damaged": "Damaged"},
}

var pluginsJa = Plugins{
	Title: "追加したプラグイン", Ready: "使えます", Off: "無効", OffSub: "追加したときと内容が変わっています。確認してから、ご自分のターミナルで追加し直してください。", Broken: "プラグインの一覧を読み込めません。ターミナルで shikigami plugin list を実行すると原因がわかります。", When: "使う場面：",
	Runs: "最近の実行", NoRuns: "まだ実行していません。", See: "結果を見る", Hide: "閉じる", Loading: "読み込んでいます…",
	Theirs: "プラグインが書いた内容です。式神は確認していません。", Nothing: "返ってきた結果は空です。", Damaged: "この記録は読み込めません",
	Footer: "ここでは見るだけです。追加と削除はご自分のターミナルで：shikigami plugin。実行のたびに確認します。",
	States: map[string]string{"starting": "起動中", "accepted": "結果待ち", "completed": "完了", "failed": "失敗", "unknown": "起動したか不明", "damaged": "記録の破損"},
}

var pluginsEs = Plugins{
	Title: "Tus plugins", Ready: "Listo", Off: "Desactivado", OffSub: "Ya no es el que añadiste. Revísalo y vuelve a añadirlo en tu propio terminal.", Broken: "No se puede leer la lista de plugins. Ejecuta shikigami plugin list en un terminal para ver por qué.", When: "Para: ",
	Runs: "Últimas ejecuciones", NoRuns: "Aún no se ha ejecutado.", See: "Ver el resultado", Hide: "Ocultar", Loading: "Leyendo…",
	Theirs: "Lo escribió el plugin. Shikigami no lo ha comprobado.", Nothing: "Lo que devolvió está vacío.", Damaged: "Este registro no se puede leer",
	Footer: "Aquí solo se miran. Añádelos y quítalos en tu propio terminal: shikigami plugin. Cada ejecución te pregunta antes.",
	States: map[string]string{"starting": "Arrancando", "accepted": "Sin resultado aún", "completed": "Hecho", "failed": "Falló", "unknown": "No está claro si arrancó", "damaged": "Dañado"},
}
