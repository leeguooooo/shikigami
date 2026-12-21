import { passesChatCheck } from "./chat-check.ts";
import { marked, unmark } from "./task-commands.ts";
import { Engine } from "./engine.ts";
import {
  allowed,
  day,
  eligible,
  snapshot,
  hash,
  actionValid,
  answerScope,
  questionProject,
} from "./policy.ts";
import { invoke } from "./invoke.ts";
import { TaskNotFound } from "./platforms/types.ts";

export class Service extends Engine {
  private lookup(id: string): any {
    try {
      return this.api.getTask(id);
    } catch (error) {
      if (!(error instanceof TaskNotFound)) throw error;
      if (this.task(id)?.state !== "cancelled" && this.task(id)) {
        this.atomic(() => {
          this.stop(id);
          this.exec(
            "update outbox set state='obsolete' where task=? and state='pending'",
            id,
          );
          this.audit(id, "unavailable", error.code);
          this.notify(
            id,
            "Dispatch stopped for unavailable task " + id,
            "private",
            "missing:" + id,
          );
        });
      }
      return { guid: id, status: "unavailable" };
    }
  }
  poll() {
    const now = Date.now(),
      shadow = this.cfg.shadow !== false;
    const list = shadow
      ? (this.cfg.testTasks ?? []).map((id) => this.lookup(id))
      : this.api.listTasks();
    const seen = new Set<string>();
    for (const t of list) {
      if (!eligible(t, this.cfg) && !this.task(t.guid)) continue;
      if (this.task(t.guid)?.state === "done" && t.status === "done") continue;
      seen.add(t.guid);
      this.observe(shadow ? t : this.lookup(t.guid));
    }
    for (const t of this.all(
      "select * from tasks where state!='cancelled' and poll<=?",
      now,
    )) {
      if (t.id.startsWith("question:")) continue;
      if (shadow && !this.cfg.testTasks?.includes(t.id)) continue;
      if (!seen.has(t.id) && t.state !== "done")
        this.observe(this.lookup(t.id));
      if (this.task(t.id)?.state === "cancelled" || now - t.updated > 30 * day)
        continue;
      for (const c of this.api.listComments(t.id)) this.comment(t.id, c);
      this.exec(
        "update tasks set poll=? where id=?",
        now + (now - t.updated > 3 * day ? 900000 : 20000),
        t.id,
      );
    }
    for (const g of this.cfg.groups ?? []) {
      const key = "cursor:" + g.id;
      const start = this.get(key) ?? new Date(g.since).toISOString();
      for (const m of this.api.listChat(g.id, start) as Iterable<any>) {
        if (
          m.deleted ||
          !m.message_id ||
          m.chat_id !== g.id ||
          !m.sender?.id ||
          m.sender.id === this.cfg.owner ||
          !marked(m.content)
        )
          continue;
        this.event("im:" + m.message_id, m, () => {
          if (shadow) return;
          const project = questionProject(this.cfg, m);
          if (project) {
            const id = "question:" + m.message_id;
            const body = JSON.stringify({
              question: m.content,
              source: m.message_app_link,
            });
            this.exec(
              "insert into tasks(id,body,digest,project,actor,state,updated,chat) values(?,?,?,?,?,'authorized',?,?)",
              id,
              body,
              hash(body),
              project,
              m.sender.id,
              now,
              m.chat_id,
            );
            this.audit(
              id,
              "authorized",
              JSON.stringify([m.sender.id, project, "query"]),
            );
            this.enqueue(this.task(id)!, "query", "");
            return;
          }
          this.notify(
            m.message_id,
            JSON.stringify(m),
            "create",
            "create:" + m.message_id,
          );
        });
      }
      this.set(key, new Date(now - 60000).toISOString());
    }
    this.set("lastPoll", String(now));
  }
  approvals() {
    if (this.cfg.shadow !== false || this.get("paused") === "1") return;
    for (const a of this.all("select * from approvals where used=0")) {
      if (!a.approved) {
        if (Date.now() - a.created > 7200000)
          this.notify(
            a.task,
            "Still awaiting approval for " + a.id,
            "private",
            "reminder:" + a.id,
          );
        continue;
      }
      const p = JSON.parse(a.body);
      if (
        !this.cfg.executor ||
        !actionValid(p.action, (c) => this.api.isChatId(c))
      )
        continue;
      const current = this.lookup(a.task);
      if (
        !eligible(current, this.cfg) ||
        snapshot(current) !== p.digest ||
        !this.consume(a.id, a.body)
      )
        continue;
      let ok = false;
      try {
        ok = invoke(this.cfg.executor, [p.action.action], a.body).ok === true;
      } catch {}
      this.atomic(() => {
        this.audit(a.task, "executed", JSON.stringify({ id: a.id, ok }));
        if (p.action.action === "external")
          this.notify(
            a.task,
            ok
              ? "External message confirmed."
              : "External delivery is uncertain. Verify it manually. Do not retry.",
          );
        else
          this.state(
            a.task,
            ok ? "done" : "blocked",
            ok
              ? "Approved operation completed."
              : "Outcome unknown. Verify manually. Do not retry.",
          );
      });
    }
  }
  flush() {
    for (const x of this.all(
      "select * from outbox where state='pending' and next<=? order by rowid limit 30",
      Date.now(),
    )) {
      if (this.cfg.shadow !== false) break;
      const task = this.task(x.task);
      if (
        x.kind === "complete" &&
        (!task ||
          task.state !== "done" ||
          snapshot(this.lookup(x.task)) !== task.digest)
      )
        continue;
      if (
        !this.exec(
          "update outbox set state='sending' where id=? and state='pending'",
          x.id,
        ).changes
      )
        continue;
      try {
        switch (x.kind) {
          case "attend":
          case "background": {
            if (
              this.one(
                "select id from runs where id=? and task=? and ended is null",
                x.body,
                x.task,
              )
            )
              this.worker(x.kind, x.body);
            break;
          }
          case "comment": {
            const suffix = "·" + hash(x.id).slice(0, 16) + "]";
            const tag = "[Shikigami" + suffix;
            if (
              !x.retry ||
              ![...this.api.listComments(x.task)].some(
                (c) =>
                  c.creator?.id === this.cfg.owner &&
                  (c.content?.startsWith(tag) ||
                    c.content?.startsWith("[式神" + suffix)),
              )
            )
              this.api.comment(x.task, tag + " " + x.body);
            break;
          }
          case "complete":
            this.api.complete(x.task);
            break;
          case "create": {
            const m = JSON.parse(x.body);
            const group = this.cfg.groups?.find((g) => g.id === m.chat_id);
            if (!group) throw Error("Conversation removed");
            const ref: any = this.api.quoted(m);
            const description = JSON.stringify({
              source: m.message_app_link,
              message: this.api.messageText(m.content),
              author: m.sender.id,
              quoted: this.api.messageText(ref?.content),
            });
            const created = this.api.createTask({
              summary: m.content.slice(0, 200),
              description,
              assignee: this.cfg.agentId ?? this.cfg.owner,
              ...(this.cfg.agentId ? { follower: this.cfg.owner } : {}),
              key: hash(x.id).slice(0, 32),
            });
            if (!group.external) {
              const followers = [
                ...new Set(
                  [m.sender.id, ref?.sender?.id].filter(
                    (v) =>
                      typeof v === "string" &&
                      this.api.isUserId(v) &&
                      v !== this.cfg.owner,
                  ),
                ),
              ];
              if (followers.length)
                this.api.addFollowers(
                  created.guid,
                  followers,
                  hash(x.id + "members").slice(0, 32),
                );
            }
            const t: any = this.api.getTask(created.guid);
            this.observe(t, m.chat_id);
            const row = this.task(t.guid);
            if (row) {
              for (const message of [m, ref].filter(Boolean))
                for (const key of this.api.images(message.content)) {
                  this.notify(
                    t.guid,
                    JSON.stringify({ key, msg: message.message_id }),
                    "attachment",
                    hash(t.guid + key),
                  );
                }
              this.event("link:" + m.message_id, { task: t.guid }, () => {
                this.exec(
                  "update tasks set chat=?,actor=? where id=?",
                  m.chat_id,
                  m.sender.id,
                  t.guid,
                );
                row.chat = m.chat_id;
                const op = /^(query|code|pr|deploy-test|device)\s/.exec(
                  unmark(m.content),
                )?.[1];
                if (
                  !group.external &&
                  row.state === "pending_auth" &&
                  op &&
                  t.description === description &&
                  t.summary === m.content.slice(0, 200) &&
                  m.sender.sender_type === "user" &&
                  allowed(this.cfg, m.sender.id, row.project, op)
                ) {
                  this.audit(
                    row.id,
                    "authorized",
                    JSON.stringify([m.sender.id, row.digest, op]),
                  );
                  this.enqueue(row, op, "");
                }
                this.reply(row, "Task created " + t.url);
              });
            }
            break;
          }
          case "comment-image": {
            if (!this.cfg.browser || !task || task.state === "cancelled")
              throw Error("No browser");
            if (!this.api.exportCommentImages)
              throw Error("Comment images unsupported");
            this.api.exportCommentImages(x.task, x.body, this.cfg.browser);
            break;
          }
          case "attachment": {
            const { msg, key } = JSON.parse(x.body);
            if (!this.api.transferImage)
              throw Error("Attachments unsupported");
            this.api.transferImage(x.task, msg, key);
            break;
          }
          case "answer": // Legacy outbox entries contain internal summaries.
          case "draft": {
            if (
              !task ||
              !answerScope(this.cfg, task.chat, task.actor, task.project)
            )
              throw Error("Question scope revoked");
            const group = this.cfg.groups!.find(g => g.id === task.chat)!;
            const since = Math.max(Date.parse(group.since), Date.now() - 30 * 60_000);
            const messages = [...this.api.listChat(task.chat, new Date(since).toISOString())];
            const latest = messages.at(-1);
            const own = messages.filter(m => m.chat_id === task.chat &&
              m.sender?.id === this.cfg.owner && !m.deleted &&
              m.msg_type === "text" && typeof m.content === "string")
              .slice(-10).map(m => m.content!);
            const current = latest && !latest.deleted && latest.chat_id === task.chat &&
              "question:" + latest.message_id === task.id && latest.sender?.id === task.actor &&
              latest.content === JSON.parse(task.body).question;
            if (x.kind === "answer" || !current || !passesChatCheck(x.body, own)) {
              this.atomic(() => {
                this.exec("update outbox set state='blocked' where id=?", x.id);
                this.state(task.id, "blocked", "Review draft against current conversation");
                this.notify(task.id, "Review group reply " + task.id, "private", "review:" + x.id);
              });
              continue;
            }
            this.api.sendText(
              { chat: task.chat },
              x.body,
              hash(x.id).slice(0, 32),
            );
            break;
          }
          case "private":
          case "chat": {
            if (
              x.kind === "chat" &&
              !this.cfg.groups?.some(
                (g) => g.id === task?.chat && g.external === false,
              )
            )
              throw Error("group unavailable");
            this.api.sendText(
              x.kind === "private"
                ? { user: this.cfg.owner }
                : { chat: task!.chat },
              x.body,
              hash(x.id).slice(0, 32),
            );
            break;
          }
          default:
            throw Error("unknown effect");
        }
        this.exec("update outbox set state='sent' where id=?", x.id);
      } catch {
        if (x.kind === "comment-image")
          this.notify(
            x.task,
            "Could not verify the comment image for task " + x.task,
            "private",
            "review:" + x.id,
          );
        this.exec(
          "update outbox set state=?,retry=retry+1,next=? where id=?",
          ["attend", "attachment", "comment-image"].includes(x.kind) ||
            x.retry >= 5
            ? "blocked"
            : "pending",
          Date.now() + 30000 * 2 ** x.retry,
          x.id,
        );
      }
    }
  }
  tick() {
    this.reconcile();
    this.poll();
    this.flush();
    if (this.get("paused") === "1") return;
    this.approvals();
    for (const t of this.all("select * from tasks where state='waiting_ci'")) {
      const result = this.one(
        "select result,op from runs where task=? order by started desc limit 1",
        t.id,
      )!;
      const evidence = JSON.parse(JSON.parse(result.result).reply).evidence;
      if (this.verify(t, result.op, evidence)) {
        this.atomic(() => {
          this.state(t.id, "done", "Commit and CI verified.");
          if (t.chat) this.reply(t, "CI passed " + JSON.parse(t.body).url);
          this.notify(t.id, "", "complete");
        });
      } else if (Date.now() - t.updated > day)
        this.state(
          t.id,
          "blocked",
          "CI has been unverified for a day. Please review.",
        );
    }
    const date = new Date(Date.now() + 9 * 3600000).toISOString();
    if (date.slice(11, 13) >= "18") {
      const start = Date.parse(date.slice(0, 10) + "T00:00:00+09:00");
      const summary = this.all(
        "select state,count(*) n from tasks where updated>=? group by state",
        start,
      );
      if (summary.length)
        this.notify(
          "",
          "Today’s tasks " + JSON.stringify(summary),
          "private",
          "daily:" + date.slice(0, 10),
        );
    }
    for (const row of this.all("select * from tasks where state='queued'")) {
      if (row.id.startsWith("question:")) {
        if (!answerScope(this.cfg, row.chat, row.actor, row.project))
          this.stop(row.id);
        continue;
      }
      const current = this.lookup(row.id);
      if (!eligible(current, this.cfg) || snapshot(current) !== row.digest)
        this.observe(current);
    }
    if (this.cfg.worker && this.one("select 1 from queue limit 1")) {
      let ready = false;
      try {
        const cap = this.worker("capabilities", this.cfg.host ?? "codex");
        ready = cap.isolated === true && cap.ready === true;
      } catch {}
      this.set("dispatch", ready ? "ready" : "waiting_worker");
      if (ready)
        for (let n = 0; n < (this.cfg.limit ?? 3); n++) this.dispatch();
    }
    this.flush();
  }
}
