package words

import (
	"fmt"
	"time"

	"github.com/leeguooooo/shikigami/app/desk"
)

const stillAsksEs = " Producción, borrar datos, dinero y accesos o secretos siguen dependiendo de ti."

var es = Text{
	Locale: "es", Space: " ", AppName: "Shikigami",
	AllTab: "Todos", Covered: "Añadidos", NotCovered: "Otros chats", SomeChats: "Chats sueltos", Trusted: "De confianza", TrustIt: "Confiar en lo que pida",
	Sessions2: "Sesiones", SearchSessions: "Buscar por título, carpeta o contenido", NoSessions: "No hay sesiones", NoSessionsSub: "Aquí aparecen las sesiones de Claude Code y Codex usadas en este Mac",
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
	Home: "Resumen", Chats: "Chats", People: "Personas y etiquetas", Settings: "Ajustes",

	OnDuty: "De guardia", PausedAll: "Todo en pausa", Standby: "En espera", FaultTitle: "La guardia se ha parado", Trying: "Prueba",
	LookingAfter:    func(n int) string { return "Cubriendo " + count(n, "chat", "chats") },
	LookingAfterAll: "Cubriendo todo Lark",
	PausedSub:       "No se responden los mensajes nuevos. Al reanudar sigue con los mismos chats",
	StandbySub:      "Aún no se cubre ningún chat",
	TryingSub:       "Se escriben respuestas, no se envían",
	Checked:         named("mensajes revisados %s"),
	FaultBody: map[desk.Fault]string{
		desk.LarkOffline: "No se puede leer Lark. Lo más probable es que haya caducado la sesión. De momento nadie responde los mensajes nuevos.",
		desk.Stopped:     "El servicio de guardia no está en marcha. De momento nadie responde los mensajes nuevos.",
	},
	FaultFix: map[desk.Fault]string{desk.LarkOffline: "Volver a entrar en Lark", desk.Stopped: "Iniciar la guardia"},
	PauseAll: "Pausar todo", ResumeAll: "Reanudar",

	Loading: "Leyendo el estado de la guardia",
	Failures: map[desk.Fault]Failure{
		desk.Missing:  {"Shikigami no está instalado en este Mac", "Esta app solo tiene los interruptores. El trabajo lo hace el comando shikigami.\nInstálalo como indica la guía y vuelve a comprobarlo aquí.", "Comprobar otra vez"},
		desk.NotSetUp: {"La guardia aún no está configurada", "Entra en Lark desde la línea de comandos y configúrala una vez como indica la guía.\nAparecerá aquí sola, sin volver a abrir la app.", "Comprobar otra vez"},
		desk.TooOld:   {"Shikigami es demasiado antiguo", "Esta app necesita una versión más nueva.\nLa guardia pasa a ella sola y sigue con los mismos chats.", "Actualizar Shikigami"},
		desk.AppOld:   {"Esta app es demasiado antigua", "Shikigami se actualizó y esta app aún no conoce la versión nueva.\nInstala la app nueva. La guardia sigue como antes.", "Comprobar otra vez"},
		desk.Silent:   {"No hay conexión con Shikigami", "Puede que se esté actualizando. La app lo sigue intentando.\nLa pestaña de guardia del terminal no se ve afectada.", "Reintentar"},
		desk.Far:      {"No hay conexión con tu Mac", "Comprueba que el Mac está encendido y en línea, y que Shikigami está abierto allí.\nSi quitaste este teléfono en el Mac, vuelve a vincularlo.", "Reintentar"},
		desk.Unpaired: {"Conecta con tu Mac", "Abre Shikigami en el Mac, ve a Ajustes > Teléfono y pulsa «Mostrar código». Luego escanéalo aquí. Si no estás ante el Mac, pide a una sesión el enlace de acceso para tu teléfono y ábrelo.", "Escanear"},
	},
	HowTo:  "Guía de instalación",
	Failed: "Sin cambios. Inténtalo de nuevo", Expired: "Algo ha cambiado. Confírmalo otra vez",
	Blocked: "Rex no permitió cambiar. Activa Remote Control en Rex, Settings > General > Client Info", Gone: "No se pudo abrir. Puede que esté cerrada o ya no exista", Unsure: "Puede que ya esté abierta, así que no se abrió", Copied: "Copiado. Pégalo en un terminal",
	ReadOnly: "Esta es una versión de prueba: solo puede mirar", ReadOnlySub: "Esta versión de prueba no lleva la firma definitiva. Muestra la guardia, pero no puede cambiarla. Para eso usa la pestaña de guardia del terminal.",
	DemoOpen: "Datos inventados: no hay nada que abrir", CopyCommand: "Copiar el comando para retomarla",

	ForYou: "Esperan tu decisión", NothingWaits: "Nada espera tu decisión", NothingWaitsSub: "Las sesiones preguntan aquí antes de publicar, borrar datos y cosas así",
	WantsTo:     named("%s quiere hacer algo"),
	WantsToSend: func(who, chat string) string { return fmt.Sprintf("%s quiere escribir en «%s»", who, chat) },
	Refuse:      "Rechazar", AgreeDots: "Aceptar…", AskTomorrow: "Preguntar mañana por la mañana", WaitForYou: "Sesiones que esperan tu respuesta", InBackground: "un comando sigue en marcha",
	AsksAgain: func(t time.Time) string { return "vuelve a preguntar: " + since("es", t) },
	Look:      "Por revisar",

	CoverChat: "Elegir chats", SearchChats: "Buscar personas y grupos", Searching: "Buscando otros chats", NoMatch: "Sin resultados",

	Yours: "a tu cargo",
	Reasons: map[desk.Reason]string{
		desk.ReasonUnread: "Imagen o archivo, míralo tú", desk.ReasonChecks: "El borrador no pasó la revisión, no se envió",
		desk.ReasonUnsure: "No es seguro que la respuesta llegara", desk.ReasonOffline: "Su sesión está cerrada",
		desk.ReasonGap: "Demasiados mensajes para leerlos todos", desk.ReasonRun: "No se generó el borrador", desk.ReasonSender: "Remitente sin confirmar",
		desk.ReasonLimit: "10 respuestas en una hora", desk.ReasonLong: "Mensajes demasiado largos", desk.ReasonFront: "WeChat siguió en primer plano, no se envió",
		desk.ReasonOpen: "Sin responder, quizá esperan tu respuesta", desk.ReasonLook: "Se contestó que lo estás mirando, échale un vistazo", desk.ReasonTag: "No se envió por una etiqueta, contesta tú",
	},

	Sessions: map[desk.Session]string{desk.NoSession: "sin sesión", desk.Idle: "libre", desk.Waiting: "te espera", desk.Working: "trabajando", desk.Closed: "cerrada"},

	Kind: func(app desk.App, scope desk.Scope) string {
		return map[desk.Scope]string{desk.Person: "Chat directo de ", desk.Group: "Grupo de "}[scope] + map[desk.App]string{desk.Lark: "Lark", desk.WeChat: "WeChat"}[app]
	},
	OpenSession: "Abrir la sesión", Reopen: "Reabrir la sesión",
	OpenChat: map[desk.App]string{desk.Lark: "Abrir Lark", desk.WeChat: "Abrir WeChat"},
	Resume:   "Reanudar", TurnOff: "Desactivar", Leave: "Dejar de seguir…", Cover: "Cubrir",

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
			return fmt.Sprintf("Grupo «%s»", name)
		case "project":
			return fmt.Sprintf("Proyecto «%s»", name)
		}
		return "En todas partes"
	},
	SuggestedBy: named("Propuesta de «%s», espera tu respuesta"), WaitsFor: named("Espera a %s"),
	LearnSection: "Quién hace qué", KeepLearning: "Aprender de los chats de Lark", LearnOff: "No está aprendiendo. Lo anotado se conserva", LearnSoon: "Empieza enseguida",
	ForgetAll: "Olvidar todo", ForgetSub: "Borra lo anotado sobre quién hace qué y deja de aprender", Forget: "Olvidar…",
	Learned: named("Última lectura %s. Sigue con los mensajes nuevos"),
	Reading: func(done, total int) string { return fmt.Sprintf("Leyendo chats %d/%d", done, total) },
	Look2:   "General", Appearance: "Aspecto", Appearances: [3]string{"Sistema", "Claro", "Oscuro"},
	Language: "Idioma",
	About:    "Acerca de", AppVersion: "Versión de la app", CheckUpdates: "Buscar actualizaciones…", Version: "Servicio de guardia", Running: "En marcha", Health: "Funcionó en las últimas 24 horas", Demo: "Datos inventados, sin conexión con Lark ni WeChat",
	Since: func(t time.Time) string { return "desde el " + since("es", t) },

	PhoneSection:    "Teléfono",
	ConnectPhone:    "Conectar un teléfono",
	ConnectPhoneSub: "Controla la guardia y responde a las solicitudes desde el teléfono. El Mac debe estar encendido y con esta app abierta.",
	ShowCode:        "Mostrar código",
	ScanTitle:       "Escanéalo con Shikigami en el teléfono",
	ScanSub:         "Vale 30 minutos y para un solo teléfono. Después, los dos muestran el mismo número.",
	CopyLink:        "Copiar enlace",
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
	CompareSub:      "Si tu Lark o el Mac muestra el mismo número, acéptalo allí. Esta página espera mientras vas a Lark.",
	TurnedAway:      "No se permitió conectar este teléfono",
	NoAnswer:        "No hay conexión con el Mac. Puede que el código o el enlace haya caducado: consigue otro",
	MacSection:      "Mac vinculado",
	Unpair:          "Desvincular",
	UnpairSub:       "Este teléfono ya no podrá controlar la guardia",
	PairAgain:       "Vincular de nuevo",
	AlreadyPaired:   named("Ya está conectado a «%s». Para cambiar de Mac, desvincúlalo antes en los ajustes"),

	Cancel: "Cancelar", Undo: "Deshacer",
	Ask: map[desk.Verb]Question{
		desk.Close: {Title: named("¿Cerrar «%s»?"), Body: body("La conversación se conserva y se puede reabrir desde aquí cuando quieras."), Yes: "Cerrar"},
		desk.Open:  {Title: named("¿Abrir «%s» con las opciones normales?"), Body: body("Se inició con una opción que aquí no se conoce, así que no puede abrirse igual que antes. La conversación sigue donde estaba."), Yes: "Abrir"},
		desk.Agree: {Title: fixed("¿Dejar que haga esto?"), Body: body("Vale solo esta vez. Si cambia el plan, volverá a preguntar."), Yes: "Aceptar"},
		desk.CoverAll: {Title: fixed("¿Cubrir todo?"), Body: func(a desk.App) string {
			if a == desk.WeChat {
				return "Los chats directos se responderán desde tu cuenta de WeChat. Solo a personas a las que ya escribiste. Los grupos se eligen uno a uno."
			}
			return "Desde ahora, los mensajes nuevos de todos los chats directos y grupos de Lark se responderán desde tu cuenta."
		}, Yes: "Cubrir"},
		desk.GoLive:   {Title: fixed("¿Responder de verdad?"), Body: body("Desde ahora, los mensajes nuevos se responderán desde tu cuenta."), Yes: "Responder de verdad"},
		desk.Unwatch:  {Title: named("¿Dejar de esperar este correo para «%s»?"), Body: body("Una respuesta ya no reactivará la sesión. Para volver a esperar, la sesión tiene que vigilarlo de nuevo. El correo no cambia."), Yes: "Dejar de esperar"},
		desk.Leave:    {Title: named("¿Dejar de seguir «%s»?"), Body: body("Sigues en el grupo y la sesión no se cierra."), Yes: "Dejar de seguir", Danger: true},
		desk.Trust:    {Title: named("¿Confiar en «%s»?"), Body: body("La IA podrá aceptar lo que pida y hacerlo sin preguntarte." + stillAsksEs), Yes: "Confiar"},
		desk.Free:     {Title: fixed("¿Activar Vía libre?"), Body: body("Todas las sesiones harán sin preguntarte lo que se puede deshacer, incluidas las publicaciones en producción, los cambios en entornos de prueba y los accesos abiertos por un tiempo. Cada paso se anota con cómo deshacerlo, y recibes un resumen a las 9:00 y a las 21:00. Borrar datos, gastar, anular una clave en uso y todo lo que no se puede deshacer no se hace, y tampoco se te escribe: sale en el mismo resumen y solo se hace si lo dices. Lo juzga la propia sesión. Las peticiones que esperan ahora vuelven a sus sesiones para seguir esta regla."), Yes: "Activar"},
		desk.Appoint:  {Title: fixed("¿Que decidan por ti?"), Body: body("Comprueba quién es y qué decidiría."), Yes: "De acuerdo"},
		desk.Grave:    {Title: fixed("¿Que decidan también lo de alto riesgo?"), Body: body("Si no, siempre se te pregunta a ti."), Yes: "Que decidan", Danger: true},
		desk.TrustAll: {Title: fixed("¿Confiar en todos los colegas?"), Body: body("La IA podrá aceptar lo que pidan los de tu organización en Lark y hacerlo sin preguntarte. Los de fuera no cuentan." + stillAsksEs), Yes: "Confiar en todos"},
		desk.Learn:    {Title: fixed("¿Aprender de los chats de Lark?"), Body: body("Lee los chats en los que escribiste en los últimos 30 días, 40 como máximo. El texto va al modelo que escribe los borradores. El resultado se queda en este Mac."), Yes: "Empezar a aprender"},
		desk.Forget:   {Title: fixed("¿Olvidar quién hace qué?"), Body: body("Se borra todo lo anotado y se deja de aprender. No se puede deshacer."), Yes: "Olvidar todo", Danger: true},
		desk.Cover:    {Title: named("¿Cubrir «%s»?"), Body: body("Los mensajes nuevos se responderán desde tu cuenta. En cuanto escribas en el chat, vuelve a ti."), Yes: "Cubrir"},
	},
	Done: map[desk.Verb]func(string) string{
		desk.Open: named("«%s» está abierta"), desk.Close: named("«%s» está cerrada. Puedes reabrirla cuando quieras"),
		desk.Agree: fixed("Aceptado. La sesión sigue adelante"), desk.Refuse: fixed("Se avisó a la sesión de que no lo haga"), desk.Later: fixed("Se te vuelve a preguntar a las 9:00"),
		desk.Cover: named("Cubriendo «%s»"), desk.Hold: named("«%s» en pausa"), desk.TurnOff: named("«%s» desactivado"), desk.Leave: named("Ya no se sigue «%s»"),
		desk.Appoint: fixed("Listo"), desk.Unappoint: fixed("Quitado"),
		desk.Unwatch: fixed("Ya no se espera ese correo"), desk.MailStart: fixed("Buscando correo nuevo"),
		desk.Reopen: named("La sesión de «%s» está abierta otra vez"), desk.Forget: fixed("Todo olvidado"),
	},

	OpenApp: "Abrir Shikigami", Quit: "Salir", MenuDuty: "Guardia", MenuView: "Visualización", MenuScenes: "Demo",
	Search: "Buscar o ir a…",
	Tray: func(state string, asks int) string {
		if asks > 0 {
			state += ", " + count(asks, "petición espera tu decisión", "peticiones esperan tu decisión")
		}
		return "Shikigami: " + state
	},
	Scenes: map[string]string{"normal": "Normal", "paused": "En pausa", "trial": "Prueba", "offline": "Sin sesión en Lark", "failed": "Sin conexión con el servicio", "loading": "Cargando", "empty": "Recién instalado"},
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
