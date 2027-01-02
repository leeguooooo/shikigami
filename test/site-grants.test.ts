// Signing in to websites with the user's yes (#748). The browser, the password manager and all logins are made up.
import { afterEach, beforeEach, expect, setSystemTime, test } from "bun:test";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { answerNote, decide, type Ask } from "../src/platforms/lark/oncall-ask.ts";
import { covering, endGrant, entries, grants, guarded, heldUntil, HOLD_MS, IDLE_MS, isSite, mayEnter, Sites, type Choice, type Grant, type Site } from "../src/platforms/lark/site-grants.ts";
import { openedIn, projectHere } from "../src/sessions/folder.ts";
import { didSignIn, signin, siteWords } from "../src/platforms/lark/signin.ts";
import { Desk } from "../src/platforms/lark/oncall.ts";
import { lostPhone } from "../src/platforms/lark/oncall-phone.ts";
import { permits } from "../src/platforms/lark/permits.ts";
import type { CliRun } from "../src/platforms/types.ts";
import { LOCALES } from "../src/i18n.ts";
import { autoCleanupTempDirs, tempDir } from "./tmp";
autoCleanupTempDirs();

const ONE = "claude-aaaa0001", TWO = "claude-bbbb0002", MIN = 60_000, DAY = 86_400_000, before = process.env.OCS_HOME;
const HUB: Site = { host: "app.example.com", manager: "bitwarden", item: "id-1", name: "Example" }, OTHER: Site = { ...HUB, host: "wiki.example.org", item: "id-2" }, BANK: Site = { ...HUB, host: "www.my-bank.example", item: "id-3" };
let directory: string, desk: Desk, app: Sites, kept: Grant[], page: Record<string, unknown>, result: Record<string, unknown>, calls: string[][], out: string[];
/** The app: keeps what was given, and says it again after a change. */
const told = () => app.told(JSON.parse(JSON.stringify(kept)));
const say = (m: object) => { const x = m as { drop?: string[]; used?: string; when?: number }; kept = kept.filter((g) => !x.drop?.includes(g.id)).map((g) => (g.id === x.used ? { ...g, last: x.when! } : g)); told(); };
const fresh = () => { app = new Sites(desk, { now: Date.now, mayAct: async () => true, say }); told(); };
const later = (ms: number) => setSystemTime(new Date(Date.now() + ms));
const tick = async (ms: number) => { later(ms); await app.look(); };
const run: CliRun = async (args) => { calls.push([...args]); return { code: 0, stdout: JSON.stringify(args.includes("--check") ? page : result), stderr: "" }; };
const go = async (o: { me?: string; project?: string; why?: string } = {}) => { out = []; await signin(desk, ["tab1", "--why", o.why ?? "to read the build log"], () => o.me ?? ONE, { here: o.project ?? "Atlas", run, now: Date.now, wait: tick, print: (s) => out.push(s), manager: "bitwarden" }); return out.join("\n"); };
const open = () => (desk.db.query("select v from local where k glob 'ask:*' order by rowid").all() as { v: string }[]).map((r) => JSON.parse(r.v) as Ask).filter((a) => a.state === "open");
const at = (s: Site) => { const web = (h: string) => (h.startsWith("http://") ? h : "https://" + h); page = { success: true, data: { host: "whatever", ...(s.frame ? { frame: web(s.frame) } : {}), item: s.item, name: s.name, origin: web(s.host) } }; };
const give = (a: Ask, choice: Choice, seen: Partial<{ project: string; site: Site; request: string }> = {}) => { const g = app.give(a.id, { project: a.site!.project, site: a.site!.at, request: a.text, ...seen }, (x) => x.text, choice, choice === "today" ? Date.now() + 60 * MIN : 0); if (typeof g === "object") { kept.push(g); told(); } return g; };
beforeEach(() => {
  setSystemTime(new Date(2026, 11, 30, 10));
  process.env.OCS_HOME = tempDir("site-ocs-");
  directory = tempDir("site-");
  desk = new Desk(undefined, directory);
  desk.api.identity = () => "";
  desk.set("plan", { owner: "ou_me", epoch: "one", allSince: 0, targets: {}, excluded: [] });
  desk.set("locale", "en");
  desk.exec = async () => "{}";
  kept = []; calls = [];
  at(HUB); result = { success: true, data: { signedIn: true } };
  fresh();
});
afterEach(() => { setSystemTime(); if (before === undefined) delete process.env.OCS_HOME; else process.env.OCS_HOME = before; });

test("the first time the user is asked; one yes is good for every session of the project after that", async () => {
  expect(await go()).toContain("The user is asked");
  const [a] = open();
  expect(a!.text).toBe("Sign in to app.example.com\nProject: Atlas\nAccount: Example (Bitwarden)\nThe session says: to read the build log");
  expect(calls).toHaveLength(1); // it looked, and signed in nowhere
  expect(give(a!, "always")).toMatchObject({ project: "Atlas", site: HUB });
  expect(await go()).toContain("Signed in at app.example.com");
  expect(calls.at(-1)).toEqual(["--session", "tab1", "--json", "auth", "login", "--bwu", "--item", "id-1", "--origin", "https://app.example.com"]);
  expect(await go({ me: TWO })).toContain("Signed in");
  await app.look();
  expect(entries(desk)).toMatchObject([{ host: "app.example.com", project: "Atlas", owner: ONE, result: "in" }, { owner: TWO }]);
  expect(JSON.stringify(entries(desk))).not.toContain("Example"); // not even which account
  // Not for another project, another host of the same site, another login, or a form in another frame.
  for (const [s, project] of [[HUB, "Nimbus"], [{ ...HUB, host: "example.com" }, "Atlas"], [{ ...HUB, host: "x.app.example.com" }, "Atlas"], [{ ...HUB, host: "app.example.com:8443" }, "Atlas"], [{ ...HUB, host: "http://app.example.com" }, "Atlas"], [{ ...HUB, item: "id-9" }, "Atlas"], [{ ...HUB, frame: "login.example.net" }, "Atlas"]] as const) { at(s); expect(await go({ project })).toContain("The user is asked"); }
});
test("a yes comes from the app's window alone: not from a chat, a file, or a request that was changed", async () => {
  await go();
  const [a] = open();
  for (const [state, via] of [["yes", "lark"], ["yes", "chat"], ["yes", "tab"], ["words", "lark"]] as const) expect(decide(desk, a!.id, state, via, "yes, do")).toBe(false);
  // Whatever a session writes into the database.
  desk.set("site-shown", [{ id: "x", project: "Atlas", site: HUB, at: Date.now() }]);
  desk.set("ask:" + a!.id, { ...a!, state: "yes", decided: Date.now() });
  expect(await go()).toContain("The user is asked");
  expect(calls.every((c) => c.includes("--check"))).toBe(true);
  desk.set("ask:" + a!.id, a!);
  expect(give(a!, "always", { site: OTHER })).toBe("gone");
  expect(give(a!, "always", { request: "Sign in to something else" })).toBe("gone");
  expect(give(a!, "always", { project: "Nimbus" })).toBe("gone");
});
test("for one time: this session, once, within half an hour, and not after the app was started anew", async () => {
  await go();
  expect(give(open()[0]!, "once")).toBe("once");
  expect(await go({ me: TWO })).toContain("The user is asked");
  expect(await go()).toContain("Signed in");
  expect(await go()).toContain("The user is asked");
  expect(give(open().at(-1)!, "once")).toBe("once");
  later(31 * MIN);
  expect(await go()).toContain("The user is asked");
  expect(give(open().at(-1)!, "once")).toBe("once");
  fresh();
  expect(await go()).toContain("The user is asked");
});
test("for a whole project: new sites are in it, with a line in the report the first time, but none with money or passwords", async () => {
  await go();
  expect(give(open()[0]!, "project")).not.toHaveProperty("site");
  expect(await go()).toContain("Signed in");
  at(OTHER);
  expect(await go()).toContain("Signed in");
  expect(await go({ me: TWO })).toContain("Signed in");
  await app.look();
  expect(didSignIn(desk, 0, Date.now() + DAY).map((x) => x.what)).toEqual(["Signed in to app.example.com for the first time", "Signed in to wiki.example.org for the first time"]);
  at(BANK);
  expect(await go()).toContain("The user is asked");
  const a = open()[0]!;
  expect(a.text).toContain("asked each time");
  for (const c of ["today", "always", "project"] as const) expect(give(a, c)).toBe("never");
  expect(give(a, "once")).toBe("once");
  expect(await go()).toContain("Signed in");
  expect(await go()).toContain("The user is asked");
});
test("which sites are about money or passwords", () => {
  for (const host of ["www.paypal.com", "bank.example.com", "deutsche-bank.de", "onlinebanking.example.com", "netbanking.example.in", "checkout.example.com", "dashboard.stripe.com", "www.alipay.com", "pay.weixin.qq.com", "vault.bitwarden.com", "my.1password.com", "www.cmbchina.com", "www.rakuten-sec.co.jp", "www.paypay.ne.jp", "app.wise.com", "http://paypal.com", "bank.example.com:8443", "internal.bank:8443", "vault:8080"]) expect([host, guarded({ host })]).toEqual([host, true]);
  for (const host of ["github.com", "jira.example.com", "www.notion.so", "gitlab.example.com", "paper.example.com", "app.linear.app"]) expect([host, guarded({ host })]).toEqual([host, false]);
  expect(guarded({ host: "shop.example.com", frame: "www.paypal.com" })).toBe(true);
  for (const host of ["", "a b.com", "https://x.com", "x.com/path", "-a.com", "bücher.example"]) expect(isSite({ ...HUB, host })).toBe(false);
});
test("it ends: today's when the day is over, one without an end after 90 days that it was not used, and at once when it is taken back", async () => {
  await go();
  give(open()[0]!, "today");
  expect(await go()).toContain("Signed in");
  later(61 * MIN);
  expect(await go()).toContain("The user is asked");
  const g = give(open()[0]!, "always") as Grant;
  later(80 * DAY);
  expect(await go()).toContain("Signed in"); // used, so it goes on
  await app.look();
  later(80 * DAY);
  expect(covering(kept, desk, "Atlas", HUB, Date.now())?.id).toBe(g.id);
  expect(covering(kept, desk, "Atlas", HUB, Date.now() + IDLE_MS)).toBeUndefined();
  await app.look();
  expect(grants(desk).map((x) => x.id)).toEqual([g.id]);
  expect(endGrant(desk, g.id)).toBe(true);
  expect(await go()).toContain("The user is asked");
  expect(kept.map((x) => x.id)).not.toContain(g.id);
});
test("a time that did not work stops everybody there for an hour; a wrong password ends the yes", async () => {
  await go(); give(open()[0]!, "always");
  result = { success: false, error: "auth login --bwu: the sign-in was not confirmed: the sign-in form is still on the page" };
  await expect(go()).rejects.toThrow("not confirmed");
  await app.look();
  const n = calls.length;
  await expect(go({ me: TWO })).rejects.toThrow("nobody signs in there by itself until");
  expect(calls.length).toBe(n + 1); // it only looked
  expect(heldUntil(desk, HUB.host)).toBe(entries(desk)[0]!.at + HOLD_MS);
  expect(kept).toHaveLength(1);
  later(HOLD_MS + MIN);
  result = { success: false, error: "auth login --bwu: the sign-in was not confirmed: the sign-in form is still on the page (https://x/login) 12s after it was submitted, so the site did not sign in. The page says: \"Wrong password\". Nothing is reported as signed in without seeing it. Read the page (`snapshot -i`) before running auth login again." };
  await expect(go()).rejects.toThrow("agree to this login anew");
  await app.look();
  expect(kept).toEqual([]);
  later(HOLD_MS + MIN);
  expect(await go()).toContain("The user is asked");
});
test("a form in a frame: chrome-use is held to the frame that the user saw", async () => {
  at({ ...HUB, frame: "login.example.net" });
  await go(); give(open()[0]!, "always");
  expect(await go()).toContain("Signed in");
  expect(calls.at(-1)!.slice(-4)).toEqual(["--origin", "https://app.example.com", "--frame", "https://login.example.net"]);
});
test("a wrong password ends a yes for the whole project at that site alone, and other messages end nothing", async () => {
  await go(); give(open()[0]!, "project");
  const says = (m: string) => { result = { success: false, error: 'auth login --bwu: the sign-in was not confirmed. The page says: "' + m + '". Read the page (`snapshot -i`) before running auth login again.' }; };
  says("Too many requests, try again later 456789");
  await expect(go()).rejects.toThrow('the sign-in was not confirmed. Nobody signs in there by itself for an hour');
  await app.look(); later(HOLD_MS + MIN);
  says("用户名或密码错误");
  await expect(go()).rejects.toThrow("agree to this login anew");
  await app.look(); later(HOLD_MS + MIN);
  result = { success: true, data: { signedIn: true } };
  at(OTHER); expect(await go()).toContain("Signed in");
  at(HUB); expect(await go()).toContain("The user is asked");
  give(open()[0]!, "once");
  expect(await go()).toContain("Signed in");
  await app.look();
  expect(await go()).toContain("Signed in"); // it worked, so the whole project covers it again
});
test("a challenge at check time asks once without a vault grant and resumes only on the original site", async () => {
  const origin = "https://" + HUB.host;
  for (const data of [{}, { origin: "https://bad/path" }, { origin, url: "https://" + OTHER.host }, { origin, frame: "invalid" }]) {
    page = { success: true, data: { ...data, needs: "123456" } };
    await expect(go()).rejects.toThrow("Not signed in");
    expect(open()).toHaveLength(0);
  }
  page = { success: true, data: { origin, frame: "https://id.example.org", needs: "123456", alreadySignedIn: true, item: "private-item" } };
  await expect(go()).rejects.toThrow("waits for the user");
  const a = open()[0]!;
  expect(a.text).toContain(HUB.host);
  expect(a.text).toContain("id.example.org");
  expect(a.text).toContain("read the build log");
  expect(JSON.stringify(a)).not.toMatch(/123456|private-item/);
  await expect(go()).rejects.toThrow("Do not submit");
  expect(open()).toHaveLength(1);
  expect(decide(desk, a.id, "yes", "tab")).toBe(true);
  await expect(go()).rejects.toThrow("not confirmed");
  page = { success: true, data: { origin, alreadySignedIn: true } };
  expect(await go()).toContain("original site");
  expect(calls.every(c => c.includes("--check"))).toBe(true);
  expect(calls.at(-1)).toContain(origin);
  expect(kept).toHaveLength(0);
});
test("a claimed success at a different final origin is not recorded as signed in", async () => {
  await go(); give(open()[0]!, "always");
  result = { success: true, data: { signedIn: true, origin: "https://" + HUB.host, url: "https://" + OTHER.host + "/?private=123456" } };
  await expect(go()).rejects.toThrow("not confirmed");
  await app.look();
  expect(entries(desk)).toMatchObject([{ result: "unsure" }]);
  expect(JSON.stringify(entries(desk))).not.toContain("123456");
});
test("where the site waits for a person nothing is held, and the session tells the user", async () => {
  await go(); give(open()[0]!, "always");
  result = { success: true, data: { submitted: true, needs: "a verification code 123456" } };
  await expect(go()).rejects.toThrow("waits for the user");
  expect(open()).toHaveLength(1);
  expect(open()[0]!.text).toContain(HUB.host);
  expect(open()[0]!.text).toContain("to read the build log");
  expect(JSON.stringify(open())).not.toContain("123456");
  const submissions = () => calls.filter(x => !x.includes("--check")).length;
  const before = submissions();
  await expect(go()).rejects.toThrow("Do not submit the form again");
  expect(submissions()).toBe(before);
  expect(open()).toHaveLength(1);
  await app.look();
  expect(entries(desk)).toMatchObject([{ result: "person" }]);
  expect([heldUntil(desk, HUB.host), kept.length]).toEqual([undefined, 1]);
});
test("verification survives restart and changed wording, accepts no secrets and resumes with a pinned check only", async () => {
  const why = "build １２３-４５６";
  await go({ why });
  expect(open()[0]!.site!.why).toBe("the current task");
  give(open()[0]!, "always");
  result = { success: true, data: { needs: "challenge", signedIn: true } };
  await expect(go({ why })).rejects.toThrow("waits for the user");
  const a = open()[0]!;
  expect(a.text).toContain("the current task");
  expect(JSON.stringify(a)).not.toMatch(/１２３|challenge|id-1|tab1/);
  await app.look();
  desk.db.close();
  desk = new Desk(undefined, directory);
  desk.api.identity = () => "";
  desk.exec = async () => "{}";
  fresh();
  desk.set("locale", "ja");
  await expect(go({ why: "another purpose" })).rejects.toThrow(a.id);
  await expect(go({ me: TWO })).rejects.toThrow("Another session");
  expect(decide(desk, a.id, "words", "lark", "987654")).toBe(false);
  expect(open()).toHaveLength(1);
  expect(decide(desk, a.id, "yes", "tab", "987654")).toBe(true);
  const answered = desk.get<Ask>("ask:" + a.id)!;
  expect(JSON.stringify(answered)).not.toContain("987654");
  for (const l of LOCALES) expect(answerNote(answered, l)).toContain("oncall signin");
  await expect(go()).rejects.toThrow("not confirmed");
  page = { success: true, data: { alreadySignedIn: true, origin: "https://" + OTHER.host } };
  await expect(go()).rejects.toThrow("not confirmed");
  for (const data of [{}, {url: "not a URL"}, {url: "https://" + OTHER.host}, {origin: "https://" + HUB.host, url: "https://" + OTHER.host}]) {
    page = { success: true, data: { alreadySignedIn: true, ...data } };
    await expect(go()).rejects.toThrow("not confirmed");
    expect(desk.get<Ask>("ask:" + a.id)?.verification?.checked).toBeUndefined();
  }
  page = { success: true, data: { alreadySignedIn: true, url: "https://" + HUB.host + "/home?private=sample" } };
  expect(await go()).toContain("original site");
  expect(JSON.stringify(out)).not.toContain("private=sample");
  expect(calls.slice(-3).every(c => c.includes("--check") && c.at(-1) === "https://" + HUB.host)).toBe(true);
  expect(calls.filter(c => !c.includes("--check"))).toHaveLength(1);
  expect(desk.get<Ask>("ask:" + a.id)?.verification?.checked).toBe(true);
});
test("verification refusal or expiry prevents another submission", async () => {
  await go(); give(open()[0]!, "always");
  result = { success: true, data: { needs: true } };
  for (const state of ["no", "expired"] as const) {
    await expect(go()).rejects.toThrow("waits for the user");
    expect(decide(desk, open()[0]!.id, state, "tab")).toBe(true);
    const count = calls.length;
    await expect(go()).rejects.toThrow("declined or expired");
    expect(calls).toHaveLength(count);
    await app.look(); later(DAY);
  }
});
test("verification errors never echo browser messages", async () => {
  await go(); give(open()[0]!, "always");
  result = { success: false, error: 'The page says: "Enter 456789"' };
  await expect(go()).rejects.toThrow(/^Not signed in: the sign-in was not confirmed\. Nobody/);
  page = { success: false, error: "456789" };
  await expect(go()).rejects.toThrow(/^Not signed in: chrome-use cannot confirm the sign-in page$/);
});
test("one at a time at the same site; one that never said how it went counts as failed", async () => {
  await go(); give(open()[0]!, "always");
  expect((await mayEnter(desk, ONE, "Atlas", HUB, tick)).ok).toBe(true);
  await expect(go({ me: TWO })).rejects.toThrow("another session is signing in");
  later(6 * MIN);
  await app.look();
  expect(entries(desk)).toMatchObject([{ result: "unsure" }]);
  expect(heldUntil(desk, HUB.host)).toBeNumber();
});
test("nobody answers: it stays; a no holds for the day; and without the app nobody signs in", async () => {
  await go();
  later(5 * DAY);
  expect(await go()).toContain(open()[0]!.id); // the same one, not a second
  expect(open()).toHaveLength(1);
  expect(decide(desk, open()[0]!.id, "no", "lark")).toBe(true);
  await expect(go({ me: TWO })).rejects.toThrow("said no");
  later(DAY);
  expect(await go()).toContain("The user is asked");
  await expect(signin(desk, ["tab1", "--why", "x"], () => ONE, { here: "Atlas", run, now: Date.now, wait: async (ms) => later(ms), manager: "bitwarden" })).rejects.toThrow("does not answer");
});
test("what the browser says is not believed blindly, and the question is there in every language", async () => {
  page = { success: true, data: { candidates: [{ id: "a", name: "Work" }, { id: "b", name: "Private" }] } };
  await expect(go()).rejects.toThrow("a  Work\nb  Private");
  page = { success: true, data: { alreadySignedIn: true } };
  expect(await go()).toContain("Check access");
  for (const data of [{}, { item: "a", name: "n", origin: "https://x y" }, { item: "a", name: "n", origin: "ftp://a.com" }, { name: "n", origin: "https://a.com" }]) { page = { success: true, data }; await expect(go()).rejects.toThrow("did not say which site"); }
  page = { success: true, data: { confirmation_required: true, site: "a.com" } };
  await expect(go()).rejects.toThrow("side panel");
  // What 1.7.12 says to a flag it does not know.
  page = { success: false, error: "auth login --bwu takes no credential name ('--check'): the account comes from your Bitwarden vault for the current page" };
  await expect(go()).rejects.toThrow("too old");
  page = { success: false, error: "no page is open" };
  await expect(go()).rejects.toThrow("no page is open");
  await expect(signin(desk, ["tab1"], () => ONE, { run })).rejects.toThrow("--why");
  for (const l of LOCALES) expect(siteWords[l].text({ ...HUB, frame: "login.example.net" }, "Atlas", "why")).toMatch(/app\.example\.com[\s\S]*login\.example\.net[\s\S]*Atlas[\s\S]*Example[\s\S]*why/);
});
test("a yes for a whole project from a phone ends after seven days at the latest, and with the phone", async () => {
  await go();
  const [a] = open(), seen = { project: "Atlas", site: HUB, request: a!.text };
  expect(app.give(a!.id, seen, (x) => x.text, "project", Date.now() + 8 * DAY)).toBe("gone");
  const g = app.give(a!.id, seen, (x) => x.text, "project", Date.now() + 7 * DAY) as Grant;
  expect(g).toMatchObject({ project: "Atlas", until: Date.now() + 7 * DAY });
  kept = [{ ...g, phone: "iPhone" }, { id: "mac", project: "Atlas", site: OTHER, at: Date.now() }];
  told();
  expect(await go()).toContain("Signed in");
  expect(permits(desk).find((p) => p.id === g.id)).toMatchObject({ kind: "site", phone: "iPhone" });
  lostPhone(desk);
  expect(grants(desk).map((x) => x.id)).toEqual(["mac"]);
  await app.look();
  expect(kept.map((x) => x.id)).toEqual(["mac"]); // the app forgot it
});
test("a session uses what was allowed for its own project, not for one that it names", async () => {
  await go();
  give(open()[0]!, "project");
  const names = (here: string, ...named: string[]) => { out = []; return signin(desk, ["tab1", "--why", "x", ...(named[0] ? ["--project", named[0]] : [])], () => ONE, { here, run, now: Date.now, wait: tick, print: (s) => out.push(s), manager: "bitwarden" }); };
  calls = [];
  await expect(names("Nimbus", "Atlas")).rejects.toThrow("opened in the project Nimbus");
  expect(open()).toHaveLength(0);
  await names("atlas", "Atlas"); // the same one, written another way
  expect(out.join()).toContain("Signed in");
  // Its folder is no project: what it names is shown, and good for one time only.
  await names("", "Atlas");
  expect(out.join()).toContain("The user is asked");
  const [a] = open();
  expect(a!.site!.project).toBe("");
  expect(a!.text).toContain("Project: Atlas (only the session says so");
  for (const c of ["today", "always", "project"] as const) expect(give(a!, c)).toBe("never");
  expect(give(a!, "once")).toBe("once");
  await names("", "Atlas");
  expect(out.join()).toContain("Signed in");
  await names("", "Atlas");
  expect(out.join()).toContain("The user is asked");
});
test("the project of a session is that of the folder it was opened in, wherever its command runs", () => {
  const claude = tempDir("site-claude-"), repo = join("/", "synthetic-project", "Atlas");
  mkdirSync(join(claude, "sessions"));
  writeFileSync(join(claude, "sessions", "77.json"), JSON.stringify({ pid: 77, sessionId: "aaaa0001-1111-4222-8333-444444444444", cwd: claude }));
  writeFileSync(join(claude, "sessions", "78.json"), "{");
  expect(openedIn(ONE, claude)).toBe(claude);
  expect(projectHere(ONE, repo, claude)).toBe(""); // it went there, and is not from there
  expect(openedIn(TWO, claude)).toBeUndefined();
  expect(projectHere(TWO, repo, claude)).toBe("Atlas");
  expect(openedIn("codex-aaaa0001", claude)).toBeUndefined();
});

test("two connections on one browser create one verification and consume the confirmation once", async () => {
  const other = new Desk(undefined, directory);
  other.api.identity = () => "";
  other.exec = async () => "{}";
  const retry = () => signin(other, ["tab1", "--why", "retry"], () => ONE, { here: "Atlas", run, wait: tick });
  const origin = "https://" + HUB.host;
  try {
    page = { success: true, data: { needs: true, origin } };
    const [first, second] = await Promise.allSettled([go(), retry()]);
    expect(first).toMatchObject({ status: "rejected", reason: expect.objectContaining({ message: expect.stringContaining("waits for the user") }) });
    expect(second).toMatchObject({ status: "rejected", reason: expect.objectContaining({ message: expect.stringContaining("running") }) });
    expect(open()).toHaveLength(1);
    expect(calls).toHaveLength(1);
    const id = open()[0]!.id;
    decide(desk, id, "yes", "tab");
    await expect(go({ me: TWO })).rejects.toThrow("Another session");
    page = { success: true, data: { alreadySignedIn: true, origin } };
    const check = go();
    await expect(retry()).rejects.toThrow("running");
    expect(await check).toContain("original site");
    expect(calls).toHaveLength(2);
    expect(calls[1]).toContain(origin);
    expect(desk.get<Ask>("ask:" + id)?.verification?.checked).toBe(true);
  } finally { other.db.close(); }
});

for (const state of ["open", "yes"] as const) test("an abandoned " + state + " verification expires without polling and never grants another owner access", async () => {
  at(BANK);
  await go();
  give(open()[0]!, "once");
  result = { success: true, data: { needs: true } };
  await expect(go()).rejects.toThrow("waits for the user");
  const id = open()[0]!.id;
  if (state === "yes") decide(desk, id, "yes", "tab");
  later(30 * MIN);
  const count = calls.length;
  await expect(go({ me: TWO })).rejects.toThrow("expired");
  expect(calls).toHaveLength(count);
  expect(decide(desk, id, "yes", "tab")).toBe(false);
  later(DAY);
  expect(await go({ me: TWO })).toContain("The user is asked");
  expect(open()).toHaveLength(1);
  expect(open()[0]!.site?.at).toEqual(BANK);
  expect(calls.filter(c => !c.includes("--check"))).toHaveLength(1);
});

test("a delayed browser response cannot finish an expired verification", async () => {
  const origin = "https://" + HUB.host;
  page = { success: true, data: { needs: true, origin } };
  await expect(go()).rejects.toThrow("waits for the user");
  const id = open()[0]!.id;
  decide(desk, id, "yes", "tab");
  later(29 * MIN);
  page = { success: true, data: { alreadySignedIn: true, origin } };
  await expect(signin(desk, ["tab1", "--why", "check"], () => ONE, {
    here: "Atlas", run: async args => { later(MIN); return run(args); },
  })).rejects.toThrow("no longer active");
  expect(desk.get<Ask>("ask:" + id)?.verification?.checked).toBeUndefined();
});

test("a redirect cannot present a challenge as belonging to the approved site", async () => {
  await go();
  give(open()[0]!, "once");
  result = { success: true, data: { needs: true, url: "https://" + OTHER.host + "/private" } };
  await expect(go()).rejects.toThrow("not confirmed");
  expect(open()).toHaveLength(0);
});

test("missing tools give installation steps without trying another manager", async () => {
  const args = ["tab1", "--why", "check"];
  const options = { here: "Atlas", installed: () => false, run, wait: tick, print: () => {} };
  await expect(signin(desk, args, () => ONE, { ...options, manager: "bitwarden" })).rejects.toThrow(/Tools.*bitwarden-use/);
  expect(calls).toHaveLength(0);
  await signin(desk, args, () => ONE, { ...options, manager: "1password" });
  expect(calls[0]).toContain("--1password");
  await expect(signin(desk, args, () => ONE, { ...options, manager: "1password",
    run: async () => ({ code: 127, stdout: "", stderr: "private" }),
  })).rejects.toThrow(/Tools.*chrome-use/);
});

test("a stalled check loses its lock and cannot release its replacement", async () => {
  page = { success: true, data: { needs: true, origin: "https://" + HUB.host } };
  const paused = () => {
    let resume!: () => void;
    const gate = new Promise<void>(resolve => { resume = resolve; });
    const task = signin(desk, ["tab1", "--why", "check"], () => ONE, {
      here: "Atlas", run: async args => { await gate; return run(args); },
    });
    return { task, resume };
  };
  const stale = paused();
  later(11 * MIN);
  const fresh = paused();
  stale.resume();
  await expect(stale.task).rejects.toThrow("expired");
  await expect(go()).rejects.toThrow("running");
  expect(open()).toHaveLength(0);
  fresh.resume();
  await expect(fresh.task).rejects.toThrow("waits for the user");
  expect(open()).toHaveLength(1);
});

test("a late yes after midnight does not extend yesterday's verification deadline", async () => {
  page = {success:true,data:{needs:true,origin:"https://"+HUB.host}};
  await expect(go()).rejects.toThrow("waits for the user");
  const id=open()[0]!.id;
  later(2*DAY);
  decide(desk,id,"yes","tab");
  const before=calls.length;
  await expect(go()).rejects.toThrow("waits for the user");
  expect(calls.length).toBe(before+1);
  expect(open()[0]!.id).not.toBe(id);
});
