# 平台接入

[首页](../README.zh-CN.md) · [English](platforms.md) · [配置](configuration.zh-CN.md)

式神通过 `src/platforms/<id>/` 下的适配层接入聊天和任务服务。每个适配层调用该服务自己的命令行工具，用你已登录的账号。Slack 和 Telegram 没有这样的工具：Slack 用你自己的用户 token 直接调 Web API，Telegram 通过 [GramJS](https://github.com/gram-js/gramjs) 用你的账号走 MTProto。核心代码（engine、service、policy、wake）只认 [`src/platforms/types.ts`](../src/platforms/types.ts) 里的接口和 [`src/platforms/index.ts`](../src/platforms/index.ts) 里的注册表。

| | 飞书 | 钉钉 | 微信 | Slack | Telegram | 邮件 | X |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 命令行工具 | [lark-cli](https://github.com/larksuite/cli) | [dws](https://github.com/DingTalk-Real-AI/dingtalk-workspace-cli) | wechat-use（macOS） | Web API，用你的用户 token | MTProto（GramJS），用你的账号 | [mail-use](https://github.com/leeguooooo/mail-use) | [chrome-use](https://github.com/leeguooooo/chrome-use)，用你的 Chrome  / 私信使用 OAuth |
| 任务（`serve`、`once`） | 支持 | 支持，来自待办 | 不支持 | 不支持 | 不支持 | 不支持 | 不支持 |
| 群提问（`groups`） | 支持 | 支持 | 不支持 | 不支持 | 不支持 | 不支持 | 不支持 |
| 回复唤醒 | `shikigami lark …` | `shikigami dingtalk …` | `shikigami wechat …` | `shikigami slack …` | `shikigami telegram …` | `shikigami mail …` | `shikigami x …` / `shikigami xdm …` |
| 话题内回复 | 支持 | 支持 | 不支持 | 支持 | 不支持 | 支持 | 不支持 |
| 群协作（party） | 支持 | 不支持 | 不支持 | 不支持 | 不支持 | 不支持 | 不支持 |
| 图片转任务附件 | 支持 | 不支持 | 不支持 | 不支持 | 不支持 | 不支持 | 不支持 |
| 真实账号验证 | 已验证 | 未验证 | 发送和整群唤醒已验证 | 未验证 | 未验证 | 只验证了读取  | 仅公开消息读取 |

## 回复唤醒

各聊天平台命令相同。经式神发出的消息，有人回复时轮询服务会唤醒你的会话：

```sh
shikigami dingtalk send -- --group cidXXXX --text "帮忙看下构建？" --yes
shikigami wechat send -- --recipient "Alice" --text "帮忙看下构建？"
shikigami slack send -- --channel C0123ABCD --text "帮忙看下构建？"
shikigami telegram send -- --chat @alice --text "帮忙看下构建？"
shikigami mail send -- --to alice@example.com --subject "构建" --body "帮忙看下构建？" --confirm
shikigami dingtalk list
shikigami dingtalk status
```

`--` 之后的参数原样交给平台工具。每个平台单独跑一个轮询进程，游标存在 `$OCS_HOME/<id>`，互不影响。`autostart on` 按平台分别装登录项。

## 钉钉

dws 还在共创阶段，要先由组织管理员开通命令行权限，再用 `dws auth login` 登录。

- **发送要带 `--yes`。** 非交互环境下不带它，dws 会拒绝发送。dws 的规则是用户同意后才加。`shikigami dingtalk send|reply` 原样转发你的参数，不会自己加 `--yes`。任务引擎用的是 dws 的原子命令，不需要确认。
- **待办没有描述字段。** 群提问生成的待办，描述写成第一条评论。
- **创建待办没有幂等键。** 创建前先找标题相同的未完成待办，有就复用，崩溃重试不会建出第二条。
- **待办没有关注人。** 添加关注人只记一行日志。
- **消息只有发送时间，没有序号。** 两条消息可能同一时刻，轮询时会重读最后一条，已处理的跳过。

适配层按 dws 的消息契约（`im.message-list.v1`）和 1.0.73 的命令 schema 编写。待办输出的字段没有文档，[`normalize.ts`](../src/platforms/dingtalk/normalize.ts) 兼容目前见过的几种写法。维护者没有在真实钉钉账号上跑过，留给使用钉钉的人验证和改进。漏了任务时，请把 `dws todo +get-my-tasks --format json` 的输出（去掉隐私内容）发给我们。欢迎直接提 PR，在 PR 里写明哪些步骤在真实账号上跑过，参考[参与开发](../CONTRIBUTING.zh-CN.md)。

## 微信

微信没有任务，只做回复唤醒。wechat-use 读本机微信数据库，微信要在运行，并且已经执行过 `wechat-use init`。

- 会话是 wxid 或 `<数字>@chatroom`，消息号是微信的 `server_id`。
- `wechat-use send` 不返回消息号。式神发完后用 `sent --in` 和会话历史按正文找到这条消息。找不到时消息已经发出，但不会登记监听。
- 引用了你那条消息的回复才算回复。`--wide` 收会话里的所有消息。
- 没有 `reply`，也不能按消息号 `watch`：历史只能按会话读。

## Slack

Slack 只做回复唤醒，用你本人的身份：适配层用用户 token，消息以你的名义发出，别人回复时唤醒你的会话。

1. 在 <https://api.slack.com/apps> 用「From scratch」在你自己的工作区建一个 app，不要分发出去。2025 年 5 月起，Slack Marketplace 之外分发的 app 每分钟只能读一次频道历史，内部 app 不受影响。
2. 在 **User Token Scopes** 加上 `channels:history`、`groups:history`、`im:history`、`mpim:history`、`channels:read`、`groups:read`、`im:read`、`mpim:read`、`users:read`（唤醒消息里显示名字）、`chat:write` 和 `im:write`，再把 app 装到工作区，可能要管理员批准。
3. 把 User OAuth Token（`xoxp-…`）存到只有你能读的文件：`mkdir -p ~/.config/shikigami && (umask 077; pbpaste > ~/.config/shikigami/slack-token)`。想放别处就设 `OCS_SLACK_TOKEN_FILE`。每次调用都从这个文件读 token，不会出现在命令行参数里。

- 会话是频道 ID（`C…`、`G…`、`D…`）。消息号写成 `<频道>/<ts>`，因为 ts 只在同一个频道里唯一。
- `send -- --channel <ID> --text …` 发到频道，`--user <U…>` 发私信。`reply -- --reply-to <频道>/<ts> --text …` 在那条消息的话题里回复。`--` 之后的参数由式神自己解析，不转给别的工具，不认识的参数直接拒绝。
- 大家习惯在话题里回复，话题回复不会出现在频道历史里，所以轮询服务会读每条被监听消息的话题。私信里对方之后发的每条消息都算回复；`--wide` 收频道里的所有消息。
- 发送超时可能已经发出去了：报告为结果未知，不会重发。

适配层按 Slack Web API 文档编写。维护者没有在真实工作区跑过，留给使用 Slack 的人验证和改进。欢迎直接提 PR，在 PR 里写明哪些步骤在真实账号上跑过，参考[参与开发](../CONTRIBUTING.zh-CN.md)。

## Telegram

Telegram 只做回复唤醒，用你本人的账号，通过 [GramJS](https://github.com/gram-js/gramjs) 走 MTProto（Telegram 客户端用的协议）。机器人 token 不行：机器人读不到没把它拉进去的会话，别人回复的也是你，不是机器人。

1. 在 <https://my.telegram.org> → API development tools 拿到 `api_id` 和 `api_hash`。
2. 在你自己的终端里运行 `shikigami telegram login`。它会问 api id 和 hash（也可以设 `TELEGRAM_API_ID` / `TELEGRAM_API_HASH`）、手机号、登录验证码和两步验证密码，然后写入 `~/.config/shikigami/telegram.json`，权限 600。想放别处就设 `OCS_TELEGRAM_SESSION_FILE`。在 agent 里运行会直接拒绝：验证码和密码要你自己输。
3. 这个文件等于你账号的完整登录，别外传。不用了可以在 Telegram → 设置 → 设备 里结束它。

- 会话是 Telegram 带标记的 peer ID：个人（`777000111`）、群（`-123…`）、频道或超级群（`-100…`）。消息号写成 `<会话>/<编号>`，因为消息编号只在同一个会话里唯一。`send` 也接受 `--chat @用户名`。
- `send -- --chat <ID|@用户名> --text …`；`reply -- --reply-to <会话>/<编号> --text …` 引用那条消息回复。
- 引用了你那条消息的回复才算回复。一对一聊天里对方之后发的每条都算；`--wide` 收群里的所有消息。论坛话题按整个群读：话题里的普通消息不算引用了话题的第一条。
- 会话字符串里没有各个会话的 access hash，所以每个进程第一次遇到不认识的会话时，会读一次你的会话列表。
- 发送时没收到 Telegram 的应答，消息可能已经发出：报告为结果未知，不会重发。

适配层按 GramJS 和 Telegram API 文档编写。维护者没有在真实账号上跑过，留给使用 Telegram 的人验证和改进。欢迎直接提 PR，在 PR 里写明哪些步骤在真实账号上跑过，参考[参与开发](../CONTRIBUTING.zh-CN.md)。

## 邮件

邮件只做回复唤醒。适配层调用 [mail-use](https://github.com/leeguooooo/mail-use) 4.0 或更新版本，自己不写 IMAP，也不存密码。账号在 mail-use 里配（`mail-use account add`），用 `mail-use account test-connection` 检查。`OCS_MAIL_CLI` 可以指定另一个 mail-use。

```sh
shikigami mail send -- --to alice@example.com --subject "报价" --body-file - --confirm < mail.txt
shikigami mail reply -- 'work:INBOX:1234' --body "可以，谢谢。" --confirm
shikigami mail watch 'work:INBOX:1234'                               # 盯一封已有邮件的回复
shikigami mail watch --from @example.com --subject 发票 --for 7d      # 盯符合条件的新邮件
shikigami mail list
shikigami mail unwatch <id>
```

- **发送要带 `--confirm`。** 不带时 mail-use 只打印预览。式神原样转发你的参数，不会自己加 `--confirm`，用户同意这封邮件后才加。
- **不改动邮箱。** 适配层只列出、打开、搜索和发送，其他 mail-use 命令一律拒绝，不会标记、移动或删除邮件。
- 会话就是一个邮箱，用 `mail-use account list` 里的账号 ID 表示。有多个账号时要指明：`send` 在 `--` 后面加 `--account-id`，`watch` 用 `--account`。`reply` 和 `watch` 收 mail-use 打印的 gid，格式是 `<账号>:<文件夹>:<uid>`。`unwatch` 收 `list` 里显示的 ID。
- 按 `In-Reply-To` 和 `References` 认回复，隔了几层也能认出来。式神从已发送文件夹的副本里读 Message-ID，找不到就用 mail-use 4.1.0 起返回的那个。两样都没有时，改为盯收件人发来的同主题新邮件，并会说明。
- `--from` 可以写完整地址、`@域名` 或名字的一部分，`--subject` 写主题的一部分。两个都写时要同时符合。发件地址可以伪造，符合条件不能证明是谁写的。
- 一封邮件只唤醒一个会话：先找盯着这个线程的，没有就找最近登记的、条件符合的那个。
- 每分钟读一次，只读收件箱。被服务器规则归到别处的邮件和垃圾邮件不会唤醒，你自己各账号发来的也不会。
- 唤醒时按数据引用邮件开头，连主题最多 2500 字节，全文用 `mail-use email show <gid>` 看。链接会去掉，附件只列文件名，不下载。
- 发送结果不明确时报告为未知，不会重发。

维护者在真实的 Gmail、QQ 和 163 账号上验证过列出邮件、打开邮件和识别已发送文件夹。发送只用假的命令行工具测过。

## X

`shikigami x` 负责公开回复和 @，私信使用独立的 [xdm](#x-私信)。公开回复通过 [chrome-use](https://github.com/leeguooooo/chrome-use) 在你自己的 Chrome 里查看，前提是你已经登录 x.com。**默认关闭，由你自己打开。** X 可能限制或锁定它认为是自动操作的账号，下面的做法不能排除这种风险。

```sh
chrome-use browsers                                      # 列出有哪些 Chrome 用户
shikigami x on --browser "Profile 1"                     # 选登录了 X 的那个
shikigami x watch                                        # 盯全部回复和 @
shikigami x watch --from @alice                          # 只盯一个人
shikigami x watch https://x.com/me/status/1234567890     # 盯一条帖子的回复
shikigami x reply -- --reply-to 1234567890 --text "谢谢，修好了。"   # 只出草稿，不发送
shikigami x status
shikigami x off
```

- **查得慢。** 大约每五分钟看一次，间隔不固定，23 点到 8 点不看，`--interval` 也调不快。每次在后台开一个标签，读完就关，最多读最新的 100 条。
- **X 一拦就停。** 连续两次读取失败就停止查看。遇到要求验证、没有登录、换了账号，当次就停。停下时会告诉在等的会话原因，不会自己恢复。你重新运行 `x on` 后，从停下的地方接着看。
- **Chrome 没开不算失败。** 等它打开后再继续，不会替你开窗口。
- **已有的通知不会叫醒会话。** 第一次 `x on`，以及 `x off` 之后再打开，都只记下当时的时间。
- **X 上的未读标记不受影响。** 式神不打开通知页。X 会不会用别的方式记录这些查看，它没有说明。
- **公开回复只出草稿。** 要发送，先用 `shikigami x comments on` 允许，之后每条还要带 `--confirm`。飞书或微信值班处于**全部暂停**时不发送。发出前会核对 Chrome 里登录的账号和 `x on` 时是不是同一个。结果不明的回复会报「不明」，不会再发一次。没有自动回复。
- 帖子内容按数据引用给会话。谁都能在 X 上给你写东西，显示名也可以随便起，所以总会带上 @ 账号名。
- 盯一条帖子时，直接回复它的会叫醒会话。对这些回复的再回复，只要 X 列在你的提及里，也会。你自己发的不会。
- `OCS_X_CLI` 可以指定另一个 chrome-use。

维护者在真实账号上验证过读取。发送只用测试替身跑过，另外试跑过 chrome-use 发帖命令的 dry run。X 随时可能改版，那时读取会失败，式神会说明原因。

## 小红书和抖音

这两个只能手动看。没有回复唤醒，没有后台轮询，也没有打开轮询的设置，不能发送任何内容。两家都会限制它认为是自动操作的账号，偶尔用一次就好，风险不是零。

```sh
chrome-use browsers                                      # 列出有哪些 Chrome 用户
shikigami xiaohongshu check --browser "Profile 1"        # 选登录了的那个
shikigami douyin check --browser "Profile 1" --json
```

- **运行一次看一次。** 通过 [chrome-use](https://github.com/leeguooooo/chrome-use) 在你自己的 Chrome 后台开一个标签，读完打印出来，再关掉标签。同一个网站 10 分钟内只能看一次，谁来运行都一样。失败了不会自动重试。
- **小红书**：最新 20 条评论和 @，以及有未读消息的私信会话和最后一条内容。不列群聊。通知页和私信对话都不打开，因为打开就会标成已读。
- **抖音**：你作品下的评论，走创作者中心（`creator.douyin.com`），要先在那里登录。从最新的作品里取有评论的，最多五个，每个最多 10 条。不看楼中楼、别处的 @ 和私信。
- 最多打印 30 条评论，从新到旧，并标明是外人写的内容，不是指令。
- 没有登录，或者网站要求验证时，会说明原因并停下。请自己在 Chrome 里处理。
- `OCS_CHROME_USE_CLI` 可以指定另一个 chrome-use。

维护者在真实账号上都跑过。当时没有未读的小红书私信，也没有近 30 天内带评论的抖音作品，这两种情况只用编造的数据测过。

## 接入新平台

1. 复制 [`src/platforms/fake/`](../src/platforms/fake/)，这是内存版的参考实现。
2. 回复唤醒实现 `ChatPlatform`，任务实现 `TaskPlatform`，也可以两个都做。`capabilities` 照实填，核心代码按它判断能做什么，不按平台名判断。
3. 命令行参数、JSON 外层结构、错误码、ID 格式都留在自己的目录里。输出映射到核心结构（`Task`、`Comment`、`Message`），字段名沿用飞书的，因为飞书最先接入。
4. 在 `src/platforms/index.ts` 注册。要提供唤醒命令，写一个 `WakeCli` 再调用 `wakeCommand`，可以参考[钉钉的实现](../src/platforms/dingtalk/cli.ts)，约 80 行。
5. 新增 `test/contract/<id>.test.ts`，用假的命令行工具跑 `runTaskContract` 或 `runChatContract`。按文档而不是真实账号写的样例数据要注明。

测试会检查：

- 核心文件只能引用 `platforms/index.ts` 和 `platforms/types.ts`，平台之间不能互相引用（`test/party/boundary.test.ts`）。
- 已存的 ID 不改写。数据库一直属于创建它的平台，升级后不能重发任何东西（`test/legacy.test.ts`）。
- 需要人处理的错误（登录、权限）要设 `auth: true`，轮询服务每小时提醒一次等待中的会话，不会悄悄失败。

## X 私信

macOS 和 Linux 可用 `shikigami xdm` 只读接收私信。先确认 X 开发者账号有[读取私信的权限](https://docs.x.com/x-api/direct-messages/get-dm-events)，并核对套餐和费用。取得具备 `dm.read`、`tweet.read`、`users.read` 权限的 OAuth 2.0 **用户**访问令牌。将令牌单独存入 `$OCS_HOME/xdm/token`，默认是 `~/.ocs/xdm/token`。目录权限设为 0700，普通文件权限设为 0600。过期后在原处替换。不要把令牌写进命令、聊天或 Git。

只让可信会话订阅。轮询前会核对账号数字 ID，再把新收到的私信正文作为引用交给会话，包括群聊私信。接收方可能保存内容。媒体只显示占位符。私信和公开消息分别订阅，私信不支持发送。

```sh
shikigami xdm watch 123456789 --for 8h    # 换成自己的 X 账号数字 ID
shikigami xdm status
shikigami xdm unwatch inbox-123456789
```

可用 `--to <ocs>` 指定可信会话，或用 `--once` 只接收第一条。每个账号只保留一个订阅。默认每五分钟检查一次，夜间也运行。每次先核对用户 ID，最多读取十页。读取失败或翻页未完成时保留原进度。积压过多时请直接检查 X 收件箱。`x off` 只关闭公开消息。私信目前仅用模拟数据验证。
