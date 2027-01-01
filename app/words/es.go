package words

import (
	"fmt"
	"time"

	"github.com/leeguooooo/shikigami/app/desk"
)

const stillAsksEs = " Producción, borrar datos, dinero y accesos o secretos siguen dependiendo de ti."

var es = Text{
	AI:       aiEs,
	Backup:   backupEs,
	Learn:    learnEs,
	Voice:    voiceEs,
	Stats:    statsEs,
	Problems: problemsEs,
	Made:     madeEs,
	Permits:  permitsEs,
	Locale:   "es", Space: " ", AppName: "Shikigami",
	AllTab: "Todos", Covered: "Añadidos", NotCovered: "Otros chats", SomeChats: "Chats sueltos", Trusted: "Puede aceptar por ti", TrustIt: "Confiar en lo que pida",
	Sessions2: "Sesiones", SearchSessions: "Buscar por título, carpeta o contenido", NoSessions: "No hay sesiones", NoSessionsSub: "Aquí aparecen las sesiones de Claude Code y Codex usadas en este Mac",
	SessionsFailedOld: "No se pudo leer. Abajo sigue el resultado anterior", SessionsFailed: "No se pudieron leer las sesiones", SessionsOld: "Ahora mismo no se pueden leer algunas sesiones. Lo que se muestra de ellas puede no estar al día",
	SessionsSub: "Cierra las sesiones cuando quieras. Se vuelven a abrir desde aquí, con la misma conversación. No se borra nada.", ReadingSessions: "Leyendo las sesiones de este Mac. Estas son las leídas hasta ahora", DirGone: "Su carpeta ya no existe, no se puede abrir",
	GoTo: "Ir", CloseSession: "Cerrar", Pin: "Fijar", Unpin: "Dejar de fijar", Pinned: "Fijadas",
	ShowAll: "Ver todas", ShowFewer: "Ver menos", ShownAll: "Estas son todas las sesiones, también las de scripts y las casi vacías",
	Older:         func(n int) string { return fmt.Sprintf("%d más", n) },
	OlderProjects: func(n int) string { return count(n, "proyecto", "proyectos") + " sin usar desde hace una semana" },
	HiddenSessions: func(n int) string {
		return "Sin mostrar: " + count(n, "sesión", "sesiones") + " de scripts o casi sin contenido. La búsqueda las encuentra"
	},
	MoreSessions: func(n int) string {
		return "Sin mostrar: " + count(n, "sesión más antigua", "sesiones más antiguas") + ". Usa la búsqueda"
	},
	In: named("en %s"),
	Moved: func(dir string) string {
		if dir == "" {
			return "No se puede abrir: no se sabe cuál era su carpeta"
		}
		return "No se puede abrir: su carpeta ya no existe: " + dir
	},
	Elsewhere: func(app, tty string) string {
		if app == "" {
			app = "otro programa"
		}
		if tty != "" {
			tty = " (" + tty + ")"
		}
		return "Ya está abierta en " + app + tty + ". No se abrió otra vez"
	},
	CloseWhy: func(why, chat string) string {
		if chat != "" {
			chat = "Sigue «" + chat + "». Si la cierras, nadie seguirá ese chat."
		}
		switch why {
		case "working":
			why = "Está trabajando. Si la cierras, se interrumpe."
		case "unknown":
			why = "No se sabe si está trabajando."
		default:
			return chat
		}
		if chat != "" {
			why += " " + chat
		}
		return why
	},
	Open: "Abrir", OpenAgain: "Reabrir", Follows: named("sigue «%s»"),
	Douyin:    douyinEs,
	WeCom:     wecomEs,
	Front:     frontEs,
	Memory:    memoryEs,
	Notes:     notesEs,
	Bring:     bringEs,
	Rec:       recordingsEs,
	Net:       netEs,
	Tune:      tuneEs,
	Assist:    assistEs,
	Round:     roundEs,
	Board:     boardEs,
	Dates:     datesEs,
	Agenda:    agendaEs,
	Draft:     draftEs,
	Follow:    followEs,
	Folks:     folksEs,
	Todos:     todosEs,
	Tools:     toolsEs,
	Notify:    notifyEs,
	Leaves:    leaveEs,
	Seek:      seekEs,
	Calendars: calendarsEs,
	Pace:      paceEs,
	Away:      awayEs, Handover: handoverEs, Decide: decideEs, Waits: waitsEs, Greet: greetEs, Talks: talksEs, Prons: pronEs, Hide: hideEs, Fit: fitEs, Shelves: shelvesEs, Support: supportEs, Recall: recallEs,
	Heard:   heardEs,
	Stuck:   stuckEs,
	Origin:  originEs,
	Allowed: allowedEs, Same: sameEs, SignIn: signInEs, Seal: sealEs, Back: backEs,
	InForce: inForceEs, NoMore: noMoreEs, Receive: receiveEs,
	Calm: calmEs, WxNews: weChatEs, Awake: awakeEs, Folder: folderEs, Island: islandEs,
	Daily:  dailyEs,
	Year:   yearEs,
	Update: updateEs, Menu: menuEs, Macs: macsEs,
	Apps: appsEs, First: firstEs, Extras: extrasEs,
	Mail: "Correo", MailWaits: "A la espera de", MailSub: "La sesión se reactiva cuando llega una respuesta. Aquí no se muestran los correos.",
	NoMail: "No se espera ningún correo", NoMailSub: "Dile a una sesión «pregúntale por correo y sigue cuando responda»,\no «avísame cuando escriba», y aparecerá aquí",
	NoSubject: "Un correo", MailStopped: "Ahora nadie busca correo nuevo, así que una respuesta no reactivaría ninguna sesión.", MailStart: "Empezar",
	MailUnread: "No se puede leer el buzón; quizá caducó la contraseña. Pide a una sesión que revise el acceso de mail-use.", MailNone: "sin respuesta aún", MailNotYet: "aún no llegó ninguno", MailStop: "Dejar de esperar…",
	NewMail: func(from, subject string) string {
		switch {
		case subject == "":
			return "Correo nuevo de " + from
		case from == "":
			return "Correo nuevo con asunto «" + subject + "»"
		}
		return "Correo nuevo de " + from + " con asunto «" + subject + "»"
	},
	MailWith: named("con %s"), MailWakes: named("reactiva «%s»"), MailOnce: named("%s o hasta que llegue uno"),
	MailCame: func(n int, ago string) string {
		if n == 1 {
			return "llegó 1, " + ago
		}
		return fmt.Sprintf("llegaron %d, el último %s", n, ago)
	},
	MailLeft: func(d time.Duration) string {
		switch h := int(d.Hours()); {
		case h >= 48:
			return fmt.Sprintf("%d días más", h/24)
		case h >= 1:
			return fmt.Sprintf("%d h más", h)
		}
		return "menos de una hora más"
	},
	Home: "Resumen", Chats: "Chats", People: "Personas", Settings: "Ajustes",

	OnDuty: "De guardia", PausedAll: "Todo en pausa", Standby: "En espera", FaultTitle: "La guardia se ha parado", Trying: "Prueba",
	LookingAfter:    func(n int) string { return "Cubriendo " + count(n, "chat", "chats") },
	LookingAfterAll: "Cubriendo todo Lark",
	PausedSub:       "No se responden los mensajes nuevos. Al reanudar sigue con los mismos chats",
	StandbySub:      "Aún no se cubre ningún chat",
	TryingSub:       "Se escriben respuestas, no se envían",
	Checked:         named("mensajes revisados %s"),
	FaultBody: map[desk.Fault]string{
		desk.Stopped: "El servicio de guardia no está en marcha. De momento nadie responde los mensajes nuevos.",
	},
	FaultFix: map[desk.Fault]string{desk.LarkOffline: "Volver a entrar en Lark", desk.Stopped: "Iniciar la guardia"},
	PauseAll: "Pausar todo", ResumeAll: "Reanudar",

	Loading: "Leyendo el estado de la guardia",
	Failures: map[desk.Fault]Failure{
		desk.Missing:  {"Shikigami no está instalado en este Mac", "Esta app solo tiene los interruptores. El trabajo lo hace el comando shikigami.\nInstálalo como indica la guía y vuelve a comprobarlo aquí.", "Comprobar otra vez"},
		desk.NotSetUp: {"La guardia aún no está configurada", "Ejecuta una vez en Terminal: shikigami oncall prepare\nSirve con cualquier app de chat, o sin ninguna. Aparecerá aquí sola, sin volver a abrir la app.", "Comprobar otra vez"},
		desk.TooOld:   {"Shikigami es demasiado antiguo", "Esta app necesita una versión más nueva.\nLa guardia pasa a ella sola y sigue con los mismos chats.", "Actualizar Shikigami"},
		desk.AppOld:   {"Esta app es demasiado antigua", "Shikigami se actualizó y esta app aún no conoce la versión nueva.\nActualiza la app; en un iPhone, desde TestFlight o el App Store. La guardia sigue como antes.", "Comprobar otra vez"},
		desk.Silent:   {"No hay conexión con Shikigami", "Puede que se esté actualizando. La app lo sigue intentando.\nLa pestaña de guardia del terminal no se ve afectada.", "Reintentar"},
		desk.Far:      {"No hay conexión con tu Mac", "Puede estar en reposo o sin conexión, o se reinició y nadie ha iniciado sesión todavía. Cuando alguien la inicie, Shikigami seguirá solo.\nSi quitaste este teléfono en el Mac, vuelve a vincularlo.", "Reintentar"},
		desk.Unpaired: {"Conecta con tu Mac", "Abre Shikigami en el Mac, ve a Ajustes > Dispositivos y copias y pulsa «Mostrar código y enlace». Luego escanéalo aquí. Si no estás ante el Mac, pide a una sesión el enlace de acceso para tu teléfono y ábrelo.", "Escanear"},
	},
	HowTo:  "Guía de instalación",
	Failed: "Sin cambios. Inténtalo de nuevo",
	Maybe:  "No llegó respuesta y no se sabe si se hizo. Compruébalo antes de repetir", Late: "Shikigami no respondió a tiempo", Lost: "Se cortó la conexión con Shikigami", Expired: "Algo ha cambiado. Confírmalo otra vez",
	Blocked: "Rex no permitió cambiar. Activa Remote Control en Rex, Settings > General > Client Info", Gone: "No se pudo abrir. Puede que esté cerrada o ya no exista", Unsure: "Puede que ya esté abierta, así que no se abrió", Copied: "Copiado. Pégalo en un terminal",
	Behind: "Shikigami sigue en una versión antigua y falta parte del contenido", BehindNow: "Se está actualizando. La guardia y los chats a su cargo no cambian.", BehindSub: "Actualízalo para verlo todo. La guardia y los chats a su cargo no cambian.", BehindWait: "Ahora no hay una versión más nueva para instalar. Se volverá a intentar en unas horas; lo demás funciona como siempre.", BehindDo: "Actualizar Shikigami",
	ReadOnly: "Esta es una versión de prueba: solo puede mirar", ReadOnlySub: "Esta versión de prueba no lleva la firma definitiva. Muestra la guardia, pero no puede cambiarla. Para eso usa la pestaña de guardia del terminal.",
	DemoOpen: "Datos inventados: no hay nada que abrir", CopyCommand: "Copiar el comando para retomarla",

	ForYou: "Esperan tu decisión", NothingWaits: "Nada espera tu decisión", NothingWaitsSub: "Aquí se te pregunta antes de gastar dinero, borrar algo y cosas así",
	Runs:        map[string]string{"starting": "Arrancando", "accepted": "En marcha, sin resultado aún", "completed": "Hecho", "failed": "Falló", "unknown": "No está claro si arrancó"},
	WantsTo:     named("%s quiere hacer algo"),
	WantsToSend: func(who, chat string) string { return fmt.Sprintf("%s quiere escribir en «%s»", who, chat) },
	Refuse:      "Rechazar", AgreeDots: "Aceptar…", AskTomorrow: "Preguntar mañana por la mañana", WaitForYou: "Sesiones que esperan tu respuesta", InBackground: "un comando sigue en marcha",
	Listening: "a la escucha", PutAway: "Guardar las sesiones que solo esperan",
	PutAwaySub: func(n int) string {
		return fmt.Sprintf("Una sesión de Claude en Rex sin uso durante %d minutos se cierra y libera memoria. Un mensaje la vuelve a abrir", n)
	},
	AsksAgain: func(t time.Time) string { return "vuelve a preguntar: " + since("es", t) },
	Look:      "Por revisar",

	CoverChat: "Elegir chats", SearchChats: "Buscar personas y grupos", Searching: "Buscando otros chats", NoMatch: "Sin resultados",

	Yours: "a tu cargo", OnHold: "lo apagaste tú, ninguna IA entra", KeepOut: "No dejar entrar a la IA",
	YoursUntil: func(t time.Time) string { return "escribiste allí, sigue a las " + clock(t) },
	Reasons: map[desk.Reason]string{
		desk.ReasonQuota: "Se agotó tu cuota de {AI}, no se escribió nada", desk.ReasonModel: "{AI} no puede usar su modelo actual, no se escribió nada", desk.ReasonKey: "A {AI} le falta la clave, no se escribió nada. Los ajustes dicen cuál", desk.ReasonNet: "{AI} no llega a su servidor, no se escribió nada. Revisa la red y el proxy", desk.ReasonSignIn: "{AI} no tiene la sesión iniciada, no se escribió nada", desk.ReasonStart: "{AI} no arranca, no se escribió nada", desk.ReasonOld: "{AI} es demasiado antiguo{OLD} para ejecutarse restringido, actualízalo primero",
		desk.ReasonUnread: "Imagen o archivo, míralo tú", desk.ReasonChecks: "El borrador no pasó la revisión, no se envió",
		desk.ReasonUnsure: "No es seguro que la respuesta llegara", desk.ReasonOffline: "Su sesión está cerrada",
		desk.ReasonGap: "Demasiados mensajes para leerlos todos", desk.ReasonRun: "No se generó el borrador", desk.ReasonSender: "Remitente sin confirmar",
		desk.ReasonLimit: "Se agotaron los mensajes de esta hora", desk.ReasonLong: "Mensajes demasiado largos", desk.ReasonPace: "No se envió: más mensajes podrían restringir la cuenta. La respuesta está en el aviso", desk.ReasonFront: "WeChat siguió en primer plano, no se envió",
		desk.ReasonOpen: "Sin responder, quizá esperan tu respuesta", desk.ReasonLook: "Se contestó que lo estás mirando, échale un vistazo", desk.ReasonRequest: "Te piden decidir algo; no se respondió por ti", desk.ReasonShown: "La respuesta está lista y sale cuando pulses Enviar", desk.ReasonTag: "No se envió por una etiqueta, contesta tú",
	},

	Sessions: map[desk.Session]string{desk.NoSession: "sin sesión", desk.Idle: "libre", desk.Waiting: "te espera", desk.Working: "trabajando", desk.Closed: "cerrada"},

	Kind: func(app desk.App, scope desk.Scope) string {
		return map[desk.Scope]string{desk.Person: "Chat directo de ", desk.Group: "Grupo de "}[scope] + map[desk.App]string{desk.Lark: "Lark", desk.WeChat: "WeChat", desk.DingTalk: "DingTalk (beta)", desk.Slack: "Slack (beta)", desk.Telegram: "Telegram (beta)", desk.WhatsApp: "WhatsApp (beta)"}[app]
	},
	OpenSession: "Abrir la sesión", NewSession: "Una sesión para este chat: lee lo hablado y lo resuelve contigo", Reopen: "Reabrir la sesión",
	OpenChat: map[desk.App]string{desk.Lark: "Abrir Lark", desk.WeChat: "Abrir WeChat", desk.DingTalk: "Abrir DingTalk", desk.Slack: "Abrir Slack", desk.Telegram: "Abrir Telegram", desk.WhatsApp: "Abrir WhatsApp"},
	Resume:   "Reanudar", Leave: "Dejar de seguir…", Cover: "Cubrir",

	Review:      "Enséñamelo antes",
	TrustPerson: "Confiar en esta persona",

	More: "Más",

	PersonTab: "Personas", GroupTab: "Grupos",

	PeopleTab: "Personas", RulesTab: "Reglas", SearchPeople: "Buscar personas y etiquetas",
	Tags: "Etiquetas", OwnTag: "Etiqueta nueva e Intro", Guess: "Lo supone la IA", Guessed: named("¿%s?"),
	Right: "Correcto", Wrong: "Incorrecto", Remove: "Quitar",

	RulesSub:   "Si ves los mensajes antes de que una sesión los envíe a estas personas",
	RulesNote:  "Con varias etiquetas cuenta la más estricta, también si la supone la IA.",
	Rules:      map[desk.Rule]string{desk.RuleOff: "Enviar normal", desk.RuleAsks: "Enséñame antes lo que se pide", desk.RuleAll: "Enséñame todo antes"},
	RuleCount:  func(n int) string { return count(n, "persona", "personas") },
	PresetTags: []string{"Jefe", "Colega", "Subordinado", "Cliente", "Proveedor", "Amigo"},

	Scope: "Qué se cubre", AllLark: "Cubrir todo Lark", AllLarkSub: "Responde los mensajes nuevos de todos los chats directos y grupos",
	AllWeChat: "Cubrir los chats directos de WeChat", AllWeChatSub: "Solo a personas a las que ya escribiste. Ni cuentas oficiales ni desconocidos. Los grupos se eligen uno a uno",
	TrialMode: "Prueba", TrialModeSub: "Se escriben respuestas, no se envían",
	FreeHand: "Vía libre", FreeSub: "Las sesiones hacen sin preguntar lo que se puede deshacer",
	FreeDone: func(n int) string {
		return "Activada, " + fmt.Sprint(n) + " hechas. Lo que no se puede deshacer te lo siguen preguntando"
	},
	TrustSection: "Confianza", TrustAll: "Confiar en todos los colegas", TrustAllSub: "Todos los de tu organización en Lark, nadie de fuera",
	TrustedList: "Personas y grupos de confianza", NobodyTrusted: "Nadie todavía. Lo que pidan los demás se te consulta antes",
	DelegateSection: "Quién decide por ti", NoDelegates: "Nadie todavía. Dile a una sesión «en este grupo pregunta a Tess»: lo propone y tú lo confirmas aquí",
	GraveToo: "También lo de alto riesgo", GraveSub: "Lo que no se puede deshacer, producción, borrar datos, gastos y accesos o secretos. Si está apagado, se te pregunta a ti",
	EndIt: "Quitar", LookAt: "Ver…", NotThem: "No",
	ScopeName: func(scope, name string) string {
		switch scope {
		case "group":
			return fmt.Sprintf("Grupo «%s», sin chats directos", name)
		case "direct":
			return fmt.Sprintf("Chat directo con %s", name)
		case "project":
			return fmt.Sprintf("Proyecto «%s»", name)
		}
		return "En todas partes"
	},
	SuggestedBy: named("Propuesta de «%s», espera tu respuesta"), WaitsFor: named("Espera a %s"),
	LearnSection: "Quién hace qué", KeepLearning: "Anotar quién hace qué a partir de los chats", LearnOff: "Apagado. Lo anotado se conserva", LearnSoon: "Contando tus chats",
	ForgetAll: "Olvidar todo", ForgetSub: "Borra lo anotado sobre quién hace qué y deja de leer", Forget: "Olvidar…",
	Learned: named("Última lectura %s. Sigue con los mensajes nuevos"),
	Reading: func(done, total int) string { return fmt.Sprintf("Leyendo chats %d/%d", done, total) },
	Look2:   "General", Appearance: "Aspecto", Appearances: [3]string{"Sistema", "Claro", "Oscuro"},
	Language: "Idioma",
	About:    "Acerca de", AppVersion: "Versión de la app", CheckUpdates: "Buscar actualizaciones…", Version: "Servicio de guardia", Running: "En marcha", Health: "Funcionó en las últimas 24 horas", Demo: "Datos inventados, sin conexión con Lark ni WeChat",
	Since: func(t time.Time) string { return "desde el " + since("es", t) },

	ConnectPhone:    "Conectar un teléfono",
	ConnectPhoneSub: "Controla la guardia y responde a las solicitudes desde el teléfono. El Mac debe estar encendido y con esta app abierta.",
	ScanTitle:       "Escanéalo con Shikigami en el teléfono",
	ScanSub:         "Vale 30 minutos y para un solo teléfono. Después, los dos muestran el mismo número.",
	CopyLink:        "Copiar enlace",
	NoApp:           "¿Aún no tienes la app en el iPhone?",
	NoAppTitle:      "Escanéalo con la cámara del iPhone",
	NoAppSub:        "Abre TestFlight, de Apple, que instala la app. Está en pruebas abiertas y aún no en la App Store.",
	HaveApp:         "Ya está, conectar",
	LinkCopied:      "Copiado. Envíalo solo a tu propio teléfono",
	AsksToPair:      named("«%s» quiere conectarse a este Mac"),
	SameCode:        "Permítelo solo si el teléfono muestra el mismo número. Podrá controlar la guardia y aceptar solicitudes.",
	Allow:           "Permitir",
	TurnAway:        "Rechazar",
	Online:          "Conectado",
	PhoneTrouble:    "No se pudo abrir la conexión para teléfonos. Revisa la red e inténtalo de nuevo",
	PairedAgo:       named("Vinculado %s"),
	ScanCode:        "Escanear",
	PasteLink:       "Pegar enlace",
	NotALink:        "No es un enlace de vinculación de Shikigami",
	NoCamera:        "No se puede usar la cámara. Pulsa «Copiar enlace» en el Mac y pégalo aquí",
	Connecting:      "Conectando…",
	CompareTitle:    "Compara el número",
	CompareSub:      "Si tu app de chat o el Mac muestra el mismo número, acéptalo allí. Esta página espera mientras lo miras.",
	TurnedAway:      "No se permitió conectar este teléfono",
	NoAnswer:        "No hay conexión con el Mac. Puede que el código o el enlace haya caducado: consigue otro",
	MacSection:      "Mac vinculado",
	Unpair:          "Desvincular",
	UnpairSub:       "Este teléfono ya no podrá controlar la guardia",
	PairAgain:       "Vincular de nuevo",
	TryDemo:         "Probar con datos inventados", LeaveDemo: "Salir", GetMac: "Instalar en el Mac", Privacy: "Política de privacidad", ReadIt: "Leer",
	AlreadyPaired: named("Ya está conectado a «%s». Para cambiar de Mac, desvincúlalo antes en los ajustes"),

	Cancel: "Cancelar", Undo: "Deshacer",
	Ask: map[desk.Verb]Question{
		desk.SetAway:   {Title: fixed("¿Poner estas vacaciones?"), Body: body("Léelo entero. Luego puedes cambiarlas o terminarlas antes."), Yes: "Ponerlas"},
		desk.HandSend:  {Title: named("¿Enviar la nota de traspaso a %s?"), Body: body("Sale desde tu Lark, en el chat directo. Este es el texto completo. Después no se puede cambiar aquí."), Yes: "Enviar"},
		desk.TodoLevel: {Title: fixed("¿Revisar el correo nuevo por su cuenta?"), Body: body("Cada media hora mira el correo nuevo de los últimos 7 días en los buzones de abajo. Lo enviado a muchos y lo que ya respondiste se descarta aquí; el resto va a la IA que elijas, 12 veces al día como máximo. El texto de los correos con contraseñas o códigos no se le da.\n\nLo que tienes que responder o hacer se anota en Pendientes, 10 al día como máximo. Lo de desconocidos solo se lista. Cuando reminders-use esté instalado y tenga permiso, el título, la fecha, el remitente y el buzón de lo anotado van a Recordatorios y, con iCloud, a tu móvil.\n\nNo responde a nadie, no paga nada y no cambia nada en tu buzón. Puedes apagarlo cuando quieras."), Yes: "Activar"},
		desk.DatesOn:   {Title: fixed("¿Buscar fechas en tus mensajes?"), Body: body("A partir de ahora mira lo nuevo en los sitios de abajo: los chats cada 10 minutos y el correo cada media hora. Los mensajes con fecha, y unas líneas anteriores, van a la IA que elijas; los que tratan de contraseñas o códigos, no. Lo acordado se anota, y se ajusta si lo cambian o lo cancelan; todo se puede deshacer. Lo que no está decidido se deja, sin preguntarte. Si un compañero dice qué días está de vacaciones, se anota sin el motivo, las sesiones no le escriben y se te avisa. Lo que tiene hora va a un calendario propio en Lark, que se crea con la primera cita y solo ves tú; sin Lark, al de macOS. Lo que solo tiene día va a Recordatorios. Se escribe qué, cuándo y de dónde viene, no lo que se dijo. No responde a nadie ni cambia nada en tu buzón."), Yes: "Activar"},
		desk.MailRound: {Title: fixed("¿Que la IA revise tu correo?"), Body: body("Lee lo que recibieron estos buzones en los últimos 7 días. El texto va a la IA que elijas y el resultado se queda en este Mac. El texto de los correos sobre contraseñas o códigos no se entrega. No se envía nada ni se cambia nada en los buzones. No se vuelve a preguntar, salvo que haya un buzón nuevo."), Yes: "Empezar"},
		desk.HandOver: {Title: named("¿Pasar «%s» a otra sesión?"), Body: func(desk.App) string {
			return "Los mensajes nuevos avisarán a la sesión de abajo y ya no a la actual. La confianza que diste a la actual en un grupo no se traspasa."
		}, Yes: "Pasar"},
		desk.Close: {Title: named("¿Cerrar «%s»?"), Body: body("La conversación se conserva y se puede reabrir desde aquí cuando quieras."), Yes: "Cerrar"},
		desk.Open:  {Title: named("¿Abrir «%s» con las opciones normales?"), Body: body("Se inició con una opción que aquí no se conoce, así que no puede abrirse igual que antes. La conversación sigue donde estaba."), Yes: "Abrir"},
		desk.Agree: {Title: fixed("¿Dejar que haga esto?"), Body: body("Vale solo esta vez. Si cambia el plan, volverá a preguntar."), Yes: "Aceptar"},
		desk.CoverAll: {Title: fixed("¿Cubrir todo?"), Body: func(a desk.App) string {
			if a == desk.WeChat {
				return "Los chats directos se responderán desde tu cuenta de WeChat. Solo a personas a las que ya escribiste. Los grupos se eligen uno a uno."
			}
			return "Desde ahora, los mensajes nuevos de todos los chats directos y grupos de Lark se responderán desde tu cuenta."
		}, Yes: "Cubrir"},
		desk.GoLive:        {Title: fixed("¿Responder de verdad?"), Body: body("Desde ahora, los mensajes nuevos se responderán desde tu cuenta."), Yes: "Responder de verdad"},
		desk.MailCut:       {Title: named("¿Desconectar %s?"), Body: body("Solo se quita de mail-use."), Yes: "Desconectar", Danger: true},
		desk.Unwatch:       {Title: named("¿Dejar de esperar este correo para «%s»?"), Body: body("Una respuesta ya no reactivará la sesión. Para volver a esperar, la sesión tiene que vigilarlo de nuevo. El correo no cambia."), Yes: "Dejar de esperar"},
		desk.Leave:         {Title: named("¿Dejar de seguir «%s»?"), Body: body("Sigues en el grupo y la sesión no se cierra."), Yes: "Dejar de seguir", Danger: true},
		desk.Trust:         {Title: named("¿Confiar en «%s»?"), Body: body("La IA podrá aceptar lo que pida y hacerlo sin preguntarte." + stillAsksEs), Yes: "Confiar"},
		desk.Free:          {Title: fixed("¿Activar Vía libre?"), Body: body("Todas las sesiones harán sin preguntarte lo que se puede deshacer, incluidas las publicaciones en producción, los cambios en entornos de prueba y los accesos abiertos por un tiempo. Cada paso se anota con cómo deshacerlo, y recibes un resumen a las 9:00 y a las 21:00. Borrar datos, gastar, anular una clave en uso y todo lo que no se puede deshacer no se hace, y tampoco se te escribe: sale en el mismo resumen y solo se hace si lo dices. Lo juzga la propia sesión. Las peticiones que esperan ahora vuelven a sus sesiones para seguir esta regla."), Yes: "Activar"},
		desk.Appoint:       {Title: fixed("¿Que decidan por ti?"), Body: body("Comprueba quién es y qué decidiría."), Yes: "De acuerdo"},
		desk.Grave:         {Title: fixed("¿Que decidan también lo de alto riesgo?"), Body: body("Si no, siempre se te pregunta a ti."), Yes: "Que decidan", Danger: true},
		desk.DropPlugin:    {Title: named("¿Quitar el complemento «%s»?"), Body: body("Las sesiones ya no podrán usarlo. Sus archivos se quedan y puedes añadirlo otra vez."), Yes: "Quitar", Danger: true},
		desk.Include:       {Title: named("¿Volver a confiar en «%s»?"), Body: body("Como con los demás colegas, la IA podrá aceptar lo que pida y hacerlo sin preguntarte." + stillAsksEs), Yes: "Confiar"},
		desk.TrustAll:      {Title: fixed("¿Confiar en todos los colegas?"), Body: body("La IA podrá aceptar lo que pidan los de tu organización en Lark y hacerlo sin preguntarte. Los de fuera no cuentan." + stillAsksEs), Yes: "Confiar en todos"},
		desk.Learn:         {Title: fixed("¿Empezar a leer?"), Body: body("En Lark lee los chats en los que escribiste en los últimos 30 días, 40 como máximo. En otras apps, solo los que cubre Shikigami y las personas que elegiste. A quien se sabe que es familia o amigo no se le lee aquí; a quien elegiste sí. El texto va a la IA que elijas y gasta tu cuota. El resultado se queda en este Mac."), Yes: "Empezar"},
		desk.OpenCopy:      {Title: named("¿Restaurar el archivo del %s?"), Body: body("Los chats cubiertos, las personas de confianza, los ajustes, las personas, quién hace qué y los seguimientos quedarán como en el archivo.\n\nDespués todo queda en pausa y la vía libre, desactivada. Antes se guarda lo que hay ahora, así que se puede deshacer."), Yes: "Restaurar"},
		desk.Resume:        {Title: fixed("¿Está detenida la guardia en el otro equipo?"), Body: body("Estos datos vienen de otro equipo. Con las dos en marcha se responde dos veces. Shikigami no puede ver cómo está allí, así que compruébalo."), Yes: "Está detenida"},
		desk.GoBack:        {Title: named("¿Volver a %s?"), Body: body("Los chats cubiertos, las personas de confianza, los ajustes, las personas, quién hace qué y los seguimientos quedarán como entonces, y se pierde lo que cambiaste después. El informe diario, la memoria, las fechas y las tareas no cambian.\n\nDespués todo queda en pausa y la vía libre, desactivada. Antes se guarda lo que hay ahora, así que se puede deshacer."), Yes: "Restaurar"},
		desk.ForgetThing:   {Title: fixed("¿Olvidar este asunto?"), Body: body("Se borra cómo fue y lo que tenía relacionado, y no se vuelve a crear. El informe diario, los chats y las sesiones siguen igual. No se puede deshacer."), Yes: "Olvidarlo", Danger: true},
		desk.LearnAll:      {Title: named("¿Leer tus chats de %s?"), Body: whole("Primero este Mac cuenta con quién hablas más, en chats directos y grupos, con todo lo que hay en este ordenador. Para eso no usa IA. ", "Primero revisa tus chats más recientes y cuenta con quién hablas más, en chats directos y grupos. Para eso no usa IA. ", "Después, los chats recientes van a la IA que elijas: primero los de las personas con quien más hablas, salvo donde solo hay unas líneas. También los mensajes de voz, si este ordenador puede pasarlos a texto. La primera vuelta intenta acabar en un día, con 150 preguntas al día como máximo. Después hace 20 al día como máximo. Espera si el ordenador está ocupado o si queda poca cuota de IA. También cuentan familia y amigos. De quien resulta ser familia solo se anota eso y no se vuelve a leer. De quien no se lee solo se anota el nombre y dónde habláis. El resultado se queda en este Mac y no se usa en Lark. Sigue con los mensajes nuevos y puedes pararlo cuando quieras."), Yes: "Empezar"},
		desk.ForgetAll:     {Title: named("¿Borrar lo leído en %s?"), Body: body("Se borra lo leído en los chats de esa app. Lo que escribiste tú se queda. No se puede deshacer."), Yes: "Olvidar", Danger: true},
		desk.Forget:        {Title: fixed("¿Olvidar quién hace qué?"), Body: body("Se borra todo lo anotado y se deja de leer. No se puede deshacer."), Yes: "Olvidar todo", Danger: true},
		desk.AccountOn:     {Title: named("¿Cubrir los comentarios de Douyin de «%s»?"), Body: body("Douyin puede restringir las cuentas que se manejan de forma automática, y ese riesgo no se puede descartar. Shikigami mirará los comentarios nuevos de vez en cuando y te mostrará respuestas en borrador. Nunca envía ninguna por su cuenta."), Yes: "Cubrir"},
		desk.NotesStart:    {Title: fixed("¿Empezar con las notas?"), Body: body(""), Yes: "Empezar"},
		desk.NotesConnect:  {Title: named("¿Guardar las notas en «%s»?"), Body: body(""), Yes: "Conectar"},
		desk.NotesNew:      {Title: fixed("¿Crear un repositorio privado en GitHub?"), Body: body(""), Yes: "Abrir GitHub"},
		desk.NotesRepos:    {Title: fixed("¿Instalar gh y entrar en GitHub?"), Body: body(""), Yes: "Instalar y entrar"},
		desk.BringTake:     {Title: named("¿Guardar %s en tus notas?"), Body: body(""), Yes: "Guardar"},
		desk.RecRead:       {Title: named("¿Que la IA lea %s?"), Body: body(""), Yes: "Leer"},
		desk.RecSkip:       {Title: named("¿Excluir «%s»?"), Body: body(""), Yes: "Excluir"},
		desk.RecAuto:       {Title: named("¿Que %s lea las grabaciones nuevas a partir de ahora?"), Body: body(""), Yes: "Activar"},
		desk.RecLocal:      {Title: func(string) string { return "¿Dejar los resúmenes de grabaciones solo en este equipo?" }, Body: body(""), Yes: "Dejar de sincronizar"},
		desk.BringUndo:     {Title: named("¿Deshacer la importación de %s?"), Body: body(""), Yes: "Deshacer"},
		desk.ToolAdd:       {Title: named("¿Instalar «%s»?"), Body: body("Viene del sitio de abajo. Después se comprueba si funciona."), Yes: "Instalar"},
		desk.ToolGuard:     {Title: fixed("¿Preguntarte antes de leer una contraseña?"), Body: body("Cada contraseña pedirá tu Touch ID, también cuando una sesión entre en un sitio web con ella. Las de la carpeta «memory» no se preguntan. La bóveda se bloquea ahora: desbloquéala otra vez."), Yes: "Preguntarme"},
		desk.ToolRemove:    {Title: named("¿Desinstalar «%s»?"), Body: body("Tus datos se quedan donde están; abajo se ve dónde."), Yes: "Desinstalar", Danger: true},
		desk.ToolTry:       {Title: named("¿Que la IA pruebe «%s»?"), Body: body("Abre una sesión nueva que lo hace de verdad, con tu propio cupo de IA"), Yes: "Empezar"},
		desk.AccountRemove: {Title: named("¿Quitar «%s»?"), Body: body("Aquí se borran sus comentarios y borradores. La sesión de Chrome y lo que hay en Douyin no cambian, y puedes añadirla de nuevo."), Yes: "Quitar"},
		desk.Cover:         {Title: named("¿Cubrir «%s»?"), Body: body("Los mensajes nuevos se responderán desde tu cuenta. Si escribes en el chat, calla cinco minutos."), Yes: "Cubrir"},
	},
	Done: map[desk.Verb]func(string) string{desk.HandOver: named("«%s» se pasó a otra sesión"),
		desk.Open: named("«%s» está abierta"), desk.Close: named("«%s» está cerrada. Puedes reabrirla cuando quieras"),
		desk.Disallow: fixed(allowedEs.Ended), desk.DropPlugin: fixed(allowedEs.Dropped), desk.Include: fixed(allowedEs.Included), desk.RulePlain: fixed(allowedEs.Reset),
		desk.RuleBack: fixed(originEs.IsBack), desk.RuleKeep: fixed(originEs.Kept),
		desk.StayAwake: fixed(awakeEs.On), desk.MaySleep: fixed(awakeEs.Off),
		desk.Agree: fixed("Aceptado. La sesión sigue adelante"), desk.Refuse: fixed("Se avisó a la sesión de que no lo haga"), desk.NoticeTest: fixed(notifyEs.Tried), desk.FollowMove: fixed(followEs.Moved), desk.FollowSkip: fixed(followEs.Skipped), desk.FollowCancel: followEs.Cancelled, desk.MarkDone: fixed(dailyEs.Finished), desk.MarkOpen: fixed(dailyEs.NotFinished), desk.Reply: fixed(calmEs.Told), desk.SayWait: fixed(boardEs.Sent), desk.Later: fixed("Se te vuelve a preguntar a las 9:00"),
		desk.Cover: named("Cubriendo «%s»"), desk.Hold: named("«%s» apagado, ninguna IA entra"), desk.Admit: named("La IA puede entrar otra vez en «%s»"), desk.Leave: named("Ya no se sigue «%s»"),
		desk.PickFor: fixed("Enviado"), desk.SayFor: fixed("Enviado"), desk.DropFor: fixed("Guardado, no se envió nada"), desk.NoAnswer: fixed("Guardado hasta que vuelva a escribir"),
		desk.HandSend: fixed("La nota de traspaso se ha enviado"), desk.HandMake: fixed("Se está escribiendo otra vez"),
		desk.SetAway: fixed("Vacaciones puestas"), desk.EndAbsence: fixed("Anotado, ya ha vuelto"), desk.EndAway: fixed("Tus vacaciones han terminado"), desk.Unsettle: fixed("Cambiado a no. Se avisa a la sesión"), desk.SeenAway: fixed("Guardado"),
		desk.Appoint: fixed("Listo"), desk.Unappoint: fixed("Quitado"),
		desk.MailCut: fixed("El buzón está desconectado"),
		desk.Unwatch: fixed("Ya no se espera ese correo"), desk.ToolGuard: fixed("Se te preguntará antes de leer una contraseña"), desk.ToolFix: fixed("Mira la ventana que se acaba de abrir, te guía paso a paso"), desk.MailStart: fixed("Buscando correo nuevo"),
		desk.BrowserConnect: fixed("Mira la ventana de Chrome que se acaba de abrir y luego actualiza"), desk.AccountOff: named("«%s» ya no se cubre"), desk.AccountRemove: named("«%s» quitada"),
		desk.Reopen: named("La sesión de «%s» está abierta otra vez"), desk.LearnAll: fixed("Ha empezado a leer"), desk.StopAll: fixed("Detenido"), desk.LearnAgain: fixed("Contando de nuevo"), desk.LearnMore: fixed("Hoy sigue leyendo"), desk.LearnOn: fixed("Sigue leyendo"), desk.ForgetAll: fixed("Olvidado"), desk.Forget: fixed("Todo olvidado"), desk.OpenCopy: fixed("Restaurado. Todo está en pausa"), desk.SaveCopy: fixed("Copia guardada"), desk.GoBack: fixed("Restaurado. Todo está en pausa"), desk.SameThing: fixed(memoryEs.SameDone), desk.OtherThing: fixed(memoryEs.OtherDone), desk.SplitThing: fixed(memoryEs.SplitDone), desk.NameWord: fixed(memoryEs.NamedWord), desk.DropWord: fixed(memoryEs.DroppedWord), desk.KeepWord: fixed(memoryEs.KeptWord), desk.ForgetThing: fixed("Olvidado"), desk.NameThing: fixed("Nombre cambiado"), desk.Untie: fixed("Separado"),
	},

	OpenApp: "Abrir Shikigami", Quit: "Salir", MenuDuty: "Guardia", MenuView: "Visualización", MenuScenes: "Demo",
	Search: "Buscar o ir a…",
	Tray: func(state string, asks int) string {
		if asks > 0 {
			state += ", " + count(asks, "petición espera tu decisión", "peticiones esperan tu decisión")
		}
		return "Shikigami: " + state
	},
	Scenes: map[string]string{"normal": "Normal", "paused": "En pausa", "trial": "Prueba", "offline": "Sin sesión en Lark", "failed": "Sin conexión con el servicio", "loading": "Cargando", "empty": "Recién instalado", "nolark": "Solo WeChat", "new": "Mac nuevo"},
	ToChat: named("Para enviar en «%s»:"),

	Ago: func(d time.Duration) string {
		switch {
		case d < 10*time.Second:
			return "ahora mismo"
		case d < time.Minute:
			return fmt.Sprintf("hace %d s", int(d.Seconds()))
		case d < time.Hour:
			return fmt.Sprintf("hace %d min", int(d.Minutes()))
		case d < 24*time.Hour:
			return "hace " + count(int(d.Hours()), "hora", "horas")
		}
		return "hace " + count(int(d.Hours()/24), "día", "días")
	},
}
