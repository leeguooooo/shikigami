// What docs/releases does not have: headings of its sections in other languages, and whole versions that were written in
// English only. The notes themselves stay in docs/releases (changelog.ts); from 0.85.0 on they bring Chinese, Japanese and
// Spanish along, and Korean is here.

/** The English heading of a section, and what stands above its Chinese, Japanese, Spanish or Korean text. */
export const TITLES: Record<string, Partial<Record<string, string>>> = {
  "How much goes out in a WeChat group": { zh: "微信群每小时发几条，你来定", ja: "WeChat グループで送る件数", es: "Cuánto sale en un grupo de WeChat", ko: "WeChat 그룹에 보내는 메시지 수" },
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
  "How much goes out in a WeChat group": {
    ko: "WeChat 그룹에서 당번이 한 시간에 보낼 수 있는 메시지 수를 직접 정할 수 있습니다. 내 터미널에서 `shikigami wechat oncall limit <그룹 ID> 20`을 실행하세요. 1부터 60까지 가능하고, `default`는 10으로 되돌리며, 숫자 없이 실행하면 현재 설정을 보여 줍니다. 그룹마다 따로 정하며, 세션이나 그룹 사람들은 바꿀 수 없습니다. 보내지 못한 메시지는 더는 세지 않고, 한도에 이르면 언제부터 다시 보낼 수 있는지 알려 줍니다. 자동으로 많이 보낼수록 WeChat 계정의 위험이 커집니다. 실제 그룹에서 한도까지 보내 보지는 않았고, 앱에는 아직 이 설정이 없습니다(#445).",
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
