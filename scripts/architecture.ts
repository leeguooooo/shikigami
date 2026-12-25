// Generate the two GitHub diagrams from one layout. Run with bun scripts/architecture.ts.
import { writeFileSync } from "node:fs";
import { join } from "node:path";

const shapes = {
  message: "M4 4H28V22H15L8 28V22H4Z M10 11H22 M10 16H18",
  inbox: "M4 15L9 5H23L28 15V26H4Z M4 15H11L13 19H19L21 15H28",
  shield: "M16 3L27 7V14Q27 23 16 29Q5 23 5 14V7Z M10 15L14 19L22 11",
  queue: "M5 7H20 M5 15H16 M5 23H13 M21 15L28 20L21 25Z",
  terminal: "M3 5H29V27H3Z M9 12L14 16L9 20 M17 21H23",
  host: "M11 9L4 16L11 23 M21 9L28 16L21 23 M19 5L13 27",
  lock: "M6 13H26V28H6Z M10 13V9A6 6 0 0 1 22 9V13 M16 19V23",
  verify: "M5 5H27V27H5Z M10 16L14 20L22 12",
  mail: "M3 6H29V26H3Z M3 6L16 17L29 6",
  tree: "M4 4H13V13H4Z M19 19H28V28H19Z M8 13V23H19 M20 5H27V12 M27 5L17 15",
  data: "M5 8C5 1 27 1 27 8C27 15 5 15 5 8ZM5 8V24C5 31 27 31 27 24V8 M5 16C5 23 27 23 27 16",
};
for (const zh of [false, true]) {
  const tr = (en: string, cn: string) => (zh ? cn : en);
  const heading = tr("System architecture", "系统架构");
  const parts = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1160 884" width="1160" height="884" role="img" aria-labelledby="title desc">
<title id="title">Shikigami · ${heading}</title>
<desc id="desc">${tr("The controller polls a task platform (Lark or DingTalk) through its adapter, checks permissions and sends a run to OCS. Rex attaches to the same run. Verified results return through the outbox. A separate poller per chat platform (Lark, DingTalk, WeChat, Slack, Telegram, mail) wakes existing sessions.", "控制器经平台适配层轮询任务平台（飞书或钉钉）、核对权限并交给 OCS 执行，Rex 接入同一轮次。结果核验后经发件箱写回。每个聊天平台（飞书、钉钉、微信、Slack、Telegram、邮件）各有一个回复轮询服务，可唤醒原会话。")}</desc>
<style>
text{font-family:Arial,'PingFang SC','Microsoft YaHei',sans-serif;fill:#14294a}
.h{font-size:24px;font-weight:700}
.body{font-size:18px;fill:#405775}
.key{font-size:16px;font-weight:700;letter-spacing:1.6px;fill:#526989}
.edge{font-size:16px;font-weight:600}
.light{fill:#ffffff}
.muted{fill:#c8d6eb}
</style>
<defs>${["#2559b0", "#0a776e", "#b5422b"].map((c, i) => `<marker id="a${i}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0 1L10 5L0 9Z" fill="${c}"/></marker>`).join("")}</defs>
<rect x="1" y="1" width="1158" height="882" rx="24" fill="#f7f9fc" stroke="#ccd7e6" stroke-width="2"/>
<path d="M40 46L84 29L69 66L59 51Z" fill="#1b376b"/><path d="M59 51L84 29L63 56L53 64Z" fill="#e94c34"/>
<text x="101" y="55" class="h" style="font-size:29px">Shikigami</text>
<text x="290" y="55" class="body" style="font-size:22px">${heading}</text>
<path d="M38 88H1122" stroke="#ced9e8" stroke-width="1.5"/>
<rect x="385" y="109" width="390" height="544" rx="20" fill="#e7effd" stroke="#c3d5f5" stroke-width="1.5"/>`,
  ];
  function text(
    x: number,
    y: number,
    label: string,
    cls = "body",
    anchor = "start",
    color = "",
  ) {
    parts.push(
      `<text x="${x}" y="${y}" class="${cls}" text-anchor="${anchor}"${color ? ' style="fill:' + color + '"' : ""}>${label}</text>`,
    );
  }
  function arrow(d: string, i = 0, both = false) {
    parts.push(
      `<path d="${d}" stroke="${["#2559b0", "#0a776e", "#b5422b"][i]}" fill="none" stroke-width="2.6" stroke-linejoin="round" ${i === 2 ? 'stroke-dasharray="7 5"' : ""} ${both ? 'marker-start="url(#a' + i + ')"' : ""} marker-end="url(#a${i})"/>`,
    );
  }
  function icon(k: keyof typeof shapes, x: number, y: number, color: string) {
    parts.push(
      `<path d="${shapes[k]}" transform="translate(${x} ${y})" fill="none" stroke="${color}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`,
    );
  }
  function box(
    x: number,
    y: number,
    w: number,
    h: number,
    key: keyof typeof shapes,
    title: string,
    body: string,
    accent = "#2559b0",
    fill = "#fff",
  ) {
    parts.push(
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="13" fill="${fill}" stroke="#c1cfe3" stroke-width="1.5"/>`,
    );
    icon(key, x + 16, y + h / 2 - 16, accent);
    text(x + 60, y + h / 2 - 5, title, "h");
    text(x + 60, y + h / 2 + 21, body);
  }
  const blue = "#2559b0",
    green = "#0a776e",
    red = "#b5422b";
  [tr("Dispatch", "派发"), tr("Result", "结果"), tr("Control", "控制")].forEach(
    (label, i) => {
      const x = 661 + i * 158;
      arrow(`M${x} 47h39`, i);
      text(x + 49, 53, label, "body");
    },
  );
  text(180, 139, tr("PLATFORM ADAPTERS", "平台适配"), "key", "middle");
  text(
    580,
    139,
    tr("SHIKIGAMI CONTROLLER", "式神控制器"),
    "key",
    "middle",
    blue,
  );
  text(978, 139, tr("SESSION RUNTIME", "会话执行"), "key", "middle");
  box(
    50,
    164,
    263,
    100,
    "message",
    tr("Task platform", "任务平台"),
    tr("Lark · DingTalk", "飞书 · 钉钉"),
  );
  box(
    406,
    164,
    348,
    100,
    "inbox",
    tr("Task intake", "接收任务"),
    tr("Poll and deduplicate", "轮询与事件去重"),
  );
  box(
    406,
    294,
    348,
    90,
    "shield",
    tr("Authorization", "权限检查"),
    tr("Identity · project · action", "身份 · 项目 · 操作"),
  );
  box(
    406,
    414,
    348,
    90,
    "queue",
    tr("Scheduler", "调度器"),
    tr("Queue · limits · locks", "队列 · 并发限制 · 资源锁"),
  );
  box(
    406,
    534,
    348,
    98,
    "verify",
    tr("Verification", "结果核验"),
    tr("Commit · PR · CI · device", "提交 · PR · CI · 设备"),
    green,
  );
  box(
    50,
    294,
    263,
    90,
    "lock",
    tr("Executor", "受限执行器"),
    tr("Single-use approval", "按操作单次批准"),
    red,
    "#fff3ed",
  );
  box(
    50,
    534,
    263,
    98,
    "mail",
    tr("Outbox", "发件箱"),
    tr("Comments · updates", "评论与状态更新"),
    green,
  );
  box(
    847,
    164,
    263,
    100,
    "terminal",
    tr("Rex console", "Rex 控制台"),
    tr("Attach or detach", "接入与退出值守"),
    red,
    "#fff3ed",
  );
  box(
    847,
    375,
    263,
    129,
    "tree",
    "OCS",
    tr("Run ID · session ID", "运行 ID · 会话 ID"),
  );
  box(
    847,
    534,
    263,
    98,
    "host",
    tr("Agent host", "执行宿主"),
    "Codex · Claude · Pi",
  );
  arrow("M313 212H405");
  text(359, 201, "CLI", "edge", "middle", blue);
  arrow("M580 264V293");
  arrow("M580 384V413");
  arrow("M406 339H314", 2);
  text(359, 326, tr("Approve", "批准"), "edge", "middle", red);
  arrow("M180 384V533", 1);
  text(194, 464, tr("Outcome", "执行结果"), "edge", "start", green);
  arrow("M754 425H846");
  text(800, 413, tr("Run", "启动"), "edge", "middle", blue);
  arrow("M847 476H800V584H755", 1);
  text(800, 608, tr("Result", "结果"), "edge", "middle", green);
  arrow("M406 584H314", 1);
  arrow("M50 584H22V213H49", 1);
  arrow("M979 264V374", 2, true);
  text(996, 325, tr("Same run", "同一轮次"), "edge", "start", red);
  arrow("M952 504V533");
  arrow("M1005 534V505", 1);
  parts.push(
    '<rect x="50" y="670" width="1060" height="71" rx="13" fill="#152e54"/>',
  );
  icon("data", 70, 689, "#f8bc60");
  text(116, 714, "SQLite", "h light");
  text(
    247,
    713,
    tr(
      "Events   /   Tasks   /   Runs   /   Approvals   /   Outbox   /   Audit log",
      "事件　/　任务　/　轮次　/　审批　/　待发消息　/　审计记录",
    ),
    "body muted",
  );
  parts.push(
    '<path d="M580 632V670 M180 632V670" stroke="#637da8" stroke-width="2"/>',
  );
  text(50, 794, tr("REPLY POLLER", "回复轮询"), "key");
  text(253, 794, tr("Chat reply", "聊天回复"), "body");
  arrow("M380 788H445");
  text(476, 794, "shikigami &lt;im&gt;", "h");
  arrow("M673 788H738");
  text(764, 794, "ocs dm", "h");
  arrow("M875 788H934");
  text(948, 794, tr("Original session", "原会话"), "body");
  text(50, 846, tr("PLATFORMS", "已接入平台"), "key");
  text(
    253,
    846,
    tr(
      "&lt;im&gt;:  lark (tasks, groups, wake, party)  /  dingtalk (tasks, wake)  /  wechat · slack · telegram · mail · x (wake)",
      "&lt;im&gt;　lark 飞书：任务·群聊·唤醒·群协作　dingtalk 钉钉：任务·唤醒　微信 · slack · telegram · 邮件 · x：唤醒",
    ),
    "body",
  );
  parts.push("</svg>");
  writeFileSync(
    join(
      import.meta.dir,
      "../docs/assets/architecture" + (zh ? ".zh-CN" : "") + ".svg",
    ),
    parts.join("\n") + "\n",
  );
}
