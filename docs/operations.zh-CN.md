# 验收与运维

[English](operations.md) · 简体中文

`bun test` 覆盖任务、调度、审批、服务、跟进和 party。用 `sh test/integration.sh /绝对路径/ocs /绝对路径/shikigami` 验证编译产物转发和去重。脚本使用临时模拟宿主。
scripts/shadow-window.sh 每五分钟检查一次，72 小时后结束，连续三次异常提前停止。scripts/shadow-install.sh 只登记本次登录会话，不设 KeepAlive。

1. 切换任务处理前检查 aamp 在跑任务、导出待确认记录和工作树，确认旧消费者停止后再启用式神。回滚先 stop-all，核对残留并停止轮询，再将待办交回原服务。
2. 单独切换消息跟进。先停止旧登录项，保留 OCS_HOME/lark，再启用 shikigami lark autostart。回滚先停止新登录项，恢复旧版 OCS。两个登录项不得同时消费。
3. 多日影子和人工验收完成前，不开放生产目录，不删除旧服务或状态。

## 迁移清点

在旧服务所在的机器执行 `bun scripts/inventory.ts`。程序只读 aamp 的任务状态、执行步骤、派发和结果记录，通过当前登录用户复核任务。它按 task GUID 汇总历次执行，检查清点前后任务锁和源文件摘要。对于已配置的项目，另存当前工作树、分支和 HEAD 快照。记录中提及的版本号只作检索线索，工作树归属和未完成操作须结合执行记录复核。

结果仅保存在本机 SHIKIGAMI_HOME/migration 下的私有 JSON 文件中。文件可能包含任务正文和内部资料，请勿提交或上传。锁非空、清点时状态发生变化、任务不可核实或工作树不可读取时退出 2。飞书返回 1470404 时记录为不可见，保留原执行记录，不推断为已完成。此命令不会停止旧服务、重跑任务或改变飞书状态。切换前必须重新清点。

## 服务崩溃与急停

`serve` 和 `once` 独占独立的 SQLite 写锁。进程退出后系统释放锁，历史 PID 不参与认领。不要删除 service-lease.sqlite。重复启动的 serve 正常退出，once 返回 2 表示未完成本次采样。服务历史记录每次启动的实例 ID、PID、起止时间与退出原因。60 秒内超过 3 次失败或中断后，暂停派发并拒绝再次启动。检查 `shikigami status` 的 service 字段，排除故障后用 `shikigami resume` 清除熔断再启动。

`stop-all` 先在一次事务中暂停并登记所有活动轮次的取消请求，再联络 OCS。未核实的取消保留资源锁，后续对账继续取消。断网或缺少 Lark CLI 仍可使用本地急停。用 `sh test/sandbox.sh /绝对路径/ocs /绝对路径/shikigami` 在临时目录演练沙箱读写、暂停、启动、移除模拟飞书入口、急停和恢复轮询。

[返回首页](../README.zh-CN.md) · [配置与权限](configuration.zh-CN.md)
