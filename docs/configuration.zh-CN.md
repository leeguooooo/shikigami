# 配置与权限

[English](configuration.md) · 简体中文

## 先验证读取

用 [Bun](https://bun.sh/) 运行源码。下文的 `shikigami` 可以替换为 `bun src/cli.ts`。先安装 [lark-cli](https://github.com/larksuite/cli)，登录自己的账号。无需注册新的飞书应用。

```sh
lark-cli auth status --json
command -v lark-cli
```

将配置写入权限为 `0700` 的 `~/.shikigami` 目录下的 `config.json`，文件权限设为 `0600`。

`owner` 取自 `lark-cli auth status --json` 的 identities.user.openId。
`lark` 指向官方 CLI，避免自动外发的包装器。

```json
{
  "owner": "ou_replace",
  "lark": "/opt/homebrew/bin/lark-cli",
  "rules": [
    {
      "match": "验收",
      "project": "/absolute/test-project"
    }
  ],
  "limit": 3,
  "shadow": true,
  "testTasks": [],
  "groups": []
}
```

把 `owner`、`lark` 和 `project` 换成自己的值。在飞书中建立由自己负责、标题为 `[式神] 验收` 的测试任务，将它的 GUID 写入 `testTasks`。保留 `shadow: true`，不配置 `worker` 和 `executor`。

```sh
shikigami once
shikigami status
shikigami runs
```

确认任务出现在 `tasks` 中，状态为 `pending_auth`，`runs` 返回空数组。此时不会写评论或调用模型。若 `testTasks` 为空，轮询会跳过所有任务。测试完毕后可在飞书里手动完成这条测试任务。

## 选择平台

默认是飞书。改用钉钉待办时设置 `platform`；`dws` 不在 `PATH` 里时再写上它的绝对路径。这时 `owner` 填你的钉钉 `userId`（`dws contact user get-self` 可以查）。

| 配置项 | 作用 |
| --- | --- |
| `platform` | `lark`（默认）或 `dingtalk`。微信、Slack、Telegram、邮件和 X 没有任务，只能做回复唤醒，不能填在这里。 |
| `dws` | 钉钉命令行工具的绝对路径，环境变量 `OCS_DWS_CLI` 优先。 |

数据库会记住自己属于哪个平台。同一个 `SHIKIGAMI_HOME` 换了 `platform` 再启动会直接报错，因为一个平台的任务 ID 在另一个平台上没有意义。每个平台用一个单独的 `SHIKIGAMI_HOME`，和每个账号、每种模式分开放的做法一样。钉钉上的差异见[平台接入](platforms.zh-CN.md#钉钉)。

## 语言

命令行输出、安装提示、提醒和值班标签有中文、英文、日文、西班牙文。按下面的顺序，取第一个设了的：

1. `SHIKIGAMI_LANG`，例如 `SHIKIGAMI_LANG=ja`。原来的 `OCS_LANG` 照样能用。
2. `LC_ALL`、`LC_MESSAGES`、`LANG`。只有 `LANG` 是英文时不算数，macOS 的终端不管系统是什么语言，常常都设成英文。
3. macOS 的系统语言。

其他语言一律显示英文。在值班标签里选过的语言只管值班，不受这里影响。Windows 的安装脚本只有英文。

## 任务和群消息

正式模式默认匹配自己负责、标题以 `[式神]` 开头的待办。子任务、重复任务、设置了提醒的任务和已完成任务不会启动。式神按照任务标题和描述匹配项目，正文变化会使此前的授权失效。

可选的 `agentId` 用于兼容已有的应用指派流程。配置后，正式运行时只接收该应用担任负责人的任务，群内新建的任务也会指派给它，你本人作为关注人。这个字段不决定由哪个模型执行任务。

也可用 projectRules 指向现有 project-rules.json。规则按顺序匹配。groups 逐条配置 id、external 和 since（ISO 时间）。只接收以 [式神] 开头的需求。直接授权须在 grants 中按发送人 open_id、项目绝对路径和操作数组登记。默认仅本人。外部群需求不自动加入外部联系人，外发必须审批。

内部群可另设 answerProjects，值为允许在该群回答的项目绝对路径数组。只有发送人具备 query 权限，且问题只匹配一个允许公开给该群的项目时，才在只读克隆中查询。用 [式神] query 提问或在句尾加问号。含改动意图、匹配不明确或权限不足的消息走任务确认。发送前重新检查权限。

## 任务评论

默认指令和回复使用英文，任务前缀为 `[Shikigami]`，兼容 `[式神]`。下表中的中文别名和[英文指令](configuration.md#task-comments)均可用。以下指令只接受本人账号的评论。正式模式下，式神在评论里给出与当前任务内容绑定的摘要。

| 评论 | 行为 |
| --- | --- |
| `/启动 <摘要> query` | 发起只读查询。其他类型有 `code`、`pr`、`deploy-test` 和 `device` |
| `/继续 <摘要> query 补充问题` | 在当前轮结束后处理，优先复用可核实的同类会话 |
| `/值守`、`/后台` | 接入 Rex 控制台或退到后台 |
| `/停止` | 撤销排队和未使用审批，取消当前轮次并核对结果 |
| `/批准 <申请号>` | 只批准一份具体申请，十分钟内有效一次 |

## 从观察到执行

用 `shikigami doctor` 检查用户身份、任务读取和执行环境。未配置执行器时，`doctor` 会以状态码 2 提醒隔离检查尚未通过。持续轮询用 `shikigami serve`。

影子模式屏蔽任务服务写回，配置 worker 后只允许指定测试任务的查询。正式模式需显式设置 `shadow: false`。分别设置 `SHIKIGAMI_HOME`，不要让两个模式共用数据库。手动调用 `shikigami lark send` 等命令仍会以本人身份发送。

## 执行边界

- macOS 使用同一登录账号。`scripts/worker.ts` 用独立本地克隆，移除 origin，OCS 调用 `scripts/isolated.ts`，通过 sandbox-exec 对模型进程及子进程限制文件读写、网络和环境。宿主二进制须用绝对路径。不要在仓库中提交密钥。开发会话不能读取控制器数据库或继承个人登录配置。
- ~/.shikigami-worker.json 只允许本人读写。配置 ocs、git、path、hosts（宿主名到二进制路径）、projects（允许克隆的绝对路径）和 via（auto、rex、headless）。仅探测时设置控制器 probeWorker。执行时才设置 worker。默认不允许网络。proxyPort 只允许连接指定本机代理。代理应只允许模型服务，配置隔离模型通道后运行 `shikigami check-model`，它在空仓库发出一次随机回执请求。若显示 pending，再次运行只查原轮次。收到完全匹配的结果、正常退出且进程组清空后，检查在相同配置和二进制下有效 24 小时。失效时继续收任务、处理停止和核对在途轮次，新任务保持排队。doctor 分别展示文件隔离、模型实测时间和派发开关。
- evidence 指向 scripts/evidence.ts，按 ~/.shikigami-evidence.json 的项目配置核对 git、GitHub checks、PR、测试部署或设备证据。Jenkins 适配器要返回 result、environment、revision、deployed 和 verified。检查不到即待确认。
- executor 默认空。scripts/executor.ts 只接受 ~/.shikigami-executor.json 中登记的精确申请 SHA-256、项目、操作、绝对路径和固定 argv。目录项字段为 digest、project、action、bin、args。支持 deploy、agent-config、bingo、game-center 和 external。执行前再次核对 SQLite 并原子认领。外发只能针对审批中的 chat 和 text。没有配置的操作交由本人处理。
- 当前实现不使用应用内加急。提醒和日本时间 18 点的变更汇总走普通消息。可选 browser 配置包含 bin（chrome-use 绝对路径）、profile 和 origin（Lark 租户 HTTPS 来源）。本人评论含图片占位符时按任务和评论 ID 匹配浏览器中的图片，转为 PNG 并以本人身份附在同一任务。无法匹配或上传结果不明时提醒本人核对。真实模型、生产执行器和共享资源在上线前分别验收。

[返回首页](../README.zh-CN.md) · [验收与运维](operations.zh-CN.md)

## Rex 标签上的状态

跟进群的会话，标签名前会带状态，每分钟更新一次：🟢 正在接管，🟡 已暂停，🔴 断开了（约三分钟查不到会话，或飞书不让读这个群），⚪ 已经不接管。你自己起的标签名会保留。值班的标签会显示运行状态、接管了哪些群和最近的回复，可以直接在上面开关、暂停和恢复接管，或跳到 AI 会话和飞书聊天。

## 群代理的会话关闭后

装了值班服务的话，跟进某个群的会话关闭约半小时后，式神会在你发给自己的聊天里问你怎么办。点表情就行：👋 不跟了（你仍留在群里），🎉 换个会话接着跟，☕ 先不管、别再提醒。你点之前什么都不会变。没有处理的提醒一天后再问一次。说明见[值班服务](oncall.zh-CN.md#跟进群的会话关闭后)。

## 聊天风格

普通会话收到提醒后，式神会提示它在起草和发送前看最近的对话。中文用 stop-slop-zh。如果你在 `~/.config/stop-slop-zh/chat-style.md` 写了自己的习惯，会话能读到这个文件时才用得上。只写你愿意让模型看到的偏好。提醒里不带文件内容，隔离的执行进程默认也读不到你个人目录里的文件。

想让回复更像你，可以让会话学你亲手打的消息。`shikigami lark style samples <群ID> --direct --days 30` 只读你点名的群和最近的私聊，把对方的话和你的回复配成对，剔除 AI 代发和明显像 AI 写的内容。交给 stop-slop-zh 学习后，你确认过的习惯才会写进 `chat-style.md`。`style stats` 只给数字，可以看你给 AI 补话的比例有没有下降。说明见[飞书消息跟进](lark.md#learning-how-you-write)。

自动答疑时，执行进程用 `summary` 记录内部结论，用 `reply` 写给群里的话。无需回复时填 `null`。发送前会复查最近 30 分钟内、群配置生效后的消息。原问题必须仍是最后一条，内容和发送人都没变。即使新消息与问题无关，也会先留给你看。

中文自动答疑和[联调群发言](party.md)需要 stop-slop 1.12.0 或更新版本。检查器最多参考同一个群里你最近的十条文字消息。检查失败或命中 A、B 级规则时不会自动发出。普通会话的提醒只指导起草，不拦截你手动发的消息。
