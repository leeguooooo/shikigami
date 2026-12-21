# 平台接入

[首页](../README.zh-CN.md) · [English](platforms.md) · [配置](configuration.zh-CN.md)

式神通过 `src/platforms/<id>/` 下的适配层接入聊天和任务服务。每个适配层调用该服务自己的命令行工具，用你已登录的账号。核心代码（engine、service、policy、wake）只认 [`src/platforms/types.ts`](../src/platforms/types.ts) 里的接口和 [`src/platforms/index.ts`](../src/platforms/index.ts) 里的注册表。

| | 飞书 | 钉钉 | 微信 |
| --- | --- | --- | --- |
| 命令行工具 | [lark-cli](https://github.com/larksuite/cli) | [dws](https://github.com/DingTalk-Real-AI/dingtalk-workspace-cli) | wechat-use（macOS） |
| 任务（`serve`、`once`） | 支持 | 支持，来自待办 | 不支持 |
| 群提问（`groups`） | 支持 | 支持 | 不支持 |
| 回复唤醒 | `shikigami lark …` | `shikigami dingtalk …` | `shikigami wechat …` |
| 话题内回复 | 支持 | 支持 | 不支持 |
| 交接表情 | 支持 | 不支持 | 不支持 |
| 群协作（party） | 支持 | 不支持 | 不支持 |
| 图片转任务附件 | 支持 | 不支持 | 不支持 |
| 真实账号验证 | 已验证 | 未验证 | 只核对了输出格式 |

## 回复唤醒

各聊天平台命令相同。经式神发出的消息，有人回复时轮询服务会唤醒你的会话：

```sh
shikigami dingtalk send -- --group cidXXXX --text "帮忙看下构建？" --yes
shikigami wechat send -- --recipient "Alice" --text "帮忙看下构建？"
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
