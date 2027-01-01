// The site in Spanish. words.ts comes first: change it there, then here.
import { doc, GH, type zh } from "./words.ts";

export const es: typeof zh = {
  lang: "es", name: "Español", root: "../", path: "es/",
  title: "Shikigami: secretario con IA que responde por ti en Lark y WeChat",
  description: "Shikigami es un secretario con IA, de código abierto, que funciona en tu propio ordenador. Cuando no estás, responde en Lark (Feishu) y WeChat desde tus cuentas, sigue con tu trabajo en Claude Code o Codex y solo pregunta cuando tienes que decidir.",
  brand: "Shikigami", say: "shi-ki-GA-mi", docs: "Guías", docsUrl: `${GH}#readme`, skip: "Ir al contenido",
  you: "Estás tú", on: "Shikigami de guardia",
  h1: "Tú te vas<br>Shikigami sigue", lead: "Shikigami es tu secretario con IA. Responde en Lark y WeChat desde tus propias cuentas, sigue con tu trabajo y solo pregunta cuando tienes que decidir. Slack, DingTalk, Telegram y WhatsApp también se conectan, a prueba.",
  whileH: "Mientras estabas en una reunión", whileNote: "Ilustración",
  whiles: [["Hugo: ¿por qué el acceso da un 500?", "Le preguntó: era el entorno equivocado", "Respondido"], ["Alba: el token ahora dura 30 minutos", "Código adaptado, las pruebas pasan", "Hecho"], ["La versión nueva está lista para producción", "El impacto y la vuelta atrás están escritos", "Decides tú"]],
  mac: "Descargar para Mac", macNote: "macOS 13 o posterior, gratis. Ábrela y pulsa Empezar", macOr: "O ejecuta esto en la Terminal",
  copy: "Copiar", copied: "Copiado", installCta: "Cómo se instala", foxLabel: "Plegar otra vez el zorro de papel",
  preview: "Versión preliminar, licencia MIT. Para responder hace falta un ordenador que no entre en reposo. En un Mac hace más cosas; Linux y Windows están a prueba.",

  trial: "A prueba",

  memH: "¿Qué se decidió?<br>Pregúntaselo", memP: "Qué se decidió, con quién, en qué chat y qué sesión lo hizo: todo queda unido. Si no te acuerdas, pregunta con tus palabras.",
  memTabs: ["Pregunta", "Página Memoria"], memBar: "Memoria", memAsk: "¿qué decidimos sobre el tiempo de espera de los reembolsos?", memSaid: "De 10 a 30 segundos, con dos reintentos",
  mem: [["Con", "Andrés"], ["Se habló en", "Pagos"], ["Sesión", "API de reembolsos"], ["Día", "28 de diciembre"]],
  memAlt: "La página Memoria: al buscar «acceso» sale la respuesta en una frase, de dónde viene y el asunto encontrado",
  memSmall: `A prueba: aún no se ha usado con informes reales. Se guarda en este ordenador, y tu IA solo recibe lo encontrado cuando pulsas «Responder en una frase». <a href="${doc("memory.md")}#where-it-comes-from">Qué recuerda (en inglés)</a>`,

  frontH: "El grupo pregunta<br>Ya hay borrador", frontP: "Añade tu propio bot de Telegram a un grupo. Cuando alguien lo menciona, prepara una respuesta con el material que le diste, y tú pulsas Enviar. Un fallo se convierte en un issue de GitHub. Cuando sale la versión que lo arregla, lo dice bajo el mensaje original.",
  frontTabs: ["Una duda", "Página de recepción"], frontBar: "Recepción de grupos",
  front: [["Bruno: se cierra al abrir un archivo grande", "Borrador: «¿Qué versión tienes?»", "Pulsa Enviar"], ["Nadie lo había avisado: prepara un issue", "Qué pasa, versión y sistema. No quién lo dijo", "Tu visto bueno"], ["Sale la 2.2 con el arreglo", "La respuesta va bajo el mensaje de Bruno", "Pulsa Enviar"]],
  frontAlt: "La página Recepción de grupos: preguntas de un grupo con su borrador y el botón Enviar al lado",
  frontSmall: `A prueba: aún no se ha usado en un grupo real. Los mensajes al bot llegan a tu IA. Telegram pide el consentimiento de las personas: avisa antes al grupo. <a href="${doc("platforms.md")}#group-bot-group-front-desk">Cómo se conecta (en inglés)</a>`,

  mailH: "Lo que pide el correo<br>queda anotado", mailP: "Cada media hora mira el correo nuevo y anota lo que tienes que responder o hacer, también en Recordatorios de Apple si quieres. Cuando respondes, lo que solo esperaba eso queda hecho.",
  mailTabs: ["Tres correos", "Página Pendientes"], mailBar: "Pendientes",
  mail: [["Responder a Nora: qué local elegir", "Para mañana", "Anotado"], ["Confirmar la hora de la presentación", "Respondiste", "Hecho"], ["Pagar la luz de julio", "Nunca le has escrito, y pide dinero", "Solo en la lista"]],
  mailAlt: "La página Pendientes: lo que pide el correo, separado en lo que te toca, lo que solo se listó y lo hecho",
  mailSmall: `A prueba: aún no se ha usado con un buzón real. Viene desactivado, y antes de leer te dice qué buzones. <a href="${doc("oncall.md")}#todos">Qué hace falta (en inglés)</a>`,

  lessH: "Primero lo busca<br>Luego pregunta", lessP: "Antes de preguntarte, una sesión tiene que decir dónde ha mirado y qué aconseja. Lo que se puede averiguar, y lo pequeño que se puede deshacer, vuelve a ella.",
  lessBar: "Lo que las sesiones querían preguntar", lessRows: [["¿Qué versión daba ese error?", "Se puede averiguar: lo mira ella", "Sin preguntar"], ["¿Cuál de estas dos formas?", "Se puede deshacer: decide y te lo cuenta", "Sin preguntar"], ["Publicar v1.2 en producción", "Visto: las pruebas pasan. Consejo: ahora, hay poca gente", "Decides tú"]],
  less: [["Listo al instalar", "La primera vez, lo que falta sale en una lista. Márcalo y se instala todo junto; algunos programas aún no los hemos instalado de verdad. Con una app de chat y una IA basta para empezar."], ["Vía libre", "Viene desactivada. Con ella, lo que se puede deshacer se hace, con un resumen a las 9:00 y a las 21:00. Lo que no se deshace te sigue esperando."]],
  lessSmall: `Es nuevo, y aún no se ha medido cuántas preguntas ahorra. Se guía por las palabras, así que alguna se cuela. <a href="${doc("oncall.md")}#decisions-that-sessions-need-from-you">Las reglas (en inglés)</a>`,

  askH2: "Lo que decides tú<br>es un clic", askP: "Lo que no puede seguir sin ti baja desde lo alto de la pantalla, estés en la ventana que estés. Lo pequeño es un clic. Lo grande lo lees entero y aceptas dos veces.",
  askSmall: "Es una demostración en esta página, pruébala. También puedes responder en el iPhone. Al salir de la app, la Dynamic Island conserva el número; mantenla pulsada para ver quién espera. La app de iPhone está en TestFlight y aún no en la App Store.",
  isle: {
    wait: "{n} esperan tu decisión", more: "{n} más", act: "quiere hacer algo", no: "Rechazar", yes: "Aceptar", dots: "Aceptar…", back: "Volver", agreed: "Aceptado. La sesión sigue", refused: "La sesión no lo hará", done: "Todo resuelto", again: "Verlo otra vez",
    asks: [
      { from: "Script de pagos", ago: "ahora", text: "Reiniciar una vez el entorno de pruebas. Tarda un minuto; producción no se toca." },
      { from: "Publicar Starmap", ago: "hace 6 min", text: "Publicar Starmap v1.8.2 en producción.\nSe reinician dos servicios, unos 10 segundos cada uno. Las peticiones se reintentan solas.\nPara deshacerlo: volver a v1.8.1, alrededor de 1 minuto.", big: true },
    ],
  },

  tabs: "Cambiar de imagen", made: "La app real, con datos inventados",

  dailyH: "Qué se hizo hoy<br>y qué falta", dailyP: "Un informe cada día: con quién, sobre qué y cómo acabó. Lo que queda abierto va aparte, con la persona a la que espera.",
  daily: ["Informe diario", "Entre manos", "Resumen del año"],
  dailyAlt: ["Informe diario: el nuevo acceso está en marcha; un pago espera al proveedor", "Entre manos: tres asuntos abiertos, a quién esperan y qué viene después", "Una página del resumen del año: 87 asuntos con 23 personas"],

  peopleH: "Se acuerda<br>de tu gente", peopleP: "De los chats que le dejas leer saca quién es quién, qué relación tenéis y qué habéis hecho juntos, y lo pone todo en un mapa. Se corrige con un clic. Ya no hay que preocuparse por olvidar cosas, y si un día te falla la memoria, hojearlo será divertido.",
  peopleTabs: ["Personas", "La misma pregunta"],
  peopleAlt: "La página Personas: a la izquierda un mapa con la vida privada y el trabajo, decenas de personas en anillos según cuánto habláis, y líneas de Nicolás a los amigos de los mismos grupos de pesca y gimnasio. A la derecha su ficha: compañero de gimnasio, e impresiones como los 100 kg en banca de hace 6 días",
  sameAsk: "Todos preguntan por la exportación", note: "Ilustración",
  people: [["Jefe", "La API está lista. Falta corregir un error de paginación y hasta entonces no la publicamos."], ["Colega", "la api ya está, la paginación no. no la conectes aún"], ["Equipo", "La paginación aún falla. Espera un poco, así no lo haces dos veces"]],

  leaveH: "Te vas de viaje<br>y todo sigue", leaveP: "En la página Fechas de la app pulsa Poner vacaciones, o envíate una frase: hasta cuándo y quién decide qué. La aceptas y ya vale. Lo que queda abierto va a una nota de traspaso, que tus colegas reciben solo cuando pulsas enviar.",
  leaveTabs: ["Durante", "A la vuelta"], leaveSay: "Estoy de vacaciones hasta el 5 de enero, lo de Starmap a Andrés, los pagos me esperan", leaveTo: "Mensaje para ti",
  leaves: [["¿50 o 100 filas por página en la exportación?", "Preguntó a Andrés y lo cambió a 50", "Hecho"], ["Error de acceso en el entorno de pruebas", "Arreglado, con una nota para deshacerlo", "Hecho"], ["Faltan 3 pagos por añadir", "Dijiste que esto te esperaba", "Para ti"]],
  leaveAlt: "Mientras no estabas: Andrés Lozano decidió tres cosas por ti, y la que no ha empezado aún se puede cambiar a no",
  leaveSmall: "Producción, gastos, borrados y lo que no se puede deshacer te esperan, salvo que marques que también lo deciden ellos. Lo demás te llega una vez al día, a las 10:00.",

  coverH: "Una línea lo deja<br>Otra lo recupera", coverP: "En Lark, envíatelo a ti. Para otras apps de chat, elige en la app del Mac. Si escribes tú en un chat, allí calla cinco minutos. Prueba las líneas de abajo y mira el cielo.",
  selfChat: "Mensaje para ti", demo: "Demostración en esta página. No se envía nada",
  say1: "Shikigami cubrir Hugo", say2: "Shikigami cubrir grupo Accesos", say3: "Shikigami estado", say4: "Shikigami retomar",
  js: {
    hello: "En espera, sin respuestas automáticas", confirm: "¿Cubrir «{x}»?", yes: "✅ Confirmar", no: "❌ Cancelar", cancelled: "Cancelado, nada ha cambiado", covering: "Ahora responde en «{x}»",
    already: "«{x}» ya está cubierto", one: "Hugo", two: "Accesos", status: "Responde en: {x}", idle: "En espera, sin respuestas automáticas", back: "Todo vuelve a ti. Ya no se responde", sep: ", ",
  },

  nightH: "Pregunta si hace falta<br>Calla si no", nightP: "El acceso da un 500 y falta el ID de la petición, así que lo pide. Hugo ve que era el entorno equivocado, y ya no dice nada más.",
  chatName: "Hugo", chatNote: "Responde desde tu cuenta",
  m1: "El acceso vuelve a dar un 500", m2: "¿Me pasas el request ID?", m3: "Ya está, era el entorno equivocado", m4: "No hace falta responder",

  sessionH: "Alguien contesta<br>La sesión sigue", sessionP: "Sigues programando en Claude Code o Codex. Si una sesión preguntó en un grupo, la respuesta la despierta y continúa con su contexto. Puedes entrar en cualquier momento.",
  sideChat: "Lark", sideSession: "Sesión", sessionNote: "Con Rex, las sesiones se abren en sus pestañas. Si cierras una, se vuelve a abrir con la misma conversación.",
  termName: "nuevo acceso", c0: "Accesos", c1: "¿Cambió la duración del token?", c2: "ahora son 30 minutos",
  s1: "Alba contestó: ahora son 30 minutos", s2: "La renovación del token está cambiada y las pruebas pasan. ¿Lo digo en el grupo?", me: "Tú", s3: "A Alba se lo digo yo. Sigue con la documentación", s4: "De acuerdo, no envío nada al grupo",

  getH: "Ponlo en tu ordenador", getP: "Un solo programa, y no trae ningún modelo. Las respuestas y el código los escriben las herramientas de IA que ya tienes. Las versiones nuevas se instalan solas.",
  brew: "Si prefieres Homebrew", brewNote: "En un Mac instala el comando y la app. En Linux ejecuta brew install leeguooooo/tap/shikigami. La primera instalación puede quedarse parada. Si no avanza en unos minutos, pulsa Ctrl-C y usa la línea de macOS / Linux de arriba.",
  unix: "macOS / Linux", backup: "Si esa dirección no responde, el mismo script está en GitHub:", unixNote: "En un Mac instala el comando y la app, y abre Shikigami: pulsa Empezar. En Linux ejecuta después shikigami oncall install.", win: "Windows x64, en PowerShell",
  first: "Primero, un solo chat",
  steps: [
    "En un Mac, abre Shikigami y pulsa Empezar. Puedes instalar también los programas recomendados, Rex entre ellos. Luego elige tu app de chat, tu IA y los chats que debe responder.",
    `Al principio escribe borradores y no envía ninguno. Cuando te guste lo que lees, desactiva Prueba. Sin la app, sigue la <a href="${doc("oncall.md")}">guía de guardia (en inglés)</a>.`,
    "Empieza con un chat de prueba. Pide a alguien que pregunte algo, deja que responda y escribe una línea: se aparta.",
  ],

  rexH: "Mejor<br>con Rex", rexP: "Rex es un terminal, y las sesiones se abren en sus pestañas. Sin él también se responde. Con él ves qué hace Shikigami y puedes intervenir cuando quieras.",
  rex: [
    ["Lo ves y le hablas", "Cada persona o grupo que entregas tiene su pestaña. La sesión repasa primero lo que no habías contestado, lo investiga y prepara borradores para que los apruebes. Abre la pestaña para ver por dónde va, y escribe para intervenir."],
    ["La pestaña dice cómo va", "El grupo que sigue una sesión lleva una marca delante del nombre: 🟢 lo sigue, 🟡 en pausa, 🔴 sin conexión, ⚪️ ya no lo sigue. Otra pestaña es la de la guardia: a quién cubre y qué respondió por última vez."],
    ["Cerrar no es perder", "Una sesión cerrada se abre otra vez con la misma conversación. También puedes hacer que las de Claude Code que solo esperan se cierren para liberar memoria. Un mensaje las vuelve a abrir."],
  ],
  rexTabs: ["Alba","🟢 Accesos","🟡 Pagos"], rexLog: ["Alba tiene 2 mensajes sin respuesta","Mirado en el código: el token dura 30 minutos, cambiado ayer","Borrador: «30 minutos, lo cambiamos ayer». ¿Se lo envío a Alba?","Envíalo"],
  rexGet: "Solo Rex", rexNote: "La app puede instalar también Rex la primera vez que pulsas Empezar. Desde la línea de comandos, ejecuta la línea de arriba o shikigami recommend install rex. <a href=\"https://www.superlogical.com/rex\">Rex</a> es gratis y lo hace Superlogical, no nosotros. Necesita un chip de Apple y macOS 15 o posterior.",

  connectH: "Conecta la app<br>que ya usas", connectP: "Lark, WeChat, DingTalk, Slack, Telegram o WhatsApp: con una basta para empezar, y no tiene que ser Lark. Responder, decidir y el informe diario funcionan con cualquiera. WeChat puede sancionar la cuenta: lee las <a href='#faq'>preguntas</a> antes de conectarlo.",
  connect: [
    ["La ventana te guía", "Conecta en Ajustes &gt; Conexiones. En WeChat, pide un código de activación en Telegram, instala otro WeChat y entra en él: una ventana te guía. En WhatsApp, escanea un código. Telegram te lleva paso a paso. En Slack, envía un comando ya copiado, confirma y copia el código."],
    ["Primero, borradores", "Una conexión nueva solo escribe borradores y no envía ninguno. Cuando te guste lo que lees, deja que responda de verdad."],
    ["Se ve cuál se cayó", "Si una app se queda sin sesión, el icono de la barra de menús dice cuál, con un botón para entrar otra vez."],
  ],

  appTabs: ["Resumen", "Apps de chat", "Herramientas"],
  appAlts: ["Página Resumen de la app del Mac: cubre 6 chats y varias cosas esperan una decisión", "Ajustes: la lista de apps de chat con Lark, WeChat, DingTalk, Slack, Telegram y WhatsApp, y Conectar junto a las que faltan", "La página Herramientas: navegar, usar un móvil, correo y memoria, y si cada una está instalada"],
  more: [
    ["Lo que conviene tener", "Al abrirlo por primera vez, Shikigami muestra lo que falta, como una IA que redacte. Marca lo que quieras; cada programa viene de su propio autor."],
    ["Dale herramientas", "Buscar en el correo, usar webs, manejar un móvil: instala las que quieras en Herramientas."],
    ["En tu idioma", "Español, inglés, chino o japonés. Dos clics al pie de la barra lateral."],
  ],

  appH: "Todo se maneja desde la barra de menús", appP: "Abre la ventana y verás quién está cubierto y qué espera tu decisión. Necesita macOS 13 y se actualiza sola. También se responde sin la app.",

  whereH: "Dónde funciona", whereHead: ["App", "Qué hace allí", "¿Probado con una cuenta real?"],
  where: [
    ["Lark / Feishu", "Responde en chats directos y grupos, acepta tareas y despierta una sesión cuando alguien contesta. De estos chats aprende quién lleva cada cosa", "Sí"],
    ["WeChat", "Responde en los chats que elijas y despierta una sesión cuando alguien contesta. Necesita un Mac con Apple silicon y, al principio, un código de activación que pides en Telegram y aprueba una persona en 1 a 24 horas. Usa tu cuenta personal. Según la prensa, WeChat anunció el 3 de diciembre que las respuestas automáticas y tener varios WeChat abiertos cuentan como herramientas prohibidas. Shikigami hace ambas cosas y la cuenta puede recibir una sanción. No uses una que te importe", "El envío y el aviso de respuestas en un chat. Nadie lo ha usado aún sin Lark en un Mac real"],
    ["DingTalk", "A prueba. Responde en chats directos y en los grupos que elijas; al principio solo escribe borradores, hasta que le dejes enviar. Acepta pendientes como tareas", "Responder, no. Un usuario ha probado a enviar y recibir"],
    ["Slack", "A prueba, se conecta en la app del Mac. Responde en chats directos y cuando te mencionan en un canal; al principio solo escribe borradores, hasta que le dejes enviar. Despierta una sesión cuando alguien contesta", "Todavía no. Cuéntanos cómo te va"],
    ["Telegram", "A prueba, se conecta en la app del Mac escaneando un código. Responde en chats directos y, en los grupos que elijas, a lo que te menciona o te contesta; al principio solo escribe borradores, hasta que le dejes enviar. Despierta una sesión cuando alguien contesta. Sus condiciones limitan el uso de los datos con IA, y puede restringir tu cuenta", "Todavía no. Cuéntanos cómo te va"],
    ["Bot de grupo de Telegram", "A prueba. El bot entra en un grupo y prepara una respuesta cuando alguien lo menciona o le responde. La envías tú. Convierte los fallos en issues de GitHub y avisa al grupo cuando están arreglados", "Todavía no. Cuéntanos cómo te va"],
    ["WhatsApp", "A prueba, se conecta en la app del Mac escaneando un código, desde macOS 15. Responde en chats directos y en los grupos que elijas; al principio solo escribe borradores, hasta que le dejes enviar. Despierta una sesión cuando alguien contesta. WhatsApp no permite programas no oficiales y puede restringir tu cuenta", "Todavía no. Cuéntanos cómo te va"],
    ["Douyin", "Muestra los comentarios nuevos en la app del Mac con una respuesta preparada. Se envía cuando pulsas", "Leer comentarios, sí; enviar, no"],
    ["Correo", "Despierta a la sesión cuando llega una respuesta. En la app del Mac, la IA repasa tu bandeja de entrada. Anota como pendiente lo que te pide el correo nuevo (a prueba, viene desactivado)", "Solo la lectura. Los pendientes, todavía no"],
    ["X", "Despierta una sesión con una respuesta pública y recibe mensajes privados", "Solo la lectura pública"],
  ],
  whereMore: `<a href="${doc("platforms.md")}">Cómo conectar cada una (en inglés)</a>`,
  deviceHead: ["Ordenador o móvil", "Qué tienes", "Cómo está"],
  device: [
    ["Mac", "Todo. La app necesita macOS 13", "En uso diario"],
    ["Linux", "A prueba, sin app, con comandos. Lark, Slack, Telegram y DingTalk, pero no WeChat", "Pruebas automáticas de instalación, reinicio y actualización; no durante días en un ordenador de verdad"],
    ["Windows x64", "A prueba. Lark, Slack, Telegram y DingTalk, pero no WeChat ni WhatsApp. La app solo muestra y no cambia nada, y las respuestas aún no despiertan sesiones", "Probado con un Lark inventado, no en el ordenador de nadie"],
    ["iPhone", "Activa y detiene las respuestas, recoge tus decisiones y muestra el informe diario. Se empareja con tu Mac", "En TestFlight, no en la App Store"],
  ],

  askH: "Preguntas",
  faq: [
    ["¿Qué es Shikigami?", "Shikigami es tu secretario con IA: un programa de código abierto que funciona en tu propio ordenador. Responde en Lark (Feishu), WeChat y otros chats desde tu cuenta. Si hay que investigar o arreglar algo, lo hace una sesión de Claude Code o Codex, y lo que tienes que decidir te lo pregunta antes. Escribe en un chat y allí calla cinco minutos, o pulsa Pausar para quedarte con el chat. No tiene relación con la mascota de escritorio Shikigami ni con los programas del mismo nombre en Steam."],
    ["¿En qué se diferencia de un bot de Lark?", "Responde desde la cuenta con la que ya has entrado. No hay que añadir un bot al grupo. Al conectar se crea una app de Lark que solo usas tú: aceptas dos veces en el navegador. La gente te escribe donde siempre."],
    ["¿Funciona sin Lark?", "Sí. Con WeChat, DingTalk, Slack, Telegram o WhatsApp basta para responder, decidir, recibir el informe diario, pausar y reanudar, y puedes añadir Lark después sin perder nada. Quién lleva cada cosa también se aprende de cualquiera de ellas; fuera de Lark, solo de los chats que le encargas y de las personas que eliges. Es nuevo, y nadie lo ha usado aún en un Mac real sin Lark."],
    ["¿Se han probado DingTalk, Slack, Telegram y WhatsApp?", "La guardia aún no ha funcionado con una cuenta real en ninguna de las cuatro, por eso figuran a prueba. Al conectar solo escribe borradores. Si pruebas alguna, cuéntanos en GitHub cómo te fue, sin nombres ni mensajes."],
    ["¿Hace falta Rex?", "No. Sin él se responden los chats, te llegan las decisiones y se escribe el informe diario, y una sesión que tengas abierta en otro terminal también se despierta cuando contesta un colega. Lo que pierdes: al entregar una persona o un grupo no se abre sola una sesión que repase lo que estaba sin contestar, no hay pestaña de guardia ni estado en las pestañas, no puedes abrir una sesión directamente desde un correo y las sesiones que solo esperan no se cierran solas. Una sesión cerrada se puede volver a abrir; en un Mac, en su propio Terminal. <a href=\"https://www.superlogical.com/rex\">Rex</a> es gratis, lo hace Superlogical y no nosotros, y necesita un chip de Apple y macOS 15 o posterior. En un Mac con Intel, un sistema más antiguo, Linux o Windows, prescinde de él: Shikigami funciona, sin lo anterior. Linux y Windows siguen a prueba; sus otros límites están en «Dónde funciona»."],
    ["¿Hay app para el móvil?", "Hay una para iPhone. Activa y detiene las respuestas, recoge tus decisiones y muestra el informe diario. Está en TestFlight y aún no en la App Store. El móvil habla con tu Mac, así que el Mac tiene que estar encendido."],
    ["¿Recoge datos de uso?", "Solo un recuento anónimo, para saber en cuántos ordenadores se usa. Cada uno informa como mucho una vez al día de esto: las versiones de Shikigami y de la app, el sistema y el chip, el idioma, qué tipos de app de chat están conectados, si la guardia está activa, la semana en que se instaló y si es la primera vez en esta semana y en este mes. Sin identificador, cuentas, nombres ni nada de tus chats. El servidor deduce el país de la dirección de red y no guarda la dirección. El primer informe sale 24 horas después de que veas la explicación. Puedes desactivarlo en Ajustes cuando quieras, o bloquearlo del todo con DO_NOT_TRACK=1. Esta web también cuenta visitas, sin saber de quién. Los detalles están en la <a href=\"https://shikigami.leeguoo.com/es/privacy/\">política de privacidad</a>."],
    ["¿Puede decir algo equivocado?", "Tú eliges en qué chats responde. Puede dejar un mensaje sin responder, y se detiene cuando no sabe seguir o no puede saber si una respuesta llegó. Para ir con cuidado, empieza con Prueba: escribe borradores y no envía nada."],
    ["¿Qué hace «Vía libre»?", "Viene desactivada y la activas tú. Con ella, las sesiones hacen lo que se puede deshacer, producción incluida. Antes anotan cómo deshacer cada paso, y recibes un resumen a las 9:00 y a las 21:00. Borrar datos, gastar dinero o anular claves te espera. La sesión juzga qué se puede deshacer y Shikigami no puede comprobarlo: si dudas, déjala desactivada."],
    ["¿Saben los demás que lo escribió una IA?", "Lo decides tú. Normalmente no lleva marca, salvo cuando estás de vacaciones, y puedes poner una delante de cada mensaje. Si alguien pregunta en serio si es una IA, no lo niega y te deja la respuesta a ti."],
    ["¿Cómo conoce a mis colegas?", "Cuando activas el aprendizaje, lee tus chats para saber quién lleva cada cosa y cómo llamas a cada uno. Fuera de Lark solo lee los chats que le encargas y a las personas que eliges. Lo aprendido se queda en ese Mac. Puedes corregirlo o hacer que lo olvide todo."],
    ["¿Anota lo que acuerdo en un chat?", "Sí, cuando activas «Buscar fechas en los mensajes». Con Lark, las citas van a un calendario que solo ves tú. Se mueven si cambia la hora, desaparecen si se cancelan y te avisa si coinciden con otra. No invita a nadie. Sin Lark van al calendario de tu Mac."],
    ["¿Muchas sesiones abiertas gastan memoria?", "Puedes activar «Guardar las sesiones que solo esperan». Una sesión de Claude en Rex que lleva una hora parada se cierra, y se abre con la misma conversación cuando llega un mensaje. Es nuevo, y nadie lo ha tenido activado aún un día entero."],
    ["¿Adónde van mis mensajes?", "Shikigami funciona en tu ordenador y no tiene modelo propio. Para escribir una respuesta o un informe, o para aprender, pasa el texto a la herramienta de IA que instalaste, y esta lo envía a su proveedor."],
    ["¿Cuánto cuesta?", "Shikigami es gratis, con licencia MIT. Claude Code, Codex y las demás herramientas necesitan tu propia cuenta, con sus precios."],
    ["¿Qué ordenador necesito?", "Uno que no entre en reposo y siempre tenga conexión. En un Mac hace más cosas, y WeChat solo funciona en los que llevan Apple silicon, no en los Intel. Linux y Windows están a prueba y se manejan sobre todo con comandos."],
    ["¿Cómo lo paro o lo desinstalo?", "Para pararlo un rato, elige Pausar todo en el icono de la barra de menús. Para desinstalarlo, si usaste WeChat, desinstala primero wechat-use en la página Herramientas de la app y lleva a la papelera el otro WeChat, el que tiene wechat-use en el nombre, de la carpeta Aplicaciones de tu carpeta personal. Tu WeChat de siempre no se toca. Después ejecuta <code>shikigami oncall uninstall</code> en Terminal, que termina el servicio en segundo plano. Por último, ejecuta <code>brew uninstall --cask shikigami-app</code> y <code>brew uninstall --formula shikigami</code>. Sin Homebrew, lleva la app a la papelera y borra <code>~/.local/bin/shikigami</code>. Los chats y los ajustes se quedan en <code>~/.shikigami</code> y <code>~/.ocs/lark</code> hasta que los borres."],
    ["¿Tengo que actualizarlo?", "No. Shikigami y la app del Mac buscan una versión nueva cada hora más o menos y la instalan cuando no se está escribiendo ni enviando nada. Los chats cubiertos no cambian. Puedes desactivarlo."],
    ["¿Pueden restringir mi cuenta?", "Sí. Según la prensa, WeChat anunció el 3 de diciembre de 2026 que las respuestas automáticas, tener varios WeChat abiertos, simular pulsaciones y los scripts cuentan como herramientas prohibidas, y que sanciona las cuentas según la gravedad. Las respuestas de Shikigami y el segundo WeChat que necesita entran ahí, así que no uses una cuenta de WeChat que te importe. Si solo escribe borradores y los envías tú, el riesgo baja, pero el segundo WeChat sigue abierto y no desaparece. WhatsApp y Telegram también pueden restringir cuentas: WhatsApp no permite programas no oficiales y las condiciones de Telegram limitan el uso de sus datos con IA. Empieza con un chat que puedas vigilar."],
  ],

  foot: [["GitHub", GH], ["Guía de guardia (en inglés)", doc("oncall.md")], ["Configuración (en inglés)", doc("configuration.md")], ["Versiones", `${GH}/releases`], ["Privacidad", "https://shikigami.leeguoo.com/es/privacy/"], ["Colaborar", `${GH}/blob/main/CONTRIBUTING.md`], ["Apoyar", `${GH}/blob/main/README.md#support`]],
  bye: "Los mensajes salen con tu nombre. Empieza con un chat.",
};
