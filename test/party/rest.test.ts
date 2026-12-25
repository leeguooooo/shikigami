// The user wrote in a group that a session follows: it keeps quiet for a few minutes, says why, and goes on by itself.
import { expect, test } from "bun:test";
import { chmodSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { memberLine, partyCommand } from "../../src/platforms/lark/party/cli.ts";
import { partyMessages } from "../../src/platforms/lark/party/i18n.ts";
import { joinParty, party } from "../../src/platforms/lark/party/party.ts";
import { haltHits } from "../../src/platforms/lark/request.ts";
import { heldBy, markHuman, publish, REST_MS, unspeak } from "../../src/platforms/lark/routing.ts";
import { readState, updateState } from "../../src/wake.ts";
import { autoCleanupTempDirs, tempDir } from "../tmp";
autoCleanupTempDirs();

const ME = "ou_leo000001", CHAT = "oc_group00001", MINE = "om_agent00001";
const core = { resolveOwner: () => "claude-aaaa0001", selfUser: async () => ME, reportPoller: async () => {}, autostartPlan: () => null };
function setup() {
  const dir = tempDir("party-rest-"), log = join(dir, "calls"), cli = join(dir, "lark-cli");
  writeFileSync(log, "");
  writeFileSync(cli, ["#!/bin/sh", "echo \"$*\" >> '" + log + "'", 'case "$2" in', "  +messages-send|+messages-reply) echo '{\"ok\":true,\"data\":{\"message_id\":\"om_new\"}}' ;;", "  *) echo '{\"ok\":true,\"data\":{\"messages\":[],\"items\":[]}}' ;;", "esac"].join("\n") + "\n");
  chmodSync(cli, 0o755);
  const env = { HOME: dir, OCS_HOME: join(dir, "home"), OCS_LARK_CLI: cli, PATH: "/usr/bin:/bin" };
  const { member } = joinParty({ chat: CHAT, owner: "claude-aaaa0001", cursor: 0, tenant: null, keep: true }, env);
  const plan = { owner: ME, epoch: "a", allSince: 1, targets: {}, excluded: [] as string[] };
  publish(env, plan);
  updateState(env, (s) => { party(s).sent.push(MINE); });
  return { env, plan, member,
    spoke: (ago = 0) => updateState(env, (s) => markHuman(s, CHAT, ME, "om_user", "hi", Date.now(), Date.now() - ago)),
    send: (text: string, flags: Record<string, string | true> = {}) => partyCommand(["send", CHAT, text], { positional: [], flags: new Map(Object.entries(flags)) }, "en", env, core),
    sent: () => readFileSync(log, "utf8").split("\n").filter((l) => /\+messages-(?:send|reply)/.test(l)) };
}

test("after the user's own message nothing goes out for a few minutes, and the refusal says until when", async () => {
  const s = setup();
  s.spoke();
  await expect(s.send("the token is in auth.ts")).rejects.toThrow("the user wrote in this group just now");
  expect(s.sent()).toEqual([]);
  expect(heldBy(readState(s.env), CHAT, ME, Date.now() + REST_MS)).toBeUndefined();
  updateState(s.env, (x) => unspeak(x, CHAT));
  s.spoke(REST_MS); // read late: they are done
  await s.send("the token is in auth.ts");
  expect(s.sent()).toHaveLength(1);
});

test("a correction of the session's own message goes out meanwhile, under that message and once", async () => {
  const s = setup();
  s.spoke();
  await expect(s.send("it is in auth.go", { fix: "om_other00001" })).rejects.toThrow("--fix takes");
  await s.send("it is in auth.go", { fix: MINE });
  expect(s.sent()).toHaveLength(1);
  expect(s.sent()[0]).toContain("--message-id " + MINE);
  await expect(s.send("it is in auth.rs", { fix: MINE })).rejects.toThrow("corrected once already");
});

test("a group that the user paused stays paused, also for corrections", async () => {
  const s = setup();
  publish(s.env, { ...s.plan, epoch: "b", excluded: [CHAT] });
  expect(heldBy(readState(s.env), CHAT, ME, Date.now() + 24 * 3_600_000)).toBe("paused");
  await expect(s.send("it is in auth.go", { fix: MINE })).rejects.toThrow("the user paused this group");
});

test("the list says whether a group is followed, and why not", () => {
  const s = setup(), T = partyMessages("zh"), line = () => memberLine(s.member, 0, T, 0, false, readState(s.env));
  expect(line()).toContain("在盯");
  s.spoke();
  expect(line()).toContain("你刚说过话");
  publish(s.env, { ...s.plan, epoch: "b", excluded: [CHAT] });
  expect(line()).toContain("你暂停了");
});

test("telling somebody to stop or delete something needs a word on who uses it", async () => {
  for (const x of ["旧的那把密钥可以停了", "麻烦把这个 token 吊销掉", "@karl 帮忙把老接口关掉", "那个定时任务直接删掉就行", "先把 worker 下线吧", "please delete the old key", "you can turn off the cron now"]) expect(haltHits(x)).not.toEqual([]);
  for (const x of ["先别停", "这个不要删，还在用", "昨天已经关掉了", "都已撤销", "我来把它停掉", "旧接口什么时候下线？", "那边停用了", "关键是看日志", "关于这个问题我看下", "do not delete it", "I'll delete the old one", "it was removed last week"]) expect(haltHits(x)).toEqual([]);
  // #110: on the reader's own device
  for (const x of ["拿台 iPhone，把 App 删掉重装开一次看看", "删掉重装 App 试试", "手机上先卸载，然后删掉重装开一次", "你把浏览器缓存清掉再试", "麻烦清掉 App 缓存", "把本地文件删掉重新拉一次", "先把 node_modules 删了", "please delete the app and reinstall it", "just delete your local files"]) expect(haltHits(x)).toEqual([]);
  for (const x of ["把服务删掉重装", "把 nginx 删掉重装", "把 redis 缓存清掉", "麻烦把缓存清掉", "把 App 的数据删掉", "把这个 App 删掉吧", "把 App 下线重装", "把 App 的账号删掉重装", "删掉重装 App，再把那个也删掉", "把本地的密钥删掉", "把本地数据库清空吧", "把手机号那条规则删掉", "please delete the service and reinstall it", "just delete the local database"]) expect(haltHits(x)).not.toEqual([]);
  const s = setup(), error = console.error, said: string[] = [];
  console.error = (x: string) => { said.push(x); };
  try { await s.send("you can turn off the cron now"); } finally { console.error = error; process.exitCode = 0; }
  expect(said.join("\n")).toContain("--checked");
  expect(s.sent()).toEqual([]);
  await s.send("you can turn off the cron now", { checked: "no calls in 30 days of logs, not in the code" });
  expect(s.sent()).toHaveLength(1);
});
