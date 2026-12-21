# Operations and verification

[Home](../README.md) · [简体中文](operations.zh-CN.md) · [Configuration](configuration.md)

## Verification

Run `bun test` to check task handling, authorization, scheduling, recovery, messaging and group collaboration. Use the following scripts with absolute paths to both compiled binaries.

```sh
sh test/integration.sh /path/to/ocs /path/to/shikigami
sh test/sandbox.sh /path/to/ocs /path/to/shikigami
```

The integration script checks command forwarding and duplicate launch prevention. The macOS sandbox rehearsal checks file access, pause, dispatch, emergency shutdown without the simulated Lark CLI and subsequent polling. Both use a simulated model host.

The optional [shadow window](../scripts/shadow-window.sh) samples one test task every five minutes for 72 hours. It stops early after three consecutive failures. The [installer](../scripts/shadow-install.sh) registers the job for the current macOS login session without KeepAlive. These scripts expect a preview checkout under `~/.shikigami/preview` with the shadow scripts in its root. This read-only check verifies polling and event deduplication. Test real model execution separately.

## Recovery and shutdown

The `serve` and `once` commands hold an exclusive SQLite writer lock in `service-lease.sqlite`. The OS releases the lock when the process exits. Leave this file in place. A duplicate `serve` exits normally. If another instance holds the lock, `once` returns 2 to indicate that the sample was skipped.

Check the `service` field in `shikigami status` for lock ownership, the last instance, interruptions and the circuit breaker. Service history records an instance ID, PID, start and end times, and exit reason. More than three failures or interruptions within 60 seconds suspend dispatch and block another start. Resolve the cause, run `shikigami resume` and start the service again.

`shikigami stop-all` pauses dispatch and records cancellation requests for all active runs in a single transaction before contacting OCS. Check `unverified` for runs whose termination has not been confirmed. They retain their locks and cancellation continues during reconciliation. Local emergency shutdown also works offline or without the Lark CLI.

## Migration inventory

Run `bun scripts/inventory.ts` on the machine hosting the legacy aamp service. The script reads local task history, dispatch records and results, then checks current task status using your signed-in Lark account. It groups runs by task GUID, compares locks and state digests before and after the inventory, and records worktrees, branches and HEAD revisions for configured projects.

Review unfinished actions and worktree ownership against the execution records. A revision mentioned in a log is only a lead. Lark error `1470404` means a task could not be retrieved. Its history remains in the inventory and its completion status stays unverified.

The report stays in a private JSON file under `$SHIKIGAMI_HOME/migration`. It may contain sensitive task content. Keep it out of commits, issues and uploads. Exit code 2 indicates outstanding locks, changed source state, unverified tasks or unreadable worktrees. The inventory command never stops the old service, restarts tasks or changes Lark state.

## Cutover and rollback

1. **Task processing.** Immediately before cutover, repeat the inventory and review pending work. Confirm the old consumer has stopped before enabling Shikigami. To roll back, run `shikigami stop-all`, verify remaining processes, stop polling and return the pending records to the old service before restarting it.
2. **Message tracking.** Stop the old login item and preserve `$OCS_HOME/lark` before enabling `shikigami lark autostart`. To roll back, stop the new login item and restore the previous OCS version. Only one poller should consume the same state.
3. **Production access.** Keep the old service and state available for rollback. Leave production operations disabled until the observation window and manual acceptance checks are complete.
