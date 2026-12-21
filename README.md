# 式神 Shikigami

式神用你当前登录的 Lark 账号收任务、写评论和跟进群消息，通过 OCS 调用你配置的开发工具。默认无需创建应用或提供机器人密钥。

## 安装

发布后可通过 GitHub Release 安装。私有仓库需要已登录的 gh。

```sh
gh repo clone leeguooooo/shikigami
cd shikigami
sh install.sh
```

安装器核对 SHA-256，保留 PATH 上已有的 shiki。开发时运行 `bun src/cli.ts help`。
派发需要带托管轮次功能的 OCS。先核对 `ocs capabilities`。原有 OCS 0.9.42 不包括这项能力。

## 使用

默认情况下，在飞书里创建一个由你本人负责的任务，标题以 `[式神]` 开头，例如 `[式神] 排查登录失败`。式神只轮询当前账号可见的任务。影子模式还需将任务 GUID 加入 `testTasks`，且不会发送评论。
正式运行时，核对任务后按评论提示回复 `/启动 <摘要> query`。支持 query、code、pr、deploy-test、device。
修改正文会撤销原确认。其他人的指令只记入事件并提醒本人。

- `/继续 <摘要> query 补充问题` 在当前轮结束后处理。能核实上一轮的会话就续跑，否则将历史作为数据交给新一轮。
- `/值守` 打开 Rex 控制台，`/后台` 让同一进程继续。也可用 `shikigami attend <run-id>` 和 `shikigami background <run-id>`。控制台显示进度，支持暂停、恢复和取消。原生交互式开发可直接使用 `ocs spawn <目录> --via rex -- <任务>`。
- `/停止` 撤销排队和未使用审批，发出取消并核对进程组。
- `/批准 <申请号>` 只授权一份具体操作，10 分钟内有效一次。未确认结果禁止自动重放。
- `shikigami status`、`runs`、`pause`、`resume`、`cancel <run-id>` 和 `stop-all` 都在控制器运行。stop-all 返回未核实的轮次，非空时退出 2。

[消息跟进](docs/lark.md) 和 [群协作](docs/party.md) 沿用原来的 OCS_HOME/lark 状态。迁移自 open-cross-session，保留 MIT 许可证。兼容命令仍是手动工具，自动派发单独通过审批表和发件箱。

## 配置

将配置写入权限为 0700 的 ~/.shikigami 目录下的 config.json，文件权限设为 0600。
owner 取自 `lark-cli auth status --json` 的 identities.user.openId。
lark 指向官方 CLI，避免自动外发的包装器。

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

可选的 `agentId` 用于兼容已有的应用指派流程。配置后，正式运行时只接收该应用担任负责人的任务，群内新建的任务也会指派给它，你本人作为关注人。这个字段不决定由哪个模型执行任务。

也可用 projectRules 指向现有 project-rules.json。规则按顺序匹配。groups 逐条配置 id、external 和 since（ISO 时间）。只接收以 [式神] 开头的需求。直接授权须在 grants 中按发送人 open_id、项目绝对路径和操作数组登记。默认仅本人。外部群需求不自动加入外部联系人，外发必须审批。

内部群可另设 answerProjects，值为允许在该群回答的项目绝对路径数组。只有发送人具备 query 权限，且问题只匹配一个允许公开给该群的项目时，才在只读克隆中查询。用 [式神] query 提问或在句尾加问号。含改动意图、匹配不明确或权限不足的消息走任务确认。发送前重新检查权限。

先运行 `shikigami doctor` 再用 `shikigami once`。持续轮询用 `shikigami serve`。默认影子模式只处理 testTasks 中的任务，屏蔽发送，执行限查询。省略 worker 即完全不派发。影子数据库和正式数据库分别使用不同的 SHIKIGAMI_HOME。

## 执行边界

- macOS 使用同一登录账号。`scripts/worker.ts` 用独立本地克隆，移除 origin，OCS 调用 `scripts/isolated.ts`，通过 sandbox-exec 对模型进程及子进程限制文件读写、网络和环境。宿主二进制须用绝对路径。不要在仓库中提交密钥。开发会话不能读取控制器数据库或继承个人登录配置。
- ~/.shikigami-worker.json 只允许本人读写。配置 ocs、git、path、hosts（宿主名到二进制路径）、projects（允许克隆的绝对路径）和 via（auto、rex、headless）。仅探测时设置控制器 probeWorker。执行时才设置 worker。默认不允许网络。proxyPort 只允许连接指定本机代理。代理应只允许模型服务，配置隔离模型通道后运行 `shikigami check-model`，它在空仓库发出一次随机回执请求。若显示 pending，再次运行只查原轮次。收到完全匹配的结果、正常退出且进程组清空后，检查在相同配置和二进制下有效 24 小时。失效时继续收任务、处理停止和核对在途轮次，新任务保持排队。doctor 分别展示文件隔离、模型实测时间和派发开关。
- evidence 指向 scripts/evidence.ts，按 ~/.shikigami-evidence.json 的项目配置核对 git、GitHub checks、PR、测试部署或设备证据。Jenkins 适配器要返回 result、environment、revision、deployed 和 verified。检查不到即待确认。
- executor 默认空。scripts/executor.ts 只接受 ~/.shikigami-executor.json 中登记的精确申请 SHA-256、项目、操作、绝对路径和固定 argv。目录项字段为 digest、project、action、bin、args。支持 deploy、agent-config、bingo、game-center 和 external。执行前再次核对 SQLite 并原子认领。外发只能针对审批中的 chat 和 text。没有配置的操作交由本人处理。
- 当前登录用户没有应用内加急权限。提醒和日本时间 18 点的变更汇总走普通消息。可选 browser 配置包含 bin（chrome-use 绝对路径）、profile 和 origin（Lark 租户 HTTPS 来源）。本人评论含图片占位符时按任务和评论 ID 匹配浏览器中的图片，转为 PNG 并以本人身份附在同一任务。无法匹配或上传结果不明时提醒本人核对。真实模型、生产执行器和共享资源在上线前分别验收。

## 验收和回滚

`bun test` 覆盖任务、调度、审批、服务、跟进和 party。用 `sh test/integration.sh /绝对路径/ocs /绝对路径/shikigami` 验证编译产物转发和去重。脚本使用临时模拟宿主。
scripts/shadow-window.sh 每五分钟检查一次，72 小时后结束，连续三次异常提前停止。scripts/shadow-install.sh 只登记本次登录会话，不设 KeepAlive。

1. 切换任务处理前检查 aamp 在跑任务、导出待确认记录和工作树，确认旧消费者停止后再启用式神。回滚先 stop-all，核对残留并停止轮询，再将待办交回原服务。
2. 单独切换消息跟进。先停止旧登录项，保留 OCS_HOME/lark，再启用 shikigami lark autostart。回滚先停止新登录项，恢复旧版 OCS。两个登录项不得同时消费。
3. 多日影子和人工验收完成前，不开放生产目录，不删除旧服务或状态。

### 迁移清点

在旧服务所在的机器执行 `bun scripts/inventory.ts`。程序只读 aamp 的任务状态、执行步骤、派发和结果记录，通过当前登录用户复核任务。它按 task GUID 汇总历次执行，检查清点前后任务锁和源文件摘要。对于已配置的项目，另存当前工作树、分支和 HEAD 快照。记录中提及的版本号只作检索线索，工作树归属和未完成操作须结合执行记录复核。

结果仅保存在本机 SHIKIGAMI_HOME/migration 下的私有 JSON 文件中。文件可能包含任务正文和内部资料，请勿提交或上传。锁非空、清点时状态发生变化、任务不可核实或工作树不可读取时退出 2。飞书返回 1470404 时记录为不可见，保留原执行记录，不推断为已完成。此命令不会停止旧服务、重跑任务或改变飞书状态。切换前必须重新清点。

### 服务崩溃与急停

`serve` 和 `once` 独占独立的 SQLite 写锁。进程退出后系统释放锁，历史 PID 不参与认领。不要删除 service-lease.sqlite。重复启动的 serve 正常退出，once 返回 2 表示未完成本次采样。服务历史记录每次启动的实例 ID、PID、起止时间与退出原因。60 秒内超过 3 次失败或中断后，暂停派发并拒绝再次启动。检查 `shikigami status` 的 service 字段，排除故障后用 `shikigami resume` 清除熔断再启动。

`stop-all` 先在一次事务中暂停并登记所有活动轮次的取消请求，再联络 OCS。未核实的取消保留资源锁，后续对账继续取消。断网或缺少 Lark CLI 仍可使用本地急停。用 `sh test/sandbox.sh /绝对路径/ocs /绝对路径/shikigami` 在临时目录演练沙箱读写、暂停、启动、移除模拟飞书入口、急停和恢复轮询。
