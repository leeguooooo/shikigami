// Every word on the site. The keys are the {{…}} of page.html. Facts come from the README and docs: change them there first.
export const GH = "https://github.com/leeguooooo/shikigami";
export const doc = (name: string) => `${GH}/blob/main/docs/${name}`;

export const zh = {
  lang: "zh-CN", name: "中文", root: "./", path: "",
  title: "式神 Shikigami：用你自己的账号回飞书、微信的 AI 秘书",
  description: "式神是跑在你自己电脑上的开源 AI 秘书。你开会、休假时，它用你自己的账号回飞书、微信，接着办手上的事，要你定的才来问你。由 Claude Code 或 Codex 写回复，随时能接手。",
  brand: "式神", say: "shì shén", docs: "文档", docsUrl: `${GH}/blob/main/README.zh-CN.md`, skip: "跳到正文",
  you: "你在", on: "式神在值",
  h1: "随时有事<br>帮你顶一下", lead: "式神是你的 AI 秘书。它用你自己的账号回飞书和微信，接着办手上的事，要你定的才来问你。Slack、钉钉、Telegram 和 WhatsApp 也能连，还在试用。",
  whileH: "你去开会的这一小时", whileNote: "示意",
  whiles: [["小林问登录怎么报 500", "问清了，是连错环境", "回了"], ["阿青说过期时间改成 30 分钟", "代码跟着改完，测试过了", "办了"], ["新版要发到生产", "影响和撤回办法写好了", "等你点头"]],
  mac: "下载 Mac 版", macNote: "macOS 13 以上，免费。打开后点「开始」", macOr: "也可以在终端运行",
  copy: "复制", copied: "已复制", installCta: "怎么装", foxLabel: "把纸狐狸重新折一遍",
  preview: "开发预览，MIT 开源。代答需要一台不休眠的电脑，Mac 上最全，Linux 和 Windows 是试用版。",

  trial: "试用",

  memH: "当时怎么定的<br>问一句就有", memP: "定了什么、跟谁定的、在哪个聊天、哪个会话做的，都连在一起。记不清了，照平常说话那样问一句。",
  memTabs: ["问一句", "记忆页"], memBar: "记忆", memAsk: "退款超时最后怎么定的", memSaid: "从 10 秒改成 30 秒，失败重试两次",
  mem: [["跟谁", "顾北辰"], ["在哪聊的", "支付联调"], ["会话", "退款接口"], ["哪天", "12 月 28 日"]],
  memAlt: "记忆页：搜「登录」，上面是一句话的回答和出处，下面是找到的那件事",
  memSmall: `试用，还没有用真实的日报试过。内容存在这台电脑上，点「用一句话回答」才交给你的 AI。<a href="${doc("memory.zh-CN.md")}#从哪来">它记得什么</a>`,

  frontH: "群里有人问<br>它先写好", frontP: "把你自己的 Telegram 机器人加进群。有人 @它，它照你给的资料写好回复，你点了才发。报的是故障，就整理成 GitHub issue。发了修好的版本，再回到那条消息下面告诉对方。",
  frontTabs: ["一个问题", "群前台页"], frontBar: "群前台",
  front: [["阿木：打开大文件就退出", "回复写好了：「你用的是哪个版本？」", "等你点发送"], ["查过没有重复，整理成一条 issue", "只写现象、版本和系统，不写是谁说的", "等你点"], ["2.2 版发布，修好了", "回复挂在阿木原来那条消息下面", "等你点发送"]],
  frontAlt: "群前台页：群里有人问的问题和写好的草稿，旁边有「发送」",
  frontSmall: `试用，还没有用真实的群试过。找它的消息会交给你的 AI。Telegram 要求相关的人同意，用之前请在群里说明。<a href="${doc("platforms.zh-CN.md")}#群机器人群前台">怎么连</a> · <a href="/guide/group-questions/">哪种群怎么设</a>`,

  mailH: "邮件里的事<br>它替你记着", mailP: "每半小时看一次新邮件，把要你回、要你办的记成待办，也能放进苹果的「提醒事项」。你回了信，等你回的那条自己勾掉。",
  mailTabs: ["三封信", "待办页"], mailBar: "待办",
  mail: [["回诺拉：场地定哪一家", "明天到期", "记下了"], ["确认发布会的时间", "你回过信了", "勾掉了"], ["付七月的电费", "你没联系过这个人，对方要你付款", "只列出来"]],
  mailAlt: "待办页：从邮件里找出来的事，要你办的、没自动记的和办完的分开列",
  mailSmall: `试用，还没有用真实邮箱试过。默认关，打开时先列出要读哪些邮箱。<a href="${doc("oncall.zh-CN.md")}#todos">要装什么</a>`,

  lessH: "能查到的<br>它不来问你", lessP: "会话来问你之前，要先写明查过哪里、建议怎么做。能查到的、能撤回的小事，会退回去让它自己办。",
  lessBar: "会话想问你的", lessRows: [["上次报错是哪个版本", "能查到，退回去让它自己查", "没来问你"], ["这两种写法用哪个", "能撤回，让它自己定，做完告诉你", "没来问你"], ["把 v1.2 发到生产", "查过：测试都过了。建议：现在发，用的人少", "等你点头"]],
  less: [["装好就能用", "第一次打开，缺的软件列成一张单子，勾上就一起装，有几样我们还没真装过。连上一个聊天软件和一个 AI 就能开始。"], ["放手做", "默认关。打开后，能撤回的直接做，早晚 9 点汇总给你。撤不回的照样等你。"]],
  lessSmall: `刚做好，能少问多少还没量过。它按字面判断，有些还是会漏过来。<a href="${doc("oncall.zh-CN.md")}#会话要你决定的事">规则怎么定的</a>`,

  askH2: "要你定的事<br>点一下就过", askP: "离了你办不下去的事，从屏幕顶上展开，不用切窗口。小事点一下，大事看完全文再点一次。",
  askSmall: "上面是网页演示，点了试试。iPhone 上也能点，离开 App 后，灵动岛留着件数，长按能看到是谁在等。iPhone 版还在 TestFlight 内测，没有上架。",
  isle: {
    wait: "{n} 件事等你", more: "另外还有 {n} 件", act: "想做一件事", no: "不同意", yes: "同意", dots: "同意…", back: "返回", agreed: "已同意，会话会接着做", refused: "已告诉会话不要做", done: "都处理完了", again: "再看一遍",
    asks: [
      { from: "对账脚本", ago: "刚刚", text: "把测试环境重启一次，大约 1 分钟，不影响正式环境。" },
      { from: "星图发布", ago: "6 分钟前", text: "把星图 v1.8.2 发到生产。\n会重启两台服务，每台约 10 秒，期间请求会自动重试。\n撤回：切回 v1.8.1，大约 1 分钟。", big: true },
    ],
  },

  tabs: "切换画面", made: "App 的真实界面，数据是编造的",

  dailyH: "今天办了什么<br>还差什么", dailyP: "每天一份日报，每件事一句话，写做成了什么、到哪一步了。也能看一周。没做完的写明在等谁。",
  daily: ["式神日报", "手上的事", "年终总结"],
  dailyAlt: ["式神日报：等你的排最前面，下面按项目一条条写做成了什么、到哪一步了", "手上的事：三件没做完的事，写着在等谁、下一步做什么", "年终总结的一页：今年一起办的事 87 件，和 23 个人"],

  peopleH: "认识的人<br>它帮着记", peopleP: "式神从你打开学习的聊天里认人，谁是谁、什么关系、一起做过什么，都理在一张图上。认错了点一下就改。再也不用担心忘事，哪天老年痴呆了，回来翻翻应该会觉得很有意思。",
  peopleTabs: ["人脉", "换个人问"],
  peopleAlt: "人脉页：左边是关系图，生活和工作各一半，几十个人按聊得多少排成圈，程野用线连着同在钓鱼群和练腿群的朋友；右边是程野的资料，写着健身搭子，还有几条印象，比如 6 天前卧推破了一百公斤",
  sameAsk: "都来问「导出现在什么情况」", note: "示意",
  people: [["领导", "接口做好了，分页还有个问题在修，修好之前先不上线"], ["同事", "接口好了 分页还没修完，你先别接"], ["下属", "分页还没修完，先别往下做，免得返工"]],

  leaveH: "你去休假<br>事情没停", leaveP: "在 App 的日程页点「设休假」，或者发给自己一句，说休到哪天、什么事问谁，点个头就生效。没办完的事它写成交接单，你看过、点发送才发给同事。",
  leaveTabs: ["休假中", "回来以后"], leaveSay: "我休假到 1月5日，星图的事问顾北辰，对账的事等我", leaveTo: "发给自己",
  leaves: [["导出每页给 50 条还是 100 条", "问了顾北辰，按 50 条改完了", "办了"], ["测试环境登录报错", "修好了，怎么撤回也记着", "办了"], ["对账要补 3 笔", "你说过这件等你", "等你回来"]],
  leaveAlt: "休假这几天：顾北辰替你定了三件事，还没动手的那件旁边有「改成不同意」",
  leaveSmall: "发生产、花钱、删数据和别的撤不回的事等你回来，除非你在单子上勾了也由对方定。其余的请示每天 10 点一起发给你。",

  coverH: "一句话交出去<br>一句话拿回来", coverP: "用飞书的，发给自己就行。用别的软件，在 App 里点选。你在哪个聊天里说话，它就在哪个聊天让开五分钟。点下面几句试试，天色会跟着变。",
  selfChat: "发给自己", demo: "网页演示，不会发出真消息",
  say1: "式神 接管小林", say2: "式神 接管群 登录联调", say3: "式神 状态", say4: "式神 我回来了",
  js: {
    hello: "待命，未开启自动代答", confirm: "要接管「{x}」吗？", yes: "✅ 确认", no: "❌ 取消", cancelled: "已取消，没有改动", covering: "正在代答「{x}」",
    already: "「{x}」已经在代答了", one: "小林", two: "登录联调", status: "正在代答：{x}", idle: "待命，未开启自动代答", back: "全部交还给你，代答已停止", sep: "、",
  },

  nightH: "该问就问<br>不用回就不回", nightP: "登录报 500，还缺请求 ID，它就问一句。对方说连错环境了，它就不再接话。",
  chatName: "小林", chatNote: "用你的账号代答",
  m1: "登录又报 500 了", m2: "把报错那次的 request ID 发我下", m3: "找到了，刚才连错环境了", m4: "无需回复",

  sessionH: "同事回了话<br>会话接着做", sessionP: "写代码还用 Claude Code 或 Codex。会话在群里问了人，有人回，它就带着上下文往下做。你随时能进去接手。",
  sideChat: "飞书", sideSession: "会话", sessionNote: "装了 Rex 时，会话开在它的标签里。关掉了也能重新打开，接着原来的对话。",
  termName: "登录改造", c0: "登录联调", c1: "token 过期时间改了没？", c2: "改成 30 分钟了",
  s1: "阿青回复了：改成 30 分钟了", s2: "刷新 token 的逻辑改好了，测试过了。要不要在群里说一声？", me: "你", s3: "我自己跟阿青说，你接着改文档", s4: "好，群里我不发",

  getH: "装到你的电脑上", getP: "一个程序，不带模型。写回复和写代码都交给你已经装好的 AI 工具。以后的新版本它自己装。",
  brew: "习惯用 Homebrew 的", brewNote: "Mac 上装好命令行和 App。Linux 运行 brew install leeguooooo/tap/shikigami。第一次装可能卡住不动，等几分钟没反应就按 Ctrl-C，改用上面 macOS / Linux 那条。",
  unix: "macOS / Linux", backup: "上面的网址打不开时，用 GitHub 上的同一个脚本：", unixNote: "Mac 上装好命令行和 App，并打开式神，点「开始」就行。Linux 装完再运行 shikigami oncall install。", win: "Windows x64，在 PowerShell 里运行",
  first: "第一次先试一个聊天",
  steps: [
    "在 Mac 上打开式神，点「开始」。推荐的软件可以一起装，包括 Rex，再选聊天软件、AI 和要代答的聊天。",
    `一开始只写草稿，不发出去。看几条觉得行，再关掉「试写」。不用 App 的，按<a href="${doc("oncall.zh-CN.md")}">值班说明</a>装。`,
    "先选一个测试聊天。请对方发个问题，等它答完，你回一句，它就让开了。",
  ],

  rexH: "推荐<br>配 Rex 用", rexP: "Rex 是一个终端，会话都开在它的标签里。不装也能代答，装了就看得见式神在做什么，随时能插手。",
  rex: [
    ["看得见，插得上话", "接管一个人或一个群，就多一个标签。会话先看之前没回的消息，查清楚，起草好等你同意。点进去能看到它做到哪，直接打字就能插话。"],
    ["标签上有状态", "会话跟进的群，标签名前面有标记：🟢 跟进中，🟡 暂停了，🔴 断开了，⚪️ 不再跟进。另有一个值班标签，写着接管了谁、最近回了什么。"],
    ["关了也接得上", "关掉的会话能接着原来的对话打开。还可以让只等消息的 Claude Code 会话自动收起，省下内存，来了消息再打开。"],
  ],
  rexTabs: ["阿青","🟢 登录联调","🟡 对账"], rexLog: ["阿青有 2 条消息还没回","查了代码，过期时间是 30 分钟，昨天改的","草稿：「30 分钟，昨天改的」。发给阿青吗？","发"],
  rexGet: "单独装 Rex", rexNote: "在 App 里第一次点「开始」时，可以一起装上 Rex。用命令装的，运行上面这条，或者 shikigami recommend install rex。<a href=\"https://www.superlogical.com/rex\">Rex</a> 免费，是 Superlogical 做的，不是我们的。要 Apple 芯片和 macOS 15 以上。",

  connectH: "用哪个<br>就连哪个", connectP: "飞书、微信、钉钉、Slack、Telegram、WhatsApp，连上一个就能开始，没有飞书也行。代答、请示和日报都能用。微信账号有被处置的风险，连之前先看<a href='#faq'>常见问题</a>。",
  connect: [
    ["照着窗口点", "在「设置 &gt; 连接」里连。微信要先用 Telegram 申请激活码，再装一个专用微信并登录，窗口会带着你做。WhatsApp 用手机扫码，Telegram 一步步带你走完。Slack 发一条复制好的命令，点确认，再复制验证码。"],
    ["先看草稿", "刚连上只写草稿，不发出去。看几条觉得行，再点「正式代答」。"],
    ["掉线看得见", "哪个软件掉线了，点开菜单栏图标就写着，旁边的按钮带你重新登录。"],
  ],

  appTabs: ["总览", "聊天软件", "工具"],
  appAlts: ["Mac App 的总览页：正在接管 6 个对话，几件事等你决定", "设置页：聊天软件一栏列着飞书、微信、钉钉、Slack、Telegram 和 WhatsApp，没连的旁边有「连接」", "工具页：上网办事、操作手机、查邮件、记住你说过的事，每个写着装没装"],
  more: [
    ["推荐的一起装", "第一次打开时，式神会列出还缺的软件，比如写回复用的 AI。勾上就装，都从各自官方的地方下载。"],
    ["给它添工具", "查邮件、上网办事、操作手机，想要哪个就在「工具」里装哪个。"],
    ["两下换语言", "中文、英语、日语、西班牙语，在侧栏最下面点两下就换。"],
  ],

  appH: "开关放在菜单栏里", appP: "谁在代答、哪些事等你点头，打开窗口就能看到。需要 macOS 13，装好以后自己更新。不装 App 也能代答。",

  whereH: "能在哪儿用", whereHead: ["平台", "它能做什么", "在真实账号上试过吗"],
  where: [
    ["飞书", "代答私聊和群，接任务，有人回复时叫醒会话。谁负责什么，也从这里的聊天自动整理", "试过"],
    ["微信", "代答你挑的聊天，有人回复时叫醒会话。要一台 Apple 芯片的 Mac，第一次要用 Telegram 申请激活码，人工审核，1 到 24 小时。用的是个人微信。据报道，微信 12 月 3 日公告把自动回复和账号多开列为外挂，这两样式神都沾，账号可能被处置。重要的号别用", "发送和整群唤醒试过。不装飞书、只用微信，还没人在真机上用过"],
    ["钉钉", "试用版。代答私聊和你选的群，一开始只写草稿，你点了才正式发。也接待办任务", "代答没试过。发送和收回复有用户试过"],
    ["抖音", "在 Mac App 里看新评论、拟回复，你点了才发", "读评论试过，发送没试过"],
    ["邮件", "收到回信时叫醒会话。在 Mac App 里让 AI 过一遍收件箱。把新邮件里要你办的事记成待办（试用，默认关）", "只试过读取，待办没试过"],
    ["X", "有人公开回复时叫醒会话，也能收私信", "只试过读公开消息"],
    ["Slack", "试用版。在 Mac App 里就能连。代答私聊和频道里 @ 你的消息，一开始只写草稿，你点了才正式发。有人回复时叫醒会话", "没试过，等你来验证"],
    ["Telegram", "试用版。在 Mac App 里扫码就能连。代答私聊，还有你选的群里提到你或回复你的，一开始只写草稿，你点了才正式发。有人回复时叫醒会话。Telegram 的条款限制 AI 使用它的数据，账号有被限制的风险", "没试过，等你来验证"],
    ["Telegram 群机器人", "试用版。机器人进群，有人 @它或回复它，就写好回复等你点。能把故障整理成 GitHub issue，修好后回群告诉对方", "没试过，等你来验证"],
    ["WhatsApp", "试用版。在 Mac App 里扫码就能连，要 macOS 15。代答私聊和你选的群，一开始只写草稿，你点了才正式发。有人回复时叫醒会话。WhatsApp 不允许非官方客户端，账号有可能被限制", "没试过，等你来验证"],
  ],
  whereMore: `<a href="${doc("platforms.zh-CN.md")}">每个平台怎么接</a>`,
  deviceHead: ["电脑和手机", "能用到什么", "现在的状态"],
  device: [
    ["Mac", "全部功能。Mac App 要 macOS 13", "平时就在用"],
    ["Linux", "试用版，没有 App，用命令操作。能接飞书、Slack、Telegram 和钉钉，微信不行", "自动测试跑过安装、崩溃重启和更新，没在真人的电脑上连续跑过"],
    ["Windows x64", "试用版。能接飞书、Slack、Telegram 和钉钉，微信和 WhatsApp 不行。App 只能看，不能改。有人回复时还不能叫醒会话", "只用假飞书测过，没在真人的电脑上跑过"],
    ["iPhone", "开关代答、答复请示、看日报。要和 Mac 配对", "TestFlight 内测，没有上架"],
  ],

  askH: "常见问题",
  faq: [
    ["式神是什么？", "式神（Shikigami）是你的 AI 秘书，一个跑在你自己电脑上的开源程序。它用你自己的飞书、微信等账号回消息。要查问题、改代码时，由 Claude Code 或 Codex 会话去做，要你定的事会先问你。你在聊天里一说话，它就让开五分钟，想一直自己聊就点「暂停」。<a href='https://shikigami.leeguoo.com/guide/customers-when-away/'>人不在时怎么先接客户</a>。它和桌面宠物 Shikigami、Steam 上的同名软件没有关系。"],
    ["和飞书机器人有什么不同？", "它用你已登录的账号回，不用拉机器人进群。连接时会建一个只归你用的飞书应用，在浏览器里点两次同意就行。同事还是在原来的聊天里找你。"],
    ["没有飞书能用吗？", "能。微信、钉钉、Slack、Telegram、WhatsApp 连上任意一个就行，代答、答复请示、日报、暂停和恢复都能用。以后再接飞书，原来的设置都在。「谁负责什么」也从连着的软件里整理，飞书以外只读你交给它的聊天和你选了要学习的人。这种用法刚做好，还没人在没装飞书的真机上用过。"],
    ["钉钉、Slack、Telegram、WhatsApp 试过吗？", "代答都没用真实账号跑过，所以标着试用。连上后先只写草稿，不会发出去。你要是试了，欢迎到 GitHub 说一声结果，别写人名和聊天内容。"],
    ["一定要装 Rex 吗？", "不用。不装也能代答、请示、出日报，你自己在别的终端里开着的会话，同事回了话照样会被叫醒。少的是这几样：接管一个人或一个群时，不会自动开会话去看之前没回的消息；没有值班标签，标签上也没有状态；不能从邮件直接开会话去办；只等消息的会话不会自动收起。关掉的会话还能接着打开，在 Mac 上会开在自带的「终端」里。<a href=\"https://www.superlogical.com/rex\">Rex</a> 是 Superlogical 做的免费软件，不是我们的，要 Apple 芯片和 macOS 15 以上。Intel 的 Mac、更旧的系统、Linux 和 Windows 不用装它，式神照样能用，只是少了上面这几样。Linux 和 Windows 还是试用版，别的限制见「能在哪儿用」。"],
    ["有手机版吗？", "有 iPhone 版，能开关代答、答复请示、看日报，还在 TestFlight 内测，没有上架。手机连的是你的 Mac，Mac 要开着。"],
    ["会收集使用数据吗？", "只有一份匿名统计，用来知道有多少台电脑在用。每台每天最多报一次：式神和 App 的版本、系统和芯片、界面语言、连了哪几种聊天软件、值班开没开、哪一周装的、是不是本周和本月第一次。没有编号、账号、名字和聊天内容。国家由服务器从网络地址认出来，地址不存。你看过说明，再过 24 小时才报第一次。随时能在设置里关掉，也可以用 DO_NOT_TRACK=1 彻底禁止。这个网站也数访问，同样不知道是谁。详细的写在<a href=\"https://shikigami.leeguoo.com/privacy/\">隐私政策</a>里。"],
    ["它会不会乱说话？", "先由你选代答哪些聊天。不需要回的它可以不回，处理不了、或者无法确认送达时会暂停，等你来看。不放心就先开「试写」，只写草稿不发送。"],
    ["「放手做」会做些什么？", "默认是关的，要你自己打开。打开后，能撤回的事会话直接做，包括发生产。每件先记下怎么撤回，早晚 9 点汇总给你。删数据、花钱、作废密钥，都停下等你。能不能撤回由会话自己判断，式神核实不了，不放心就别打开。"],
    ["对方知道是 AI 回的吗？", "由你定。平时默认不标，休假期间会标明是 AI 代答，也可以让每条前面带上「[AI 代发]」。对方认真问是不是 AI 时，它不否认，留给你自己答。"],
    ["它怎么认识我的同事？", "打开学习以后，它从你的聊天里认人，记下谁负责什么、怎么称呼。飞书以外只读你交给它的聊天和你选了要学习的人。学到的只存在这台 Mac 上，随时能改，也能全部忘掉。"],
    ["聊天里约好的事它会记吗？", "打开「从消息里认出日程」就会记。飞书用户记进一个只有自己看得到的日历，改了时间跟着改，取消了就拿掉，撞上别的安排会告诉你。不会替你邀请别人。不用飞书的记进 Mac 自带的日历。"],
    ["开很多会话会不会占内存？", "可以打开「收起只在等消息的会话」。Rex 里的 Claude 会话闲满一小时就先关掉，来消息再打开，接着原来的对话。这个功能刚做好，还没人连着用过一整天。"],
    ["聊天内容会发到哪里？", "式神跑在你的电脑上，没有自己的模型。写回复、写日报、学习时，内容会交给你装的 AI 工具，再由它发给它的模型服务商。"],
    ["要花钱吗？", "式神免费，MIT 开源。它用的 Claude Code、Codex 等工具要你自己有账号，费用按那边的规则算。"],
    ["需要什么电脑？", "一台不休眠、一直联网的电脑。Mac 上功能最全，微信只能在 Apple 芯片的 Mac 上用，Intel 的不行。Linux 和 Windows 是试用版，主要用命令操作。"],
    ["怎么停用和卸载？", "只想停一阵，点菜单栏图标里的「全部暂停」就行。要卸载，用过微信的先在 App 的「工具」页卸载 wechat-use，再把个人目录下「应用程序」里名字带 wechat-use 的专用微信拖进废纸篓，你平时用的微信不受影响。然后在终端运行 <code>shikigami oncall uninstall</code>，停掉后台的值班服务。最后运行 <code>brew uninstall --cask shikigami-app</code> 和 <code>brew uninstall --formula shikigami</code>。不是用 Homebrew 装的，就把 App 拖进废纸篓，再删掉 <code>~/.local/bin/shikigami</code>。聊天记录和设置会留在 <code>~/.shikigami</code> 和 <code>~/.ocs/lark</code>，不想要可以自己删。"],
    ["要自己升级吗？", "不用。式神和 Mac App 大约每小时查一次新版本，挑没在写稿、没在发消息的时候装上，接管的聊天不变。不想要可以关掉。"],
    ["账号会被封吗？", "有可能。据报道，微信安全中心 2026 年 12 月 3 日公告把自动回复、账号多开、模拟按键和自动化脚本列为外挂，按轻重处置账号。式神代答和它要用的专用微信都在这个范围里，重要的微信号别用。只写草稿、自己发，风险会小一些，但专用微信还在用，不等于没有风险。WhatsApp 和 Telegram 也可能限制账号：WhatsApp 不允许非官方客户端，Telegram 的条款限制 AI 使用它的数据。先从一个你能随时看着的聊天开始。要接客户的，别用个人微信，看<a href='https://shikigami.leeguoo.com/guide/wechat-customer-service/'>私域客服怎么用 AI</a>。"],
  ],

  foot: [["GitHub", GH], ["值班说明", doc("oncall.zh-CN.md")], ["配置", doc("configuration.zh-CN.md")], ["版本", `${GH}/releases`], ["隐私政策", "https://shikigami.leeguoo.com/privacy/"], ["参与开发", `${GH}/blob/main/CONTRIBUTING.zh-CN.md`], ["赞助", `${GH}/blob/main/README.zh-CN.md#赞助`]],
  bye: "消息以你的名义发出去。先从一个聊天开始。",
};

export const en: typeof zh = {
  lang: "en", name: "English", root: "../", path: "en/",
  title: "Shikigami: AI secretary that answers Lark and WeChat as you",
  description: "Shikigami is an open source AI secretary on your own computer. While you are away it answers Lark (Feishu) and WeChat from your own accounts, carries on with your work in Claude Code or Codex, and asks only when you have to decide.",
  brand: "Shikigami", say: "shee-kee-GAH-mee", docs: "Docs", docsUrl: `${GH}#readme`, skip: "Skip to content",
  you: "You are here", on: "Shikigami is on call",
  h1: "Step away<br>It covers for you", lead: "Shikigami is your AI secretary. It answers Lark and WeChat from your own accounts, carries on with your work, and asks only when you have to decide. Slack, DingTalk, Telegram and WhatsApp connect too, as a trial.",
  whileH: "While you were in a meeting", whileNote: "Illustration",
  whiles: [["Alex: why does login return 500?", "Asked back. It was the wrong environment", "Answered"], ["Nora: the token now lasts 30 minutes", "Changed the code to match, tests pass", "Done"], ["The new version is ready for production", "Impact and way back are written down", "Needs you"]],
  mac: "Download for Mac", macNote: "macOS 13 or later, free. Open it and press Start", macOr: "Or run this in Terminal",
  copy: "Copy", copied: "Copied", installCta: "How to install", foxLabel: "Fold the paper fox again",
  preview: "Developer preview, MIT licensed. Answering chats needs a computer that stays awake. A Mac does the most; Linux and Windows are trials.",

  trial: "Trial",

  memH: "What was decided?<br>Just ask", memP: "What was settled, with whom, in which chat and by which session: it is all tied together. When you cannot remember, ask in your own words.",
  memTabs: ["Ask", "Memory page"], memBar: "Memory", memAsk: "what did we decide about the refund timeout", memSaid: "From 10 to 30 seconds, with two retries",
  mem: [["With", "Marcus"], ["Talked about in", "Payments QA"], ["Session", "refund API"], ["Day", "December 28"]],
  memAlt: "The Memory page: a search for “sign-in”, with an answer in one sentence, where it is from, and the matter that was found",
  memSmall: `A trial, not tried on real daily reports yet. It is kept on this computer, and your AI gets what was found only when you press “Answer in one sentence”. <a href="${doc("memory.md")}#where-it-comes-from">What it remembers</a>`,

  frontH: "A group asks<br>The reply is ready", frontP: "Add your own Telegram bot to a group. When somebody mentions it, it drafts a reply from the material you gave it, and you press Send. A bug becomes a GitHub issue. Once a version with the fix is out, it says so under the original message.",
  frontTabs: ["A question", "Front desk page"], frontBar: "Group front desk",
  front: [["Owen: it closes when I open a large file", "Drafted: “Which version do you have?”", "Press Send"], ["Not reported yet, so an issue is written up", "What happens, version and system. Not who said it", "Your OK"], ["Version 2.2 is out with the fix", "The reply goes under Owen’s message", "Press Send"]],
  frontAlt: "The Group front desk page: questions from a group with their drafts, and a Send button beside them",
  frontSmall: `A trial, not tried in a real group yet. Messages to the bot go to your AI. Telegram wants the people concerned to agree, so tell the group first. <a href="${doc("platforms.md")}#group-bot-group-front-desk">How to connect</a> · <a href="/en/guide/group-questions/">Set it up for your kind of group</a>`,

  mailH: "What mail asks of you<br>is on a list", mailP: "Every half hour it looks at new mail and notes what you have to answer or do, in Apple Reminders too if you like. Once you answer, what only waited for that is ticked off.",
  mailTabs: ["Three mails", "To-dos page"], mailBar: "To-dos",
  mail: [["Reply to Nora: which venue to take", "Due tomorrow", "Noted"], ["Confirm the time of the launch", "You answered", "Ticked off"], ["Pay the July electricity bill", "You never wrote to them, and they want money", "Only listed"]],
  mailAlt: "The To-dos page: what mail asks for, apart by what is for you, what was only listed and what is done",
  mailSmall: `A trial, not tried on a real mailbox yet. Off by default, and it lists the mailboxes before it reads any. <a href="${doc("oncall.md")}#todos">What it needs</a>`,

  lessH: "It looks things up<br>before it asks", lessP: "Before a session asks you, it has to say where it looked and what it advises. What can be looked up, and small things that can be undone, go back to it.",
  lessBar: "What sessions wanted to ask", lessRows: [["Which version had that error?", "Can be looked up, so it looks itself", "Not asked"], ["Which of these two ways?", "Can be undone, so it decides and tells you", "Not asked"], ["Release v1.2 to production", "Looked: tests pass. Advice: now, few people are on", "Needs you"]],
  less: [["Ready once installed", "The first time, what is still missing is on one list. Tick it and it is installed in one go; some of it we have not installed for real yet. One chat app and one AI are enough to begin."], ["Free hand", "Off by default. With it on, what can be undone is done, with a summary at 9:00 and 21:00. What cannot be undone still waits for you."]],
  lessSmall: `New, and how many questions it saves is not measured yet. It goes by the words, so some still get through. <a href="${doc("oncall.md")}#decisions-that-sessions-need-from-you">The rules</a>`,

  askH2: "What needs you<br>takes one click", askP: "What cannot go on without you comes down from the top of the screen, whatever window you are in. Small things take one click. For big ones you read it all and say yes twice.",
  askSmall: "This is a demo on the page, try it. You can answer on the iPhone too. After you leave the app, the Dynamic Island keeps the number. Hold it to see who waits. The iPhone app is in TestFlight and not in the App Store yet.",
  isle: {
    wait: "{n} waiting for you", more: "{n} more", act: "wants to do something", no: "Refuse", yes: "Agree", dots: "Agree…", back: "Back", agreed: "Agreed. The session goes on", refused: "The session was told not to", done: "All done", again: "Show it again",
    asks: [
      { from: "Ledger script", ago: "now", text: "Restart the test environment once. It takes about a minute; production is not touched." },
      { from: "Starmap release", ago: "6 min ago", text: "Release Starmap v1.8.2 to production.\nTwo services restart, about 10 seconds each. Requests retry by themselves.\nTo undo: back to v1.8.1, about 1 minute.", big: true },
    ],
  },

  tabs: "Change the picture", made: "The app itself, with made-up data",

  dailyH: "What got done<br>What is still open", dailyP: "A report for every day, or for a week: each thing in a sentence, with how far it got. What is not finished says whom it waits for.",
  daily: ["Daily report", "In hand", "Year in review"],
  dailyAlt: ["Daily report: what waits for you, then what was done in each project and how far it got", "In hand: three open matters, whom they wait for and what comes next", "A page of the year in review: 87 matters with 23 people"],

  peopleH: "It remembers<br>the people you know", peopleP: "From the chats you let it read, Shikigami works out who is who, what they are to you and what you did together, and puts it all on one map. One click corrects it. No more worrying about what you forgot, and if your memory goes one day, leafing through it should be fun.",
  peopleTabs: ["People", "Same question"],
  peopleAlt: "The People page: on the left a map with private life and work side by side, dozens of people in rings by how often you talk, and lines from Rory to friends in the same fishing and gym groups. On the right Rory’s card: gym buddy, and impressions such as a 100 kg bench press 6 days ago",
  sameAsk: "All of them ask about the export", note: "Illustration",
  people: [["Boss", "The API is done. One paging bug is still being fixed, and we hold the release until then."], ["Colleague", "api's done, paging isn't. don't hook it up yet"], ["Report", "Paging isn't fixed yet. Hold off for now so you don't do it twice"]],

  leaveH: "You are on leave<br>Work goes on", leaveP: "Press Set a leave on the app’s Dates page, or send yourself one sentence: until when, and who decides what. Say yes to it and it holds. What is still open goes into a handover note, which colleagues get only when you press send.",
  leaveTabs: ["While away", "Back again"], leaveSay: "I'm on leave until Jan 5, ask Marcus about Starmap, the ledger waits for me", leaveTo: "Message to yourself",
  leaves: [["50 or 100 rows a page in the export?", "Asked Marcus, changed it to 50", "Done"], ["Sign-in error in the test environment", "Fixed, with a note on how to undo it", "Done"], ["3 payments to add to the ledger", "You said this one waits for you", "For you"]],
  leaveAlt: "While you were away: Marcus Hale decided three things for you, and the one that has not begun can still be changed to no",
  leaveSmall: "Production, spending, deletions and what cannot be undone wait for you, unless you tick that they decide those too. Other requests reach you once a day at 10:00.",

  coverH: "One line hands over<br>One line takes back", coverP: "In Lark, send it to yourself. For other chat apps, click in the Mac app. Write in a chat yourself and it keeps quiet there for five minutes. Try the lines below and watch the sky.",
  selfChat: "Message to yourself", demo: "A demo on this page. Nothing is sent",
  say1: "Shikigami cover Alex", say2: "Shikigami cover group Login QA", say3: "Shikigami status", say4: "Shikigami take back",
  js: {
    hello: "Standby, automatic coverage off", confirm: "Cover “{x}”?", yes: "✅ Confirm", no: "❌ Cancel", cancelled: "Cancelled, nothing changed", covering: "Now answering “{x}”",
    already: "“{x}” is covered already", one: "Alex", two: "Login QA", status: "Now answering: {x}", idle: "Standby, automatic coverage off", back: "Everything is back with you. Replies have stopped", sep: ", ",
  },

  nightH: "Asks when it must<br>Silent when it can be", nightP: "Login returns 500 and the request ID is missing, so it asks. Then Alex finds the wrong environment, and it says nothing more.",
  chatName: "Alex", chatNote: "Answered from your account",
  m1: "Login is returning 500 again", m2: "Can you send the request ID?", m3: "Found it, wrong environment", m4: "No reply needed",

  sessionH: "A colleague answers<br>The session goes on", sessionP: "You still code in Claude Code or Codex. When a session has asked somebody in a group, the answer wakes it and it carries on with its context. Step in any time.",
  sideChat: "Lark", sideSession: "Session", sessionNote: "With Rex, sessions open in its tabs. A closed one opens again with the same conversation.",
  termName: "login rework", c0: "Login QA", c1: "Did the token lifetime change?", c2: "it's 30 minutes now",
  s1: "Nora answered: it's 30 minutes now", s2: "The token refresh is changed and the tests pass. Shall I tell the group?", me: "You", s3: "I'll tell Nora myself. Go on with the docs", s4: "OK, I'll send nothing to the group",

  getH: "Put it on your computer", getP: "One program, and it brings no model. Replies and code are written by the AI tools you already have. It installs new versions by itself.",
  brew: "If you prefer Homebrew", brewNote: "On a Mac this brings the command and the app. On Linux run brew install leeguooooo/tap/shikigami. The first installation can stand still. If nothing happens for a few minutes, press Ctrl-C and use the macOS / Linux line above.",
  unix: "macOS / Linux", backup: "If that address does not answer, the same script is on GitHub:", unixNote: "On a Mac this brings the command and the app, and opens Shikigami: press Start. On Linux run shikigami oncall install afterwards.", win: "Windows x64, in PowerShell",
  first: "Try one chat first",
  steps: [
    "On a Mac, open Shikigami and press Start. Take the recommended programs along if you like, Rex among them, then choose your chat app, your AI and the chats to answer.",
    `At first it writes drafts and sends none. When you like what you read, turn Trial off. Without the app, follow the <a href="${doc("oncall.md")}">on-call guide</a>.`,
    "Begin with one test chat. Have somebody ask a question, let it answer, then write one line and it steps aside.",
  ],

  rexH: "Better<br>with Rex", rexP: "Rex is a terminal, and sessions open in its tabs. Chats are answered without it too. With it you see what Shikigami is doing and can step in at any time.",
  rex: [
    ["See it, talk to it", "Each person or group you hand over gets a tab. The session first goes through what you had not answered, looks things up, and drafts replies for you to approve. Open the tab to see how far it is, and type to step in."],
    ["The tab shows the state", "A group that a session follows has a mark before its name: 🟢 following, 🟡 paused, 🔴 cut off, ⚪️ no longer following. One more tab is for on-call: who is covered and what was answered last."],
    ["Closed is not lost", "A closed session opens again with the same conversation. You can also have Claude Code sessions that only wait put away to free memory. A message opens them again."],
  ],
  rexTabs: ["Nora","🟢 Login QA","🟡 Ledger"], rexLog: ["Nora has 2 messages without an answer","Looked in the code: tokens last 30 minutes, changed yesterday","Draft: “30 minutes, changed yesterday.” Send it to Nora?","Send it"],
  rexGet: "Rex by itself", rexNote: "The app can install Rex along with it, the first time you press Start. From the command line, run the line above, or shikigami recommend install rex. <a href=\"https://www.superlogical.com/rex\">Rex</a> is free and made by Superlogical, not by us. It needs Apple silicon and macOS 15 or later.",

  connectH: "Connect the one<br>you use", connectP: "Lark, WeChat, DingTalk, Slack, Telegram or WhatsApp: one is enough to begin, and it need not be Lark. Answering, decisions and the daily report work with any of them. WeChat may penalise the account: read the <a href='#faq'>questions below</a> before you connect it.",
  connect: [
    ["The window leads you", "Connect under Settings &gt; Connections. For WeChat, ask for an activation code in Telegram, then install a second WeChat and sign in there: a window leads you. For WhatsApp, scan a code. Telegram takes you through it step by step. For Slack, send a command that is copied for you, confirm, and copy the code."],
    ["Drafts first", "A new connection only writes drafts and sends none. When you like what you read, let it answer for real."],
    ["You see who dropped out", "If an app is signed out, the menu bar icon says which one, with a button that signs you in again."],
  ],

  appTabs: ["Overview", "Chat apps", "Tools"],
  appAlts: ["Overview page of the Mac app: covering 6 chats, with a few things waiting for a decision", "Settings: the list of chat apps with Lark, WeChat, DingTalk, Slack, Telegram and WhatsApp, and Connect beside those that are not connected", "The Tools page: browsing, working a phone, mail and memory, each with whether it is installed"],
  more: [
    ["What goes with it", "At the first start Shikigami lists what is missing, such as an AI to write replies. Tick what you want. Each comes from its own makers."],
    ["Give it tools", "Searching mail, using websites, working a phone: install the ones you want under Tools."],
    ["Your language", "English, Chinese, Japanese or Spanish. Two clicks at the bottom of the sidebar."],
  ],

  appH: "The switches sit in your menu bar", appP: "Open the window to see who is covered and what waits for your word. It needs macOS 13 and updates itself. Chats are answered without the app too.",

  whereH: "Where it works", whereHead: ["Platform", "What it does there", "Tried on a real account?"],
  where: [
    ["Lark / Feishu", "Answers direct chats and groups, takes tasks, wakes a session on a reply. Who does what is learned from the chats here", "Yes"],
    ["WeChat", "Answers the chats you pick, wakes a session on a reply. Needs a Mac with Apple silicon, and at first an activation code that you ask for in Telegram and a person approves within 1 to 24 hours. It uses your personal account. WeChat reportedly announced on December 3 that automatic replies and running several WeChats count as banned tools. Shikigami does both, so the account may be penalised. Do not use one that matters to you", "Sending and chat-wide wakes. Nobody has used it without Lark on a real Mac yet"],
    ["DingTalk", "Trial version. Answers direct chats and the groups you pick, at first with drafts only until you let it send. Takes todos as tasks", "Answering no. A user has tried sending and receiving replies"],
    ["Douyin", "Shows new comments in the Mac app with a drafted reply. Sends when you tap", "Reading comments yes, sending no"],
    ["Mail", "Wakes a session when an answer comes. In the Mac app, AI goes through your inbox. Notes what new mail wants from you as to-dos (trial, off by default)", "Reading only. To-dos not yet"],
    ["X", "Wakes a session on a public reply, receives private messages", "Public reads only"],
    ["Slack", "Trial version, connected in the Mac app. Answers direct chats and mentions of you in channels, at first with drafts only until you let it send. Wakes a session on a reply", "Not yet. Yours could be the first"],
    ["Telegram", "Trial version, connected in the Mac app with a code to scan. Answers direct chats, and in groups you pick what mentions you or replies to you, at first with drafts only until you let it send. Wakes a session on a reply. Telegram's terms limit AI on its data, and it may restrict your account", "Not yet. Yours could be the first"],
    ["Telegram group bot", "Trial. The bot joins a group and drafts a reply when somebody mentions or answers it. You send it. Writes up bugs as GitHub issues and tells the group once they are fixed", "Not yet. Yours could be the first"],
    ["WhatsApp", "Trial version, connected in the Mac app with a code to scan, on macOS 15 or later. Answers direct chats and the groups you pick, at first with drafts only until you let it send. Wakes a session on a reply. WhatsApp does not allow unofficial programs and may restrict your account", "Not yet. Yours could be the first"],
  ],
  whereMore: `<a href="${doc("platforms.md")}">How to connect each platform</a>`,
  deviceHead: ["Computer or phone", "What you get", "Where it stands"],
  device: [
    ["Mac", "Everything. The Mac app needs macOS 13", "In daily use"],
    ["Linux", "Trial version without the app, run by commands. Lark, Slack, Telegram and DingTalk, but not WeChat", "Automatic tests of installing, restarting and updating, not for days on anybody's own computer"],
    ["Windows x64", "Trial version. Lark, Slack, Telegram and DingTalk, but not WeChat or WhatsApp. The app only looks and changes nothing, and replies do not wake sessions yet", "Tested with a made-up Lark, not on anybody's own computer"],
    ["iPhone", "Turns answering on and off, takes your decisions, shows daily reports. Pairs with your Mac", "In TestFlight, not in the App Store"],
  ],

  askH: "Questions",
  faq: [
    ["What is Shikigami?", "Shikigami is your AI secretary: an open source program that runs on your own computer. It answers Lark (Feishu), WeChat and other chats from your own account. When something has to be looked up or fixed, a Claude Code or Codex session does it, and what you have to decide is put to you first. Write in a chat and it keeps quiet there for five minutes, or press Pause to keep the chat to yourself. <a href='https://shikigami.leeguoo.com/en/guide/customers-when-away/'>How it answers customers while you are away</a>. It has nothing to do with the desktop pet Shikigami or the programs of that name on Steam."],
    ["How is it different from a Lark bot?", "It answers from the account you are signed in to. There is no bot to add to a group. Connecting creates a Lark app that only you use: you agree twice in the browser. People write to you where they always did."],
    ["Does it work without Lark?", "Yes. WeChat, DingTalk, Slack, Telegram or WhatsApp alone is enough for answering, your decisions, the daily report, pausing and resuming, and you can add Lark later without losing anything. Who does what is learned from any of them too: beside Lark only from chats you hand over and people you choose. This is new, and nobody has used it on a real Mac without Lark yet."],
    ["Have DingTalk, Slack, Telegram and WhatsApp been tried?", "On-call has not run with a real account in any of the four yet, which is why they are marked as trials. After connecting it only writes drafts. If you try one, please tell us on GitHub how it went, without names or messages."],
    ["Do I need Rex?", "No. Without it chats are answered, decisions reach you and the daily report is written, and a session you have open in another terminal still wakes when a colleague answers. What you miss: no session opens by itself to go through what was unanswered when you hand over a person or a group, there is no on-call tab and no state on the tabs, you cannot open a session straight from a mail, and sessions that only wait are not put away. A closed session can still be opened again, on a Mac in its own Terminal. <a href=\"https://www.superlogical.com/rex\">Rex</a> is free, made by Superlogical and not by us, and needs Apple silicon and macOS 15 or later. On an Intel Mac, an older system, Linux or Windows, leave it out: Shikigami works, without the things above. Linux and Windows are still trials; their other limits are under “Where it works”."],
    ["Is there a phone app?", "There is one for the iPhone. It turns answering on and off, takes your decisions and shows the daily report. It is in TestFlight and not in the App Store yet. The phone talks to your Mac, so the Mac has to be on."],
    ["Does it collect usage data?", "Only an anonymous count, to know how many computers use Shikigami. Each one reports once a day at most: the versions of Shikigami and the app, system and chip, language, which kinds of chat app are connected, whether on-call is on, the week it was installed in, and whether this is the first time this week and this month. No id, no account, no names, nothing from your chats. The server tells the country from the network address and does not store the address. The first report goes out 24 hours after you saw what it says. You can turn it off in Settings at any time, or block it for good with DO_NOT_TRACK=1. This website counts visits too, without knowing whose. The <a href=\"https://shikigami.leeguoo.com/en/privacy/\">privacy policy</a> has the details."],
    ["Can it say something wrong?", "You choose which chats it covers. It may leave a message unanswered, and it pauses when it cannot handle one or cannot tell whether a reply arrived. To be careful, start with Trial: it writes drafts and sends nothing."],
    ["What does “Free hand” do?", "It is off until you turn it on. With it on, sessions do what can be undone, production included. They note how to undo each step first, and you get a summary at 9:00 and 21:00. Deleting data, spending money or revoking keys waits for you. The session judges what can be undone and Shikigami cannot check that, so leave it off if in doubt."],
    ["Do people know that an AI wrote it?", "That is up to you. By default there is no mark, except while you are on leave, and you can have “[sent by AI]” put in front of every message. When somebody seriously asks whether it is an AI, it does not deny it and leaves the answer to you."],
    ["How does it know my colleagues?", "Once you turn learning on, it reads your chats for who does what and what you call them. Beside Lark it reads only chats you hand over and people you choose. What it learns stays on that Mac. You can correct it or have all of it forgotten."],
    ["Does it note what I agree on in a chat?", "Yes, once you turn on “Find dates in messages”. With Lark, meetings go into a calendar that only you see. They move when the chat moves them, go when they are called off, and you hear about overlaps. Nobody is invited. Without Lark they go into the calendar of your Mac."],
    ["Do many open sessions take a lot of memory?", "You can turn on “Put away sessions that only wait”. A Claude session in Rex that was idle for an hour is closed, and opens again with the same conversation when a message comes. This is new, and nobody has had it on for a whole day yet."],
    ["Where do my messages go?", "Shikigami runs on your computer and has no model of its own. To write a reply or a report, or to learn, it hands the text to the AI tool you installed, which sends it to its model provider."],
    ["What does it cost?", "Shikigami is free and MIT licensed. Claude Code, Codex and other tools it uses need your own account, at their prices."],
    ["Which computer do I need?", "One that stays awake and online. A Mac does the most, and WeChat works only on one with Apple silicon, not on Intel. Linux and Windows are trial versions, run mostly by commands."],
    ["How do I stop or uninstall it?", "To stop for a while, choose Pause everything under the menu bar icon. To uninstall: if you used WeChat, first uninstall wechat-use on the app's Tools page, then move the second WeChat, the one with wechat-use in its name, from the Applications folder in your home folder to the Trash. Your everyday WeChat is not affected. Next run <code>shikigami oncall uninstall</code> in Terminal, which ends the background service. Last, run <code>brew uninstall --cask shikigami-app</code> and <code>brew uninstall --formula shikigami</code>. Without Homebrew, move the app to the Trash and delete <code>~/.local/bin/shikigami</code>. Chats and settings stay in <code>~/.shikigami</code> and <code>~/.ocs/lark</code> until you delete them."],
    ["Do I have to update it?", "No. Shikigami and the Mac app look for a new version about once an hour and install it while nothing is being written or sent. The chats it covers stay the same. You can turn this off."],
    ["Can my account be restricted?", "Yes, it can. According to press reports, WeChat announced on December 3, 2026 that automatic replies, running several WeChats, simulated key presses and automation scripts count as banned tools, and that accounts are penalised by how serious it is. Shikigami's replies and the second WeChat it needs both fall under that, so do not use a WeChat account that matters to you. Having it write drafts only and sending them yourself lowers the risk, but the second WeChat still runs, so some risk stays. WhatsApp and Telegram may restrict accounts too: WhatsApp does not allow unofficial programs, and Telegram's terms limit AI on its data. Start with one chat you can keep an eye on."],
  ],

  foot: [["GitHub", GH], ["On-call guide", doc("oncall.md")], ["Configuration", doc("configuration.md")], ["Releases", `${GH}/releases`], ["Privacy", "https://shikigami.leeguoo.com/en/privacy/"], ["Contributing", `${GH}/blob/main/CONTRIBUTING.md`], ["Sponsor", `${GH}/blob/main/README.md#support`]],
  bye: "Messages go out under your name. Start with one chat.",
};
