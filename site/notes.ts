// What docs/releases does not have: headings of its sections in other languages, and whole versions that were written in
// English only. The notes themselves stay in docs/releases (changelog.ts); from 0.85.0 on they bring Chinese, Japanese and
// Spanish along, and Korean is here.

/** The English heading of a section, and what stands above its Chinese, Japanese, Spanish or Korean text. */
export const TITLES: Record<string, Partial<Record<string, string>>> = {
  "Birthday, company and how somebody wants to be written to": { zh: "生日、公司，和对方希望怎么联系", ja: "誕生日、会社、連絡のしかたの希望", es: "Cumpleaños, empresa y cómo quiere que le escriban", ko: "생일, 회사, 원하는 연락 방식" },
  "Bring in what your other AIs remember": { zh: "把别的 AI 记住的收进来", ja: "ほかの AI が覚えていることを取り込む", es: "Trae lo que recuerdan tus otras IA", ko: "다른 AI가 기억하는 것 가져오기" },
  "Pictures in DingTalk, and a day on your phone": { zh: "钉钉能看图了，手机能按天看", ja: "DingTalk の画像と、スマホの 1 日表示", es: "Imágenes en DingTalk y el día en el móvil", ko: "DingTalk 사진 보기, 휴대폰의 하루 보기" },
  "Smaller changes in 0.95": { zh: "0.95 的其他变化", ja: "0.95 のそのほかの変更", es: "Otros cambios de la 0.95", ko: "0.95의 그 밖의 변경" },
  "Impressions bring a person back to mind": { zh: "印象：看一眼就想起这个人", ja: "印象：その人を思い出す手がかり", es: "Impresiones que te recuerdan a cada persona", ko: "인상: 그 사람을 떠올리게 하는 것들" },
  "See what you allowed, and who set each rule": { zh: "你答应过什么、规则是谁定的，都看得到", ja: "許可したことと、規則を決めた人が見えます", es: "Mira qué permitiste y quién puso cada regla", ko: "무엇을 허용했고 누가 규칙을 정했는지 보입니다" },
  "A date takes one sentence": { zh: "写一句话就能建日程", ja: "1 文で予定を作れます", es: "Una cita con una sola frase", ko: "한 문장으로 일정 만들기" },
  "Connect a mailbox and start your notes in the app": { zh: "在 App 里接邮箱、建笔记", ja: "アプリでメールを接続し、メモを始める", es: "Conecta un buzón y empieza tus notas en la app", ko: "앱에서 메일을 연결하고 메모 시작하기" },
  "Groups: one side answers, and questions stay in sight": { zh: "群里只由一边回，没人答的问题也不会丢", ja: "グループ：返信は片方だけ、答えのない質問も残ります", es: "Grupos: responde uno solo y las preguntas siguen a la vista", ko: "그룹: 한쪽만 답하고, 답 없는 질문도 남습니다" },
  "Smaller changes in 0.94": { zh: "0.94 的其他变化", ja: "0.94 のそのほかの変更", es: "Otros cambios de la 0.94", ko: "0.94의 그 밖의 변경" },
  "What somebody writes in a direct chat reaches the session at once": { zh: "私聊里对方说的话，会话马上收到", ja: "個人チャットの発言がすぐセッションに届きます", es: "En un chat directo, el mensaje llega enseguida a la sesión", ko: "개인 대화의 메시지가 세션에 바로 전달됩니다" },
  "Before it writes to somebody, a session knows who that is": { zh: "给人发消息前，会话先知道对方是谁", ja: "だれかに書く前に、相手を調べます", es: "Antes de escribir a alguien, la sesión sabe quién es", ko: "누군가에게 쓰기 전에 상대가 누구인지 압니다" },
  "Each chat can have its own way of writing": { zh: "每个聊天可以有自己的说话方式", ja: "チャットごとに書き方を決められます", es: "Cada chat puede tener su forma de escribir", ko: "대화마다 쓰는 방식을 따로 둘 수 있습니다" },
  "On-call no longer needs a tab": { zh: "值班不再占一个标签", ja: "当番にタブが要らなくなりました", es: "La guardia ya no necesita una pestaña", ko: "당번에 탭이 필요 없습니다" },
  "A session waiting in a group no longer keeps on-call out": { zh: "会话在群里等回复时，值班照样接别的事", ja: "グループで返事を待つ間も、当番がほかの話に答えます", es: "Una sesión que espera en un grupo ya no aparta a la guardia", ko: "세션이 그룹에서 답을 기다려도 당번이 다른 이야기에 답합니다" },
  "When reading stands still, it starts again by itself": { zh: "读消息停住了，会自己重新开始", ja: "読み取りが止まっても、自動で再開します", es: "Si la lectura se para, vuelve a empezar sola", ko: "읽기가 멈추면 스스로 다시 시작합니다" },
  "Chat sessions use the Codex you chose": { zh: "选了 Codex，聊天的会话也用 Codex", ja: "Codex を選べば、チャットのセッションも Codex に", es: "Las sesiones de los chats usan el Codex que elegiste", ko: "Codex를 고르면 채팅 세션도 Codex로" },
  "You hear when a session keeps a message out": { zh: "会话没收下消息，会告诉你", ja: "セッションが受け取らなかったメッセージを知らせます", es: "Te avisa si una sesión no deja entrar un mensaje", ko: "세션이 메시지를 받지 않으면 알려 줍니다" },
  "People: a graph that keeps up, and more of your private life": { zh: "人脉：关系图不卡了，「生活」里的人也多了", ja: "人間関係：図が軽くなり、「プライベート」の人も増えました", es: "Personas: un gráfico ágil y más de tu vida privada", ko: "인맥: 관계도가 가벼워지고 사생활에 사람이 늘었습니다" },
  "Dates says what is missing in Lark": { zh: "缺日历权限时，日程会说清楚", ja: "カレンダーの権限がないときは、そう表示します", es: "Fechas dice qué falta en Lark", ko: "Lark 캘린더 권한이 없으면 알려 줍니다" },
  "Who answers in each chat, and what became of it": { zh: "每个聊天谁在回、回了没有", ja: "どのチャットに誰が返信し、どうなったか", es: "Quién responde en cada chat y qué pasó", ko: "대화마다 누가 답하고 어떻게 되었는지" },
  "People: everybody you talked with, and how far the reading is": { zh: "人脉：聊过的人都在，读到哪了看得见", ja: "人脈：話した人は全員、進み具合も見えます", es: "Personas: todos con los que hablaste, y por dónde va la lectura", ko: "인맥: 대화한 사람 모두, 그리고 진행 상황" },
  "The assistant shows its steps and has work done": { zh: "助手看得到在做什么，也能把事办了", ja: "アシスタントの手順が見え、作業も任せられます", es: "El asistente muestra sus pasos y encarga trabajo", ko: "어시스턴트가 과정을 보여 주고 일도 맡깁니다" },
  "The island is there all day": { zh: "灵动岛平时也在", ja: "アイランドがいつも出ています", es: "La isla está todo el día", ko: "아일랜드가 하루 종일 보입니다" },
  "Several matters in one chat no longer get mixed up": { zh: "一个聊天里几件事不再搅在一起", ja: "1 つのチャットの複数の件が混ざらなくなりました", es: "Varios asuntos en un chat ya no se mezclan", ko: "한 대화의 여러 일이 섞이지 않습니다" },
  "When something is stuck or old, it says so": { zh: "卡住了、版本旧了，会直接告诉你", ja: "止まったときも古いときも、はっきり伝えます", es: "Si algo se atasca o es antiguo, lo dice", ko: "멈췄거나 오래되면 알려 줍니다" },
  "The first minutes, and the anonymous count": { zh: "刚装好的几分钟，和匿名统计", ja: "最初の数分と、匿名の集計", es: "Los primeros minutos y el recuento anónimo", ko: "처음 몇 분, 그리고 익명 집계" },
  "A daily report you can read from top to bottom": { zh: "日报能从头读到尾了", ja: "日報を上から順に読めるようになりました", es: "Un informe diario que se lee de arriba abajo", ko: "처음부터 끝까지 읽히는 일일 보고" },
  "The assistant answers questions": { zh: "助手能答问题了", ja: "アシスタントが質問に答えます", es: "El asistente responde preguntas", ko: "어시스턴트가 질문에 답합니다" },
  "Sessions that wait for you are listed": { zh: "停下来等你的会话会列出来", ja: "あなたを待っているセッションが並びます", es: "Se listan las sesiones que te esperan", ko: "나를 기다리는 세션이 목록에 나옵니다" },
  "The installer has an address of its own": { zh: "安装脚本有了自己的地址", ja: "インストーラーに専用のアドレスができました", es: "El instalador tiene su propia dirección", ko: "설치 스크립트에 자체 주소가 생겼습니다" },
  "Dates is a calendar, by week or by day": { zh: "日程能按周、按天看了", ja: "日程を週や日で見られるようになりました", es: "Fechas es un calendario, por semana o por día", ko: "일정을 주 단위, 일 단위로 봅니다" },
  "The installer comes first": { zh: "安装改成先推荐脚本", ja: "インストールはスクリプトを先に案内", es: "El instalador va primero", ko: "설치 스크립트를 먼저 안내합니다" },
  "Updates through Homebrew no longer stand still": { zh: "通过 Homebrew 更新不再卡住", ja: "Homebrew 経由の更新が止まらなくなりました", es: "Las actualizaciones por Homebrew ya no se quedan paradas", ko: "Homebrew를 통한 업데이트가 더는 멈추지 않습니다" },
  "Learning says what it is doing": { zh: "点了学习，看得出它在做什么", ja: "学習が今何をしているか分かるように", es: "El aprendizaje dice qué está haciendo", ko: "학습이 지금 무엇을 하는지 보여 줍니다" },
  "Memory keeps one matter together": { zh: "记忆：同一件事接成一件", ja: "記憶：同じ件を 1 つにまとめます", es: "Memoria: un asunto, una sola entrada", ko: "기억: 같은 일을 하나로" },
  "Lark colleagues come along to a new computer": { zh: "换电脑，飞书同事的资料也能带走", ja: "Lark の同僚の情報も新しいパソコンへ", es: "Los colegas de Lark también pasan al ordenador nuevo", ko: "Lark 동료 정보도 새 컴퓨터로" },
  "Backups, and a new computer": { zh: "备份，换电脑也能带走", ja: "バックアップと新しいパソコンへの引っ越し", es: "Copias de seguridad, y otro ordenador", ko: "백업, 그리고 새 컴퓨터로 옮기기" },
  "WeChat on quiet nights": { zh: "微信半夜没人说话时不再误报", ja: "WeChat が静かな夜の誤報をなくしました", es: "WeChat en noches tranquilas", ko: "조용한 밤의 WeChat 오보를 없앴습니다" },
  "Each chat answered in its own way": { zh: "每个对话按自己的方式回", ja: "チャットごとに返し方を変える", es: "Cada chat, a su manera", ko: "대화마다 답하는 방식을 다르게" },
  "See what Shikigami will ask for you": { zh: "到点要帮你问的，都列出来了", ja: "時間になったら聞くことの一覧", es: "Lo que Shikigami preguntará por ti", ko: "대신 물어볼 일을 한눈에" },
  "What your AI allowance goes into": { zh: "看得到 AI 额度用在哪", ja: "AI の利用枠が何に使われたか", es: "En qué se va la cuota de tu IA", ko: "AI 사용량이 어디에 쓰였는지" },
  "More works on Windows": { zh: "Windows 上能做的更多了", ja: "Windows でできることが増えました", es: "Más cosas funcionan en Windows", ko: "Windows에서 더 많은 일이 됩니다" },
  "When something is stuck": { zh: "卡住的时候", ja: "止まってしまったとき", es: "Cuando algo se atasca", ko: "무언가 멈췄을 때" },
  "Say it to the assistant": { zh: "说一句话，让助手去做", ja: "アシスタントにひとこと", es: "Díselo al asistente", ko: "비서에게 한마디로" },
  "Your other Macs": { zh: "连接你的另一台 Mac", ja: "別の Mac をつなぐ", es: "Tus otros Mac", ko: "내 다른 Mac 연결하기" },
  "On-call goes on by itself": { zh: "停下来以后会自己接着回", ja: "止まっても自動で再開", es: "La guardia sigue sola", ko: "멈춰도 스스로 이어서 답합니다" },
  "People and setup with WeChat alone": { zh: "只用微信，也顺手多了", ja: "WeChat だけでも使いやすく", es: "Mejor si solo usas WeChat", ko: "WeChat만 써도 더 편하게" },
  "For your sessions": { zh: "会话用起来更顺", ja: "セッションをもっと使いやすく", es: "Para tus sesiones", ko: "세션을 더 편하게" },
  "A new Mac needs only the app": { zh: "新 Mac 装上 App 就能用", ja: "新しい Mac でもアプリだけで", es: "En un Mac nuevo basta con la app", ko: "새 Mac에는 앱만 있으면 됩니다" },
  "Updates, Documents and recommended tools: fixed": { zh: "修复：更新、文稿弹窗和推荐工具", ja: "修正：更新、書類の確認、おすすめツール", es: "Corregido: actualizaciones, Documentos y herramientas recomendadas", ko: "수정: 업데이트, 문서 폴더 질문, 추천 도구" },
  "Who does what, from any chat app": { zh: "谁负责什么，哪个聊天软件都能整理", ja: "誰が何の担当か、どのチャットアプリからでも", es: "Quién hace qué, desde cualquier app de chat", ko: "누가 무엇을 맡는지, 어느 채팅 앱에서든" },
  "A session for a chat before anybody writes there": { zh: "还没人说话，也能先开会话", ja: "誰も書いていないチャットにもセッションを", es: "Una sesión antes de que nadie escriba", ko: "아무도 말하지 않은 대화에도 세션 열기" },
  "The daily report by project, person or group": { zh: "日报按项目、人或群看", ja: "プロジェクト、人、グループごとの日報", es: "El informe diario por proyecto, persona o grupo", ko: "프로젝트, 사람, 그룹별 일일 보고" },
  "Learn from all of WeChat once": { zh: "从全部微信聊天里学一次", ja: "WeChat 全体から一度に学ぶ", es: "Aprender una vez de todo WeChat", ko: "WeChat 전체에서 한 번에 배우기" },
  "People you only hear about, and agreed dates": { zh: "听说过的人，和约好的日期", ja: "話に聞く人と、決めた日程", es: "Personas de las que oyes hablar y fechas acordadas", ko: "전해 들은 사람과 약속한 날짜" },
  "Sessions: the right tab, and no waiting at a question": { zh: "会话：直接到那个标签，不再停在确认页", ja: "セッション：該当するタブへ直接、確認待ちで止まらない", es: "Sesiones: a su pestaña y sin quedarse en una pregunta", ko: "세션: 해당 탭으로 바로 이동, 확인 질문에서 멈추지 않음" },
  "With the AI mark or without": { zh: "带不带 AI 标记", ja: "AI の印あり、印なし", es: "Con marca de IA o sin ella", ko: "AI 표시를 붙일 때와 뺄 때" },
  "Fewer switches": { zh: "少几个开关", ja: "スイッチを減らしました", es: "Menos interruptores", ko: "줄어든 스위치" },
  "Who waits for you, in one list": { zh: "谁在等你回，一栏看完", ja: "返信待ちを 1 つの一覧に", es: "Quién espera tu respuesta, en una lista", ko: "답장을 기다리는 사람을 한 목록에서" },
  "Off means off": { zh: "关掉就是关掉", ja: "オフは本当にオフ", es: "Apagado es apagado", ko: "끄면 정말 꺼집니다" },
  "WeChat groups": { zh: "微信群", ja: "WeChat グループ", es: "Grupos de WeChat", ko: "WeChat 그룹" },
  "Smaller changes": { zh: "其他变化", ja: "そのほか", es: "Además", ko: "그 밖의 변경" },
  "To-dos from your mail": { zh: "邮件变待办", ja: "メールからやることへ", es: "Pendientes desde el correo", ko: "메일에서 할 일로" },
  "A front desk for your group (beta)": { zh: "群前台（试用）", ja: "グループの受付（ベータ）", es: "Una recepción para tu grupo (beta)", ko: "그룹 안내 데스크 (시험판)" },
  "Fewer questions for you": { zh: "少来问你", ja: "あなたへの質問を減らす", es: "Menos preguntas para ti", ko: "나에게 덜 묻기" },
  "Look it up again: the Memory page": { zh: "「记忆」页，问一句就能找到", ja: "「記憶」ページで探す", es: "La página Memoria", ko: "기억 페이지에서 다시 찾기" },
  "People, leave and calendars": { zh: "人脉、休假和日历", ja: "人脈、休暇、カレンダー", es: "Personas, ausencias y calendarios", ko: "사람, 휴가, 캘린더" },
  "Lark, connected in the app": { zh: "飞书在 App 里就能连", ja: "Lark をアプリで接続", es: "Lark, desde la app", ko: "앱에서 Lark 연결" },
  "Also in this version": { zh: "其他变化", ja: "そのほか", es: "Además", ko: "그 밖의 변경" },
  "If you use WeChat, read this first": { zh: "用微信的请先看这条", ja: "WeChat をお使いの方へ", es: "Si usas WeChat, lee esto primero", ko: "WeChat을 쓴다면 먼저 읽어 주세요" },
  "Your leave, set in the app": { zh: "在 App 里设休假", ja: "アプリで休暇を設定", es: "Tus ausencias, en la app", ko: "앱에서 휴가 설정" },
  "Slack, Telegram and WhatsApp, connected in the app": { zh: "在 App 里连接 Slack、Telegram 和 WhatsApp", ja: "Slack、Telegram、WhatsApp をアプリで接続", es: "Slack, Telegram y WhatsApp, desde la app", ko: "앱에서 Slack, Telegram, WhatsApp 연결" },
  "Better answers": { zh: "回复更稳妥", ja: "より確かな返信", es: "Mejores respuestas", ko: "더 나은 답장" },
  "Also new": { zh: "其他变化", ja: "そのほか", es: "Además", ko: "그 밖의 변경" },
  "An anonymous count, and how to turn it off": { zh: "匿名统计，随时能关", ja: "匿名の集計と、オフにする方法", es: "Un recuento anónimo, y cómo desactivarlo", ko: "익명 집계와 끄는 방법" },
  "Recommended programs, installed in one go": { zh: "推荐的程序，一次装好", ja: "おすすめのプログラムをまとめて導入", es: "Los programas recomendados, de una vez", ko: "추천 프로그램을 한 번에 설치" },
};

/** By section: joined to the text of docs/releases as if it stood there. */
export const SECTIONS: Record<string, Partial<Record<string, string>>> = {
  "Birthday, company and how somebody wants to be written to": {
    ko: "상대가 대화에서 직접 말한 것이 카드에 나옵니다. 누르면 원문과 날짜가 보입니다.\n\n- **원하는 연락 방식**: \"음성 말고 글로\" 같은 바람을 세션이 그 사람에게 쓰기 전에 알게 되고, 초안도 따릅니다. AI는 정해진 여덟 가지 중에서만 고를 수 있어, 대화에 끼워 넣은 말이 세션에 대한 지시가 되지 않습니다. 직접 쓰는 내용에는 제한이 없습니다.\n- **생일**은 일정의 그날에도 나옵니다. 축하 메시지를 자동으로 보내지는 않습니다.\n- **회사**는 이전 회사까지 볼 수 있습니다. Lark 동료는 제외합니다.\n- **그곳의 현재 시각**은 상대의 도시를 알고 시차가 있을 때 나옵니다. 후속 연락이 상대의 밤에 걸리면 알려 주고, 시간은 바꾸지 않습니다.\n- 직접 쓰고, 바꾸고, 지우고, 되돌릴 수 있습니다. 생일과 회사는 세션, 초안, 휴대폰으로 가지 않습니다.\n\n예전 대화를 하루 최대 8개씩 읽으며 채웁니다. 지어낸 대화로만 시험했습니다.",
  },
  "Bring in what your other AIs remember": {
    ko: "기억 화면의 \"가져오기\"로 이 컴퓨터의 Claude Code와 Codex가 기억하는 것, CLAUDE.md와 AGENTS.md의 내용을 모읍니다. Markdown 폴더, ChatGPT나 Claude의 내보내기 파일, 붙여 넣은 글도 더할 수 있습니다.\n\n- 먼저 무엇이 얼마나 있는지만 보여 주고, 고르기 전에는 읽지 않습니다.\n- 프로젝트별로 정리하고 같은 내용은 하나로 합칩니다. 이미 있는 것은 뺍니다.\n- 비밀번호, 신분증과 카드 번호, 주소는 가져오지 않습니다.\n- 한 번에 가져온 것은 한 번에 되돌릴 수 있고, 그 뒤 고친 것은 남습니다.\n\nAI 없이 이 컴퓨터의 규칙으로만 동작합니다. ChatGPT와 Claude의 실제 내보내기 파일로는 아직 시험하지 않았습니다.",
  },
  "Pictures in DingTalk, and a day on your phone": {
    ko: "- **DingTalk**: 당번이 답을 쓸 때 그 대화의 사진을 봅니다. 한 번에 최대 4장, 장당 4 MB까지이고 Claude와 Codex에서 됩니다. 만들어 준 @Dr-wgy 님, 고맙습니다.\n- **휴대폰**의 개요에서 물어볼 일을 하루씩 한 줄로 봅니다. 누르면 시간을 바꾸거나, 건너뛰거나, 취소할 수 있습니다. 캘린더와 일정은 Mac에만 나옵니다.\n\n실제 휴대폰에서는 아직 시험하지 않았습니다.",
  },
  "Smaller changes in 0.95": {
    ko: "- 나를 기다리는 세션을 확인 버튼으로 접어 둘 수 있고, 다시 멈추면 또 알려 줍니다. Rex가 탭을 바꾸지 못하면 어느 창의 몇 번째 탭인지 알려 줍니다.\n- herdr 0.9.1 이상에서 도는 세션을 열면 해당 창으로 갑니다.\n- 메일 화면 아래에서 메일함 연결을 끊을 수 있습니다. QQ, 163, 126, iCloud는 chrome-use가 내 Chrome에서 인증 코드 페이지까지 안내합니다. 로그인과 코드 생성은 직접 합니다. 실제 계정으로는 시험하지 않았습니다.\n- DingTalk 기업용 AntDing만 있는 컴퓨터에서도 열립니다. 대화를 넘기지 못했다는 옛 오류가 더는 남지 않습니다. 고쳐 준 @wangjs-jacky 님, 고맙습니다.\n- 업데이트할 때마다 macOS가 폴더 접근을 다시 묻지 않습니다. 명령줄에도 앱과 같은 정식 서명이 붙고, 당번은 문서, 데스크탑, 다운로드 폴더에서 돌지 않습니다. macOS가 마지막으로 한 번 더 물을 수 있습니다. 두 원인을 모두 찾아 준 @PointMountain 님, 고맙습니다.\n- 이름이 같은 사람과 그룹을 채팅 화면에서 구별할 수 있습니다. 지금은 Lark에서만 됩니다.\n- AI 버전이 너무 낮아 답장을 쓰지 못하면 어떤 AI인지, 지금 버전이 무엇인지 보여 줍니다.\n- Ghostty를 쓰고 있으면 시키가미가 여는 Codex 세션도 Ghostty에서 열립니다. ocs 0.9.63이 필요합니다.",
  },
  "Impressions bring a person back to mind": {
    ko: "사람 카드는 누구인지 알려 주는 한두 문장으로 시작합니다. 그 아래에 \"등산에서 당신이 물병을 떨어뜨렸다\"처럼 대화에 나온 구체적인 일이 원문과 함께 있습니다.\n\n- 직접 추가하고, 바꾸고, 지우고, 되돌릴 수 있습니다. 내가 쓴 것은 그대로 남고 지운 것은 돌아오지 않습니다.\n- 이름이 생각나지 않으면 기억나는 일로 검색하세요.\n- 상대가 자기 것이라고 알려 준 전화번호와 메일 주소를 복사할 수 있습니다. 세션은 내가 직접 입력해 요청했을 때만 받습니다.\n- 건강, 돈, 주소, 신념, 다툼, 사람에 대한 평가는 기록하지 않습니다. 인상은 세션, 초안, 휴대폰으로 가지 않습니다.\n\n예전 대화는 하루 최대 8개씩 다시 읽으므로 며칠 걸립니다. 지어낸 대화로만 시험했습니다.",
  },
  "See what you allowed, and who set each rule": {
    ko: "설정에서 내가 허용했고 아직 유효한 것을 한 목록으로 봅니다. 누구에게, 언제까지, 몇 번 쓰였는지 나오고 한 번 눌러 거둘 수 있습니다.\n\n- 세션이 Lark 그룹을 어떻게 보고 있는지, 무엇에 깨어나는지 볼 수 있습니다.\n- 요청, 시간당 한도, AI 표시를 나와 세션 중 누가 언제 정했는지 나옵니다.\n- 세션이 제한을 풀면 한 번 알려 주고 되돌릴 수 있습니다. 거둔 것을 세션이 다시 정할 수 없습니다.\n- Claude Code가 메시지를 승인 대기로 두면, 시키가미가 Claude 세션에 바로 보내도 되는지 한 번 묻습니다. ocs 0.9.61이 필요합니다.",
  },
  "A date takes one sentence": {
    ko: "날짜 화면에 \"내일 오후 3시에 린에게 전화\"라고 쓰면, 알아들은 시간을 먼저 보여 주고 확인하면 저장합니다. 어시스턴트에게 말해도 됩니다.\n\n- 시간이 되면 알려 줄 수 있습니다. 오류 알림을 끄면 이 알림도 오지 않습니다.\n- Mac 캘린더의 일정도 함께 볼 수 있습니다. 직접 켜야 하며 이 Mac에서만 읽습니다.\n\n일정은 한 시간으로 만들어지고 반복 일정은 캘린더에서 만듭니다. 실제 캘린더로는 아직 시험하지 않았습니다.",
  },
  "Connect a mailbox and start your notes in the app": {
    ko: "- **메일**: 주소를 쓰면 서버를 자동으로 찾고 인증 코드 페이지를 엽니다. 코드를 복사하면 자동으로 채워지고 키체인에 저장됩니다. Outlook과 Microsoft 365는 아직 연결할 수 없습니다.\n- **기억**: 한 번 누르면 AI가 찾아보는 메모를 이 컴퓨터에만, 계정 없이 만듭니다. 비공개 저장소 동기화는 나중에 고를 수 있습니다.\n\n실제 메일함과 GitHub 계정으로는 아직 시험하지 않았습니다.",
  },
  "Groups: one side answers, and questions stay in sight": {
    ko: "- **양쪽이 답하는 그룹**: 당번과 세션이 모두 답하고 있으면 누가 맡을지 한 번 묻습니다.\n- **답 없는 질문**은 내용과 함께 목록에 남습니다. 네 시간 뒤 세션에 한 번 알리고, 세션이 스스로 재촉하지는 않습니다.\n- **Lark 그룹의 주제**: 맡은 세션이 닫히면 3~4분 안에 메모와 함께 넘깁니다.\n- **대화를 새 세션에 넘길 때** 나던 \"paths[0]\" 오류를 고쳤습니다. 찾아서 고쳐 준 @wangjs-jacky 님, 고맙습니다.\n\n실제 그룹에서는 아직 시험하지 않았습니다.",
  },
  "Smaller changes in 0.94": {
    ko: "- 설정의 정보에서 함께 쓰는 도구와 내장된 오픈 소스를 라이선스와 함께 볼 수 있습니다.\n- 화면 위의 아일랜드를 왼쪽이나 오른쪽으로 옮기고, 한 화면에만 나오게 할 수 있습니다.\n- Telegram 암호화를 시스템의 것으로 바꿨습니다. 실제 계정으로는 시험하지 않았으니, 연결되지 않으면 알려 주세요.\n- 세션을 열면 Rex가 앞으로 나옵니다.\n- 닫은 업데이트 카드와 메일 알림은 다시 나오지 않습니다.\n\n대부분을 원인과 함께 알려 준 @PointMountain 님, 고맙습니다.",
  },
  "What somebody writes in a direct chat reaches the session at once": {
    ko: "세션이 맡은 개인 대화에서는 상대가 보낸 메시지를 발견하는 즉시 세션을 깨웁니다. 전에는 인용 없는 짧은 답이 몇 분씩 기다릴 때가 있었습니다.\n\n- 여섯 개 채팅 앱에서 모두 같고, 이미 맡은 대화도 다시 설정할 필요가 없습니다.\n- 일하는 중인 세션에도 \"고마워요\" 같은 말이 바로 전달됩니다.\n- `party status`에서 몇 개가 언제까지 기다리는지 볼 수 있습니다.\n\n그룹은 전과 같습니다. 실제 계정으로는 아직 시험하지 않았습니다.",
  },
  "Before it writes to somebody, a session knows who that is": {
    ko: "평소 쓰는 세션에서 \"이걸 린에게 보내 줘\"라고만 해도, 상대가 누구인지, 어떤 관계인지, 평소 어떻게 말하는지 먼저 찾아본 뒤 씁니다.\n\n- `shikigami who <이름>`으로 기록을 볼 수 있습니다. 이름이 같은 사람이 있으면 누구인지 묻습니다.\n- 지어낸 인물로 시험했을 때 15번 모두 먼저 찾아봤습니다. 이전 설명으로는 15번 중 1번이었습니다.\n- 사생활의 사람은, 내가 직접 그 사람에게 쓰라고 했을 때만 호칭, 말투, 그 또는 그녀, 관계를 세션에 알려 줍니다. 전에는 아무것도 주지 않았습니다. 남의 메시지로 깨어난 세션과 Codex에는 여전히 주지 않습니다.\n\n실제 계정으로는 아직 시험하지 않았습니다.",
  },
  "Each chat can have its own way of writing": {
    ko: "Chats에서 \"…\"를 누르면 AI가 그 대화에서 무엇을 따라 쓰는지 보고 바꿀 수 있습니다.\n\n- 그 대화 하나만 읽고 내 말투를 배우게 할 수 있습니다. 실제로 받은 질문 세 개에 대해 지금의 답, 배운 뒤의 답, 내가 한 답을 나란히 보여 줍니다. 받아들이기 전에는 저장하지 않고, 아무것도 보내지 않습니다.\n- 당번의 초안과 세션이 같은 내용을 따릅니다. 이전 버전이나 평소 방식으로 되돌릴 수 있습니다.\n- 나만 바꿀 수 있고 세션은 볼 수만 있습니다.\n\n지어낸 대화로만 시험했습니다.",
  },
  "On-call no longer needs a tab": {
    ko: "Mac 앱이 있으면 당번은 백그라운드에서 일합니다. 닫아도 다시 나타나던 Rex 탭이 없어졌습니다.\n\n- 보고 싶을 때는 앱 메뉴에서 엽니다. 닫아도 당번은 멈추지 않습니다.\n- 답을 쓰고 있지 않을 때 스스로 바뀌므로 다시 설치할 필요가 없습니다.\n- macOS가 폴더 사용을 물을 수 있습니다. 답이 없으면 약 4분 뒤 탭으로 돌아가 계속 일하고, 개요에 무엇을 허용할지 나옵니다.\n\n앱이 없으면 전과 같습니다.",
  },
  "A session waiting in a group no longer keeps on-call out": {
    ko: "전에는 세션이 맡긴 그룹에 한 번 쓰고 답을 기다리면 당번이 하루 동안 그 그룹을 그대로 두었습니다. 이제 나머지 이야기에는 답합니다.\n\n- 세션의 메시지를 인용한 것, 그 주제 안의 글, 질문받은 사람이 10분 안에 이어 쓴 글은 세션에 갑니다.\n- 다른 새 이야기는 당번이 답합니다. 먼저 세션이 맡은 일을 확인하고 그 일이면 넘깁니다.\n- 둘 다 답하는 일은 없습니다.\n\n어느 일에 관한 글인지는 AI가 판단합니다. 실제 그룹에서는 아직 시험하지 않았습니다.",
  },
  "When reading stands still, it starts again by itself": {
    ko: "세션을 위해 메시지를 읽는 프로그램이 몇 분씩 멈추어도 아무도 모를 때가 있었습니다. 이제 1분 동안 멈추면 스스로 다시 시작하고 어느 단계에서 멈췄는지 기록합니다. 2분 넘게 끊겼다면 메시지가 늦게 왔다고 세션에 알려, 누가 이미 답했는지 먼저 보게 합니다.\n\n멈추는 원인은 아직 모릅니다. 이제 로그에 위치가 남습니다. 접어 둔 세션의 대기 탭도 하나만 남습니다.",
  },
  "Chat sessions use the Codex you chose": {
    ko: "설정에서 Codex를 골랐다면 당직이 채팅용으로 여는 세션도 이제 Codex입니다. 전에는 항상 Claude Code였습니다. 닫은 세션은 멈춘 곳부터 이어집니다. Codex 세션은 아직 자동으로 접히지 않습니다.",
  },
  "You hear when a session keeps a message out": {
    ko: "권한 확인을 건너뛰는 세션 등에서 Claude Code는 메시지를 승인 대기로 두었다가 5분 뒤 버립니다. 전에는 시키가미가 이를 전달된 것으로 여겨 메시지가 사라졌습니다. 이제 한 번 알려 드리고, 버려진 메시지는 당직에게 넘기거나 아무도 보지 않았다고 알려 줍니다.",
  },
  "People: a graph that keeps up, and more of your private life": {
    ko: "사람이 많으면 누군가 말할 때마다 관계도 전체를 다시 그렸습니다. 이제 모두 제자리에 있고 새로 온 사람만 자리를 찾습니다.\n\n사생활에는 가족이나 친구로 확인된 사람만 들어가 거의 비어 있었습니다. 이제 WeChat, WhatsApp, Telegram에서 따로 대화했고 이틀 이상 메시지를 보낸 사람도 들어갑니다. 업무나 거래로 아는 사람은 빠집니다. 그렇다고 친구라고 부르지는 않으며, 직접 옮긴 사람은 그대로 있습니다. 그래도 비어 있으면 한 번 눌러 대화한 사람을 모두 넣을 수 있습니다.",
  },
  "Dates says what is missing in Lark": {
    ko: "Lark 로그인에 캘린더 권한이 없을 때 로그아웃되었다고 잘못 나오던 것을 고쳤습니다. 이제 이유를 알려 주고, 캘린더 권한만 요청하는 버튼이 있습니다. 동의하면 바로 다시 읽습니다.",
  },
  "Who answers in each chat, and what became of it": {
    ko: "Chats 화면은 왼쪽에 세션, 오른쪽에 대화를 보여 줍니다.\n\n- 줄마다 답했는지, 답하지 않은 이유, 나를 기다리는지 나옵니다. 한 번 누르면 과정이 보이고 두 번 누르면 대화가 열립니다.\n- 대화를 다른 세션으로 끌어다 놓으면 담당이 바뀌고, 되돌릴 수도 있습니다.\n- 다른 사람의 글은 화면을 열 때 읽고 저장하지 않습니다. 번호, 시각, 이유는 일주일 동안 보관합니다.\n\n실제 Slack, Telegram, WhatsApp, DingTalk 계정으로는 아직 시험하지 않았습니다.",
  },
  "People: everybody you talked with, and how far the reading is": {
    ko: "개인 대화에서 서로 글을 썼다면 얼마나 오래되었든 인맥에 나옵니다. Mac이 AI 없이 1분에 여러 개씩 세고, 찾은 사람은 바로 보입니다.\n\n- 앱마다 한 줄씩 있어 몇 번째인지, 모두 몇 개인지, 왜 멈췄는지 알 수 있습니다.\n- AI는 가장 자주 대화하는 40명부터 읽고 나머지를 이어서 읽습니다. 하루 질문은 20번까지이고, 원하면 20명을 더 읽게 할 수 있습니다.\n- 보고 싶지 않은 앱의 사람들은 카드나 읽기 화면에서 한 번에 뺄 수 있고, 언제든 되돌릴 수 있습니다.\n- 사생활에는 가족, 친구, 직접 넣은 사람만 들어갑니다. 거의 모르는 사람은 목록에만 있습니다.\n- Douyin에 댓글만 단 사람은 더는 인맥에 넣지 않습니다.\n\n컴퓨터의 WeChat에는 그 컴퓨터가 받은 기록만 있습니다.",
  },
  "The assistant shows its steps and has work done": {
    ko: "첫 답이 33초 대신 약 6초 만에 나옵니다(Lark와 WeChat을 연결하고 한 문장으로 세 가지를 물은 경우). 아래에 지금 하는 일이 나오고, 일마다 카드가 따로 있습니다.\n\n그룹에서 답이 없는 것을 보고 한 번 답해 달라고 하면 그 대화를 맡은 세션에 넘깁니다. 없으면 버튼으로 새로 엽니다. 그 일을 하는 동안에만 그룹을 읽습니다.\n\n설치된 앱에서 이 버튼을 실제로 눌러 보는 것은 아직 시험하지 않았습니다.",
  },
  "The island is there all day": {
    ko: "기다리는 일이 없을 때도 화면 위에 작은 표시가 남습니다.\n\n- 방금 누구에게 답했는지, 답을 쓰는 중인지, 몇 개의 대화가 기다리는지, 멈췄는지 한 가지만 보여 줍니다.\n- 포인터를 올리면 오늘 보낸 답, 기다리는 대화, 일하는 세션이 보이고 모두 멈출 수도 있습니다.\n- 나를 기다리며 멈춘 세션도 한 번 나타납니다.\n- 화면을 잠그거나 전체 화면 영상을 볼 때는 나오지 않고, 화면을 공유할 때는 이름이 나오지 않습니다. 설정의 알림에서 끌 수 있습니다.\n\n서명된 앱과 화면 두 대로는 아직 시험하지 않았습니다.",
  },
  "Several matters in one chat no longer get mixed up": {
    ko: "- 두 세션이 같은 사람에게 물을 때, 한 가지 이야기가 끝나거나 대화가 10분 동안 조용해질 때까지 다른 세션의 메시지는 기다립니다.\n- Lark 그룹의 주제 하나를 세션 하나에 맡길 수 있습니다. 그 주제는 맡은 세션만 깨웁니다.\n- 확실히 전달된 메시지로 다시 깨우지 않습니다.\n- 멈추거나 지우면 안 되는 것을 주제에 적어 두면 그룹의 다른 세션과 이어받는 세션이 알게 됩니다.\n- 맡긴 개인 대화에서 세션이 답을 기다리는 동안 다른 새 이야기가 나오면 당번이 답합니다.\n\n지어낸 대화로만 시험했고 실제 Lark 주제로는 아직입니다.",
  },
  "When something is stuck or old, it says so": {
    ko: "- 연결되지 않으면 어느 채팅 앱에서 멈췄는지 알려 주고, 그 앱만 건너뛸 수 있습니다.\n- 버전이 뒤처지면 며칠 늦었는지, 새 버전에 무엇이 있는지 알려 줍니다. 확인하지 못했을 때 최신이라고 하지 않습니다.\n- 웹사이트에 자주 생기는 문제를 모은 페이지가 생겼습니다: https://shikigami.leeguoo.com/ko/help/\n\n0.79.0 이전 버전은 스스로 업데이트하지 않습니다. 설치 스크립트를 한 번 실행하세요.",
  },
  "The first minutes, and the anonymous count": {
    ko: "- 설정의 마지막 단계에서 이미 받은 메시지로 초안을 하나 써 봅니다. 보여 주기만 하고 보내지 않습니다.\n- 익명 집계는 먼저 물어보고, 보낼 항목을 모두 보여 줍니다. 거절해도 모든 기능을 쓸 수 있습니다.\n- 웹사이트에 Mac용 다운로드 버튼이 생겼습니다.",
  },
  "A daily report you can read from top to bottom": {
    ko: "나를 기다리는 일이 맨 위에 있고, 그 아래는 프로젝트별로 나뉩니다. 일마다 한 문장으로 무엇이 달라졌고 어디까지 왔는지 씁니다.\n\n- 세션이 매 차례 끝에 남긴 말과, 이 Mac의 저장소에 있는 그날의 내 커밋, 병합, 태그를 사용합니다. 네트워크로 가져오지 않습니다.\n- 상태는 하나만 씁니다. 병합은 출시로 치지 않습니다.\n- 최근 7일이나 지난 어느 주든 한 주로 볼 수 있습니다.\n- 텍스트로 복사할 때 보안 취약점에 관한 항목은 빼고 몇 개인지 알려 줍니다. 전달하기 전에 한 번 더 확인하세요.\n\n최근 7일은 백그라운드에서 한 번 다시 씁니다. 바쁜 날은 약 11만 토큰(이전 6.3만)을 씁니다. 실제 휴대폰에서는 아직 열어 보지 않았습니다.",
  },
  "The assistant answers questions": {
    ko: "사람, 그룹, 앱을 맡고 있는지, 일이 어디까지 왔는지, 오늘·어제·이번 주에 무엇을 했는지, 누구인지, 시키가미를 어떻게 쓰는지 물어볼 수 있습니다. 첫 문장이 답입니다. 맡지 않은 채팅 옆에는 맡기는 버튼이 있습니다.\n\n- 이름이 정확하지 않아도 찾습니다.\n- 찾지 못하면 그렇다고 말하고 어디를 찾았는지 알려 줍니다.\n- 일의 진행 상황과 사용법은 AI가 한두 문장으로 쓰고 출처를 아래에 보여 줍니다. 이 AI는 글만 돌려주며 아무 동작도 할 수 없습니다.\n\n실제 Telegram, Slack, WhatsApp 계정과 실제 iPhone에서는 아직 시험하지 않았습니다.",
  },
  "Sessions that wait for you are listed": {
    ko: "차례를 마치고 내 답이 필요하다고 한 세션이 앱과 `shikigami lark oncall board`에 필요한 내용과 함께 나옵니다. 그 탭에 글을 쓰면 사라집니다.\n\nClaude Code 상태 표시줄은 그 세션이 맡은 채팅만 이름으로 최대 세 개 보여 주고, 클릭하면 열립니다. WeChat, DingTalk, Telegram은 앱만 앞으로 나옵니다. claude-statusbar 다음 버전이 필요합니다. Rex에서 실제로 클릭해 보지는 않았습니다.",
  },
  "The installer has an address of its own": {
    ko: "`curl -fsSL https://shikigami.leeguoo.com/install.sh | sh`이며, Windows는 같은 곳의 `install.ps1`입니다. GitHub의 같은 파일로 연결되고 기존 주소도 계속 작동합니다. 웹사이트는 하루에 몇 번 받았는지만 세고 누가 받았는지는 기록하지 않습니다.",
  },
  "Dates is a calendar, by week or by day": {
    ko: "Mac 앱의 일정 페이지(Dates)가 달력이 되어 한 주 또는 하루를 보여 줍니다. Lark에 있는 내 캘린더, 시키가미가 대신 물어볼 일과 그 결과, 메시지에서 찾은 날짜, 휴가 중인 사람이 함께 나옵니다.\n\n- 시간을 정해 물어볼 일은 여우가 붙은 점선 상자입니다. 클릭하면 누구에게 무엇을 왜 묻는지 보이고, 시간을 바꾸거나 반복되는 일을 한 번만 건너뛸 수 있습니다. 끌어서 옮기고 되돌릴 수도 있습니다.\n- 동료의 바쁜 시간을 다섯 명까지 옆에 볼 수 있습니다(Lark, DingTalk).\n- Lark가 없어도 Lark 캘린더와 동료 일정 외에는 모두 보입니다.\n- Lark에 연결한 Google, Exchange 캘린더는 읽을 수 없으며, 있으면 페이지에 표시합니다.\n\n캘린더 일정은 보기만 되고 내용은 저장하지 않습니다.",
  },
  "The installer comes first": {
    ko: "README와 웹사이트가 한 줄 설치 스크립트를 먼저 안내합니다. 몇 초면 끝나고, Mac에서는 앱도 함께 설치되어 열립니다. 첫 `brew install`이 멈출 수 있어 Homebrew는 두 번째입니다(Homebrew/brew#24235). 이미 Homebrew를 쓰고 있다면 그대로 두면 됩니다.",
  },
  "Updates through Homebrew no longer stand still": {
    ko: "`shikigami upgrade`와 자동 업데이트가 Homebrew가 새 버전을 배치하는 단계에서 멈출 수 있었습니다. macOS가 Homebrew 샌드박스 안의 프로그램에 응답하지 않을 때가 있기 때문입니다(Homebrew/brew#24235). 다운로드와 확인은 그대로 Homebrew가 하고, 배치는 이제 시키가미가 합니다. 문제가 있으면 이전 버전으로 돌아갑니다.\n\n- 앱의 설치도 몇 분 안에 끝나지 않으면 설치 스크립트로 바꿉니다.\n- 다음 업데이트부터 적용됩니다.\n- 직접 `brew install`이나 `brew upgrade`를 실행하면 아직 멈출 수 있습니다. Ctrl-C를 누르고 `shikigami upgrade`를 실행하세요.",
  },
  "Learning says what it is doing": {
    ko: "학습을 누르면 이제 결과를 알려 줍니다. 대화를 세는 중인지, 방금 보았지만 새로운 것이 없는지, 무엇을 기다리는지 나옵니다. WeChat의 전체 학습이 0에 머물러 있으면 그 이유도 나옵니다.\n\n- 모두 일시 정지하면 다른 앱처럼 Lark 학습도 멈추고, 옆 버튼으로 다시 시작하면 이어서 배웁니다.\n- 확인을 기다리는 추측이 몇 개인지 보이고, 눌러서 바로 볼 수 있습니다.\n- 다시 시작한 직후 `shikigami doctor`가 실행 중이 아니라고 말하지 않습니다.",
  },
  "Memory keeps one matter together": {
    ko: "같은 일도 날마다 다르게 부를 때가 많습니다. 이제 기억이 그 날들을 하나로 잇습니다. 분명히 같은 것은 바로 합치고, 비슷한 것은 일일 보고와 함께 AI에게 물어 따로 요청하지 않습니다. AI도 모를 때만 하루 한 번까지 묻고, 답하지 않아도 됩니다.\n\n- 잘못 합쳐진 날은 떼어 낼 수 있고 다시 합쳐지지 않습니다.\n- 다른 대화나 다른 앱에서 정한 날짜도 그 일에 연결됩니다.\n- 일주일 동안 소식이 없는 일은 맨 아래로 내려가며, 끝난 것으로 보지 않습니다.\n\n지어낸 예로 확인했습니다.",
  },
  "Lark colleagues come along to a new computer": {
    ko: "Lark 동료에 대해 배운 것도 이제 백업 파일로 옮겨집니다. 이름은 찾는 데만 쓰고, 나와의 개인 대화가 똑같을 때만 같은 사람으로 봅니다. 몇 명을 찾았는지 설정에 나옵니다.\n\n0.88.0에서 저장한 파일에는 이 정보가 없으니 컴퓨터를 바꾸기 전에 다시 저장하세요. 두 번째 Lark 앱으로는 아직 시험하지 않았습니다.",
  },
  "Backups, and a new computer": {
    ko: "시키가미가 자기 데이터를 매일, 그리고 업데이트 전에 자동으로 저장합니다. 설정의 백업에서 한 번 눌러 그때로 돌아갈 수 있고, 되돌릴 수도 있습니다.\n\n- 컴퓨터를 바꿀 때는 비밀번호가 있는 파일 하나로 저장하고, 새 컴퓨터에서 그 파일을 엽니다.\n- 맡은 대화, 설정, 사람, 일일 보고, 기억, 날짜, 할 일이 옮겨집니다. 로그인 정보와 채팅 앱의 대화 기록은 들어 있지 않아 다시 로그인해야 합니다.\n- 복원한 뒤에는 모두 멈춰 있고, 계속하라고 해야 답합니다.\n- Lark 동료에 대해 배운 것은 아직 옮겨지지 않습니다.\n\n매일 저장하는 것은 암호화되지 않으며 내 사용자 계정만 읽을 수 있습니다. 파일의 비밀번호는 어디에도 저장하지 않으니 잊으면 열 수 없습니다. 실제 컴퓨터 두 대 사이에서는 아직 시험하지 않았습니다.",
  },
  "WeChat on quiet nights": {
    ko: "wechat-use 1.19.51에서는 아무도 말하지 않는 WeChat을 읽을 수 없는 것으로 여길 때가 있었습니다. 필요 없는 알림이 오고 메시지를 놓칠 수도 있었습니다. 이제는 기다렸다가 다시 읽습니다.\n\nwechat-use가 전용 WeChat을 업데이트하거나 시험하는 동안에는 열지 않고 기다립니다.",
  },
  "Each chat answered in its own way": {
    ko: "- 대화의 '…' 메뉴에 답하는 방식이 세 단계로 있습니다. 신중은 모든 메시지를 먼저 보여 주고, 보내기를 눌러야 보냅니다. 보통은 지금까지와 같습니다. 잡담은 그룹에서만 고를 수 있고, 가끔 한마디씩 끼어들며 한 시간에 최대 20개까지 보냅니다.\n- AI 표시와 한 시간 최대 개수도 대화마다 정할 수 있습니다. 휴대폰에서도 됩니다.\n- 그룹에서 여러 사람이 서로 다른 것을 물으면 물은 순서대로 한 사람씩 따로 답합니다.\n- AI 표시가 없는 대화에서는 평소보다 긴 답을 보내기 전에 한 번 다시 씁니다.\n- 기다리는 메시지 아래에 어느 세션이 언제 받았고 지금 일하는 중인지 나옵니다.\n\n지어낸 대화로만 시험했습니다.",
  },
  "See what Shikigami will ask for you": {
    ko: "'내일 10시에 다 됐는지 물어봐 줘' 같은 부탁이 모두 날짜 페이지에 나옵니다. 누구에게, 무엇을, 언제 묻는지와 결과를 모든 채팅 앱에 대해 보여 줍니다. 시간을 바꾸거나, 이번만 건너뛰거나, 그만둘 수 있습니다. 휴대폰에서는 첫 화면에 있습니다.",
  },
  "What your AI allowance goes into": {
    ko: "당번, 일일 보고, 일정, 메일은 뒤에서 내 AI에 묻습니다. 오늘 토큰을 대략 얼마나 썼고 어느 기능이 가장 많이 썼는지 설정에서 볼 수 있습니다. 누르면 최근 7일이 나옵니다. 숫자만 기록하며 대화 내용과 이름은 없고, 이 컴퓨터에만 남습니다.",
  },
  "More works on Windows": {
    ko: "- 답장이 오면 메시지를 보낸 세션을 깨웁니다. [ocs](https://github.com/leeguooooo/open-cross-session)가 필요합니다.\n- Codex로 초안을 쓸 수 있습니다. 로그인이 한 번 더 필요하면 창이 열립니다.\n- `shikigami open` 뒤에 맡은 대화 이름을 적으면 Rex 없이 세션을 엽니다.\n\n가짜 Lark로 Windows 컴퓨터에서 시험했습니다. 실제 계정과 DingTalk, Slack, Telegram은 아직입니다.",
  },
  "When something is stuck": {
    ko: "- `shikigami doctor`가 당번이 답하지 않는 이유와 고치는 명령을 알려 줍니다. 이름과 대화 이름이 없어 issue에 그대로 붙여 넣을 수 있습니다.\n- Homebrew 업데이트가 멈춰 새 버전이 설치되지 않는 일이 있었습니다. 이제 먼저 내려받고, 진행되지 않는 설치는 끊고 다시 합니다.\n- Rex가 없으면 Tools에서 여는 새 세션이 평소 쓰는 터미널에서 열립니다.",
  },
  "Say it to the assistant": {
    ko: "앱에 비서가 생겼습니다. Mac과 휴대폰에서 모두 쓸 수 있습니다. 누가 답을 기다리는지, 어떤 대화를 맡고 있는지 묻거나, 누구를 그만 맡으라고, 모두 멈추라고, 방금 한 일을 되돌리라고 말하면 됩니다. 되돌릴 수 있는 일은 바로 하고 옆에 되돌리기 버튼이 나옵니다. 새 사람을 맡기 전에는 지금처럼 먼저 묻습니다. 아직 '내일 아침까지'처럼 시간이나 조건이 붙은 말은 하지 못하고, 그럴 때는 그렇다고 말하고 아무것도 바꾸지 않습니다. 지어낸 대화로만 시험했습니다.",
  },
  "Your other Macs": {
    ko: "Settings > Devices에서 Mac 두 대를 연결합니다. 두 대에 같은 숫자가 나오고, 각각 한 번씩 동의하면 됩니다. 그 뒤에는 창 왼쪽 위에서 바꿔 가며 다른 Mac의 당번 상태를 보고, 멈추고, 맡을 대화를 고르고, 요청에 답할 수 있습니다.\n\n당번 Mac도 한 번에 바꿀 수 있습니다. 먼저 있던 Mac이 멈추고 보내던 것을 다 보낸 뒤, 다른 Mac이 같은 대화를 이어받습니다. 도중에 연결이 끊기면 어느 쪽이 맡을지 분명해질 때까지 둘 다 답하지 않습니다. 두 대 모두 이 버전이어야 합니다. 실제 Mac 두 대와 실제 계정으로는 아직 시험하지 못했습니다.",
  },
  "On-call goes on by itself": {
    ko: "AI 사용량을 다 썼거나 한 대화에서 한 시간 한도만큼 답하면, 전에는 다시 시작을 누를 때까지 멈춰 있었습니다. 이제 때가 되면 스스로 이어서 답합니다. 30분이 지난 메시지는 나에게 맡깁니다. 쓸 수 있는 AI가 없으면 첫 화면에서 바로 알려 주고 그 자리에서 Codex를 설치할 수 있습니다. WeChat 그룹에서는 당번과 세션이 한 시간 한도를 함께 셉니다. 채팅 앱을 3분 동안 읽지 못하면 방금 메시지를 보낸 세션에 알리고, 돌아오면 다시 알립니다.",
  },
  "People and setup with WeChat alone": {
    ko: "WeChat 사람들을 가족, 친구, 동창, 동료, 옛 동료, 고객, 이웃과 서비스, 팬과 온라인 지인으로 나누어 보여 줍니다. 추측한 관계는 추측이라고 적고, 어떤 종류의 대화에서 알았는지도 보여 줍니다. 눌러서 확인하거나 바꿀 수 있습니다. WeChat을 설정할 때는 필요한 것과 활성화 코드를 기다리는 시간을 먼저 알려 주고, 기다리는 동안 다른 단계를 진행할 수 있습니다. WeChat에는 Apple silicon Mac이 필요합니다. Lark나 Douyin을 쓰지 않으면 필요 없는 화면은 나오지 않습니다.",
  },
  "For your sessions": {
    ko: "요청이나 대화 줄에서 세션이 있는 터미널로 바로 갑니다. Terminal, iTerm, Ghostty, Orca 어디든 되고 Rex는 없어도 됩니다. `shikigami runs --active`와 `shikigami attend RUN_ID --here`로 실행 중인 작업을 지금 터미널에서 이어받을 수 있습니다. AI 표시를 붙이지 않는 대화에서는 세션에 넘기는 메시지마다 내 글쓰기 습관의 요점이 함께 갑니다. 그룹 안내 데스크는 같은 사람이 전에 한 말과 신고한 문제가 고쳐졌는지를 기억합니다.",
  },
  "A new Mac needs only the app": {
    ko: "이제 앱에 `shikigami` 명령이 들어 있어 처음 열 때 바로 설치됩니다. 따로 내려받지 않아도 됩니다. Homebrew로 설치한 명령은 그대로 두며 Homebrew로 업데이트합니다. 이번 업데이트는 약 73 MB로 크지만 다음부터는 다시 작아집니다.",
  },
  "Updates, Documents and recommended tools: fixed": {
    ko: "Homebrew 업데이트가 중간에 실패해도 `shikigami` 명령이 사라지지 않습니다. 직접 `brew upgrade`를 실행했다면 `shikigami upgrade`로 당번을 바로 새 버전으로 바꿀 수 있습니다. 세션 목록을 만들 때 문서, 데스크탑, 다운로드 폴더를 더 이상 들여다보지 않으므로 macOS가 이 때문에 묻는 일은 없어질 것입니다. 다만 저희 쪽에서는 그 질문을 재현하지 못했습니다. `use`가 오래된 컴퓨터에서는 reminders-use 같은 추천 도구를 설치할 수 없었는데, 이제 `use`를 먼저 업데이트합니다.",
  },
  "Who does what, from any chat app": {
    ko: "누가 무엇을 맡는지 이제 WeChat, DingTalk, Slack, Telegram, WhatsApp 대화에서도 정리합니다. 하나만 연결하면 되고 Lark는 없어도 됩니다. Lark가 아닌 앱에서는 Shikigami에 맡긴 대화와 배우기로 고른 사람만 읽습니다. 가족과 친구의 담당은 적지 않습니다. 학습을 이미 켜 두었다면 업데이트 뒤 자동으로 시작합니다. 원하지 않으면 설정에서 Learn from chats를 끄세요. 사람 카드에서 맡은 일을 고치거나 확인하거나 지울 수 있고, 되돌릴 수도 있습니다. Telegram 그룹에서는 나를 언급하거나 나에게 답한 메시지만 읽을 수 있어 찾는 내용이 적습니다. 만든 대화로만 시험했습니다. 결과를 [알려 주세요](https://github.com/leeguooooo/shikigami/issues).",
  },
  "A session for a chat before anybody writes there": {
    ko: "막 맡긴 대화는 첫 메시지가 올 때까지 세션이 없었고, 직접 열 방법도 없었습니다. 이제 그 줄의 버튼을 누르면 세션이 열립니다. 세션은 이전 대화를 먼저 읽고 나와 함께 처리합니다.",
  },
  "The daily report by project, person or group": {
    ko: "맨 위에 숫자 세 개가 있습니다. 대신 답한 수, 끝난 수, 나를 기다리는 수입니다. 나를 기다리는 일이 먼저 나오고, 나머지는 프로젝트, 사람, 그룹 중 고른 기준으로 나뉩니다. 고른 기준은 기억합니다. 한 줄마다 끝난 일과 남은 일의 수가 있고, 누르면 내용이 펼쳐집니다. 프로젝트, 사람, 그룹마다 자기 보고가 있어 이전 날짜도 볼 수 있습니다. 사람 카드와 대화의 '…' 메뉴에서도 열 수 있습니다. 오늘 내용이 정리되면 오늘 보고가 열립니다. 전에는 어제 보고였습니다. 휴대폰에서도 볼 수 있지만 Mac의 세션은 열 수 없습니다. Mac에 연결되지 않으면 저장된 하루 전체 보고만 보입니다.",
  },
  "Learn from all of WeChat once": {
    ko: "전에는 배울 사람을 한 명씩 골라야 했습니다. 이제 People의 Learning에서 WeChat 줄의 Learn from all을 누르면 됩니다. 무엇을 읽고 누구에게 넘기는지 알려 주고, 동의해야 시작합니다. 먼저 이 Mac에서 최대 180일 전까지 누구와 많이 이야기했는지 셉니다. 이때 AI는 쓰지 않습니다. 그룹에서는 말이 많은 사람이 아니라 나와 주고받은 사람을 봅니다. 그다음 상위 40명의 최근 대화를 내가 고른 AI에 넘깁니다. 하루 질문은 20번까지라 며칠 걸립니다. 가족은 관계만 적습니다. 세션이 대신 보낸 메시지는 내 말로 세지 않습니다. 이를 가려내려고 이 Mac의 Claude Code와 Codex 기록을 한 번 읽으며, 기록이 많으면 시간이 걸립니다. 저희 쪽에서는 34GB에 15분이었습니다. 멈춰도 배운 내용은 남고, Forget을 누르면 지워집니다. 직접 쓴 내용은 지우지 않습니다. 실제 WeChat에서 첫 10명을 시험했고, AI가 다시 확인하니 21건 중 20건은 대화에 근거가 있었습니다. 40명 전체 실행은 만든 데이터로만 시험했습니다.",
  },
  "People you only hear about, and agreed dates": {
    ko: "직접 이야기한 적은 없지만 다른 사람이 두 번 이상 말을 전한 사람도 기록합니다. 누가 말했는지, 누구에게 물어야 하는지 함께 적고, People 목록의 마지막에 둡니다. 약속한 날까지 소식이 없으면 물어보라고 할 일에 올립니다. People의 Learning에서 끌 수 있습니다. Lark에서는 학습과 함께, 다른 채팅 앱과 메일에서는 Dates와 함께 날짜가 있는 메시지만 읽습니다. Memory 페이지에서는 같은 대화에서 정한 날짜가 해당 일에 연결되고, 일일 보고가 없으면 이유가 나옵니다. 둘 다 만든 데이터로만 시험했습니다. 결과를 [알려 주세요](https://github.com/leeguooooo/shikigami/issues).",
  },
  "Sessions: the right tab, and no waiting at a question": {
    ko: "세션을 열면 터미널, iTerm, Ghostty(1.4 이상)의 해당 탭으로 바로 갑니다. 전에는 Rex에서만 됐습니다. Rex가 없으면 닫힌 세션은 원래 있던 앱에서 다시 열립니다. macOS가 앱마다 한 번씩 Shikigami의 제어를 허용할지 묻습니다. 대화용 세션이 폴더를 신뢰할지 묻는 Claude Code의 질문에서 계속 멈춰 있을 수 있었습니다. 이제 앱에서 미리 한 번 확인하면 됩니다. 그래도 멈추면 알림이 오고, 누르면 그 탭이 열립니다. Shikigami가 대신 답하지는 않습니다. 설정의 Permissions에서 Shikigami가 쓰는 macOS 권한의 상태를 보고 바꿀 수 있습니다.",
  },
  "With the AI mark or without": {
    ko: "AI 표시가 이제 메시지 앞의 글자뿐 아니라 말하는 방식도 정합니다. 표시를 붙이면 상대가 나와 AI를 구분할 수 있습니다. 붙이지 않으면 내 말투로, 내가 쓰는 것처럼 씁니다. 설정에서 고르고, 사람이나 그룹별로도 정할 수 있습니다. 이미 정한 것은 그대로입니다. 돈, 권한, 약속은 전처럼 먼저 나에게 묻습니다. 상대가 AI인지 진지하게 물으면 부인하지 않고 답을 나에게 맡깁니다. 표시를 붙이는 경우 Lark의 사진, 파일, 카드와 DingTalk의 사진, 카드는 표시가 있는 문장과 함께일 때만 보냅니다. WeChat 사진처럼 함께 보낼 수 없는 것은 표시 없이 보냅니다. 실제 대화에서 AI가 얼마나 잘 지키는지는 아직 시험하지 않았습니다.",
  },
  "Fewer switches": {
    ko: "그룹 안내 데스크의 별도 일시 정지와 하루 초안 수 선택을 없앴습니다. 멈추려면 전체 일시 정지나 그룹별 스위치를 쓰세요. 초안은 하루 100건까지입니다. 안내 데스크만 일시 정지해 두었다면 업데이트 뒤 그 그룹들은 꺼져 있으니, 쓸 그룹을 다시 켜세요. 플러그인 실행에 동의하면 같은 자리에 끝났는지 실패했는지 나옵니다. 명령 `recall rename`, `recall unlink`, `plugin … --json`은 없어졌고, 앞의 두 가지는 Memory 페이지에서 합니다.",
  },
  "Who waits for you, in one list": {
    ko: "Chats 페이지의 첫 번째 탭이 새로운 Waiting입니다. Mac과 휴대폰 모두에서 볼 수 있습니다. 상대가 마지막으로 말한 개인 대화와, 그룹에서 나를 언급하거나 나에게 답한 메시지를 모든 채팅 앱에서 모아 보여 줍니다. 상사나 고객으로 표시한 사람이 먼저, 그다음은 오래 기다린 순서입니다. 어느 앱에서든 답하면 목록에서 사라집니다. Draft a reply를 누르면 AI가 그 대화를 읽고 답장을 씁니다. 고친 뒤 Send를 누르면 10초 뒤 원래 앱에서 나갑니다. 그 전에는 취소할 수 있고, 앱을 닫으면 보내지 않습니다. 내가 정해야 하는 일은 지어내지 않고 무엇이 부족한지 알려 줍니다. 상대가 다시 썼거나 세션이 답하는 중이면 보내지 않고 글은 남겨 둡니다. 목록에는 AI를 쓰지 않으며, 맡기지 않은 대화는 Draft a reply를 눌렀을 때만 AI가 읽습니다. 메시지 내용은 이 컴퓨터에 7일만 보관합니다. 목록과 초안 3건은 실제 대화로 시험했지만, 보내기는 만든 데이터로만 시험했습니다. 결과를 [알려 주세요](https://github.com/leeguooooo/shikigami/issues).",
  },
  "Off means off": {
    ko: "대화를 끄면 다시 켤 때까지 당번도 세션도, 어떤 AI도 들어갈 수 없습니다. 여섯 가지 채팅 앱 모두 같습니다. 들어가려는 세션에는 사용자가 껐다고 알려 줍니다. 아직 AI가 손대지 않은 대화는 '…' 메뉴의 Keep AI out으로 막습니다. 대화 하나만 일시 정지하던 기능은 이것으로 바뀌었습니다. 전에 직접 끈 대화는 그대로 꺼져 있습니다.",
  },
  "WeChat groups": {
    ko: "WeChat 그룹마다 한 시간에 보낼 수 있는 메시지 수를 정할 수 있습니다. 기본은 10건이고 1~60건까지이며, 내 터미널에서 `shikigami wechat oncall limit <그룹> <건수>`를 실행합니다. 나가지 않은 메시지는 세지 않고, 나갔는지 확실하지 않은 것은 셉니다. 세션은 한 번에 한 사람의 한 가지 일에만 답하고, 언급과 질문을 먼저 봅니다. 맡긴 그룹에서 이야기한 사람은 People 페이지에 자동으로 나타납니다. 그룹마다 많이 이야기한 순서로 최대 12명입니다. DingTalk, Slack, Telegram, WhatsApp도 같고, 이 컴퓨터에서 세기만 하며 AI는 쓰지 않습니다. 뺀 사람은 다시 나타나지 않습니다. 그룹은 번호가 아니라 이름으로 표시됩니다.",
  },
  "Smaller changes": {
    ko: "사람이나 그룹별로 정한 AI 표시가 이제 WeChat, Slack, Telegram, DingTalk에서 세션이 보내는 모든 메시지에 붙습니다. 전에는 첫 메시지에서 빠질 수 있었습니다. 허락한 답장이 잘못 거부되던 문제를 고쳤습니다(`oncall say … --agreed`, #437). 대화 줄에 어느 세션이 맡고 있는지 나오고, 누르면 그 세션으로 갑니다. Mac의 Orca에서 실행 중이면 해당 탭이 열립니다. 연락한 적 없는 동료도 People 페이지와 맡길 대화를 고를 때 찾을 수 있습니다. Discord나 Weibo 계정을 연결한 동료는 더 이상 팬으로 세지 않습니다. 메시지에 휴가 중인 사람이 나오면 깨어난 세션에 알려 줍니다. Tools와 Mail에서 여는 세션은 설정에서 고른 Claude Code나 Codex를 씁니다(#442). `shikigami wechat watch <id>`는 내가 보내지 않은 메시지에도 쓸 수 있습니다(#428). Windows에서 당번을 지우거나 다시 설치할 때 가끔 실패하던 문제를 고쳤습니다.",
  },
  "To-dos from your mail": {
    ko: "새 To-dos 페이지에 메일에서 내가 해야 할 일이 모입니다. 켜기 전에는 동작하지 않습니다. 30분마다 최근 일주일의 새 메일을 보고 답장이나 처리가 필요한 것을 하루 최대 10건까지 적어 둡니다. 단체 메일과 이미 답한 메일은 빼고, 답장하면 그것만 기다리던 항목은 완료됩니다. 연락한 적 없는 사람이 돈, 클릭, 정보를 요구하면 주의 표시와 함께 목록에만 보여 주며 링크는 누를 수 없습니다. Tools 페이지에서 [reminders-use](https://github.com/leeguooooo/reminders-use)를 설치하면 Apple 미리 알림의 전용 목록에도 들어가고, iCloud를 쓰면 휴대폰에서 완료해도 반영됩니다. 제목과 보낸 사람은 이 컴퓨터에만 저장되고, 메일을 읽는 AI는 도구를 쓸 수 없습니다. mail-use가 필요합니다. 실제 메일함에서 매일 쓰는 것과 iCloud 동기화 속도는 아직 시험하지 못했습니다.",
  },
  "A front desk for your group (beta)": {
    ko: "내 Telegram 봇을 그룹에 넣으면, 누군가 봇을 언급하거나 봇에게 답할 때 AI가 답장을 씁니다. Settings > Chat apps에서 연결합니다. 내가 준 파일(최대 5개)과 공개 GitHub 저장소를 바탕으로 답합니다. 처음에는 모든 답장을 먼저 확인하며, 자주 묻는 질문만 또는 전부 자동으로 보내게 할 수 있고, 보낸 것은 48시간 안에 취소할 수 있습니다. 환불, 결제, 활성화 코드, 계정, 차단에 관한 질문은 항상 나를 기다립니다. 그룹에서 나온 문제는 GitHub 이슈로 정리합니다. 먼저 중복을 찾고 이름, 링크, 원문은 뺍니다. 고칠 세션을 고를 수 있고, 새 버전이 나오면 알려 준 사람에게 답합니다. 봇은 자기에게 온 메시지만 저장하고, AI는 도구를 쓸 수 없으며 누가 물었는지 보지 못합니다. 실제 그룹에서는 아직 시험하지 못했으니 결과를 [알려 주세요](https://github.com/leeguooooo/shikigami/issues).",
  },
  "Fewer questions for you": {
    ko: "세션은 묻기 전에 스스로 찾아보고, 어디를 봤는지와 제안을 함께 적습니다. 찾아보면 알 수 있거나 나중에 되돌릴 수 있는 작은 결정은 한 번 세션에 돌려보냅니다. 운영 환경, 삭제, 돈, 권한, 내 개인 일정은 대신 정하지 않습니다. 내 이름으로 다른 사람에게 부탁하기 전에도 무엇을 찾아봤는지 밝혀야 하며, 모든 채팅 앱에서 같습니다. 대화를 맡은 세션이 닫혀 있는데 상대가 기다리면 자동으로 다시 열리거나 같은 프로젝트의 다른 세션이 이어받습니다. 둘 다 안 될 때만 누가 무엇을 기다리는지와 함께 한 번 묻습니다. 메시지와 알림에는 이름만 나오고 내부 번호는 나오지 않습니다. 시키가미가 오류를 내거나 돌아가게 만들면 세션이 바로 적어 둡니다. 이미 알려졌거나 고쳐졌는지 확인하고 이름, 대화 내용, 키는 뺍니다. 처음에는 내가 보고 보내며 한꺼번에 보낼 수도 있습니다. 설정에서 문제없는 것만 하루 3건까지 자동으로 보내거나 이 컴퓨터에만 남길 수 있습니다. 실제로 보내는 것은 아직 시험하지 못했습니다.",
  },
  "Look it up again: the Memory page": {
    ko: "새 Memory 페이지에서 무엇을 누구와 어느 세션에서 정했는지 평소 말하듯 물어볼 수 있습니다. 터미널에서는 `shikigami recall`입니다. 각 일에는 날짜별 경과와 관련된 사람, 대화, 세션, 메모가 이유와 함께 나옵니다. 사람 카드에서도 그 사람과 관련된 일을 볼 수 있습니다. 이름을 바꾸거나 연결을 끊거나 잊게 할 수 있고, 바꾼 내용은 그대로 유지됩니다. 검색에는 AI를 쓰지 않으며, 한 문장으로 답하기를 눌렀을 때만 찾은 내용으로 답합니다. 지금은 일일 보고에서 가져오므로 일일 보고를 켜야 합니다. 모두 이 컴퓨터에만 저장됩니다. 실제 보고로는 아직 시험하지 못했습니다.",
  },
  "People, leave and calendars": {
    ko: "휴가 중임을 상대가 알 수 있습니다. Dates 페이지와 첫 화면에서 메시지 앞에 붙는 휴가 표시를 켜고 끄고, 지금 보내면 어떻게 시작하는지 볼 수 있으며, 아직 시작하지 않은 휴가를 오늘부터 시작할 수 있습니다. 동료의 휴가를 적거나 내 휴가 중 결정할 사람을 고를 때, 대화한 적 없는 동료도 Lark, DingTalk, Slack 주소록에서 찾습니다. 세션에 누가 지금 시간이 있는지, 모두 언제 시간이 되는지 물어볼 수 있습니다. 상대가 Lark에서 이미 공유한 캘린더를 봅니다(DingTalk와 Slack은 시험판). Dates 페이지에는 나와 동료 최대 5명의 오늘 일정이 나란히 나옵니다. 누가 자리에 있는지 물으면 당번이 먼저 확인하고, 회사 밖 사람에게는 자리에 없다고만 말합니다. 예약한 질문은 상대의 회의가 끝날 때까지 기다리며, 빈 캘린더를 시간이 있다는 뜻으로 보지 않습니다. 휴가 중이거나 퇴사한 사람은 모든 채팅 앱의 초안에서 고려하고, 개인 대화에서는 Lark에만 적힌 동료를 언급하지 않습니다. People 페이지에서 사람을 어떻게 부를지 여러 명을 한꺼번에 정할 수도 있습니다.",
  },
  "Lark, connected in the app": {
    ko: "Lark(Feishu)를 터미널 없이 앱 창에서 연결합니다. 필요한 프로그램도 함께 설치되고, 단계마다 스캔할 코드와 브라우저 버튼이 있으며, 동의하면 자동으로 넘어갑니다. 로그인이 만료되어도 같은 창에서 다시 로그인하고, 맡긴 대화와 설정은 그대로입니다. 새 계정으로 처음부터 끝까지는 아직 시험하지 못했습니다. 중간에 멈추면 [알려 주세요](https://github.com/leeguooooo/shikigami/issues).",
  },
  "Also in this version": {
    ko: "앱이 쓰는 CPU가 크게 줄어, 앞에 떠 있을 때 예전의 약 10분의 1입니다. 일일 보고, 날짜, 메일은 작은 모델로 처리해 사용량을 아끼며, 답장은 쓰던 모델 그대로이고 설정에서 되돌릴 수 있습니다. WeChat, DingTalk, Slack, Telegram, WhatsApp의 대화 하나를 통째로 한 세션에 맡길 수 있고(시험판), 그동안 당번은 비켜 줍니다. DingTalk는 버튼과 코드 스캔으로 연결합니다(시험판, 조직의 허용 필요). 세션을 깨웠는데 제때 답이 없으면 더는 전달된 것으로 치지 않고, 두 번 보내지도 않습니다. 폴더를 잠시 읽지 못해도 세션이 목록에서 사라지지 않습니다. 다음 업데이트부터는 끊긴 앱 다운로드를 이어받습니다. 복잡한 작업은 직접 설치한 플러그인에 맡길 수 있고, 매번 내 허락이 필요합니다([설명](https://github.com/leeguooooo/shikigami/blob/main/docs/plugins.md)). Lark 그룹에서 세션이 말을 건 사람은 10분 동안 인용 없이 답해도 됩니다. 나중에 Rex를 설치해도 당번이 스스로 옮겨 갑니다. 예전에 WeChat을 연결했다면 보도된 WeChat 공지를 첫 화면에서 한 번 알려 줍니다. lark-cli-ext의 이름은 lark-use로 바뀌었습니다. 시험판 기능은 꾸며 낸 데이터로만 시험했습니다.",
  },
  "If you use WeChat, read this first": {
    ko: "보도에 따르면 WeChat은 12월 3일 공지에서 자동 답장과 여러 개 실행을 금지된 프로그램으로 꼽았습니다. 시키가미는 WeChat에서 둘 다 해당해 계정이 제재될 수 있습니다. 중요한 계정에는 쓰지 마세요. 초안만 쓰게 하고 직접 보내면 위험은 줄지만 없어지지는 않습니다. 앱에서도 WeChat을 연결하기 전에 이 내용을 보여 줍니다.",
  },
  "Your leave, set in the app": {
    ko: "Dates 페이지에서 쉬는 날과 그동안 결정할 사람을 고릅니다. 평소대로 두거나, 전체·그룹·프로젝트별로 사람을 지정하거나, 돌아올 때까지 모두 기다리게 할 수 있습니다. 전체 내용을 읽고 확인해야 적용됩니다. 날짜를 바꾸거나 일찍 끝낼 수 있고, 시작 전이면 취소할 수 있습니다. 동료의 휴가도 같은 페이지에 있습니다. 휴가 동안만 사람을 지정하려면 Lark가 필요합니다.",
  },
  "Slack, Telegram and WhatsApp, connected in the app": {
    ko: "세 가지 모두 시험판이며 처음에는 초안만 씁니다. Settings > Chat apps에서 한 단계씩 연결합니다. Slack은 명령 하나를 보내고 확인한 뒤 코드를 복사하면 됩니다. Telegram은 본인 계정으로 코드를 스캔하며 본인의 api_id가 한 번 필요합니다. Telegram 약관은 AI 사용을 제한합니다. WhatsApp은 공식이 아닌 wacli를 씁니다. Telegram과 WhatsApp은 계정을 제한할 수 있습니다. 앱에서 실제 계정으로는 아직 시험하지 못했으니 결과를 [알려 주세요](https://github.com/leeguooooo/shikigami/issues).",
  },
  "Better answers": {
    ko: "메시지 하나에는 한 번만 답합니다. 중간에 다시 시작해도 두 번 보내지 않습니다. 세션이 닫힌 동안 이미 답한 메시지는 다른 세션에 다시 넘기지 않습니다. 세션이 보낸 Lark 메시지는 취소해 달라고 말하면 취소하고, 안 되면 이유를 알려 줍니다. 성별을 모르는 사람은 이름으로 부릅니다. 답장 말투는 설정에서 내 Skill로 정할 수 있습니다. AI의 키나 프록시를 셸에만 설정했어도 이제 쓸 수 있고, 안 되면 설정에서 무엇이 빠졌는지 알려 줍니다. 읽지 못한 대화는 더 이상 읽은 것으로 치지 않으며, 사람에 대해 아무것도 배우지 못했던 컴퓨터는 최근 30일을 스스로 다시 읽습니다.",
  },
  "Also new": {
    ko: "Rex가 따로 실행되어 macOS 권한 요청에 Rex 이름이 나옵니다. 한 번 더 물을 수 있습니다. 명령줄에서 당번을 켜도 Mac 앱이 함께 설치됩니다. Lark가 없어도 Slack이나 DingTalk에서 대신 결정할 사람을 지정할 수 있습니다(시험판). 업데이트는 쓰지 않을 때 설치되고 바뀐 점은 한 번만 알립니다. 언어는 두 번 클릭으로 바꿉니다. Linux 당번과 Windows 앱은 시험판입니다. 일부 Mac에서 Homebrew로 바꿀 수 없던 문제를 고쳤습니다.",
  },
  "An anonymous count, and how to turn it off": {
    ko: "이 버전부터 컴퓨터마다 하루에 많아야 한 번 익명 집계를 보냅니다. 시키가미와 앱의 버전, 시스템과 칩, 언어, 연결한 채팅 앱의 종류, 당번을 켰는지, 설치한 주, 이번 주와 이번 달에 처음인지가 전부입니다. 번호, 계정, 이름, 대화 내용은 보내지 않습니다. 서버는 네트워크 주소로 나라만 알아내고 주소는 저장하지 않으며 합계만 남깁니다. 앱의 첫 화면이나 내 터미널에서 설명을 본 뒤 24시간이 지나야 시작합니다. 다음에 보낼 내용은 `shikigami stats show`로 보고, 끄려면 `shikigami stats off`나 앱의 Settings > General을 씁니다. 완전히 막는 방법은 [개인정보 처리방침](https://shikigami.leeguoo.com/ko/privacy/)에 있습니다.",
  },
  "Recommended programs, installed in one go": {
    ko: "처음 열면 시키가미와 함께 쓰면 좋지만 아직 컴퓨터에 없는 프로그램이 나옵니다. Rex, chrome-use, ocs, 채팅 앱에 필요한 도구, 그리고 AI가 하나도 없으면 AI도 나옵니다. 용도와 크기, 계정이 필요한지를 보고 고른 것을 한 번에 설치합니다. 건너뛰어도 되고, 나중에 Tools 페이지나 `shikigami recommend`로 설치할 수 있습니다. 모두 각 제작사에서 직접 받으며, 이미 있는 것은 건드리지 않고, 하나가 실패해도 나머지는 계속합니다. Rex를 설치하면 [Rex의 약관](https://www.superlogical.com/terms)에 동의하는 것입니다. 아직 실제로 설치해 보지 못한 것도 있으니, 안 되면 [알려 주세요](https://github.com/leeguooooo/shikigami/issues).",
  },
};

/** Versions whose notes are in English only, in short. */
export const VERSIONS: Record<string, Partial<Record<string, string>>> = {
  "0.84.1": { zh: `- **会话会知道式神更新了什么。**装了 \`shikigami lark hook install\` 的，开着的 Claude Code 和 Codex 会话更新后能看到这一版改了什么。以前大多看不到。
- **Windows 上能接着关掉的对话。**\`shikigami open\` 会在 Windows 终端开一个新标签，没有它就开 PowerShell 窗口。
- **Windows 上知道你在不在电脑前**，看最近一次按键、鼠标和锁屏。Windows 还是试用版。` },
  "0.84.0": { zh: `- **不再先回「我看下，稍后回你」。**值班答不了时，对方什么都收不到，它把对方要什么告诉你。想在某个聊天里保留这句，跟会话说一声。
- **没有飞书也能用大部分功能。**要你决定的事和故障发到你自己的聊天里，在 Slack 里可以直接回「同意 #1」。日报、自己的休假、谁负责什么也都能用了。
- **Slack 在 App 里就能连**（试用）。代答私聊，选了频道的话，只回 @ 你的消息。
- **钉钉可以逐个接管群**（试用）。「明早九点问小林做完没」在钉钉和 Slack 里都能用。
- **值班命令改成 \`shikigami oncall …\`**，旧写法照样能用。` },
  "0.83.0": { zh: `- **可以用 Homebrew 安装和更新。**一行命令装好命令行和 Mac App，之后自己保持最新，不用输密码。已经在用的什么都不用改，想换就在设置里点一下。
- **App 多了「工具」页。**列出 AI 能用的工具，比如你自己的 Chrome、手机、邮件和笔记。装之前写明从哪儿来、能看到什么，装完写明能不能用、还差哪一步。
- **自动更新的开关现在也管这些工具**，每天一次。` },
  "0.82.0": { zh: `- **休假前写好交接单。**AI 把没办完的事按负责人分好，你看过、点发送才发出去。
- **同事说了哪天休假，它会记下来。**那几天会话不会去问，跟进也往后放。
- **聊天里约的会写进飞书的私人日历**，只有你看得到。改期会跟着改，撞上了会告诉你。
- **只等消息的会话可以自动收起**，省下内存，来了消息在原来的标签里接着打开。默认关着。
- **只装 Mac App 就能开始。**点「开始」，它把剩下的带你走完，新用户先看草稿。` },
  "0.81.0": { zh: `- **设自己的休假。**给自己发一句「我休假到 1 月 5 日，星图的事问顾北辰」，点个 👍 就生效。请示会去找你指定的人，其余的每天十点告诉你一次。
- **回来以后**能看到别人替你定了什么，还没动手的可以改成不同意。
- **同事回一个字母就行。**会话替你问人时，要写清背景、选项和推荐，对方回「A」就够了。
- **只有微信也能用**值班和 Mac App，以后再接飞书也不丢设置。
- **钉钉代答和 Windows 值班**开始试用。` },
};
