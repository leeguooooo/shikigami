import { runTaskContract } from "./task-contract";
import { runChatContract } from "./chat-contract";
import { FakeTasks, emptyWorld, fakeChatPlatform, type FakeWorld } from "../../src/platforms/fake/index.ts";
import { autoCleanupTempDirs } from "../tmp";

autoCleanupTempDirs();
const cfg = { owner: "fu_owner", rules: [], lark: "/bin/sh", platform: "fake" };
const T0 = Date.parse("2026-12-01T00:00:00Z");

function world(): FakeWorld {
  const w = emptyWorld();
  w.tasks.push({ guid: "t1", summary: "[式神] demo", description: "d", status: "todo", creator: { id: "fu_owner" },
    members: [{ id: "fu_owner", role: "assignee", type: "user" }] });
  w.gone.push("t-gone");
  w.tasks.push({ guid: "t-gone", summary: "gone" });
  w.comments.t1 = [{ id: "c1", content: "first", created_at: T0, creator: { id: "fu_owner", type: "user" } },
    { id: "c2", content: "second", created_at: T0 + 1000, creator: { id: "fu_other", type: "user" } }];
  w.messages.push(
    { message_id: "fm_sent", chat_id: "fc_team", content: "question?", sender: { id: "fu_owner" }, message_position: 1, time: T0 },
    { message_id: "fm_noise", chat_id: "fc_team", content: "unrelated", sender: { id: "fu_other" }, message_position: 2, time: T0 + 1000 },
    { message_id: "fm_reply", chat_id: "fc_team", content: "answer", sender: { id: "fu_other", name: "Other" }, reply_to: "fm_sent", message_position: 3, time: T0 + 2000 },
  );
  return w;
}

runTaskContract("fake", () => {
  const w = world();
  return { api: new FakeTasks(cfg, w), ids: { task: "t1", gone: "t-gone", chat: "fc_team", user: "fu_other" }, writes: () => w.writes };
});

runChatContract("fake", () => {
  const w = world();
  return {
    platform: fakeChatPlatform(w), run: async () => ({ code: 0, stdout: "", stderr: "" }),
    sent: { id: "fm_sent", chat: "fc_team", position: 1, at: T0 }, reply: "fm_reply", self: "fu_owner",
    logout: () => { w.loggedOut = true; },
  };
});
