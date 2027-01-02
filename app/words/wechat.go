package words

// WeChatNews tells those who connected WeChat before the app said so what it
// means for their account.
type WeChatNews struct{ Title, Text, Look, OK string }

// WeChatSteps is what the first use of WeChat waits for, and what to press. At
// goes by the steps of desk.Connection.
type WeChatSteps struct {
	At            map[string]string
	Apply, Stuck  string
	Scan          string
	Held, HeldSub string
	Advice        string
	Advised       []string
}

var weChatStepsZh = WeChatSteps{
	At: map[string]string{
		"code":  "还没有激活码。点「去申请」，在 Telegram 里先关注频道 t.me/wechatuse，再私聊机器人，写一句个人用途。审核是人工的，要 1 到 24 小时。收到后点「继续设置」填进去",
		"renew": "激活码到期了，现在没有人回。点「继续设置」看怎么续期",
		"copy":  "激活码有了，还差专用微信。点「继续设置」，会接着装好",
		"shut":  "专用微信关着，现在没有人回。点「打开微信」，登录好会自动连上",
		"scan":  "专用微信已打开，尚未确认登录状态。看到二维码后，用手机扫码。登录好会自动连上。提示「版本过低」或一直登不上，点「登不上」",

		"components":           "系统组件尚未就绪。点「继续设置」检查并安装所需组件",
		"system_authorization": "macOS 开发者工具授权未完成。点「继续设置」，按系统提示确认",
		"runtime_custody":      "Python 读取组件未通过检查。点「继续设置」查看修复步骤",
		"permissions":          "微信工具需要辅助功能权限。点「继续设置」查看需要授权的项目",
		"service":              "暂时无法确认微信工具后台是否就绪。点「继续设置」重新检查或恢复后台",
		"identity":             "专用微信已打开，暂时无法确认登录账号。点「继续设置」重新检查后台",

		"account": "专用微信登录的账号和设置里的不一致。点「继续设置」核对账号",
		"repair":  "已经登录，但读取消息的准备工作失败了。点「继续设置」查看原因并重试",
		"finish":  "已经登录，还在准备读消息，一般几分钟。一直没好就点「继续设置」",
		"held":    "微信正在升级，好了自动接着回",
	},
	Scan:  "尚未确认专用微信的登录状态。看到二维码后，用手机扫码。登不上，去「设置 > 连接」点「登不上」",
	Apply: "去申请", Stuck: "登不上", Held: "微信正在升级", HeldSub: "好了自动接着回，不用管它",
	Advice: "风险和用法",
	Advised: []string{
		"重要的微信号别用。怎么用都不能保证账号不被处置。",
		"先一直试写：式神只写草稿，你看过自己发。风险会小一些，但专用微信开着，就还有风险。",
		"要它自动回，先只接管一个你能随时看着的聊天。不要拿它群发。",
		"微信弹出警告、限制功能或要你验证时，先点「全部暂停」，按微信的提示处理，别急着接着用。",
		"接待客户别用个人微信，用企业微信这类允许接客服的。",
	},
}

var weChatStepsEn = WeChatSteps{
	At: map[string]string{
		"code":  "No activation code yet. Press Ask for one: in Telegram, follow the channel t.me/wechatuse first, then write to the bot and say in a line what you use it for. A person approves it, which takes 1 to 24 hours. Press Go on to enter it",
		"renew": "The activation code has run out, so nobody answers. Press Go on to see how to renew it",
		"copy":  "The activation code is there, the second WeChat is not yet. Press Go on to install it",
		"shut":  "The second WeChat is closed, so nobody answers. Press Open WeChat. Once you are signed in it connects by itself",
		"scan":  "The second WeChat is open. Sign-in hasn’t been confirmed yet. If a QR code appears, scan it with your phone. It connects automatically after sign-in. If it says that the version is too low, or you cannot get in, press Cannot sign in",

		"components":           "System components aren’t ready. Press Go on to check and install what’s needed.",
		"system_authorization": "macOS developer tools need authorization. Press Go on and follow the system prompt.",
		"runtime_custody":      "The Python reader failed its checks. Press Go on for repair instructions.",
		"permissions":          "The WeChat tool needs Accessibility access. Press Go on to see which items need permission.",
		"service":              "We couldn’t confirm that the WeChat service is ready. Press Go on to check or restore it.",
		"identity":             "The second WeChat is open, but the account couldn’t be confirmed. Press Go on to check the background service.",

		"account": "The second WeChat is signed in to a different account. Press Go on to check the account.",
		"repair":  "Signed in, but setting up message access failed. Press Go on to review the problem and retry.",
		"finish":  "Signed in. It still prepares to read messages, mostly a few minutes. If that does not end, press Go on",
		"held":    "WeChat is being upgraded. Replies go on by themselves when it is done",
	},
	Scan:  "Sign-in to the second WeChat hasn’t been confirmed yet. Scan the QR code with your phone when it appears. If you cannot get in, see Settings > Connections",
	Apply: "Ask for one", Stuck: "Cannot sign in", Held: "WeChat is being upgraded", HeldSub: "Replies go on by themselves when it is done",
	Advice: "Risk and use",
	Advised: []string{
		"Do not use a WeChat account that matters to you. No way of using this is certain to keep an account from being penalised.",
		"Stay on trial at first: Shikigami only drafts, and you send. That lowers the risk, but there is some as long as the second WeChat runs.",
		"If it is to answer by itself, begin with one chat that you can keep an eye on. Do not use it for mass messages.",
		"When WeChat warns you, limits something or asks you to verify yourself, press Pause all and do what WeChat says before you go on.",
		"Do not serve customers from a personal account. Use one that is meant for it, such as WeCom.",
	},
}

var weChatStepsJa = WeChatSteps{
	At: map[string]string{
		"code":  "有効化コードがまだありません。「申請する」を押し、Telegram でチャンネル t.me/wechatuse をフォローしてから、ボットに個人での用途を一行送ってください。人が審査し、1〜24 時間かかります。届いたら「設定を続ける」で入力します",
		"renew": "有効化コードの期限が切れ、返信していません。「設定を続ける」で更新方法を確認してください",
		"copy":  "有効化コードは済みました。次は専用の WeChat です。「設定を続ける」を押すと入ります",
		"shut":  "専用の WeChat が閉じていて、返信していません。「WeChat を開く」を押してください。ログインすると自動でつながります",
		"scan":  "専用の WeChat は開いていますが、ログインを確認できていません。QR コードが表示されたらスマホで読み取ってください。ログインすると自動でつながります。「バージョンが低すぎる」と出るときや入れないときは「ログインできない」を押してください",

		"components":           "システム部品の準備ができていません。「設定を続ける」で確認し、必要なものをインストールしてください。",
		"system_authorization": "macOS の開発者ツールに許可が必要です。「設定を続ける」を押し、画面の案内に従ってください。",
		"runtime_custody":      "読み取り用の Python がチェックに通りませんでした。「設定を続ける」で修復手順を確認してください。",
		"permissions":          "アクセシビリティの許可が必要です。「設定を続ける」で対象を確認してください。",
		"service":              "バックグラウンドサービスの状態を確認できません。「設定を続ける」で再確認または復旧してください。",
		"identity":             "専用の WeChat は開いていますが、アカウントを確認できません。「設定を続ける」でバックグラウンドサービスを確認してください。",

		"account": "専用の WeChat が設定とは別のアカウントでログインしています。「設定を続ける」で確認してください。",
		"repair":  "ログイン後にメッセージの読み取り準備に失敗しました。「設定を続ける」で原因を確認して再試行してください。",
		"finish":  "ログイン済みです。メッセージを読む準備をしています。ふつうは数分です。終わらないときは「設定を続ける」を押してください",
		"held":    "WeChat を更新しています。終わると自動で返信を再開します",
	},
	Scan:  "専用の WeChat のログインを確認できていません。QR コードが表示されたらスマホで読み取ってください。入れないときは「設定 > 接続」へ",
	Apply: "申請する", Stuck: "ログインできない", Held: "WeChat を更新しています", HeldSub: "終わると自動で返信を再開します",
	Advice: "リスクと使い方",
	Advised: []string{
		"大切な WeChat アカウントでは使わないでください。どう使っても、処分されない保証はありません。",
		"まずは下書きだけにして、自分で送ってください。危険は減りますが、専用の WeChat が動いている限り残ります。",
		"自動で返信させるなら、いつでも見ていられるチャット一つから始めてください。一斉送信には使わないでください。",
		"WeChat から警告、機能制限、本人確認が出たら、まず「すべて一時停止」を押し、WeChat の案内に従ってください。",
		"顧客対応に個人の WeChat は使わず、WeCom など、そのためのアカウントを使ってください。",
	},
}

var weChatStepsEs = WeChatSteps{
	At: map[string]string{
		"code":  "Aún no hay código de activación. Pulsa Pedirlo: en Telegram, sigue primero el canal t.me/wechatuse y luego escribe al bot para qué lo usarás. Lo aprueba una persona en 1 a 24 horas. Cuando lo tengas, pulsa Seguir",
		"renew": "El código de activación ha caducado y nadie responde. Pulsa Seguir para ver cómo renovarlo",
		"copy":  "El código ya está, falta el segundo WeChat. Pulsa Seguir para instalarlo",
		"shut":  "El segundo WeChat está cerrado y nadie responde. Pulsa Abrir WeChat. Al entrar se conecta solo",
		"scan":  "El segundo WeChat está abierto. No se ha confirmado el inicio de sesión. Si aparece un código QR, escanéalo con el móvil. Al iniciar sesión se conecta solo. Si dice que la versión es demasiado baja o no consigues entrar, pulsa No puedo entrar",

		"components":           "Faltan componentes del sistema por preparar. Pulsa Seguir para comprobar e instalar lo necesario.",
		"system_authorization": "macOS requiere autorización para las herramientas de desarrollo. Pulsa Seguir y sigue las indicaciones.",
		"runtime_custody":      "El lector de Python no pasó la comprobación. Pulsa Seguir para ver cómo repararlo.",
		"permissions":          "La herramienta de WeChat necesita permisos de accesibilidad. Pulsa Seguir para ver cuáles.",
		"service":              "No se pudo confirmar si el servicio está listo. Pulsa Seguir para comprobarlo o restaurarlo.",
		"identity":             "El segundo WeChat está abierto, pero no se pudo confirmar la cuenta. Pulsa Seguir para comprobar el servicio en segundo plano.",

		"account": "La segunda copia de WeChat usa otra cuenta. Pulsa Seguir para comprobarla.",
		"repair":  "Se inició sesión, pero falló la preparación de la lectura. Pulsa Seguir para revisar el problema y volver a intentar.",
		"finish":  "Sesión iniciada. Se está preparando para leer mensajes, normalmente unos minutos. Si no acaba, pulsa Seguir",
		"held":    "WeChat se está actualizando. Al terminar sigue respondiendo solo",
	},
	Scan:  "No se ha confirmado el inicio de sesión en el segundo WeChat. Cuando aparezca el código QR, escanéalo con el móvil. Si no puedes entrar, ve a Ajustes > Conexiones",
	Apply: "Pedirlo", Stuck: "No puedo entrar", Held: "WeChat se está actualizando", HeldSub: "Al terminar sigue respondiendo solo",
	Advice: "Riesgo y uso",
	Advised: []string{
		"No uses una cuenta de WeChat que te importe. Ninguna forma de usarlo garantiza que no la sancionen.",
		"Empieza solo con borradores y envíalos tú. El riesgo baja, pero sigue ahí mientras el segundo WeChat esté abierto.",
		"Si va a responder solo, empieza con un chat que puedas vigilar. No lo uses para envíos masivos.",
		"Si WeChat te avisa, limita algo o pide que te verifiques, pulsa Pausar todo y haz lo que indique antes de seguir.",
		"No atiendas a clientes desde una cuenta personal. Usa una pensada para eso, como WeCom.",
	},
}

var weChatZh = WeChatNews{
	Title: "微信把自动回复和多开列为外挂", Look: "看报道", OK: "知道了",
	Text: "据媒体报道，微信 12 月 3 日公告，会按违规程度处置账号。式神替你回微信、另开的专用微信都算。重要的号建议别再用。只写草稿、自己发，风险会小一些，但还在。",
}

var weChatEn = WeChatNews{
	Title: "WeChat now counts automatic replies as a banned tool", Look: "Read the report (Chinese)", OK: "Got it",
	Text: "According to press reports, WeChat announced on December 3 that automatic replies and running several WeChats are banned, and that accounts are penalised. Shikigami's replies and its second WeChat both count. Better stop using an account that matters to you. Drafts that you send yourself lower the risk but do not remove it.",
}

var weChatJa = WeChatNews{
	Title: "WeChat が自動返信と複数起動を不正ツールに挙げました", Look: "報道を見る（中国語）", OK: "わかりました",
	Text: "報道によると、WeChat は 12 月 3 日の公告で、違反の程度に応じてアカウントを処分するとしています。式神の返信も専用の WeChat も当てはまります。大切なアカウントでは使い続けないことをおすすめします。下書きを自分で送れば危険は減りますが、なくなりません。",
}

var weChatEs = WeChatNews{
	Title: "WeChat considera herramientas prohibidas las respuestas automáticas", Look: "Leer la noticia (en chino)", OK: "Entendido",
	Text: "Según la prensa, WeChat anunció el 3 de diciembre que prohíbe las respuestas automáticas y tener varios WeChat abiertos, y que sanciona las cuentas. Las respuestas de Shikigami y su segundo WeChat cuentan. Mejor deja de usar una cuenta que te importe. Enviar tú los borradores reduce el riesgo, pero no lo elimina.",
}
