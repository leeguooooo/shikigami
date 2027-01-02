// `shikigami oncall app`: the desktop app's side of on-call (docs/oncall.md, "The Mac app"). The app starts it as
// a child and talks over the pipe, one JSON per line. What a switch does, and what has to be confirmed first, is
// decided by perform(), as on the on-call tab. The app only gets a question and hands its ID back.
import { dm } from "../../deliver.ts";
import { maintenance } from "../oncall-apps.ts";
import type { Step } from "../step.ts";
import type { BackField } from "../back.ts";
import { chooseVoice, chosenPath, dropVoice, fileStamp, voiceCandidates, voiceOf, type Candidate, skillsStamp } from "../../voice.ts";
import { createHash, randomUUID } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, realpathSync, statSync, writeFileSync, writeSync } from "node:fs";
import { cpus, homedir, loadavg, userInfo } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { version } from "../../../package.json";
import { running, Sessions, spotOf, systemDeps, Trouble, typed, type Spot } from "../../sessions/index.ts";
import { ensureKeeper } from "../../sessions/put-away.ts";
import { changePuts, readPuts } from "../../sessions/put-state.ts";
import { inProject, projectOf, type Doing } from "../../sessions/history.ts";
import { ocsHome } from "../../store.ts";
import { meets, OUR_APP } from "../../signed-parent.ts";
import { selfCommand } from "../../idle.ts";
import { reaches } from "../../sessions/put-state.ts";
import { forgetShell } from "../../shell-env.ts";
import { cliRunner } from "../run.ts";
import { withHabits, handedTo, hangs, pollerPath, readState, removeWatch } from "../../wake.ts";
import { nextTime, Unclear } from "../../when.ts";
import { draft } from "../../draft.ts";
import { larkCalendar, why } from "./calendar.ts";
import { AppTrouble } from "../app-trouble.ts";
import { redact } from "../../report.ts";
import { knownNames, withoutNames } from "../../report-names.ts";
import { chatPlatform } from "../index.ts";
import { FIRST_AI, home, receiverRunning, type Desk } from "./oncall.ts";
import { CHAT_APPS, chatApp, detectLang, localeOf, type ChatApp } from "../../i18n.ts";
import { keepCurrent, readLate, updateView } from "../../auto-update.ts";
import { keepCounted } from "../../stats.ts";
import { program } from "../../brew.ts";
import { agreedRuns, openAsks, decide, dropDrafts, marks, toChat, waitsFor, heavy, yesAtOnce, type Ask } from "./oncall-ask.ts";
import { cardLine, cardOf, traitsIn } from "./card.ts";
import { delegateWords, settingOf, settings, wishes, type Person, type Scope } from "./oncall-delegate.ts";
import { confirmText } from "../side-deputy.ts";
import { handoverAct, handoverView } from "./handover.ts";
import { lately, leaveView } from "./leave-back.ts";
import { leaveAct, leavePage } from "./leave-app.ts";
import { answerAsking, askingChats, dropAsking } from "./asked-of-me.ts";
import { Works } from "../oncall-works.ts";
import { askTry, endTry, startTry, tryNow, tryView } from "../try-one.ts";
import { momentPanel, toggleMoments } from "../moments.ts";
import { answersNow, answerView, askAnswer, dropAnswer, goAnswer, lineView, pressAnswer, sendLine, shutFor, stopLine, UNDO_MS, undoAnswer } from "../answer.ts";
import { awakeView, keepAwake } from "../awake.ts";
import { calledBy } from "../greetings.ts";
import { dropWaiting, waitingView, waitOf, wantWaiting } from "../waiting.ts";
import { LastSaid, type Wanted } from "../last-said.ts";
import { endedAfter, endings, missedOne, stepsOf, type Ending } from "../trace.ts";
import { carry, claim, forget as endGiving, givingOf, givings, note as noteGiving, openFor, type Giving, type Opening } from "../give.ts";
import { moveDeps, moveHost, moveMatter } from "../move.ts";
import { bothIn, isSides, listed, pickOf, question, settle, type Both } from "../sides.ts";
import { chatView } from "../../things.ts";
import { taskSession } from "../../sessions/task.ts";
import { liveAddresses } from "../../wake-cli.ts";
import { circleOf, placedAtWork } from "./people.ts";
import { like } from "../named.ts";
import { job, jobPrompt, keep, type Job } from "../job.ts";
import { change as changeTalk, entries as talkEntries, MAX_SAID, press, say as sayTo, talkView, type Part as TalkPart, type Press } from "../talk.ts";
import { LETTERS } from "../../choices.ts";
import { Phones, sessionAsks } from "./oncall-phone.ts";
import { codeView } from "./wait-code.ts";
import { oldAi } from "../../ai-old.ts";
import { answerTab, MAX_ANSWER } from "./answer-tab.ts";
import { finish, lines, seenAwaits, unasked, waits, type Seen } from "./board.ts";
import { doubts, readings } from "./reading.ts";
import { cancel, clockText, everyText, type Followed, halted, move, otherTimes, skip, words as followWords } from "./followup.ts";
import { who } from "../../live.ts";
import { roster } from "./oncall-absent.ts";
import { forApp, hasId, isTitle, unnamed } from "./no-ids.ts";
import { serviceLabel, showOnCall, touchBar } from "./oncall-bar.ts";
import { heldSince, tryAppAgain } from "./by-app.ts";
import { schtasks, taskName } from "./oncall-task.ts";
import { plain, type Folk, type Hit } from "./oncall-menu.ts";
import { shutOf } from "../shut.ts";
import { pausable, perform, type Act, type Panel, type Paused } from "./oncall-controls.ts";
import { alone, back, callOff, done, followed, give, handed, macId, NoShift, reachNow, take, took, type Cover, type Reach } from "./shift.ts";
import { chatLink, exec, jump, openChat, type Exec } from "./oncall-jump.ts";
import type { Target } from "./oncall-policy.ts";
import { copy, type Locale } from "./oncall-view.ts";
import { agent, goesOn, howIn, project, sessionFor, sessionInTerminal, sessionWith, setWish, talkOf, WISH_MAX, workCommand } from "./oncall-session.ts";
import { confirmCommand, noProject, unconfirmed } from "./room.ts";
import { deskDir } from "./desk.ts";
import { addressOf, reopenable } from "./reopen.ts";
import { keptAddress, type ChatSession } from "../../sessions/address.ts";
import { binding } from "./routing.ts";
import { readTab, showTab, tabOf, type FarTab } from "./rex-far.ts";
import { readTabs, rexBlockOf, type Tabs } from "./tabs.ts";
import { EVERYBODY } from "./trust.ts";
import { learning, paused as held, RULES, type Rule } from "./know.ts";
import { askMore, befriend, friendsAgain, friendTrouble } from "./friends.ts";
import { goOn, hurry, recount, sweep, unsweep, type SideApp } from "./sweep.ts";
import { signInScript } from "../../confined.ts";
import { leftIn } from "./left.ts";
import { People, peopleView, type Contact, type Shown } from "./people-view.ts";
import { appOf, keyOf } from "./people.ts";
import { libraryPersonRef, libraryRequest, type LibraryPerson, type LibraryRequest } from "../phone-library.ts";
import { answerPair } from "./family-pairs.ts";
import { editPeople, phoneAct, type PhoneAct, type PhoneChange } from "./phone-edit.ts";
import { folk, folks } from "./folks.ts";
import { BESIDE, today } from "./free.ts";
import { agenda } from "./agenda.ts";
import { larkSetup } from "./lark-setup.ts";
import { saysUnreached, unreached } from "./login.ts";
import { larkLogin } from "./scopes.ts";
import { isMarked, opening, without } from "../../mark.ts";
import { chatVoices, fitsVoice, setChatVoice, type ChatVoice } from "../../chat-voice.ts";
import { ChatLearner, learningHere, noteLearning } from "./chat-learn.ts";
import { below, notesPath, usual } from "../../reply-style.ts";
import { shownMarks } from "./mark.ts";
import { groupLimit, isLimit, ownLimit, setGroupLimit, usedUp } from "./wechat-limit.ts";
import { looser, noteBack, noteOrigin, origins, type Origin, type Origins } from "../../origin.ts";
import { FOLLOW, HERE, isHere, putRule, ruleNow, usualOf } from "./rule-now.ts";
import { endPermit, permits } from "./permits.ts";
import { canShare, Shares } from "./oncall-same.ts";
import { guarded, isSite, Sites, type Choice } from "./site-grants.ts";
import { letsIn, shutInbound } from "./inbound.ts";
import { MANNERS, mannerOf, setManner, type Manner } from "./manner.ts";
import { shareOf } from "./share.ts";
import { facesDir, facesOf, lookAtFaces, type Want } from "./faces.ts";
import { choose } from "./notify.ts";
import { ASK_COMMAND, Recommended, type Programs } from "../../recommended.ts";
import { dropPlugin, knownPlugins, outcomes, type Known, type Outcome } from "../../plugins.ts";
import { setSpare, spareOf, spareSince } from "../../ai-spare.ts";
import { AI_NAME, AIS, choiceOf, choose as chooseAi, envFor, firstOf, permit, programOf, refused, SERVED, sessionAi, setSorter, type Ai, type AiId, type FoundAi } from "../../ai.ts";
import { forgetEmptyModels, MODELS_COMMAND, type Models } from "../../ai-models.ts";
import { spent } from "../../ai-use.ts";
import { smallOf } from "../../confined.ts";
import { LEVELS, levelOf, setLevel } from "../../triage.ts";
import { Notices } from "./oncall-notices.ts";
import { pulseOf } from "./oncall-pulse.ts";
import { atMac, locked } from "../../presence.ts";
import { ONCALL } from "../../things.ts";

export const PROTOCOL = 1;
const PUSH_MS = 3_000, FRONT_MS = 6_000, BEHIND_MS = 60_000, RUN_MS = 10_000, ROSTER_MS = 30_000, NAMES_MS = 60_000, FIRST_MS = 6_000, FOUND_MS = 60_000, SIGNING_MS = 10 * 60_000, FACES_MS = 15_000, UNNAMED_MS = 10 * 60_000, LINE_MAX = 256 * 1024;
/** Pages of recent chats looked through for a name. */
const PAGES = 4, SHOWN = 40;
/** Last messages asked for at once, and how long an answer waits for them. */
const SAID_AT_ONCE = 60, SAID_MS = 3_000;
/** As long as perform() gives a question. */
const ASK_MS = 120_000;
/** Until a session shows that it is at a job, and how long after the sentence its session is still opened. */
const STARTS_MS = 90_000, WANTED_MS = 2 * 60_000;
/** Rows a page of sessions has at most; a search finds the rest. */
const LISTED = 1_000;

/** Why nothing happened. The app has its own words for each. */
type Code = "never" | "password" | "file" | "newer" | "expired" | "gone" | "readonly" | "blocked" | "protocol" | "unknown" | "failed" | "moved" | "unsure" | "rex" | "unclear" | "seal";
const sealWords: Record<Locale, string> = {
  zh: "这件事要先登记手机才能在手机上同意。手机和 Mac 上的式神都更新到最新版，在手机的「设置」里点「登记」，再到 Mac 上核对。也可以直接在 Mac 上同意。",
  en: "To agree to this on a phone, register the phone first. Update Shikigami on both, tap Register in the phone's settings, and confirm on the Mac. You can also agree on the Mac.",
  ja: "この件をスマホで承認するには、先にスマホの登録が必要です。両方の式神を最新版にし、スマホの「設定」で「登録」を押して、Mac で確認してください。Mac で承認することもできます。",
  es: "Para aceptar esto en el móvil, primero regístralo. Actualiza Shikigami en ambos, toca Registrar en los ajustes del móvil y confírmalo en el Mac. También puedes aceptarlo en el Mac.",
};
const rewriteWords: Record<Locale, (card: string) => string> = {
  zh: (c) => "先别发这条。按下面的资料重写一遍，再用同样的办法给我看。" + (c || "这个人的资料我刚清掉了，按不了解对方来写。"),
  en: (c) => "Do not send this one. Write it anew by the notes below and show it to me the same way. " + (c || "I cleared the notes about this person: write as to somebody you do not know."),
  ja: (c) => "これは送らないでください。次の情報に合わせて書き直し、同じ方法でもう一度見せてください。" + (c || "この人の記録は消したので、よく知らない相手として書いてください。"),
  es: (c) => "No envíes este. Escríbelo de nuevo según estas notas y enséñamelo igual. " + (c || "Borré las notas de esta persona: escribe como a alguien que no conoces."),
};
/** `sparing` stands apart from the levels: a phone with an older app takes a level that it does not know for the careful one. */
const levelsShown = (levels: readonly Manner[], now: Manner) => ({
  level: levels.includes(now) && now !== "sparing" ? now : "normal", levels: levels.filter((x) => x !== "sparing"), ...(levels.includes("sparing") ? { sparing: now === "sparing" } : {}) });
/** learnt: from so many messages, while the text is as it was learnt. */
const voiced = (v: ChatVoice | undefined, here: boolean) => {
  if (!v) return {};
  // Examples that were learnt have the words of others in them: a phone gets to know how many there are, and does not go back to a text with some.
  const lines = v.text.split("\n"), own = here || !v.learnt ? lines : lines.filter((l) => !l.includes(" → ")), hidden = lines.length - own.length;
  return { voice: { text: own.join("\n"), before: here || !v.learnt || !v.before.includes(" → ") ? v.before : "", at: new Date(v.at).toISOString(), ...(hidden ? { hidden } : {}), ...(v.learnt?.at === v.at ? { learnt: v.learnt.n } : {}) } };
};
/** maybe: it was begun, and may have been done all the same. */
const NOT_THERE: Record<Locale, string> = { zh: "没送到那个会话。请到它的标签里回答", en: "It did not reach the session. Answer in its tab", ja: "セッションに届きませんでした。タブで答えてください", es: "No llegó a la sesión. Responde en su pestaña" };
class Refused extends Error { constructor(public code: Code, message: string = code, public at?: Spot, public maybe = false) { super(message); } }
/** Failed, with what the program or the chat app said. */
const because = (e: unknown): Refused => (e instanceof Refused ? e : new Refused("failed", e instanceof Error ? e.message : String(e)));
/** No answer came: whether it was done is not known. lark-cli that was stopped ends with "exit null". */
const NO_ANSWER = /time[ds]?[ -]?out|exit null|ECONNRESET|EPIPE|socket hang up|connection (?:reset|closed)|\baborted\b/i;
/** redact() breaks each @ with one, for GitHub. Here nobody is notified. */
const ZERO_WIDTH = String.fromCharCode(0x200b);
/** What the user reads under the app's own words, and the same for its log on this computer: without names, and without what was asked for. */
export function reasonOf(message: string, asked: unknown, names: () => readonly string[] = knownNames): { message: string; note: string } {
  const given: string[] = [], walk = (x: unknown): void => { if (typeof x === "string") given.push(x); else if (x !== null && typeof x === "object") Object.values(x).forEach(walk); };
  const m = (asked ?? {}) as Record<string, unknown>, act = (m.act ?? {}) as Record<string, unknown>;
  walk(Object.fromEntries(Object.entries(m).filter(([k]) => k !== "do" && k !== "id" && k !== "act" && k !== "step")));
  walk(Object.fromEntries(Object.entries(act).filter(([k]) => k !== "do")));
  // A form with several fields sends them as lines.
  const open = (typeof m.key === "string" ? m.key.split("\n") : []).map((x) => x.trim()).filter((x) => x.length > 2).reduce((s, x) => s.replaceAll(x, "[secret]"), message);
  const clean = (s: string) => redact(s).text.replaceAll(ZERO_WIDTH, "").slice(0, 2_000);
  let note = open;
  for (const g of given.sort((a, b) => b.length - a.length)) if ([...g.trim()].length > 1) note = note.replaceAll(g.trim(), "[…]");
  return { message: clean(open), note: clean(withoutNames(note, names()).text) };
}

/** When the user was told what WeChat announced on December 3, 2026 about automatic replies. Those who had connected it before are told once. */
const WECHAT_NEWS = "wechat-news";
/** Connections whose page the user does not want in the sidebar, though they stay connected. Chat apps are left out of the people instead (pp-hide). */
const ASIDE = "aside", CAN_ASIDE = ["mail", "douyin", "wecom", "front"];
/** Opens something on this Mac and changes nothing about on-call. */
const LOOKING = ["chat", "session", "open", "pin", "unpin", "rx-show"] as const;
const ACTING = ["mv-host", "mv-thing", "mv-now", "mv-no", "pause", "resume", "all", "unall", "trial", "live", "cover", "hold", "unhold", "off", "admit", "leave", "review", "direct", "limit", "level", "ch-voice", "ch-wish", "ch-back", "ch-keep", "ch-plain", "pm-end", "sm-give", "st-give", "sealed", "pl-drop", "unexcept", "ch-usual", "ch-learn", "reopen", "agree", "agree-once", "refuse", "later", "reply",
  "trust", "distrust", "trustall", "distrustall", "free", "unfree", "delegate", "nodelegate", "undelegate", "grave", "ungrave", "leave-set", "leave-end", "leave-mind", "leave-seen", "lv-note", "lv-off", "lv-mark", "lv-now", "ho-make", "ho-to", "ho-edit", "ho-send", "de-pick", "de-say", "de-drop", "tag", "rule", "right", "wrong", "learn", "readnow", "stoplearn", "forget", "retry", "connect", "begin", "first", "close", "unwatch", "mailstart", "ml-round", "ml-stop", "ml-calm", "ml-cut", "ml-dismiss", "ml-work", "ml-open", "ml-shut", "ml-gmail", "ml-note", "dt-on", "dt-off", "dt-yes", "dt-no", "dt-undo", "dt-wrote", "dt-place", "dt-noted", "fu-move", "fu-skip", "fu-cancel", "td-level", "td-keep", "td-done", "td-undone", "td-drop", "td-open", "td-shut", "td-allow", "dt-new",
  "wk-on", "wk-off",
  "dy-list", "dy-connect", "dy-signin", "dy-check", "dy-cancel", "dy-look", "dy-on", "dy-off", "dy-remove", "dy-send", "dy-dismiss", "dy-visit", "dy-open", "dy-install", "wc-on", "wc-off", "wc-look", "wc-cover", "wc-uncover", "wc-take", "wc-again", "wc-done",
  "aw-say",
  "fd-cover", "fd-uncover", "fd-level", "fd-file", "fd-unfile", "fd-repo", "fd-issue", "fd-noissue", "fd-direct", "fd-fixer", "fd-again", "fd-done", "fd-send", "fd-back",
  "pp-kin", "pp-set", "pp-link", "pp-part", "pp-unlink", "pp-move", "pp-undo", "pp-say", "pp-hand", "pp-learn", "pp-rewrite", "pp-settle", "pp-nick", "pp-mark", "pp-heir", "pp-drop", "pp-hide", "cn-aside", "pp-heard", "pp-skip", "pp-again", "in-auto", "in-hook", "in-x", "all-learn", "all-stop", "all-forget", "all-again", "all-more", "all-go", "mm-name", "mm-cut", "mm-forget", "mm-same", "mm-two", "mm-split", "mm-word", "mm-drop", "mm-keep", "nt-open", "nt-yes", "nt-no", "nt-set", "nt-test", "ai-look", "ai-set", "ai-spare", "ch-spare", "ai-small", "ai-tidy", "ai-sort", "ai-login", "rc-look", "rc-install", "rc-no", "rc-open", "vo-set", "vo-off", "bk-back", "bk-save", "bk-open", "pa-on", "pa-off", "wx-seen", "up-seen", "tr-open", "tr-one", "tr-next", "tl-list", "tl-look", "tl-install", "tl-upgrade", "tl-remove", "tl-copy", "tl-fix", "tl-guard", "tl-try", "tl-end", "tl-calm", "bd-done", "aw-seen", "dd-done", "dd-open", "wt-drop", "wt-write", "wt-send", "wt-undo", "wt-need", "moment-on", "moment-off", "gr-write", "gr-send", "gr-stop", "tk-say", "tk-hear", "tk-pick", "tk-yes", "tk-no", "tk-undo", "tk-again", "tk-work", "bg-show", "bg-again", "mw-look", "me-look", "me-start", "me-update", "me-open", "me-sync", "me-hub", "me-new", "me-connect", "me-stop", "me-calm", "me-in-look", "me-in-shut", "me-in-back", "me-in-from", "me-in-folder", "me-in-web", "me-in-paste", "me-in-read", "me-in-open", "me-in-all", "me-in-group", "me-in-one", "me-in-pick", "me-in-take", "me-in-undo", "me-rec-look", "me-rec-show", "me-rec-shut", "me-rec-one", "me-rec-all", "me-rec-open", "me-rec-read", "me-rec-stop", "me-rec-calm", "me-rec-drop", "me-rec-mine", "me-rec-skip", "me-rec-unskip", "me-rec-auto", "me-rec-local"] as const;
type Standing = { app: string; state: string; how?: string; step?: string };
type Standings = Standing[];
type Verb = (typeof LOOKING)[number] | (typeof ACTING)[number];
/** What the app asks for. It names things by ID only: everything else is looked up here. */
type Wish = { do: Verb; id: string; app: Desk["app"]; tag: string; rule: string; person: string };
/** The Douyin accounts, for the app's page of them. oncall-cli.ts hands them in: a platform does not know another one. */
export interface Accounts {
  view(): object | undefined;
  /** Those who come often: for their pictures, and for those of them whom the user took into the page of people. */
  fans?(): Contact[];
  /** Carries out a wish, or says what to ask first. What takes long goes on after the answer. */
  act(verb: string, id: string, text: string, changed: () => void): Promise<"gone" | "failed" | undefined | { name: string; detail?: string; do: () => Promise<"gone" | "failed" | undefined> }>;
}
/** What else the AI could do, for the page of tools: src/tools.ts. Handed in like the accounts. */
export interface Toolbox {
  view(l: Locale): object;
  act(verb: string, id: string, text: string, l: Locale): Promise<Awaited<ReturnType<Accounts["act"]>>>;
  changed: () => void;
  /** Reads the list before the page is opened. */
  warm?(): Promise<void>;
}
/** What reads the chat apps for the sessions, X and the hooks: ../oncall-receive.ts. Never for a paired phone. */
export interface Receiving {
  view(apps: string[]): object;
  /** False: it cannot be done. What takes long goes on after the answer. */
  act(verb: string, id: string, on: boolean): boolean;
  changed: () => void;
}
/** The notes of memory-use on the page of memory: oncall-notes.ts. */
export interface NotesPage {
  view(): object | undefined;
  act(verb: string, words: string, l: Locale): Promise<Awaited<ReturnType<Accounts["act"]>>>;
  changed: () => void;
  /** Says once that they are only on this computer. */
  remind(): Promise<void>;
  /** New recordings, once the user wants them read by themselves. */
  round?(): Promise<void>;
}
/** The copies on this Mac: oncall-backup.ts. Handed in like the accounts. */
export interface Backups { view(l: Locale): { list: { id: string; at: string }[] }; back(id: string): void; forget(): void;
  /** One file to take along, with a password. False: part of it could not be read. */
  save(path: string, password: string): Promise<boolean>;
  open(path: string, password: string, l: Locale): { at: number; detail: string; go(): void };
  /** It came from another computer, and the user was not yet asked whether that one stopped. */
  moved(): boolean }
/** The round the AI makes through the mail, for the page of it. Handed in like the accounts. */
export interface MailRound {
  view(): object | undefined;
  /** `room`: where sessions are opened. */
  act(verb: string, id: string, locale: Locale, room?: { run: Exec; cwd: () => string; /** Without Rex: in the terminal of the system. */ open?: (title: string, prompt: string, cwd: string) => Promise<boolean>; /** Instead of bringing its tab to the front here; false when it is gone. */ show?: (block: string) => Promise<boolean> }): ReturnType<Accounts["act"]>;
}
/** Dates found in messages, for the first page. Handed in like the accounts. */
export interface DatesPage {
  view(): object | undefined;
  /** What was agreed for this time, and the calendar of the chat app that it is written to. */
  within?(from: number, to: number): { plans: { title: string; at?: string; day?: string; yours: boolean; invited?: boolean }[]; book?: string };
  /** apps: those that are connected. */
  act(verb: string, id: string, text: string, locale: Locale, apps?: ChatApp[]): ReturnType<Accounts["act"]>;
}
/** What the user has to do, found in messages: todos.ts. Handed in like the accounts. */
export interface TodosPage {
  view(): object | undefined;
  act(verb: string, id: string, text: string, locale: Locale): ReturnType<Accounts["act"]>;
}
/** By what the matters of a day are put together. */
export type Split = "project" | "person" | "group";
/** The daily reports (docs/oncall.md). Handed in like the accounts, and the same for a paired phone. */
export interface DailyPage {
  /** The file was replaced: it is opened anew. */
  renew?(): void;
  /** Which is the last one, so that an app knows when to look again. */
  latest(): object | undefined;
  /** One day: the last one that has something, unless it says which. kind and key: only what is of that project, person or group, and the days it has something on. by: how the user wants the matters put together from now on. */
  view(day: string, far?: boolean, o?: { kind?: string; key?: string; by?: string; /** "week": the seven days from that one, or up to now. */ span?: string }): object;
  /** The user says that something in a report is over, or that it is not. False: it is not there. */
  mark(id: string, over: boolean): boolean;
  /** The review of a year, undefined where there is none. */
  year(year: number): object | undefined;
}
export type MemoryRange = { page: number; start: string; end: string };
/** What can be looked up again, and what belongs together (docs/memory.md). Only the phone projection may be sent to a paired phone. */
export interface MemoryPage {
  /** Prepare only. apply must reject a changed or missing target. */
  editPhone?(act: PhoneAct): PhoneChange | undefined;
  /** The file was replaced: it is opened anew. */
  renew?(): void;
  /** Matters, newest first; with a key those of that person. */
  library?(request: LibraryRequest, people: readonly LibraryPerson[]): object | undefined;
  phone?(who: string, query: string, from: number): object;
  view(who: string, history?: MemoryRange): object | undefined;
  one(id: string): object | undefined;
  /** tied: also words and projects, which only the map knows. */
  find(query: string, tied?: boolean): object;
  /** The map around one thing, or without a kind around what was in mind of late. */
  around(kind: string, ref: string): object | undefined;
  /** What the user calls a word; undefined: they do not want it; null: as it was. */
  word(ref: string, name: string | null | undefined): boolean;
  /** A sentence from what was found. It asks an AI, so only when the user asks for it. */
  answer(query: string, locale: Locale, signal: AbortSignal): Promise<object>;
  title(id: string): string | undefined;
  rename(id: string, name: string): boolean;
  unlink(id: string, kind: string, ref: string): boolean;
  forget(id: string): boolean;
  /** The user's answer to whether two are one. */
  same(pair: string, one: boolean): boolean;
  /** Takes a day out of a matter: it becomes one of its own, and is not joined to it again. */
  split(id: string, step: string): boolean;
}
type Part = { desk: Desk; act: Act };
/** The one question that is on the screen. */
type Open = { id: string; plans: string; parts: { desk: Desk; act: Act; panel: Panel }[]; work?: { at: number; do: () => Promise<void> } };
type Asked = { question: string; name: string; detail?: string; why?: string };
type Live = { id: string; name: string; project?: string; busy: boolean; silent?: true; keys: string[]; pid?: number; agent?: string; cwd?: string };

export type { Step };
/** Connecting a chat app, one Step at a time, each asked for by its name. The first is "start", and "stop" comes when the window closes. Handed in like the accounts. */
export interface Joining {
  /** What is said of it once it is connected, and a step that gets more out of it. */
  where(l: Locale): { live: boolean; about: string; more?: { label: string; next: string } };
  connect(key: string, field: string | undefined, l: Locale): Promise<Step>;
  disconnect(l: Locale): Promise<{ done: boolean; text: string }>;
  /** Signs in to the account from before, for a phone that the app on this Mac asked for a face or finger. */
  back?(field: BackField, l: Locale): Promise<Step>;
}
/** The chat apps that the app shows. One from before it said which cannot name the newer ones. */
const KNOWN: readonly string[] = ["lark", "wechat", "dingtalk"];

/** What can be done for a chat app that a click does not connect yet: oncall-apps.ts. Handed in like the accounts. */
export interface Helping {
  /** Shows the app that on-call works with; false where there is none. */
  show(app: string, chat?: string): Promise<boolean>;
  /** What Terminal has to run, where something has to be installed or set up, or signed in to again. */
  setup(app: string, l: Locale, state?: string): string | undefined;
}

export interface Deps {
  now: () => number;
  /** Gives a chat or a matter to another session; left out: move.ts and a terminal. */
  give?: { host: typeof moveHost; matter: typeof moveMatter; open: Opening };
  /** Not where something is only tried out. */
  help?: Helping;
  /** Not where something is only tried out. */
  join?: Record<string, Joining>;
  /** May the program that started this change something? Asked again before every change. */
  mayAct: () => Promise<boolean>;
  run: Exec;
  /** Lets the running service know, and the status bar. */
  running: () => boolean;
  touched: () => void;
  /** Sets the service up; on a home made for tests without starting one. */
  prepare?: () => Promise<void>;
  tabs: () => Tabs;
  hasRex: () => boolean;
  /** Shows a tab of another Mac here; the real one when absent. */
  showTab?: (tab: FarTab, join?: string) => ReturnType<typeof showTab>;
  /** Every session on this Mac; made when first asked for. */
  sessions: () => Sessions;
  /** What a session is about and does now, from its transcript; and a look at the names of the tabs. */
  doing?: (owner: string) => Doing | undefined;
  names?: () => Promise<void>;
  /** The sessions that Claude Code's own check stopped. */
  blocked?: () => Seen["blocked"];
  /** Sessions that said they wait for the user. */
  awaits?: () => Promise<Seen["blocked"]>;
  accounts?: Accounts;
  /** What waits in WeCom, for the page of it. */
  wecom?: Accounts;
  /** The front desk of groups: oncall-front.ts. */
  front?: Accounts;
  round?: MailRound;
  dates?: DatesPage;
  todos?: TodosPage;
  /** Chat apps that the user has the App do without for now. */
  skipped?: readonly string[];
  /** Where every chat app stands; asks their programs. */
  apps?: (told: (s: Standing) => void) => Promise<Standings>;
  daily?: DailyPage;
  memory?: MemoryPage;
  notes?: NotesPage;
  backup?: Backups;
  /** Not where something is only tried out. */
  tools?: Toolbox;
  /** What the programs on this computer say. May take long. */
  ask?: () => Promise<Programs>;
  /** Which models the user can choose in each of them. May take longer still. */
  models?: () => Promise<Models>;
  /** What is recommended with Shikigami: src/recommended.ts. */
  extras?: Pick<Recommended, "look" | "view" | "install" | "no">;
  /** Which programs it works with are here: oncall-works.ts. */
  works?: Pick<Works, "look" | "view">;
  /** What became of plugin runs: src/plugins.ts. */
  outcomes?: (ids: string[]) => Outcome[];
  /** The plugins the user added, and taking one off the list. */
  plugins?: { list(): Known[] | undefined; drop(name: string): boolean };
  /** Whether Claude takes in messages without a yes, and the way back. */
  inbound?: { on(): boolean; off(): boolean };
  receiving?: Receiving;
}

const text = (x: unknown, max = 200): string => (typeof x === "string" && x.length <= max ? x : "");
/** A time shown as hours and minutes: the minute by which it has come. */
const clockMinute = (at?: number): string | undefined => (at === undefined ? undefined : iso(Math.ceil(at / 60_000) * 60_000));
const iso = (at: unknown): string | undefined => (typeof at === "number" && at > 0 ? new Date(at).toISOString() : undefined);

/** A row shows the first line of a request: with what they wrote there, not only that they wait. */
export const firstLine = (text: string): string => text.replace(/([:：])\n> /, (_, c: string) => (c === ":" ? ": " : c));

/** Whose account it is, for another Mac of the user to tell that it is the same one. In Lark the user has another id in every app of their own, and the same chat with themselves. */
function whose(d: Desk): string {
  const id = d.app === "lark" ? d.get<string | null>("self") : d.plan()?.owner;
  return id ? createHash("sha256").update(d.app + ":" + id).digest("hex").slice(0, 16) : "";
}

export class AppSession {
  private question?: Open;
  /** The app's language. On-call keeps its own for the tab and for Lark. */
  private locale?: Locale;
  private turn: Promise<unknown> = Promise.resolve();
  private live: Live[] = [];
  /** Everybody that ocs knows, also who cannot be woken. Undefined before the first look. */
  private there: Set<string> | undefined;
  private names = new Map<string, string>();
  private found = new Map<string, { at: number; items: Hit[]; token?: string }>();
  private finding = new Map<string, Promise<void>>();
  private files = new Map<string, string | null>();
  /** Every wish that may have changed something ends here. */
  changed: () => void = () => {};
  /** Set for the app's own window, which can pair phones. */
  phones?: Phones;
  /** Set for the app's own window, where the user can agree to a kind of work (oncall-same.ts). */
  shares?: Shares;
  /** The same for signing in to websites (site-grants.ts). */
  sites?: Sites;
  /** Set for an app that shows notifications, on this Mac. */
  notices?: Notices;

  constructor(private desk: Desk, private deps: Deps) { this.people = new People(desk, () => this.known(), () => deps.now(), (key) => this.met.get(key)); }

  /** The desks of chat apps that are set up. */
  private get desks(): Desk[] { return [this.desk, ...this.desk.others].filter((d) => d.plan()); }
  /** Where the chat apps stand, as last looked at. */
  private standing: Standings = [];
  /** Why connecting Lark did not work, in the words of its set-up. */
  private unlinked = "";
  async lookAtApps(): Promise<void> {
    // One that takes long keeps nothing back about the others.
    if (this.deps.apps) this.standing = await this.deps.apps((s) => { this.standing = [...this.standing.filter((x) => x.app !== s.app), s]; }).catch(() => this.standing);
    if (await this.deps.mayAct()) this.startWithDrafts();
  }
  /** Connected, and yet it cannot be read for a while: nobody is answered there. A lost sign-in has a state of its own. */
  private sideTrouble(app: string): { state: "trouble"; how: string } | undefined {
    const desks = this.desk.others.filter((x) => x.app === app && x.plan()), x = this.standing.find((s) => s.app === app), out = x?.state === "signin";
    // Of two accounts one can be signed out while the other goes on, so that is said by name.
    const named = desks.filter((d) => d.label);
    if (out && named.length < 2) return undefined;
    if (app === "lark" && this.unreached()) return { state: "trouble", how: unreached(this.lang()) };
    const why = desks.flatMap((d) => { const how = this.failing(d); return how ? [(d.label ? d.label + ": " : "") + how] : []; });
    if (why.length === 0 && out && x?.how) why.push(named[0]!.label + ": " + x.how);
    return why.length > 0 ? { state: "trouble", how: named.length < 2 ? why[0]! : why.join(" · ") } : undefined;
  }
  /** Why it could not be read for a while. */
  private failing(d: Desk): string | undefined {
    const how = d.get<string | null>("error"), since = d.get<number | null>("failing");
    return how && since && this.deps.now() - since >= 2 * 60_000 ? how : undefined;
  }
  /** Lark cannot be read because it does not answer. That says nothing about the sign-in. */
  private unreached(): boolean { return this.fault() === "lark" && saysUnreached(this.desk.get("error") || this.desk.get("commandError")); }
  private apps() {
    const fault = this.fault();
    return CHAT_APPS.filter((app) => this.knows.includes(app)).map((app) => {
      if (this.deps.skipped?.includes(app)) return { app, connected: false, state: "skipped" };
      const connected = this.desks.some((d) => d.app === app), x = this.standing.find((s) => s.app === app) ?? this.desk.get<Standing | null>("standing:" + app), how = (app === "lark" && !connected && this.unlinked) || x?.how;
      return { app, connected, ...this.sideTrouble(app) ?? { state: app === "lark" && connected ? (fault === "lark" ? "signin" : "ready") : x?.state ?? (connected ? "ready" : "unclear"), ...(how ? { how } : {}), ...(x?.step ? { step: x.step } : {}) },
        // Read anew each time: what was looked up last may be from before the upgrade, or from during it.
        ...(app === "wechat" && x && x.state !== "missing" && x.state !== "unfit" && maintenance() ? { step: "held" } : {}) };
    });
  }
  /** Where somebody who started in the app stands: "extras" (what is recommended with Shikigami), "app", "ai", "chats", "done", or "" for everybody else. */
  first(): string { return this.desk.get<string>("first-use") ?? ""; }
  /** Sets the service up from the app, where it never was. What is set up already is left as it is. */
  private async begin(): Promise<undefined> {
    if (this.desk.isSetUp()) return undefined;
    await (this.deps.prepare ?? (async () => { await this.deps.run(...(selfCommand() as [string, ...string[]]), "lark", "oncall", "prepare"); }))();
    if (!this.desk.isSetUp()) throw new Refused("failed", "On-call could not be set up");
    this.desk.set("begun", this.deps.now());
    // An app from before it had that step shows the chat apps for it.
    await this.lookAround();
    this.desk.set("first-use", this.deps.extras?.view(this.lang()).items.length ? "extras" : "app");
    await this.lookAtApps();
    this.changed();
    return undefined;
  }
  private step(to: string): undefined {
    if (!this.first() || !["extras", "app", "ai", "chats", "done", ""].includes(to)) throw new Refused("gone");
    this.desk.set("first-use", to || null);
    if (to === "done") startTry(this.desk, this.deps.now()); else endTry(this.desk);
    this.changed();
    return undefined;
  }
  /** Whoever started in the app gets drafts first, in each chat app from the moment it is connected. */
  private startWithDrafts(): void {
    if (typeof this.desk.get("begun") !== "number") return;
    for (const d of this.desks) {
      if (d.get("begun-trial") === true) continue;
      const p = d.plan();
      if (!d.trial() && !p.allSince && Object.keys(p.targets).length === 0) d.setTrial(true);
      d.set("begun-trial", true);
    }
  }
  /** The user went to sign in somewhere until then. Somebody looks at this window for it to show. */
  private signing = 0;
  get waits(): boolean { return this.deps.now() < this.signing; }
  /** Opens what the user has to sign in to, or sets it up. Once that is done it shows as connected by itself. */
  private async lead(app: Desk["app"], stuck = false): Promise<void> {
    const at = this.apps().find((a) => a.app === app) as Standing | undefined, state = at?.state, help = this.deps.help;
    if (!help || state === "ready" || at?.step === "held") return;
    // Opening it helps only where nothing but the sign-in is missing, and not when that failed.
    if (stuck || state !== "signin" || ["code", "renew", "copy", "finish", "account", "repair"].includes(at?.step ?? "") || !(await help.show(app))) {
      const script = help.setup(app, this.locale ?? detectLang(), state);
      if (script === undefined) return;
      if ((await this.inTerminal(app + "-setup.command", script)) === null) throw new Refused("failed");
    }
    this.signing = this.deps.now() + SIGNING_MS;
  }
  /** Lark is signed in to first, and set up with the next click. The service finds the others by itself. */
  private async connect(app: Desk["app"], stuck = false): Promise<undefined> {
    await this.lookAtApps();
    if (app !== "lark") await this.lead(app, stuck);
    const state = this.standing.find((s) => s.app === app)?.state;
    this.unlinked = "";
    // The step before this told it, with a tick to give.
    if (app === "wechat" && state === "missing") this.desk.set(WECHAT_NEWS, this.deps.now());
    if (app === "lark" && !this.desk.plan()) {
      if (state === "missing" || state === "signin") { if ((await this.setUpLark()) === null) throw new Refused("failed"); }
      else try { await this.desk.configure(); } catch (error) { this.unlinked = error instanceof Error ? error.message.slice(0, 200) : ""; this.changed(); throw new Refused("failed", this.unlinked); }
    }
    this.startWithDrafts();
    this.changed();
    return undefined;
  }
  /** Terminal shows what is fetched, and has the links that the browser needs. */
  private setUpLark(): Promise<string | null> { return this.inTerminal("lark-setup.command", larkSetup(this.locale ?? detectLang(), process.env.PATH ?? "/usr/bin:/bin")); }
  private plans(): string { return this.desks.map((d) => d.ref + " " + d.plan().epoch).join("\n"); }
  /** chat: with two accounts in the app, the one it belongs to. */
  private on(app: Desk["app"], chat = ""): Desk {
    const d = this.desks.find((x) => x.app === app && x.holds(chat));
    if (!d) throw new Refused("gone", app + " is not set up");
    return d;
  }

  /** The app is in front, or its panel is open. One from before this never says so, and counts as in front. */
  front = true;
  private beatAt = 0;
  private beatFor = "";
  /** Every PUSH_MS: whether the app gets a new snapshot. Mostly nothing changed, and to find that out is all the work: so not every time, and seldom while nobody looks. A new request, a fault or a pause goes out at once. */
  beat(): void {
    const now = this.deps.now(), what = this.fault() + !!this.desk.get("paused") + openAsks(this.desk).map((a) => " " + a.id + (a.later ?? "")).join("") + this.desks.map((d) => answersNow(d, now)).join() + tryNow(this.desk, now);
    if (this.front) wantWaiting(this.desk, now);
    if (what === this.beatFor && now >= this.beatAt && now - this.beatAt < (this.front ? FRONT_MS : BEHIND_MS)) return;
    this.beatAt = now;
    this.beatFor = what;
    this.changed();
  }
  /** Answers one line. Never throws. */
  async handle(line: string): Promise<object> {
    let id: unknown = null, asked: unknown;
    try {
      if (line.length > LINE_MAX) throw new Refused("unknown", "Too long");
      const m = JSON.parse(line) as Record<string, unknown>;
      if (typeof m !== "object" || m === null) throw new Refused("unknown");
      asked = m;
      id = typeof m.id === "number" || typeof m.id === "string" ? m.id : null;
      switch (m.do) {
        case "phone-edit": {
          const ask = await this.phoneEdit(m.act);
          return ask ? { id, ask } : { id, ok: {} };
        }
        case "hello":
          this.greeting++;
          this.phoneWritable = false;
          this.withPeople = m.people === true && m.protocol === PROTOCOL;
          this.far = m.far === true;
          this.withFolks = m.folks === true && m.protocol === PROTOCOL;
          this.seals = m.seal === true;
          this.sealsSoon = m.seal === "soon";
          return { id, ok: await this.hello(m.protocol, m.locale, m.apps, m.cards) };
        case "join": return { id, ok: await this.join(m) };
        case "find": return { id, ok: { items: await this.find(chatApp(m.app), m.scope === "group" ? "group" : "person", text(m.query)) } };
        case "folk": return { id, ok: await this.folk(chatApp(m.app), text(m.query)) };
        // Read only, and without what a phone does not get: see folks.ts.
        case "phone-library": {
          const page = this.deps.memory;
          if (!this.withFolks || this.withPeople || !page?.library) throw new Refused("unknown");
          const request = libraryRequest(m);
          if (!request) throw new Refused("unknown");
          let ok;
          try {
            const people = this.everybody().map(({ id, name, sides }) => ({ id, name, sides: sides.map(({ key }) => ({ key })) }));
            ok = page.library(request, people);
          } catch { throw new Refused("failed"); } // Local errors may include paths.
          if (!ok) throw new Refused("gone");
          return { id, ok };
        }
        case "phone-memory": {
          const page = this.deps.memory;
          if (!this.withFolks || this.withPeople || !page?.phone) throw new Refused("unknown");
          // A malformed filter must never turn into an unfiltered page.
          if ((m.key !== undefined && (typeof m.key !== "string" || m.key.length > 200)) ||
              (m.query !== undefined && (typeof m.query !== "string" || m.query.length > 100)) ||
              (m.from !== undefined && (typeof m.from !== "number" || !Number.isSafeInteger(m.from) || m.from < 0))) throw new Refused("unknown");
          const key = text(m.key, 200);
          // The phone knows a merged person's ID. Matters are indexed by account.
          const who = key ? this.everybody().find(p => p.id === key)?.sides[0]?.key : "";
          if (who === undefined || (key && !who)) throw new Refused("gone");
          return { id, ok: page.phone(who, text(m.query, 100), Number(m.from)) };
        }
        case "folks": {
          const view = peopleView(this.desk, this.known(), this.deps.now(), this.locale);
          const page = folks(view.people as Shown[], text(m.query, 100), text(m.circle, 10), Number(m.from));
          return { id, ok: { ...page, ...(view.counted.state === "done" ? { often: view.counted.often } : {}) } };
        }
        case "person": {
          const all = this.everybody(), key = text(m.key, 200), phone = this.withFolks && !this.withPeople;
          const card = phone && /^card-[a-f0-9]{24}$/.test(key) ? all.find(p => libraryPersonRef(p.id) === key) : undefined;
          const got = folk(all, card?.id ?? key, phone && m.details === true);
          if (!got) throw new Refused("gone");
          return { id, ok: got };
        }
        case "said": return { id, ok: await this.said(m.chats) };
        case "steps": {
          if (!this.withPeople) throw new Refused("unknown");
          await this.allowed();
          const x = this.listed((d, c) => d.app === text(m.app) && c === text(m.chat))[0];
          if (!x) throw new Refused("gone");
          return { id, ok: { items: (await stepsOf(x.desk, x.target, this.deps.now())).map((s) => ({ ...s, at: iso(s.at) })) } };
        }
        case "act": {
          const got = await this.act(m.act);
          return got === undefined ? { id, ok: {} } : "question" in got ? { id, ask: got } : { id, ok: got };
        }
        case "sessions": return { id, ok: await this.past(text(m.query), m.all === true) };
        case "daily":
          if (!this.deps.daily) throw new Refused("unknown");
          return { id, ok: this.deps.daily.view(text(m.day, 10), !this.withPeople, { kind: text(m.kind, 10), key: text(m.key, 200), by: text(m.by, 10), span: text(m.span, 10) }) };
        case "year": {
          const got = this.deps.daily?.year(Number(m.year));
          if (!got) throw new Refused("unknown");
          return { id, ok: got };
        }
        case "free": return { id, ok: await this.calendars(m.ids, m.keep === true) };
        case "agenda": return { id, ok: await this.agenda(m) };
        case "draft": {
          if (!this.withPeople) throw new Refused("unknown");
          const here = Date.parse(text(m.at));
          return { id, ok: draft(text(m.text), this.deps.now(), Number.isNaN(here) ? undefined : here) };
        }
        case "taken": return { id, ok: { titles: await this.taken(Date.parse(text(m.at))) } };
        case "memory": {
          const memory = this.deps.memory;
          if (!memory || !this.withPeople) throw new Refused("unknown");
          if (m.answer === true) { this.asking?.abort(); this.asking = new AbortController(); return { id, ok: await memory.answer(text(m.query), this.locale ?? localeOf(this.desk.get("locale")), this.asking.signal) }; }
          if (m.history !== undefined) {
            const h = m.history as Partial<MemoryRange> | null;
            if (!h || typeof h.page !== "number" || !Number.isSafeInteger(h.page) || h.page < 0 ||
                typeof h.start !== "string" || typeof h.end !== "string" || (m.who !== undefined && text(m.who) !== m.who)) throw new Refused("unknown");
            const got = memory.view(text(m.who), { page: h.page, start: h.start, end: h.end });
            if (!got) throw new Refused("unknown");
            return { id, ok: got };
          }
          const mid = m.around as { kind?: unknown; ref?: unknown } | undefined;
          const got = mid !== null && typeof mid === "object" ? memory.around(text(mid.kind), text(mid.ref, 400)) : typeof m.matter === "string" ? memory.one(text(m.matter)) : text(m.query).trim() !== "" ? memory.find(text(m.query), m.map === true) : memory.view(text(m.who));
          if (!got) throw new Refused("gone");
          return { id, ok: got };
        }
        case "phones":
          if (!this.phones) throw new Refused("unknown");
          await this.allowed();
          await this.phones.told(m.now);
          return { id, ok: {} };
        case "same":
          if (!this.shares) throw new Refused("unknown");
          await this.allowed();
          this.shares.told(m.list);
          this.changed();
          return { id, ok: {} };
        case "sites":
          if (!this.sites) throw new Refused("unknown");
          await this.allowed();
          this.sites.told(m.list);
          this.changed();
          return { id, ok: {} };
        case "notified": this.notices?.told(m.notice, m.how); return { id, ok: {} };
        case "front": { const was = this.front; this.front = m.on !== false; if (this.front && !was) { this.changed(); if (this.waitsAi) void this.lookAtSigningAi(); } return { id, ok: {} }; }
        case "confirm": await this.confirm(m.question); return { id, ok: {} };
        case "shift": return { id, ok: await this.inTurn(() => this.shift(m)) };
        default: throw new Refused("unknown");
      }
    } catch (error) {
      const known = error instanceof Refused ? error.code : error instanceof Trouble ? (error.code === "args" ? "failed" : error.code) : error instanceof SyntaxError ? "unknown" : "failed";
      const at = this.withPeople && (error instanceof Refused || error instanceof Trouble) ? error.at : undefined;
      const said = error instanceof Error && !(error instanceof SyntaxError) ? error.message : ""; // a syntax error quotes the line, which may hold a key
      const maybe = (error instanceof Refused && error.maybe) || NO_ANSWER.test(said) ? { maybe: true } : {};
      if (known !== "failed" || said === "" || said === known) return { id, error: known, ...(at ? { at } : {}), ...maybe, message: said.slice(0, 200) };
      return { id, error: known, ...(at ? { at } : {}), ...maybe, ...reasonOf(said, asked) };
    }
  }

  /** Said again when the app changes its language. */
  async hello(protocol: unknown, locale?: unknown, apps?: unknown, cards?: unknown) {
    if (protocol !== PROTOCOL) throw new Refused("protocol", "This is protocol " + PROTOCOL);
    if (typeof locale === "string" && Object.hasOwn(copy, locale)) this.locale = locale as Locale;
    this.cards = Array.isArray(cards) ? cards.filter((c): c is string => typeof c === "string") : undefined;
    this.knows = Array.isArray(apps) ? apps.filter((a): a is string => typeof a === "string") : KNOWN;
    const greeting = this.greeting;
    const may = await this.deps.mayAct();
    if (greeting === this.greeting) this.phoneWritable = this.phone && may;
    return { protocol: PROTOCOL, version, can: [...LOOKING, ...(may ? ACTING : [])] };
  }

  /** One at a time: two clicks must not both act on the plan as it was before. */
  private inTurn<T>(work: () => Promise<T>): Promise<T> {
    const next = this.turn.then(work, work);
    this.turn = next.catch(() => {});
    return next;
  }

  /** The kinds of cards of the assistant that the app can show. One before 0.36 does not say. */
  cards: readonly string[] | undefined;
  private knows = KNOWN;
  private readonly shows = (d: Desk): boolean => this.knows.includes(d.app);
  /** A key is taken only from the app's own window, and shows up in no answer. */
  private async join(m: Record<string, unknown>): Promise<object> {
    const to = Object.hasOwn(this.deps.join ?? {}, text(m.app)) ? this.deps.join![text(m.app)]! : undefined, l = this.locale ?? detectLang();
    if (!this.withPeople || to === undefined) throw new Refused("unknown");
    await this.allowed();
    if (m.step === "where") return to.where(l);
    if (m.step === "back") return this.back(text(m.app), to, text(m.field), l);
    if (m.step !== "connect" && m.step !== "disconnect") throw new Refused("unknown");
    // Most steps change nothing yet, and somebody scanning a code must not wait for whatever else is under way.
    if (m.step === "connect") {
      let got: Step;
      try { got = await to.connect(text(m.key, 2_000), text(m.field, 20), l); } catch (e) { throw because(e); }
      if (got.done) await this.inTurn(async () => { await this.lookAtApps(); this.changed(); });
      return got;
    }
    return this.inTurn(async () => {
      let got: object;
      try { got = await to.disconnect(l); } catch (e) { throw because(e); }
      await this.lookAtApps();
      this.changed();
      return got;
    });
  }
  /** Asked for by the app on this Mac alone, once a phone signed for it: app/pair/seal.go. A phone itself never gets here. */
  private async back(app: string, to: Joining, field: string, l: Locale): Promise<Step> {
    if (!this.inFront || !to.back || (field !== "begin" && field !== "wait" && field !== "stop")) throw new Refused("unknown");
    if (field === "begin") {
      const c = this.apps().find((x) => x.app === app);
      if (!c?.connected || c.state !== "signin") throw new Refused("gone");
    }
    let got: Step;
    try { got = await to.back(field, l); } catch (e) { throw because(e); }
    if (got.done) await this.inTurn(async () => { await this.lookAtApps(); this.changed(); });
    return got;
  }
  private people: People;
  /** Only for an app with a page of them, never for a phone: its greeting is written anew without this. */
  withPeople = false;
  /** It can ask for people one page at a time, as a phone does. */
  private withFolks = false;
  private greeting = 0;
  private phoneWritable = false;
  private get phone(): boolean { return this.withFolks && !this.withPeople && !this.far; }
  /** A phone, and the app on this Mac can take what it signed (app/pair/seal.go). */
  private seals = false;
  /** The same, but no phone was registered yet: a tap does as it always did, and the phone offers to register. */
  private sealsSoon = false;
  private sealed(a: Ask): void { if (this.seals && heavy(a)) throw new Refused("seal", sealWords[this.lang()]); }
  /** The app is on another Mac of the user: it gets the same, but for what is done in front of this one. */
  far = false;
  private get inFront(): boolean { return this.withPeople && !this.far; }
  /** What one snapshot has read already. Nothing changes while it is made, and to look a chat up in all of it anew for every name took most of the time. */
  private read?: { status: Map<Desk, ReturnType<Desk["status"]>>; rooms: Map<Desk, ReturnType<Desk["rooms"]>>; wake?: ReturnType<typeof readState>; tabs?: Tabs; giving?: Giving[] };
  private statusOf(d: Desk): ReturnType<Desk["status"]> {
    const had = this.read?.status.get(d);
    if (had) return had;
    const s = d.status();
    this.read?.status.set(d, s);
    return s;
  }
  private roomsOf(d: Desk): ReturnType<Desk["rooms"]> {
    const had = this.read?.rooms.get(d);
    if (had) return had;
    const r = d.rooms();
    this.read?.rooms.set(d, r);
    return r;
  }
  private wake(): ReturnType<typeof readState> { return this.read ? (this.read.wake ??= readState()) : readState(); }
  private tabs(): Tabs { return this.read ? (this.read.tabs ??= this.deps.tabs()) : this.deps.tabs(); }
  /** Who comments on Douyin is not somebody the user knows. Of them only those are here whom the user moved or set something for;
   * who is noted or linked comes with a name of their own. */
  private known(): Contact[] {
    const moved = { ...this.desk.get<object | null>("circles"), ...placedAtWork(this.desk) }, marks = shownMarks()?.people ?? {};
    return [...this.contacts().map((c) => ({ key: keyOf(c.app, c.id), app: c.app, name: c.name })), ...this.fans().filter((f) => Object.hasOwn(moved, f.key) || Object.hasOwn(marks, f.key))];
  }
  private everybody() { return peopleView(this.desk, this.known(), this.deps.now(), this.locale).people as Shown[]; }
  private fans(): Contact[] { return this.deps.accounts?.fans?.() ?? []; }
  /** Which session is at which chat, and with whom. No messages and no words from them. */
  private web() {
    const now = this.deps.now(), state = this.wake(), tabs = this.tabs(), members = this.desk.party?.members() ?? [];
    const live = (owner: string) => this.live.find((l) => l.keys.includes(owner.toLowerCase())), idOf = (owner: string) => live(owner)?.id ?? owner;
    const contacts = this.known(), matters = new Map<string, { chat: string; name: string; group: boolean; session: string; kind: "follows" | "waits" | "topic"; last: number; who?: string }>();
    const put = (chat: string, owner: string, kind: "follows" | "waits" | "topic", last: number, group: boolean, title = "", peer?: string) => {
      const session = idOf(owner), k = session + "@" + chat, old = matters.get(k), who = group ? undefined : peer ?? this.target(this.desk, chat)?.peer, named = this.nameOf(this.desk, chat);
      const name = title || (named === chat ? "" : named) || contacts.find((c) => c.key === who)?.name || "";
      if (old) { old.last = Math.max(old.last, last); old.name ||= name; old.who ??= who; if (kind === "follows") old.kind = kind; return; }
      matters.set(k, { chat, name, group, session, kind, last, ...(who ? { who } : {}) });
    };
    for (const m of members) put(m.chat, m.owner, "follows", 0, true, m.title);
    const followed = new Set(members.map((m) => m.chat)), pass = new Map<string, { from: string; to: string }>();
    for (const w of state.watches) if (w.expires > now && w.owner !== ONCALL) {
      put(w.chat, w.owner, w.sole ? "follows" : "waits", w.answered ?? w.created, followed.has(w.chat) || (w.p2p !== true && w.sole === undefined && this.target(this.desk, w.chat)?.scope !== "person"), w.sole?.name, w.sole?.peer);
      const from = w.sole?.from;
      if (from !== undefined && idOf(from) !== idOf(w.owner)) pass.set(from + ">" + w.owner, { from: idOf(from), to: idOf(w.owner) });
    }
    for (const [chat, x] of Object.entries(state.topics ?? {})) if (now - x.at < 30 * 60_000) put(chat, x.owner, "topic", x.at, false);
    const list = [...matters.values()], ids = new Set([...list.map((m) => m.session), ...[...pass.values()].flatMap((p) => [p.from, p.to]), ...this.live.map((l) => l.id)]);
    return { sessions: [...ids].map((id) => { const l = live(id); const d = this.doing(id), code = this.sessionCode(id); return { id, name: this.sessionName(id), ...(code !== this.sessionName(id) ? { code } : {}), ...(d?.text ? { doing: d.text, ...(d.stale ? { since: iso(d.at) } : {}) } : {}), ...(d?.last ? { last: iso(d.last - (d.last % 60_000)) } : {}), project: l?.project ?? "", open: l !== undefined, busy: l?.busy === true, canOpen: l !== undefined || tabs[id] !== undefined }; }),
      matters: list.map(({ last, ...m }) => ({ ...m, last: iso(last) })), pass: [...pass.values()] };
  }
  /** The other person of a direct Lark chat, as far as it is known here. */
  private peerOf(chat: string): string | undefined { return this.target(this.desk, chat)?.peer ?? this.wake().watches.find((w) => w.chat === chat && w.sole?.peer)?.sole?.peer; }
  private whoIn(d: Desk, chat: string): string | undefined {
    if (d === this.desk) return this.peerOf(chat);
    const peer = this.target(d, chat)?.peer;
    return peer === undefined ? undefined : keyOf(d.app, peer);
  }
  /** Looks for a few pictures, for the app's own window only. */
  async lookAtFaces(): Promise<void> {
    if (!this.withPeople || this.far || !this.desk.isSetUp() || !(await this.deps.mayAct())) return;
    const known = this.known(), fans = this.fans(), url = new Map(fans.flatMap((c) => (c.face ? [[c.key, c.face] as const] : [])));
    const seen = peopleView(this.desk, known, this.deps.now(), this.locale).people as { accounts: { key: string; name: string }[] }[];
    // Those the user talks to come first, as they are sorted.
    const want: Want[] = [...new Map([...seen.flatMap((p) => p.accounts), ...fans].map((a) => [a.key, a])).values()].filter((a) => appOf(a.key) === "lark" || appOf(a.key) === "wechat" || url.has(a.key)).map((a) => ({ key: a.key, name: a.name, ...(url.has(a.key) ? { url: url.get(a.key)! } : {}) }));
    const tabs = this.deps.tabs(), wechats = this.desks.filter((d) => d.app === "wechat" && d.api.pictures), groups = (this.desks.flatMap((d) => this.chats(d, tabs)) as { id: string; scope: string }[]).filter((c) => c.scope === "group").map((c) => c.id);
    for (const m of this.web().matters) if (m.group) groups.push(m.chat);
    for (const a of sessionAsks(this.desk)) if (a.message_for && a.message_for.title === undefined && !this.peerOf(a.message_for.chat)) groups.push(a.message_for.chat);
    if (await lookAtFaces(this.desk, { api: async (...args) => { if (!this.desk.plan()) throw Error("Lark is not connected"); return this.desk.api.get(...args); }, ...(wechats.length > 0 ? { wechat: async (ids) => { const all = new Map<string, string>(); for (const d of wechats) { const own = new Set([...ids].filter((i) => d.holds(i))), got = own.size > 0 || wechats.length === 1 ? await d.api.pictures!(own) : new Map<string, string>(); if (!got) return undefined; for (const [k, v] of got) all.set(k, v); } return all; } } : {}), fetch, now: this.deps.now, on: () => true, rest: () => Bun.sleep(250) }, want, [...new Set(groups)])) this.changed();
  }
  /** Whether on-call would answer there if no session had the chat. */
  private covers(d: Desk, chat: string, person: boolean): boolean {
    const p = d.plan(), kept = d.get<Paused | null>("paused");
    return !p.excluded.includes(chat) && (p.targets[chat] !== undefined || kept?.targets[chat] !== undefined || (person && (p.allSince > 0 || kept?.all === true)));
  }
  private addressIn(owner: string | undefined): string { return owner ? this.live.find((l) => l.keys.includes(owner.toLowerCase()))?.id ?? owner : ""; }
  private stateIn(d: Desk) { return d === this.desk ? this.wake() : d.wake(); }
  /** Who has the chat as a whole: a session, on-call, or nobody. One that only waits for an answer there has its matter. */
  private hostOf(d: Desk, chat: string, person: boolean): string {
    const v = chatView(this.stateIn(d), d.app, chat, null, this.deps.now()), m = this.member(d, chat);
    const owner = handedTo(this.stateIn(d), chat, this.deps.now())?.owner ?? (v.host && "session" in v.host ? v.host.session : m && (m.party || v.things.length === 0) ? m.owner : undefined);
    // A closed session is opened again by the next message, so the chat stays with it. One that cannot be has nothing any more.
    const there = owner !== undefined && (this.live.some((l) => l.keys.includes(owner.toLowerCase())) || reopenable(this.tabs()[owner]));
    return there ? this.addressIn(owner) : this.covers(d, chat, person) ? "oncall" : "";
  }
  /** That, the matters of single sessions, and what is on its way to another one. A phone gets no words of anybody. */
  private hosted(d: Desk, chat: string, group: boolean, end?: Ending): object {
    const things = chatView(this.stateIn(d), d.app, chat, null, this.deps.now()).things, giving = this.read ? (this.read.giving ??= givings(this.desk, this.deps.now())) : givings(this.desk, this.deps.now()), by = this.hostOf(d, chat, !group);
    const way = (kind: Giving["kind"], id: string) => {
      const g = giving.find((x) => x.kind === kind && x.app === d.app && x.id === id);
      if (!g) return {};
      if (kind === "host" && g.state === "trouble" && ((end && end.at > g.at && ["sent", "quiet", "you", "trouble"].includes(end.is)) || endedAfter(d, chat, g.at))) return {};
      return { giving: { to: g.to, state: g.state, ...(g.why ? { why: g.why } : {}) } };
    };
    return { ...(by ? { by } : {}), ...way("host", chat), ...(d.app === "slack" && group ? { fixed: true } : {}),
      ...(things.length > 0 ? { things: things.map((t) => ({ id: t.id, session: this.addressIn(t.session), ...(t.waits ? { waits: t.waits } : {}), since: iso(t.since), ...way("thing", t.id), ...(this.withPeople ? { title: t.title, ...(t.asked ? { asked: t.asked } : {}) } : {}) })) } : {}) };
  }
  /** A list of sessions tells those without a title apart by where they run, which AI it is, and since when. */
  private untitled(l: Live): object | undefined {
    if (isTitle(this.sessionName(l.id))) return undefined;
    const at = this.began.get(l.id + " " + l.pid);
    return { untitled: true, agent: l.agent ?? "", ...(at ? { began: iso(at) } : {}), ...(l.cwd && !inProject(l.cwd) ? { project: "" } : {}) };
  }
  private began = new Map<string, number>();
  /** Since when they run. Asked once for each. Windows has no ps. */
  private async lookAtStarts(): Promise<void> {
    const of = (l: Live) => l.id + " " + l.pid, all = new Set(this.live.map(of));
    for (const k of this.began.keys()) if (!all.has(k)) this.began.delete(k);
    const fresh = this.live.filter((l) => l.pid && !this.began.has(of(l)) && !isTitle(this.sessionName(l.id)));
    if (fresh.length === 0 || process.platform === "win32") return;
    const now = this.deps.now(), out = await this.deps.run("ps", "-o", "pid=,etime=", "-p", fresh.map((l) => l.pid).join(",")).catch(() => null);
    for (const m of (out ?? "").matchAll(/^\s*(\d+)\s+(?:(\d+)-)?(?:(\d+):)?(\d+):(\d+)\s*$/gm)) {
      const l = fresh.find((x) => x.pid === Number(m[1]));
      if (l) this.began.set(of(l), now - (((Number(m[2] ?? 0) * 24 + Number(m[3] ?? 0)) * 60 + Number(m[4])) * 60 + Number(m[5])) * 1000);
    }
  }
  /** The sessions on this Mac that a chat can go to. A phone gets what the user calls the project. */
  private crew(): object[] {
    const asks = new Map<string, string>([...this.awaits, ...this.blocked].map((x) => [addressOf(x.id), x.text]));
    return this.live.map((l) => { const q = asks.get(l.id); return { id: l.id, name: this.sessionName(l.id), project: l.project ?? "", ...this.untitled(l), state: q !== undefined ? "waiting" : l.busy ? "working" : "idle", ...(q && this.withPeople ? { asks: q } : {}) }; });
  }
  /** Gives a chat, or a matter in it, to another session, to a new one, or back to on-call. Says who had it, to undo it with. */
  private async give(verb: "mv-host" | "mv-thing" | "mv-now" | "mv-no", w: Wish, to: string): Promise<Asked | object | undefined> {
    if (verb === "mv-now" || verb === "mv-no") {
      const kind = w.tag === "thing" ? "thing" as const : "host" as const, g = givingOf(this.desk, { kind, app: w.app, id: w.id });
      if (!g) throw new Refused("gone");
      if (verb === "mv-no") { if (g.state === "opening") throw new Refused("gone"); endGiving(this.desk, g); this.done(); return undefined; }
      if (g.state !== "after" || !claim(this.desk, g)) throw new Refused("gone");
      return this.give(kind === "thing" ? "mv-thing" : "mv-host", { ...w, person: "now" }, g.to);
    }
    if (to !== "" && to !== "oncall" && to !== "new" && !this.live.some((l) => l.id === to)) throw new Refused("gone", "That session is not running");
    const G = this.deps.give, matter = G?.matter ?? moveMatter, host = G?.host ?? moveHost;
    const failed = (e: unknown) => (e instanceof Refused ? e : new Refused("unclear", e instanceof Error ? e.message : ""));
    const kind = verb === "mv-thing" ? "thing" as const : "host" as const;
    const spot = kind === "host" ? { d: this.on(w.app, w.id), chat: w.id } : this.desks.filter((d) => d.app === w.app).flatMap((d) => { const t = this.stateIn(d).things?.[w.id]; return t && d.holds(t.chat) ? [{ d, chat: t.chat, owner: t.owner }] : []; })[0];
    if (!spot || (kind === "thing" && (to === "" || to === "oncall"))) throw new Refused("gone");
    const { d, chat } = spot, member = this.member(d, chat), target = this.target(d, chat);
    if (!member && !target && kind === "host") throw new Refused("gone");
    const person = (member?.scope ?? target?.scope) === "person", covers = this.covers(d, chat, person), name = this.nameOf(d, chat);
    if (d.isShut(chat) || (d.app === "slack" && !person)) throw new Refused("failed");
    const whole = this.hostOf(d, chat, person), had = "owner" in spot ? this.addressIn(spot.owner as string) : whole === "oncall" ? "" : whole, from = had || (covers ? "oncall" : "");
    if (to === from) return { from };
    // On-call again, or nobody.
    if (to === "" || to === "oncall") {
      const release = async () => {
        if (!member) return;
        if (member.party) { if (!d.leaveChat(chat, member.owner ?? "")) throw new Refused("gone"); return; }
        try { await host(d.app, chat, null, moveDeps(d.app, this.lang())); } catch (e) { throw failed(e); }
      };
      if (to === "" || covers) { await release(); endGiving(this.desk, { kind, app: d.app, id: chat }); this.done(); return { from }; }
      const start: Act = { do: "start", target: target ?? { chat, name, scope: person ? "person" : "group", since: 0, ...(member && "peer" in member && typeof member.peer === "string" ? { peer: member.peer } : {}) } };
      // Nobody answers there without the session: that begins on-call, and is asked first.
      const plans = this.plans(), pending = givingOf(this.desk, { kind, app: d.app, id: chat });
      return this.wonder(name, "cover", async () => {
        await this.allowed();
        if (this.plans() !== plans) throw new Refused("expired");
        // First: should this fail, the session still has the chat.
        const panel = (await perform(d, { do: "ask", name, then: start }, undefined, this.deps.now()))!;
        await perform(d, start, panel, this.deps.now());
        await release();
        // Supersede only the old queued handoff or failure, never a newer choice.
        if (pending && pending.state !== "opening") claim(this.desk, pending);
        this.done();
      });
    }
    const g: Giving = { kind, app: d.app, chat, id: w.id, to, from: had, state: "opening", at: this.deps.now(), ...(kind === "host" && d === this.desk && !person && !member?.party ? { group: name } : {}) };
    // Somebody from private life, whose chat a session of work would read.
    const who = person ? this.whoIn(d, chat) : undefined;
    if (had === "" && to !== "new" && w.person === "" && who !== undefined && circleOf(this.desk, who) === "life") return this.wonder(name, "life", async () => { await this.allowed(); await this.give(verb, { ...w, person: "ok" }, to); });
    // It is at work, maybe on an answer there: that one goes out first.
    if (had !== "" && w.person !== "now" && this.live.find((l) => l.id === had)?.busy) { noteGiving(this.desk, { ...g, state: "after" }); this.done(); return { from, later: true }; }
    const move = async (x: Giving) => (x.kind === "thing" ? matter(x.app, x.id, x.to, moveDeps(x.app, this.lang())) : host(x.app, x.chat, x.to, moveDeps(x.app, this.lang()), x.group));
    if (to !== "new") { try { await move(g); } catch (e) { throw failed(e); } endGiving(this.desk, g); this.done(); return { from }; }
    if (givingOf(this.desk, g)?.state === "opening" && this.deps.now() - givingOf(this.desk, g)!.at < 2 * 60_000) throw new Refused("failed", "It is opening already");
    noteGiving(this.desk, g);
    this.done();
    const own = had && this.deps.tabs()[had]?.start?.cwd, open = G?.open ?? { start: (title, task, dir) => taskSession(title, task, dir, process.env), live: () => liveAddresses(process.env) };
    // It takes as long as Claude Code needs to start: the row says so meanwhile.
    void carry(this.desk, g, async (x) => { const at = await openFor(name, [...(own ? [own] : []), project(this.desk), deskDir(process.env)], this.lang(), open); await move({ ...x, to: at }); endGiving(this.desk, x); }, () => this.deps.now()).then(() => this.done());
    return { from, later: true };
  }
  private last = new LastSaid(() => this.deps.now());
  /** The chats of the list that are meant, with what it takes to read them. */
  private listed(meant: (d: Desk, chat: string) => boolean): Wanted[] {
    const tabs = this.deps.tabs();
    return this.desks.filter(this.shows).flatMap((d) => (this.chats(d, tabs) as { id: string; name: string; scope: Target["scope"]; last?: string }[]).filter((c) => meant(d, c.id)).map((c): Wanted => {
      const w = waitOf(d, c.id), peer = c.scope === "person" ? this.target(d, c.id)?.peer ?? w?.peer ?? (d.app === "telegram" ? c.id : undefined) : undefined;
      return { desk: d, target: { chat: c.id, scope: c.scope, name: c.name, ...(peer ? { peer } : {}) }, news: Math.max(Date.parse(c.last ?? "") || 0, w?.at ?? 0, w?.mine ?? 0) };
    }));
  }
  /** The last thing said in the chats in sight. Never for a phone, and only of chats that the list has. */
  private async said(asked: unknown): Promise<object> {
    if (!this.withPeople || !Array.isArray(asked)) throw new Refused("unknown");
    await this.allowed();
    const ids = new Set(asked.slice(0, SAID_AT_ONCE).map((x: { app?: unknown; id?: unknown } | null) => text(x?.app) + " " + text(x?.id)));
    const want = this.listed((d, chat) => ids.has(d.app + " " + chat));
    const got = await this.last.look(want, SAID_MS);
    // One left out is still being read.
    return { items: want.flatMap(({ desk, target }, i) => { const x = got[i]; return x === undefined ? [] : [{ app: desk.app, id: target.chat, last: x && { ...x, at: iso(x.at) } }]; }) };
  }
  /** Sends a message that waits for a yes back to its session: to be written anew by what is noted about that person now. */
  private async rewrite(id: string): Promise<object> {
    const a = sessionAsks(this.desk).find((x) => x.id === id), who = a?.message_for && this.peerOf(a.message_for.chat);
    if (!a || !who) throw new Refused("gone");
    await this.allowed();
    const l = localeOf(this.desk.get("locale")), line = cardLine(cardOf(traitsIn(this.desk.db), who, this.deps.now()), [], l);
    if (!decide(this.desk, id, "words", "tab", rewriteWords[l](line), this.deps.now())) throw new Refused("gone");
    this.changed();
    return {};
  }
  /** Whether the user's chat with somebody in an app beside Lark is read to learn about them. */
  private async study(key: string, on: boolean): Promise<object> {
    const app = appOf(key), id = key.slice(app.length + 1), side = this.desk.others.find((d) => d.app === app && d.holds(id));
    if (app === "lark" || (on && !side)) throw new Refused("gone");
    const is = (t: Target) => t.scope === "person" && (t.peer ?? t.chat) === id;
    // WeChat has one ID for the person and the chat, the others have two.
    const seen = [...this.found].flatMap(([k, f]) => (k.startsWith((side?.ref ?? app) + " person") ? f.items : [])).find(is);
    let name: string | undefined;
    // Not noted yet, but shown by find() in the app.
    try { name = this.people.name(key); } catch { name = seen?.name; }
    if (name === undefined) throw new Refused("gone");
    // Only the name is known: it has to be exactly one contact.
    let chat = id, peer: string | undefined;
    if (on && (id.startsWith("@") || app !== "wechat")) {
      const had = app === "wechat" ? undefined : [...Object.values((side!.plan() as { targets: Record<string, Target> } | undefined)?.targets ?? {}), ...side!.rooms().map((r) => r.target)].find(is) ?? seen;
      try { ({ chat, peer } = had ?? (await side!.api.resolve("person", name))); } catch (e) { throw because(e); }
      if (!id.startsWith("@") && (peer ?? chat) !== id) throw new Refused("failed"); // somebody else of that name
    }
    if (chat.endsWith("@chatroom")) throw new Refused("gone");
    befriend(this.desk, { key, chat, name, ...(peer !== undefined && peer !== chat ? { peer } : {}) }, on, this.deps.now());
    this.changed();
    return {};
  }
  /** Gives a chat to another session, after a yes: that one is woken for it from then on. */
  private hand(chat: string, to: string): Asked {
    const m = this.web().matters.find((x) => x.chat === chat && x.kind === "follows") ?? this.web().matters.find((x) => x.chat === chat), s = this.live.find((l) => l.id === to);
    if (!m || !s || m.session === to) throw new Refused("gone");
    return this.wonder(m.name || chat, "", async () => {
      await this.allowed();
      const member = this.desk.party?.members().find((x) => x.chat === chat);
      if (member) { if (!this.desk.party!.transfer(chat, member.owner, to)) throw new Refused("gone"); }
      else if (m.group || (await this.deps.run(...(selfCommand() as [string, ...string[]]), "lark", "handoff", chat, "--to", to)) === null) throw new Refused("failed", undefined, undefined, true); // stopped after ten seconds, or refused
      this.changed();
    }, s.name + (s.project ? " · " + s.project : ""));
  }
  /** How many messages an hour go out in a chat: those of on-call, or of the session that follows it. Nothing where nobody counts them. */
  private hourly(d: Desk, chat: string, followed: boolean, stopped = true): { most: number | null; until?: number } | undefined {
    if (followed && d === this.desk) { const x = d.party?.hourly?.(chat); return x && { most: x.limit, ...(x.until === undefined ? {} : { until: x.until }) }; }
    // On-call and the session of a WeChat group share one count. In the other apps a session has none.
    if (followed && !(d.app === "wechat" && chat.endsWith("@chatroom"))) return undefined;
    const full = stopped ? usedUp(d, chat) : undefined;
    return { most: groupLimit(d, chat), ...(full ? { until: full.until } : {}) };
  }
  private allow(app: Desk["app"], chat: string, to: string): undefined {
    if (to !== "" && !isLimit(to)) throw new Refused("unknown");
    const d = this.on(app, chat), member = this.member(d, chat), n = to === "" ? null : Number(to);
    if ((!member && !this.target(d, chat)) || !this.hourly(d, chat, !!member)) throw new Refused("gone");
    const was = member && d === this.desk ? d.party!.hourly?.(chat)?.limit ?? null : ownLimit(d, chat);
    if (member && d === this.desk) d.party!.allow?.(chat, n);
    else setGroupLimit(d, chat, n);
    noteOrigin({ rule: "limit", chat, was, now: n, by: "user" }, process.env, this.deps.now());
    this.done();
  }
  /** What the user can choose from for a chat. A session that follows one has its own number, and hears all of it if they want. */
  private levels(scope: string, followed: boolean): readonly Manner[] { return MANNERS.filter((x) => (x !== "casual" && x !== "sparing") || (scope === "group" && !followed)); }
  private behave(app: Desk["app"], chat: string, to: string): undefined {
    const d = this.on(app, chat), member = this.member(d, chat), scope = member?.scope ?? this.target(d, chat)?.scope;
    if (scope === undefined) throw new Refused("gone");
    const level = this.levels(scope, !!member).find((x) => x === to);
    if (level === undefined) throw new Refused("unknown");
    setManner(d, chat, level);
    if (!member) setGroupLimit(d, chat, null); // the number of the level, until another is chosen
    this.done();
  }
  /** How the user writes in one chat, or what they want there. Empty: as everywhere, or nothing. */
  private speak(app: Desk["app"], chat: string, to: unknown, voice: boolean): undefined {
    const d = this.on(app, chat), member = this.member(d, chat);
    if ((!member && !this.target(d, chat)) || (!voice && member)) throw new Refused("gone");
    // One that is too long is refused, never taken for an empty one.
    if (typeof to !== "string" || (voice ? !fitsVoice(to) : to.length > WISH_MAX)) throw new Refused("unknown");
    if (voice) setChatVoice(chat, to, process.env, this.deps.now());
    else {
      const was = d.get<string | null>("note:" + chat) ?? "";
      setWish(d, chat, to);
      noteOrigin({ rule: "wish", chat, was, now: to.trim(), by: "user" }, process.env, this.deps.now());
    }
    this.done();
  }
  /** What a session set in a chat: taken back, or kept as the user's own. Only while it still holds. */
  private settleRule(app: Desk["app"], chat: string, rule: string, keep: boolean): undefined {
    const d = this.on(app, chat), now = isHere(rule) ? ruleNow(d, rule, chat) : undefined, o = now === undefined || !isHere(rule) ? undefined : origins()(rule, chat, now);
    if (!isHere(rule) || o?.by !== "session") throw new Refused("gone");
    if (keep) noteOrigin({ rule, chat, was: o.now, now: o.now, by: "user" }, process.env, this.deps.now());
    else { putRule(d, rule, chat, o.was); noteBack(rule, chat, true); }
    this.done();
  }
  /** What a session follows a group by goes back to the usual, by the user. */
  private usualRule(app: Desk["app"], chat: string, rule: string): undefined {
    const d = this.on(app, chat), follow = FOLLOW.find((r) => r === rule), was = follow && ruleNow(d, follow, chat);
    if (!follow || was === undefined || was === usualOf(follow)) throw new Refused("gone");
    putRule(d, follow, chat, usualOf(follow));
    noteOrigin({ rule: follow, chat, was, now: usualOf(follow), by: "user" }, process.env, this.deps.now());
    this.done();
  }
  /** How a session follows a group. The wish is only shown there: the session got it with the group. What it is told stays on this Mac. */
  private followed(chat: string): object | undefined {
    const r = this.desk.party?.followed?.(chat, this.lang(), this.stateIn(this.desk));
    return r && { ...r, ...(this.withPeople ? {} : { told: "" }), wish: this.desk.get<string | null>("note:" + chat) ?? "" };
  }
  /** What is allowed until it is taken back. */
  private allowances(): object[] {
    return permits(this.desk, this.deps.now(), () => this.deps.inbound?.on() ?? false).map(({ owners, at, until, last, ...p }) => ({ ...p, who: owners.map((o) => this.sessionName(o)).join(", "), ...(at ? { at: iso(at) } : {}), ...(until ? { until: iso(until) } : {}), ...(last ? { last: iso(last) } : {}) }));
  }
  /** Who set what is not the default in this chat. by "": nobody noted it, as before there were notes. */
  private setBy(d: Desk, chat: string, of: Origins): object {
    const shown = (o: Origin | undefined) => (o ? { by: o.by, ...(o.who ? { who: this.sessionName(o.who) } : {}), at: iso(o.at) } : { by: "" });
    const state = this.stateIn(d), all = HERE.flatMap((rule) => {
      const now = ruleNow(d, rule, chat, process.env, state), o = now === undefined ? undefined : of(rule, chat, now);
      return now === undefined || (now === usualOf(rule) && o?.by !== "session") ? [] : [[rule, shown(o)] as const];
    });
    return { origins: Object.fromEntries(all) };
  }
  /** What sessions let out more of, until the user keeps it or takes it back. */
  private loosened(): object[] {
    return looser().flatMap((x) => {
      // Only the commands for a group in Lark can do that: in the other apps the user alone sets these.
      const d = this.desk;
      if (!isHere(x.rule) || ruleNow(d, x.rule, x.chat) !== x.now) return [];
      const say = (v: unknown) => (typeof v === "boolean" ? (v ? "on" : "off") : v === null ? "" : String(v));
      return [{ chat: x.chat, app: d.app, name: this.shown({ name: this.nameOf(d, x.chat) }).name, rule: x.rule, who: x.who ? this.sessionName(x.who) : "", from: say(x.looser.from), to: say(x.looser.to), at: iso(x.at) }];
    });
  }
  /** Its own, never shared: what others wrote is shown only where the user pressed for it. */
  private learner?: ChatLearner;
  /** Learns from one chat how the user writes there: "" begins, then again, use, stop, or drop and an example. */
  private learnVoice(app: Desk["app"], chat: string, what: string): undefined {
    const d = this.on(app, chat), t = this.target(d, chat), l = this.learner ??= new ChatLearner(this.desk), shown = () => { noteLearning(this.desk, l, chat, this.withPeople ? "mac" : "phone"); this.done(); };
    if (!t && !this.member(d, chat)) throw new Refused("gone");
    const to = { chat, person: t?.scope === "person" ? this.whoIn(d, chat) : undefined };
    if (what === "") {
      if (isMarked(to)) throw new Refused("unknown");
      void l.start(chat, to, t?.scope === "person" ? "direct" : "group", () => d.style(this.desk), d.byAgents(), this.lang(), shown);
    } else if (what === "again") void l.again(chat, this.lang(), shown).catch(() => {});
    else if (what === "stop") l.stop(chat);
    else if (!(what === "use" ? l.use(chat, this.deps.now()) : what.startsWith("drop ") && l.drop(chat, what.slice(5)))) throw new Refused("gone");
    shown();
  }
  /** The user's notes on how they write, or the Skill that stands for them, in the editor of this Mac. */
  private async openUsual(): Promise<undefined> {
    const v = voiceOf(process.env), path = v.state === "ok" ? v.path : notesPath(process.env);
    if (!this.withPeople || !existsSync(path)) throw new Refused("gone");
    if ((await this.deps.run("open", "-t", path)) === null) throw new Refused("failed");
  }
  /** What the page of people changes. Nothing here sends or gives trust; each answer says how to take it back. */
  private person(verb: string, a: Record<string, unknown>): object {
    const id = text(a.id), other = text(a.person), p = this.people;
    try {
      if (verb === "pp-kin") {
        if (!this.desk.db.transaction(() => answerPair(this.desk, this.everybody(), id, text(a.text))).immediate()) throw new Refused("expired");
        return {};
      }
      if (verb === "pp-say") return p.hear(text(a.text, 1_000), false, other);
      if (verb === "pp-nick") return { undo: p.nick(id, text(a.text)).undo };
      if (verb === "pp-undo") { if (!p.undo(id)) throw new Refused("expired"); return {}; }
      if (verb === "pp-mark") {
        const kind = text(a.tag), to = text(a.text);
        if (!(kind === "all" || kind === "people" || kind === "chats") || !["on", "off", ""].includes(to) || (kind === "all" && to === "")) throw new Refused("unknown");
        if (kind === "chats" && !this.desks.some((d) => this.target(d, id) || this.member(d, id))) throw new Refused("gone");
        // One person has one setting, on their card and here, unless this very chat was given its own.
        const d = kind === "chats" ? this.desks.find((x) => this.target(x, id)?.scope === "person") : undefined, who = d && shownMarks()?.chats[id] === undefined ? this.whoIn(d, id) : undefined;
        if (who !== undefined && this.known().some((c) => c.key === who)) return { undo: p.mark("people", who, to === "" ? null : to === "on").undo };
        return { undo: p.mark(kind, id, to === "" ? null : to === "on").undo };
      }
      if (verb === "pp-drop") return { undo: p.drop(id).undo };
      if (verb === "pp-hide") return { undo: p.hide(text(a.tag), text(a.text) !== "off").undo };
      if (verb === "pp-skip") return { undo: p.skip(id, other).undo };
      if (verb === "pp-again") return { undo: p.again(text(a.id, 400)).undo };
      const ids = text(a.id, 20_000).split(",").filter(Boolean).slice(0, 200);
      const not = verb === "pp-settle" ? text(a.text, 20_000).split(",").filter(Boolean).slice(0, 200) : [];
      if (ids.length + not.length === 0) throw new Refused("gone");
      const done = verb === "pp-heir" ? p.inherit(ids, other) : verb === "pp-settle" ? p.settle(ids, not, other) : verb === "pp-set" ? p.set(ids, text(a.tag), text(a.text), other || undefined) : verb === "pp-heard" ? p.heard(id, text(a.tag), other) : verb === "pp-link" ? (other ? p.link(id, other) : p.account(id, text(a.tag), text(a.text))) : verb === "pp-part" ? p.part(id, other) : verb === "pp-unlink" ? p.unlink(id) : p.move(ids, text(a.tag));
      return { undo: done.undo };
    } finally { this.done(); }
  }
  /** What the user changes on the page of memory. Forgetting asks first, as it cannot be taken back. */
  private remembered(verb: string, id: string, kind: string, words: string): Asked | undefined {
    const memory = this.withPeople ? this.deps.memory : undefined;
    if (memory && (verb === "mm-same" || verb === "mm-two")) { if (!memory.same(id, verb === "mm-same")) throw new Refused("gone"); return undefined; }
    if (memory && (verb === "mm-word" || verb === "mm-drop" || verb === "mm-keep")) { if (!memory.word(id, verb === "mm-word" ? words : verb === "mm-drop" ? undefined : null)) throw new Refused("gone"); return undefined; }
    const title = memory?.title(id);
    if (!memory || title === undefined) throw new Refused("gone");
    if (verb === "mm-forget") return this.wonder(title, "", async () => { await this.allowed(); if (!memory.forget(id)) throw new Refused("gone"); this.deps.backup?.forget(); this.changed(); });
    if (verb === "mm-split") { if (!memory.split(id, words)) throw new Refused("gone"); return undefined; }
    if (!(verb === "mm-name" ? memory.rename(id, words) : memory.unlink(id, kind, words))) throw new Refused("gone");
    return undefined;
  }
  private phoneEdit(raw: unknown): Promise<Asked | undefined> {
    const act = phoneAct(raw), greeting = this.greeting;
    if (!act || !this.phone) return Promise.reject(new Refused("unknown"));
    const at = this.deps.now();
    // The queue and the parent check may both take time. Check the greeting and deadline after both.
    const fresh = <T>(work: () => T) => this.inTurn(async () => {
      try {
        await this.allowed();
        if (greeting !== this.greeting || !this.phone || this.deps.now() - at > ASK_MS) throw new Refused("expired");
        if (!this.phoneWritable) throw new Refused("readonly");
        return work();
      } catch (error) {
        if (error instanceof Refused) throw new Refused(error.code);
        throw new Refused("failed");
      }
    });
    return fresh(() => {
      if (act.do === "pp-kin") {
        const apply = () => {
          if (!this.desk.db.transaction(() => answerPair(this.desk, this.everybody(), act.id, act.text)).immediate()) throw new Refused("expired");
          this.done();
        };
        if (act.text === "reset") {
          const people = this.everybody().filter(p => p.kinPair?.ref === act.id);
          if (people.length !== 2) throw new Refused("gone");
          return this.wonder(people.map(p=>p.name).join(" · "), "", () => fresh(apply));
        }
        apply();
        return undefined;
      }
      const memory = this.deps.memory;
      const change = act.do.startsWith("pp-") ? editPeople(act, this.people, () => this.everybody()) : memory?.editPhone?.(act);
      if (!change) throw new Refused("gone");
      const apply = () => {
        if ((act.do.startsWith("mm-") && memory !== this.deps.memory) || !change.apply()) throw new Refused("expired");
        if (act.do === "mm-forget") this.deps.backup?.forget();
        this.done();
      };
      const noNick = (act.tag === "call" || act.tag === "mention") && act.text === "-";
      if ((act.do === "pp-set" || act.do === "mm-name") && act.text && !noNick) {
        apply();
        return undefined;
      }
      return this.wonder(change.name, "", () => fresh(apply));
    });
  }
  private asking?: AbortController;
  private act(raw: unknown): Promise<Asked | { app: string; tty: string } | object | undefined> {
    const a = (raw ?? {}) as Record<string, unknown>;
    const greeting = this.greeting, verb = [...LOOKING, ...ACTING].find((v) => v === a.do);
    if (verb === undefined) return Promise.reject(new Refused("unknown"));
    const wish: Wish = { do: verb, id: text(a.id), app: chatApp(a.app), tag: text(a.tag, 16).trim(), rule: text(a.rule), person: text(a.person) };
    // Opening something takes long and does not wait for the switches.
    if (verb === "chat" || verb === "session") return this.open(wish);
    if (verb === "open") return this.resume(wish.id);
    if (verb === "rx-show") return this.showFar(text(a.text, 1_000));
    if (verb === "pin" || verb === "unpin") { this.deps.sessions().history.pin(this.deps.sessions().one(wish.id).id, verb === "pin"); return Promise.resolve(undefined); }
    if (verb.startsWith("nt-")) return this.allowed().then(() => this.notified(verb, wish.id, text(a.text)));
    // The same for a mail: it is looked for in the mailbox first.
    if (verb === "ml-work" || verb === "ml-open" || verb === "ml-gmail") return this.allowed().then(() => this.goThrough(verb, text(a.id, 2_000)));
    if (verb === "aw-say") return this.allowed().then(() => this.answerThere(wish.id, Number(wish.tag), text(a.text, MAX_ANSWER).trim()));
    if (verb === "td-open") return this.allowed().then(() => this.todo(verb, wish.id, ""));
    if (verb.startsWith("tk-")) return this.allowed().then(() => this.talk(verb, wish.id, text(a.text, MAX_SAID).trim()));
    if (verb === "mw-look") return this.allowed().then(() => { void this.deps.works?.look().then(() => this.changed()); return undefined; });
    // The switches do not wait for a tool that is looked at.
    if (verb.startsWith("tl-")) return this.allowed().then(() => this.tool(verb, wish.id, text(a.text, 100)));
    if (verb.startsWith("me-")) return this.allowed().then(async () => {
      if (!this.deps.notes || !this.withPeople) throw new Refused("unknown");
      return this.settle(await this.deps.notes.act(verb, text(a.text, verb === "me-in-paste" ? 60_000 : 1000), this.lang()));
    });
    return this.inTurn(async () => {
      await this.allowed();
      if ((greeting !== this.greeting || !this.withPeople) && (verb.startsWith("mm-") || verb.startsWith("pp-")) &&
          !(verb === "pp-mark" && a.tag === "chats") && !(verb === "pp-undo" && !this.withFolks)) throw new Refused("unknown");
      if (verb === "reopen") return this.open(wish);
      if (verb === "retry") return this.retry();
      if (verb.startsWith("mv-")) return this.give(verb as "mv-host", wish, text(a.text));
      if (verb === "begin") return this.begin();
      if (verb === "first") return this.step(text(a.text, 16));
      if (verb === "connect") return this.connect(wish.app, text(a.text, 16) === "stuck");
      this.startWithDrafts();
      if (verb === "agree-once") return this.agreeOnce(wish.id);
      if (verb.startsWith("de-")) return this.decideFor(verb, wish.id, text(a.text, 1_000).trim());
      if (verb === "reply") return this.reply(wish.id, text(a.text, 1_000).trim());
      if (verb === "close") return this.close(wish.id);
      if (verb === "unwatch") return this.unwatch(wish.id);
      if (verb.startsWith("gr-")) return this.greet(verb, text(a.text, 100_000));
      if (verb === "moment-on" || verb === "moment-off") {
        const d = this.desks.find(x => x.app === "wechat" && x.ref === wish.id);
        if (!d || !toggleMoments(d, verb === "moment-on", this.deps.now())) throw new Refused("gone");
        this.changed();
        return undefined;
      }
      if (verb === "wt-need") return this.needs(this.on(wish.app, wish.id), wish.id);
      if (verb.startsWith("wt-")) return this.onWait(verb, this.on(wish.app, wish.id), wish.id, text(a.text, 2_000).trim());
      if (verb === "bd-done") { if (!finish(this.desk, wish.id)) throw new Refused("gone"); this.changed(); return undefined; }
      if (verb === "aw-seen") { if (!seenAwaits(this.desk, this.awaits, wish.id)) throw new Refused("gone"); this.changed(); return undefined; }
      if (verb === "dd-done" || verb === "dd-open") { if (!this.deps.daily?.mark(wish.id, verb === "dd-done")) throw new Refused("gone"); this.changed(); return undefined; }
      if (verb.startsWith("mm-")) return this.remembered(verb, wish.id, wish.tag, verb === "mm-cut" ? text(a.text, 400) : text(a.text));
      if (verb === "tr-one" || verb === "tr-next") {
        if (this.first() !== "done" || !(verb === "tr-one" ? askTry(this.desk, this.deps.now()) : startTry(this.desk, this.deps.now(), true))) throw new Refused("gone");
        this.changed();
        return undefined;
      }
      if (verb === "tr-open") return this.confirmFolder();
      if (verb === "bg-show") return this.watch();
      if (verb === "bg-again") { tryAppAgain(this.desk); this.changed(); return undefined; }
      if (verb === "up-seen") { readLate(version); this.changed(); return undefined; }
      if (verb === "wk-on" || verb === "wk-off") { keepAwake(this.desk, verb === "wk-on"); this.changed(); return undefined; }
      if (verb === "wx-seen") { this.desk.set(WECHAT_NEWS, this.deps.now()); this.changed(); return undefined; }
      if (verb === "pa-on" || verb === "pa-off") { changePuts(process.env, (s) => { s.on = verb === "pa-on"; }); ensureKeeper(); this.changed(); return undefined; }
      if (verb === "ai-look") { await this.lookAtAis(); if (this.ais?.find((x) => x.id === choiceOf(process.env)?.id)?.ready) await this.aiWorks(); this.changed(); return undefined; }
      if (verb === "ai-set") return this.useAi(wish.id, text(a.text));
      if (verb === "ai-spare") return this.useSpare(wish.id, text(a.text));
      if (verb === "ch-spare") return this.spareIn(wish.app, wish.id, text(a.text));
      if (verb === "ai-small") return this.saveUp(text(a.text));
      if (verb === "ai-tidy") return this.tidyWith(wish.id, text(a.text));
      if (verb === "ai-sort") { const to = LEVELS.find((l) => l === text(a.text)); if (!to) throw new Refused("unknown"); setLevel(process.env, to); this.changed(); return undefined; }
      if (verb === "ai-login") return this.signInToAi(wish.id);
      if (verb === "cn-aside") {
        if (!this.withPeople || !CAN_ASIDE.includes(wish.id)) throw new Refused("unknown");
        this.desk.set(ASIDE, [...(this.desk.get<string[]>(ASIDE) ?? []).filter((x) => x !== wish.id), ...(text(a.text, 8) === "on" ? [wish.id] : [])]);
        this.changed();
        return undefined;
      }
      if (verb.startsWith("in-")) {
        if (!this.withPeople || !this.deps.receiving?.act(verb, wish.id, text(a.text, 8) === "on")) throw new Refused(this.withPeople ? "failed" : "unknown");
        this.done();
        return undefined;
      }
      if (verb.startsWith("rc-")) {
        if (!this.deps.extras || !this.withPeople) throw new Refused("unknown");
        if (verb === "rc-look") await this.lookAround();
        else if (verb === "rc-no") this.deps.extras.no();
        else if (verb === "rc-open") await this.openRex();
        else if (!this.deps.extras.install(text(a.text).split(" "))) throw new Refused("gone");
        return undefined;
      }
      if (verb === "bk-save" || verb === "bk-open") {
        const b = this.withPeople ? this.deps.backup : undefined, path = text(a.id, 2_000), password = text(a.text, 1_000);
        if (!b || !path) throw new Refused("unknown");
        const why = (e: unknown) => { const w = /^backup file: (\w+)/.exec(e instanceof Error ? e.message : "")?.[1]; return new Refused(w === "password" ? "password" : w === "format" ? "file" : w === "newer" ? "newer" : "failed", w ? undefined : e instanceof Error ? e.message : undefined); };
        if (verb === "bk-save") { try { await b.save(path, password); } catch (e) { throw why(e); } return undefined; }
        let got: ReturnType<Backups["open"]>;
        try { got = b.open(path, password, this.lang()); } catch (e) { throw why(e); }
        return this.wonder(new Date(got.at).toLocaleString("sv").slice(5, 16), "", async () => { await this.allowed(); try { got.go(); } finally { this.deps.daily?.renew?.(); this.deps.memory?.renew?.(); this.done(); } }, got.detail);
      }
      if (verb === "resume" && this.deps.backup?.moved()) return this.wonder("", "", async () => {
        await this.allowed();
        let failed: unknown;
        // One that is not signed in here yet does not hold up the others.
        try { for (const d of this.desks) if (d.get("paused")) try { await perform(d, { do: "resume" }, undefined, this.deps.now()); } catch (e) { failed ??= e; } } finally { this.done(); }
        if (failed) throw failed;
      });
      if (verb === "bk-back") {
        const b = this.deps.backup, c = this.withPeople ? b?.view(this.lang()).list.find((x) => x.id === wish.id) : undefined;
        if (!b || !c) throw new Refused("gone");
        return this.wonder(new Date(c.at).toLocaleString("sv").slice(5, 16), "", async () => {
          await this.allowed();
          try { b.back(c.id); this.deps.daily?.renew?.(); this.deps.memory?.renew?.(); } catch (e) { console.error(String(e).slice(0, 200)); throw /backup: gone/.test(String(e)) ? new Refused("gone") : because(e); }
          this.done();
        });
      }
      if (verb === "vo-set" || verb === "vo-off") return this.useVoice(verb === "vo-set" ? wish.id : null);
      if (verb === "pp-learn") return this.study(wish.id, text(a.text) === "on");
      // An app of before these were for every chat app names WeChat, or nothing.
      const whole: SideApp = wish.app === undefined || wish.app === "lark" ? "wechat" : wish.app;
      if (verb === "all-stop") { sweep(this.desk, false, this.deps.now(), whole); this.done(); return undefined; }
      // Counting again takes no AI. More questions today are the user's to spend.
      if (verb === "all-again") { if (!recount(this.desk, this.deps.now(), whole)) throw new Refused("gone"); this.done(); return undefined; }
      if (verb === "all-more") { if (!hurry(this.desk, whole) && !askMore(this.desk, this.deps.now())) throw new Refused("gone"); this.done(); return undefined; }
      // With an AI or a model named, that one sorts from now on, here and wherever else the small one does.
      if (verb === "all-go") { if (wish.id !== "") await this.tidyWith(wish.id, text(a.text)); if (!goOn(this.desk, whole, this.deps.now())) throw new Refused("gone"); this.done(); return undefined; }
      if (verb === "all-learn" || verb === "all-forget") {
        if (verb === "all-learn" && !this.desk.others.some((d) => d.app === whole)) throw new Refused("gone");
        return this.wonder("", "", async () => { await this.allowed(); if (verb === "all-forget") { unsweep(this.desk, whole); this.deps.backup?.forget(); } else sweep(this.desk, true, this.deps.now(), whole); this.changed(); });
      }
      if (verb === "level") return this.behave(wish.app, wish.id, text(a.text, 8));
      if (verb === "limit") return this.allow(wish.app, wish.id, text(a.text, 8));
      if (verb === "ch-usual") return this.openUsual();
      if (verb === "ch-learn") return this.learnVoice(wish.app, wish.id, typeof a.text === "string" ? a.text.slice(0, 400) : "");
      if (verb === "ch-back" || verb === "ch-keep") return this.settleRule(wish.app, wish.id, text(a.text, 8), verb === "ch-keep");
      if (verb === "ch-plain") return this.usualRule(wish.app, wish.id, text(a.text, 8));
      if (verb === "sm-give") {
        if (!this.shares) throw new Refused("readonly");
        const got = this.shares.give(wish.id, { project: text(a.project), request: text(a.request, 20_000) }, (x) => this.request(x, x.text), text(a.text, 1000), Date.parse(text(a.until)));
        if (got === "gone") throw new Refused("gone");
        if (got === "never") throw new Refused("never");
        this.done();
        return { ...got, at: iso(got.at), until: iso(got.until) };
      }
      if (verb === "sealed") { // the app has checked what the user's phone signed
        if (!this.sites) throw new Refused("readonly");
        const x = sessionAsks(this.desk).find((y) => y.id === wish.id);
        if (!x || x.site || this.stands(x) !== text(a.request, 100_000) || !decide(this.desk, x.id, "yes", "tab", undefined, this.deps.now())) throw new Refused("gone");
        this.done();
        return undefined;
      }
      if (verb === "st-give") {
        const choice = text(a.choice, 8) as Choice, seen = a.site;
        if (!this.sites) throw new Refused("readonly");
        if (!["once", "today", "always", "project"].includes(choice) || !isSite(seen)) throw new Refused("unknown");
        const got = this.sites.give(wish.id, { project: typeof a.project === "string" ? a.project : "", site: seen, request: text(a.request, 20_000) }, (x) => this.request(x, x.text), choice, choice === "today" || (choice === "project" && a.until) ? Date.parse(text(a.until)) : 0);
        if (got === "gone" || got === "never") throw new Refused(got);
        this.done();
        return got === "once" ? {} : { ...got, at: iso(got.at), ...(got.until !== undefined ? { until: iso(got.until) } : {}) };
      }
      if (verb === "pm-end" || verb === "pl-drop") {
        if (verb === "pm-end") {
          const way = this.deps.inbound;
          if (!endPermit(this.desk, wish.tag, text(a.id, 200), this.deps.now(), () => way?.on() ?? false, () => way?.off() ?? false)) throw new Refused(wish.tag === "inbound" && way?.on() ? "failed" : "gone");
          this.done();
          return undefined;
        }
        if (!this.withPeople) throw new Refused("unknown");
        const name = text(a.id, 200), known = this.deps.plugins?.list()?.some((p) => p.name === name);
        if (!known) throw new Refused("gone");
        return this.wonder(name, "", async () => { await this.allowed(); if (!this.deps.plugins!.drop(name)) throw new Refused("gone"); this.done(); });
      }
      if (verb === "unexcept") {
        const out = this.desk.trust().except?.[wish.id];
        if (!out || !this.desk.trust().all) throw new Refused("gone");
        return this.wonder(out.name, "", async () => { await this.allowed(); if (!this.desk.include(wish.id)) throw new Refused("gone"); this.done(); });
      }
      if (verb === "ch-voice" || verb === "ch-wish") return this.speak(wish.app, wish.id, a.text, verb === "ch-voice");
      if (verb === "pp-rewrite") return this.rewrite(wish.id);
      if (verb === "pp-hand") return this.hand(wish.id, wish.person);
      if (verb.startsWith("pp-")) return this.person(verb, a);
      if (verb.startsWith("ml-")) return this.goThrough(verb, wish.id);
      if (verb.startsWith("ho-")) { if (!this.withPeople) throw new Refused("unknown"); return this.settle(await handoverAct(this.desk, verb, wish.id, text(a.text, 3_000), this.deps.now)); }
      if (verb === "leave-set" || verb.startsWith("lv-")) { if (!this.withPeople) throw new Refused("unknown"); return this.settle(leaveAct(this.desk, verb, wish.id, text(a.text, 8_000), [...this.named, ...this.known()], this.locale ?? localeOf(this.desk.get("locale")), this.deps.now)); }
      if (verb.startsWith("fu-")) return this.askLater(verb, wish.id, text(a.text, 100).trim());
      if (verb.startsWith("dt-")) return this.date(verb, wish.id, text(a.text, 1_000));
      if (verb.startsWith("td-")) return this.todo(verb, wish.id, text(a.text, 16));
      if (verb.startsWith("dy-")) return this.account(this.deps.accounts, verb, wish.id, text(a.text, 1_000));
      if (verb.startsWith("fd-")) return !this.withPeople ? Promise.reject(new Refused("unknown")) : this.account(this.deps.front, verb, wish.id, text(a.text, 4_000));
      if (verb.startsWith("wc-")) return !this.withPeople ? Promise.reject(new Refused("unknown")) : this.account(this.deps.wecom, verb, wish.id, "");
      if (verb === "mailstart") {
        if ((await this.deps.run(...(selfCommand() as [string, ...string[]]), "mail", "start")) === null) throw new Refused("failed", undefined, undefined, true);
        this.changed();
        return undefined;
      }
      const { parts, name, detail } = this.parts(wish);
      return this.carryOut(parts, name, detail);
    });
  }
  /** Whether something that needs Rex offers it. Where it cannot be installed, or the user did not want it, the terminal of the system will do. */
  private offersRex(): boolean {
    const x = (this.deps.extras?.view(this.lang()).items as { id: string; state: string; declined?: boolean }[] | undefined)?.find((i) => i.id === "rex");
    return x !== undefined && x.state !== "here" && x.declined !== true;
  }
  private async chatInTerminal(d: Desk, chat: string): Promise<Asked | { app: string; tty: string } | { tab: FarTab } | undefined> {
    const kept = d.get<ChatSession | null>("session:" + chat), address = keptAddress(kept);
    if (kept && address && (this.live.some((l) => l.id === address) || (goesOn(kept) && this.file(kept)))) return this.resume(address);
    if (!(await sessionInTerminal(d, chat, this.nameOf(d, chat), (...a) => this.deps.sessions().start(...a)))) throw new Refused("failed");
    return undefined;
  }
  /** Opens Rex and gives it a moment: right after it was installed, a tab can only be shown once it is there. */
  private async openRex(): Promise<void> {
    if ((await this.deps.run("open", "-a", "Rex")) === null) throw new Refused("gone");
    for (let i = 0; i < 20; i++) {
      const out = await this.deps.run("rex", "client", "ls", "--json");
      try { if ((JSON.parse(out ?? "") as { clients: { info?: { kind?: string } }[] }).clients.some((c) => c.info?.kind === "app")) return; } catch { /* not yet, or an older Rex */ }
      await Bun.sleep(500);
    }
  }
  private lang(): Locale { return this.locale ?? localeOf(this.desk.get("locale")); }
  /** The user went to sign in to an AI in Terminal. Keep looking until it is ready or the window passes. */
  private signingAi?: { id: string; until: number };
  get waitsAi(): boolean { return this.signingAi !== undefined && this.deps.now() < this.signingAi.until; }
  /** The program asks in Terminal and the browser; nothing of the account passes through here. */
  private async signInToAi(id: string): Promise<undefined> {
    // One whose login is in the keychain is signed in once more, for Shikigami alone.
    const script = signInScript(id, this.ais?.find((x) => x.id === id)?.why === "keychain", process.env, this.lang());
    if (script === null) throw new Refused("gone");
    if ((await this.inTerminal("ai-login.command", script)) === null) throw new Refused("failed");
    this.signingAi = { id, until: this.deps.now() + SIGNING_MS };
    return undefined;
  }
  private ais?: FoundAi[];
  private programs?: Programs;
  private finds?: Promise<AiId[]>;
  private forceModelRefresh = false;
  lookAtAis(forceModels = true): Promise<AiId[]> {
    // A manual refresh can join a background discovery already awaiting ask().
    this.forceModelRefresh ||= forceModels;
    return (this.finds ??= (async () => {
      try {
        const prev = this.ais;
        this.programs = await this.deps.ask?.();
        this.ais = this.programs?.ais;
        const newlyReady = (this.ais ?? []).filter((x) => x.ready && !prev?.some((p) => p.id === x.id && p.ready)).map((x) => x.id);
        if (this.signingAi && this.ais?.some((x) => x.id === this.signingAi!.id && x.ready)) this.signingAi = undefined;
        if (this.forceModelRefresh || prev === undefined || JSON.stringify(this.ais ?? []) !== JSON.stringify(prev)) this.lookAtModels(newlyReady);
        return newlyReady;
      } catch {
        return []; /* as before */
      } finally {
        this.forceModelRefresh = false;
        this.finds = undefined;
      }
    })());
  }
  /** Checks whether the AI being signed in to is now ready, and pushes the change right away. */
  async lookAtSigningAi(): Promise<void> {
    if (!this.waitsAi) { this.signingAi = undefined; return; }
    const before = JSON.stringify(this.ais ?? []);
    const becameReady = await this.lookAtAis(false);
    const active = (choiceOf(process.env) ?? firstOf(this.ais ?? []))?.id;
    if (active && becameReady.includes(active)) await this.aiWorks();
    if (JSON.stringify(this.ais ?? []) !== before) this.changed();
  }
  private models: Models = {};
  /** The small one of each, by its name. */
  private lights: Partial<Record<AiId, string>> = {};
  private asksModels = false;
  private askModelsAgain = false;
  private freshModels = new Set<AiId>();
  /** Comes after the AIs, as the programs take their time. */
  private lookAtModels(fresh: readonly AiId[] = []): void {
    this.lights = Object.fromEntries((this.ais ?? []).flatMap((x) => { const l = smallOf(x.id, envFor(x.id, process.env)); return l ? [[x.id, l.name]] : []; }));
    if (!this.deps.models) return;
    if (this.asksModels) {
      for (const id of fresh) this.freshModels.add(id);
      this.askModelsAgain = true;
      return;
    }
    if (fresh.length > 0) forgetEmptyModels(process.env, fresh);
    this.asksModels = true;
    void this.deps.models().then((m) => { this.models = m; this.changed(); }, () => { /* as before */ }).finally(() => {
      this.asksModels = false;
      if (this.askModelsAgain) {
        this.askModelsAgain = false;
        const next = [...this.freshModels];
        this.freshModels.clear();
        this.lookAtModels(next);
      }
    });
  }
  /** The user can only pick what there is. Without a model it is the one set in the program, which a server does not have. */
  private has(id: string, model: string): Ai | undefined {
    const x = this.ais?.find((y) => y.id === id && y.ready);
    if (!x || (x.models ? !x.models.includes(model) : model !== "" && !this.models[x.id]?.list.some((o) => o.id === model))) return undefined;
    return { id: x.id, ...(model !== "" ? { model } : {}) };
  }
  private modelName(x: Ai): string { return this.models[x.id]?.list.find((o) => o.id === x.model)?.name ?? x.model ?? ""; }
  /** The AIs, and what is recommended here. */
  async lookAround(): Promise<void> { await this.lookAtAis(); if (this.programs || !this.deps.ask) this.deps.extras?.look(this.lang(), this.programs); }
  /** Something was installed. The first AI is looked at, so that the user can sign in to it. */
  extrasChanged(): void {
    if (this.ais?.length === 0 && (this.deps.extras?.view(this.lang()).items as { id: string; state: string }[] | undefined)?.some((x) => (x.id === "codex" || x.id === "claude") && x.state === "here")) void this.lookAtAis().then(() => this.changed());
    this.changed();
  }
  /** The Skills that can give the voice, without their texts. Not looked for at every state, which is asked for all the time. */
  private voices?: { at: number; key: string; found: Pick<Candidate, "id" | "name" | "path">[] };
  private skills(fresh = false): Pick<Candidate, "id" | "name" | "path">[] {
    // To read them all takes a while. One that is added or removed changes the folder.
    const key = skillsStamp(process.env);
    if (fresh || this.voices?.key !== key || this.deps.now() - this.voices.at >= 5 * 60_000) this.voices = { at: this.deps.now(), key, found: voiceCandidates(process.env).map(({ id, name, path }) => ({ id, name, path })) };
    return this.voices.found;
  }
  /** The chosen file is read again only when it changed. */
  private chosen?: { key: string; view: { on: boolean; name: string; path: string; state: string; cut: boolean } };
  /** Asked for with every state: the files are read again after a moment only. */
  private usually?: { at: number; text: string };
  private usual(): string {
    if (!this.usually || Math.abs(this.deps.now() - this.usually.at) >= 5_000) this.usually = { at: this.deps.now(), text: usual(process.env) };
    return this.usually.text;
  }
  private voice() {
    const path = chosenPath(process.env), key = path + "\0" + (path === "" ? "" : fileStamp(path));
    if (this.chosen?.key !== key) {
      const v = voiceOf(process.env);
      this.chosen = { key, view: { on: v.state !== "off", name: v.name, path: v.path, state: v.state, cut: v.cut } };
    }
    return { ...this.chosen.view, found: this.skills() };
  }
  /** The user names the Skill, or none. The ID is looked up anew: an unknown or old one changes nothing. */
  private useVoice(id: string | null): undefined {
    if (!this.withPeople) throw new Refused("unknown");
    if (id === null) dropVoice(process.env);
    else {
      const to = this.skills(true).find((x) => x.id === id);
      if (!to) throw new Refused("gone");
      chooseVoice(process.env, to.path);
    }
    this.changed();
    return undefined;
  }
  private aiInUse(): { on: string; served: boolean } { const on = (choiceOf(process.env) ?? firstOf(this.ais ?? []))?.id; return { on: on ?? "", served: !!on && SERVED[on] !== undefined }; }
  /** Which AI there is, and which one gets the next text. */
  private ai() {
    if (!this.ais) return undefined;
    const had = choiceOf(process.env), on = had ?? firstOf(this.ais), small = on ? smallOf(on.id, process.env)?.name ?? "" : "", saves = had?.full !== true, old = oldAi(), spare = spareOf(process.env), since = spareSince(process.env), sort = had?.sort, no = [had, sort, spare].filter((x, i, all): x is Ai => x !== undefined && refused(process.env, x) && all.findIndex((y) => y?.id === x.id && y.model === x.model) === i);
    return { on: on?.id ?? "", name: on ? AI_NAME[on.id] : "", model: on?.model ?? "", chosen: had?.by === "user", ...(old && old.id === on?.id ? { old: { version: old.version, least: old.least ?? "" } } : {}), found: this.ais.map((x) => { const m = this.models[x.id], l = this.lights[x.id]; return { ...x, ...(m ? { offers: m.list, ...(m.own ? { own: m.own } : {}) } : {}), ...(l ? { light: l } : {}) }; }), small, saves,
      ...(on ? { sorter: { id: sort?.id ?? on.id, name: AI_NAME[sort?.id ?? on.id], model: sort?.model ?? "", own: sort ? sort.own === true : !saves } } : {}), refused: no.map((x) => ({ name: AI_NAME[x.id], model: this.modelName(x) })), ...(spare ? { spare: { id: spare.id, name: AI_NAME[spare.id], model: spare.model ?? "", ...(since ? { since: iso(since) } : {}) } } : {}),
      sort: levelOf(process.env), spent: spent(process.env) };
  }
  /** Whether the small model sorts and finds, or the user's own does that too. */
  private saveUp(to: string): undefined {
    const had = choiceOf(process.env), on = had ?? firstOf(this.ais ?? []);
    if (to !== "on" && to !== "off") throw new Refused("unknown");
    if (!on) throw new Refused("gone");
    chooseAi(process.env, on, had?.by ?? "first", to === "off", null);
    this.changed();
    return undefined;
  }
  /** The user names the AI. What rested because of the other one goes on. */
  private async useAi(id: string, model: string): Promise<undefined> {
    await this.lookAtAis();
    const to = this.has(id, model);
    if (!to) throw new Refused("gone");
    permit(process.env, to);
    chooseAi(process.env, to);
    await this.aiWorks();
    this.changed();
    return undefined;
  }
  /** Who sorts and finds, apart from who writes. No model: the small one of that AI. "=": the one that it writes with, or has in its own settings. */
  private async tidyWith(id: string, model: string): Promise<undefined> {
    await this.lookAtAis();
    const first = choiceOf(process.env) ?? firstOf(this.ais ?? []), own = model === "=", served = AIS.some((x) => x === id && SERVED[x]);
    const to = id === first?.id && served && own ? { id: first.id } : this.has(id, own ? "" : model);
    if (!first || !to) throw new Refused("gone");
    if (!choiceOf(process.env)) chooseAi(process.env, first, "first");
    if (to.id === first.id && to.model === undefined) setSorter(process.env, undefined, own);
    else setSorter(process.env, { ...to, ...(own ? { own: true as const } : {}) }, choiceOf(process.env)?.full === true);
    await this.aiWorks();
    this.changed();
    return undefined;
  }
  /** The AI that writes replies while the allowance of the first is used up. Empty: none, and replies wait. */
  private async useSpare(id: string, model: string): Promise<undefined> {
    if (id !== "") {
      await this.lookAtAis();
      const to = this.has(id, model);
      if (!to || id === this.aiInUse().on) throw new Refused("gone");
      permit(process.env, to);
      setSpare(process.env, to);
    } else setSpare(process.env, undefined);
    this.changed();
    return undefined;
  }
  private spareIn(app: Desk["app"], chat: string, to: string): undefined {
    const d = this.on(app, chat);
    if (to !== "on" && to !== "off") throw new Refused("unknown");
    if (!this.target(d, chat)) throw new Refused("gone");
    d.set(FIRST_AI + chat, to === "off" ? true : null);
    this.changed();
    return undefined;
  }
  private async aiWorks(): Promise<void> {
    friendsAgain(this.desk);
    const k = learning(this.desk);
    if (k.on && k.trouble) await this.carryOut([{ desk: this.desk, act: { do: "know", what: "again" } }]);
  }
  /** Somebody else's session asked the user. What they pick or write goes to that person from their own account. */
  private async decideFor(verb: Verb, id: string, said: string): Promise<undefined> {
    if (isSides(id)) return this.pickSide(id, verb === "de-pick" ? said : "");
    if (verb === "de-drop") { if (!dropAsking(this.desk, id, this.deps.now())) throw new Refused("gone"); this.done(); return undefined; }
    const at = LETTERS.indexOf(said);
    if (said === "" || (verb === "de-pick" && (said.length !== 1 || at < 0))) throw new Refused("unknown");
    if (!(await answerAsking(this.desk, id, verb === "de-pick" ? { pick: at } : { said }, this.deps.now()))) throw new Refused("gone", "Already answered");
    this.done();
    return undefined;
  }
  /** Groups that on-call and a session both answer in (sides.ts). */
  private sides(): (Both & { desk: Desk })[] {
    return this.desks.filter((d) => d.plan()).flatMap((desk) => bothIn(desk, (owner) => this.live.some((l) => l.keys.includes(owner.toLowerCase())), this.deps.now(), this.stateIn(desk)).map((x) => ({ ...x, desk })));
  }
  private async pickSide(id: string, letter: string): Promise<undefined> {
    const got = letter.length === 1 ? pickOf(id, LETTERS.indexOf(letter)) : undefined, x = got && this.sides().find((x) => x.app === got.app && x.chat === got.chat);
    if (!got || !x) throw new Refused("gone");
    if (got.pick === "session") await this.give("mv-host", { do: "mv-host", id: x.chat, app: x.app, tag: "", rule: "", person: "" }, this.addressIn(x.owner));
    await settle(this.desk, x.desk, x, got.pick, (owner, text) => dm(this.deps.run, owner, text), this.locale ?? localeOf(this.desk.get("locale")), this.deps.now());
    this.done();
    return undefined;
  }
  /** The user's own words to a question without hurry. They read all of it, so there is no second one. */
  private reply(id: string, said: string): undefined {
    if (said === "") throw new Refused("unknown");
    if (!sessionAsks(this.desk).some((x) => x.id === id && (x.calm || x.wait)) || !decide(this.desk, id, "words", "tab", said, this.deps.now())) throw new Refused("gone", "Already answered");
    this.done();
  }
  private answering = new Set<string>();
  /** What the user says to a session that stopped for them, from here or their phone. It may take a while, so the switches do not wait. */
  private async answerThere(id: string, at: number, said: string): Promise<undefined> {
    if (said === "" || !this.deps.awaits) throw new Refused("unknown");
    if (this.answering.has(id)) throw new Refused("gone", "Already answered");
    this.answering.add(id);
    try {
      const lang = this.lang(), sent = await answerTab(this.desk, this.deps.run, this.deps.awaits, { id, at, words: said, via: this.withPeople ? "app" : "phone", lang, time: this.deps.now() });
      if (sent === "gone") throw new Refused("gone", "It goes on already, or stopped with something else");
      if (sent === "nobody") throw new Refused("failed", NOT_THERE[lang]);
      if (sent === "unknown") throw new Refused("failed", "", undefined, true);
    } finally { this.answering.delete(id); this.changed(); }
  }
  /** The one yes to a request that shows whole and has no risk. That it is one is not the app's word. */
  private async agreeOnce(id: string): Promise<undefined> {
    if (!this.notices) throw new Refused("unknown"); // for the window on this Mac, where all of it shows
    if (await locked(this.deps.run)) throw new Refused("failed");
    const a = sessionAsks(this.desk).find((x) => x.id === id);
    if (!a) throw new Refused("gone", "Already answered");
    if (!yesAtOnce(a)) throw new Refused("expired");
    if (!decide(this.desk, id, "yes", "tab", undefined, this.deps.now())) throw new Refused("gone", "Already answered");
    this.done();
  }
  /** A click on a notification, a button on it, or its settings. */
  private async notified(verb: Verb, id: string, value: string): Promise<object | undefined> {
    const n = this.notices;
    if (!n) throw new Refused("unknown");
    if (verb === "nt-test") { n.trial(); void n.look(); return undefined; }
    if (verb === "nt-set") { if (!choose(this.desk, id, value)) throw new Refused("unknown"); this.changed(); return undefined; }
    if (verb === "nt-yes" || verb === "nt-no") {
      if (!n.answer(id, verb === "nt-yes")) throw new Refused("gone");
      this.done();
      return undefined;
    }
    const to = n.opened(id);
    if (to.block !== undefined) { await this.toRex({ kind: "pane", block: to.block }); return {}; }
    const other = to.chat ?? to.session;
    if (other === undefined) return { page: to.page ?? "home", ...(to.ask ? { ask: to.ask } : {}) };
    try { await this.open({ do: to.chat ? "chat" : "session", id: other, app: to.app ?? "lark", tag: "", rule: "", person: "" }); return {}; }
    catch { return { page: to.chat ? "chats" : "home" }; } // the page that has it, at least
  }
  /** What notifications need to know of the rest. */
  notes(say: (m: object) => void): Notices {
    return new Notices(this.desk, {
      now: this.deps.now, say, locked: () => locked(this.deps.run), here: () => atMac(this.deps.run), stopped: () => this.fault() === "stopped",
      name: (owner) => this.sessionName(owner), person: (a) => (a.message_for ? this.peerOf(a.message_for.chat) : undefined),
      face: (who) => { const f = facesOf(this.desk)[who]; return f && /\.(?:png|jpg)$/.test(f) ? f : undefined; },
      locale: () => this.locale ?? localeOf(this.desk.get("locale")),
    });
  }
  /** The day of these people beside each other. Without any: of those the user chose, or else of those they talk to most at work and whose calendar tells something. */
  private async calendars(ids: unknown, keep: boolean) {
    if (!this.withPeople) throw new Refused("unknown");
    const l = this.lang(), now = this.deps.now();
    const asked = Array.isArray(ids) ? ids.filter((x): x is string => typeof x === "string").slice(0, BESIDE) : [];
    if (keep) { await this.allowed(); this.desk.set("freeWith", asked); }
    const { chosen, people: list } = this.beside(asked.length > 0 || keep ? asked : undefined);
    const me = this.desk.plan()?.owner as string | undefined, beside = !Array.isArray(ids) || ids.length === 0 || keep;
    const people = await Promise.all([...(beside && me ? [{ id: "me", name: "", key: me }] : []), ...list].map(async ({ key, ...p }) => ({ ...p, ...(await today(this.desk, key, p.name, l, now)) })));
    // Many keep no calendar. Nobody asked for those, so they take no place.
    return { people: chosen ? people : people.filter((p) => p.id === "me" || (p.state !== "blank" && p.state !== "unseen")).slice(0, BESIDE + 1) };
  }
  /** A few days as the app draws them. ids: whose calendar comes along, "*" for all that stand beside the user's. keep: these stand there from now on. */
  private async agenda(m: Record<string, unknown>): Promise<object> {
    const from = text(m.from, 10), days = m.days === 1 ? 1 : 7, now = this.deps.now();
    if (!/^\d{4}-\d\d-\d\d$/.test(from) || Number.isNaN(Date.parse(from))) throw new Refused("unknown");
    const base = { from, days, dates: this.deps.dates, followed: (d: Desk, rows: Followed[]) => this.followRows(d, rows), desks: this.desks.filter(this.shows), now };
    // A phone has one day: the user's calendar in Lark, dates by title and with whom, and who is on leave, since the user let it have these on December 31, 2026.
    // It does not get when colleagues are taken, nor the words and the chat a date was found in. The calendars of the Mac are read by the app there and never come here.
    if (!this.withPeople) {
      if (days !== 1 || m.keep !== undefined) throw new Refused("unknown");
      const { people: _, plans, ...rest } = await agenda(this.desk, { ...base, with: [], chosen: true }) as { people: object[]; plans: object[] };
      return { ...rest, colleagues: false, people: [], plans: plans.map((p) => ({ ...p, quote: "", where: "" })) };
    }
    const list = (x: unknown) => (Array.isArray(x) ? x.filter((y): y is string => typeof y === "string").slice(0, BESIDE) : []);
    if (m.keep !== undefined) { await this.allowed(); this.desk.set("freeWith", list(m.keep)); }
    const ids = list(m.ids), { chosen, people } = this.beside(undefined), all = ids.includes("*");
    const got = await agenda(this.desk, { ...base, with: all ? people : this.beside(ids).people, chosen: chosen || !all }) as { people: object[] };
    return { ...got, people: got.people.slice(0, BESIDE), circle: people.slice(0, BESIDE).map((p) => ({ id: p.id, name: p.name })) };
  }
  /** What the user has in the hour from then on, by title. Without a calendar that can be read: what was agreed in chats. */
  private async taken(at: number): Promise<string[]> {
    if (!this.withPeople || Number.isNaN(at)) throw new Refused("unknown");
    const to = at + 3_600_000, plans = (this.deps.dates?.within?.(at, to).plans ?? []).filter((p) => p.at !== undefined).map((p) => p.title);
    const busy = this.desk.plan() ? await larkCalendar(this.desk, "en").busy(at, to).then((all) => all.map((x) => x.title), () => []) : [];
    return [...new Set([...plans, ...busy])];
  }
  /** Those people, or else whom the user chose to see beside their own day, or whom they talk to most at work. */
  private beside(ids: string[] | undefined): { chosen: boolean; people: { id: string; name: string; key: string }[] } {
    const all = peopleView(this.desk, this.known(), this.deps.now(), this.locale, undefined, new Set()).people as { id: string; name: string; left?: string; talk?: { ring: number }; accounts: { key: string; name: string }[] }[];
    const calendar = (k: string) => ["lark", "dingtalk", "slack"].includes(appOf(k)), chosen = ids ?? this.desk.get<string[] | null>("freeWith") ?? undefined;
    const list = chosen ? chosen.flatMap((x) => all.find((p) => p.id === x || p.accounts.some((a) => a.key === x)) ?? []) : all.filter((p) => !p.left && (p.talk?.ring ?? 3) < 3 && p.accounts.some((a) => calendar(a.key))).slice(0, 2 * BESIDE + 2);
    return { chosen: chosen !== undefined, people: list.map((p) => ({ id: p.id, name: p.name, key: (p.accounts.find((a) => calendar(a.key)) ?? p.accounts[0]!).key })) };
  }
  private async allowed(): Promise<void> { if (!(await this.deps.mayAct())) { this.phoneWritable = false; throw new Refused("readonly"); } }

  /** One step of changing the Mac that answers for an account (shift.ts). Only the user's own Macs may ask. */
  private async shift(m: Record<string, unknown>): Promise<object> {
    await this.allowed();
    const who = text(m.who), desk = this.desks.find((d) => d.app === m.app && who !== "" && whose(d) === who), id = text(m.shift), now = this.deps.now();
    if (!desk) throw new Refused("gone");
    if (!id && m.step !== "alone") throw new Refused("unknown");
    this.desk.activeService = this.deps.running();
    // Nobody answers where the service does not run or cannot read the app.
    const ready = () => { if (!this.fit(desk)) throw new Refused("failed", "Not ready"); };
    try {
      switch (m.step) {
        case "give": { const to = m.to as { id?: unknown; name?: unknown } | undefined; return give(desk, id, { id: text(to?.id), name: text(to?.name) }, now); }
        case "take": ready(); return { missing: await take(desk, id, m.cover as Cover, now) };
        case "void": return { took: callOff(desk, id) };
        case "back": return { back: back(desk, id, now) };
        case "done": done(desk, id); return {};
        case "alone": ready(); return { missing: await alone(desk, m.cover as Reach, now) };
        default: throw new Refused("unknown");
      }
    } catch (error) { throw error instanceof NoShift ? new Refused("failed", error.message) : error; } finally { this.done(); }
  }
  private fit(d: Desk): boolean {
    const fault = this.fault();
    return !d.trial() && fault !== "stopped" && fault !== "setup" && (d.app === "lark" ? fault !== "lark" : d.label ? !this.failing(d) : !this.sideTrouble(d.app));
  }
  /** The accounts here, for another Mac of the user. */
  private duty(): object[] {
    return this.desks.filter(this.shows).flatMap((d) => {
      const who = whose(d), h = handed(d), on = this.statusOf(d).coverage.mode !== "standby" && !d.get<Paused | null>("paused") && !d.trial();
      return who ? [{ app: d.app, who, on, mac: macId(this.desk), can: this.fit(d), took: took(d).slice(0, 5),
        ...(on || (h && !h.done) ? { scope: reachNow(d) } : {}), ...(on ? { groups: followed(d).map((g) => g.name) } : {}), ...(h && !h.done ? { moving: { id: h.id, to: h.to, at: iso(h.at) } } : {}) }] : [];
    });
  }

  /** Acts, unless perform() wants the user's yes first: then nothing has changed and the question comes back. */
  private async carryOut(parts: Part[], name = "", detail?: string): Promise<Asked | undefined> {
    this.desk.activeService = this.deps.running(); // it routes group messages by what is published
    let failed: unknown;
    try {
      for (const [i, { desk, act }] of parts.entries()) {
        try {
          await perform(desk, act, undefined, this.deps.now());
          // What sessions would send there waits for the user in the main desk, whatever the app.
          if (act.do === "hold" && desk !== this.desk) dropDrafts(this.desk, act.target.chat, this.deps.now());
        } catch (error) {
          if ((error as Error).message !== "Expired") { failed ??= error; continue; } // the other chat app still gets it
          if (i > 0) throw error;
          return { question: await this.ask(parts, name), name, ...(detail === undefined ? {} : { detail }) };
        }
      }
    } finally { this.done(); }
    if (failed) throw failed;
    return undefined;
  }
  private async ask(parts: Part[], name: string): Promise<string> {
    const open: Open = { id: randomUUID(), plans: this.plans(), parts: [] };
    for (const { desk, act } of parts) open.parts.push({ desk, act, panel: (await perform(desk, { do: "ask", name, then: act }, undefined, this.deps.now()))! });
    this.question = open; // the one before it is off the screen
    return open.id;
  }
  /** Takes nothing but the ID, so the yes to one thing is never the yes to another. An ID is used up by trying. */
  private confirm(id: unknown): Promise<void> {
    const q = this.question;
    if (q === undefined || typeof id !== "string" || q.id !== id) return Promise.reject(new Refused("expired"));
    this.question = undefined;
    if (q.work) return this.deps.now() - q.work.at > ASK_MS ? Promise.reject(new Refused("expired")) : q.work.do();
    return this.inTurn(async () => {
      await this.allowed();
      if (this.plans() !== q.plans) throw new Refused("expired", "Something else changed");
      for (const { act } of q.parts) if (act.do === "answer" && act.yes) { const a = sessionAsks(this.desk).find((x) => x.id === act.id); if (a) this.sealed(a); }
      this.desk.activeService = this.deps.running();
      let failed: unknown;
      try {
        for (const { desk, act, panel } of q.parts) try { await perform(desk, act, panel, this.deps.now()); } catch (error) { failed ??= error; }
      } finally { this.done(); }
      if (failed) throw (failed as Error).message === "Expired" ? new Refused("expired") : failed;
    });
  }
  /** A question about a session: nothing of on-call changes with it. */
  private wonder(name: string, why: string, work: () => Promise<void>, detail?: string): Asked {
    this.question = { id: randomUUID(), plans: "", parts: [], work: { at: this.deps.now(), do: work } };
    return { question: this.question.id, name, why, ...(detail ? { detail } : {}) };
  }
  private async resume(id: string): Promise<Asked | { app: string; tty: string } | { tab: FarTab } | undefined> {
    const s = this.deps.sessions();
    try {
      if (this.far) {
        const got = await s.openThere(id);
        return got.how === "there" ? await this.tabFor(got.block) : { app: got.app, tty: got.tty };
      }
      const got = await s.open(id);
      return got.how === "elsewhere" ? { app: got.app, tty: got.tty } : undefined;
    } catch (error) {
      if (!(error instanceof Trouble) || error.code !== "args") throw error;
      // Asked from another Mac it stays behind here: that one asks for its tab once it is open.
      return this.wonder(s.one(id).title, "args", async () => { await s.open(id, true, this.far); });
    }
  }
  /** What another Mac gets instead of a tab that comes to the front here. */
  private async tabFor(block: string | null): Promise<{ tab: FarTab }> {
    const tab = block === null ? undefined : await tabOf(block, this.deps.run);
    if (!tab) throw new Refused("gone");
    return { tab };
  }
  /** A tab that another Mac told of, in the Rex of this one. */
  private async showFar(told: string): Promise<{ rex: string; can?: true }> {
    let said: Record<string, unknown> = {};
    try { said = (JSON.parse(told) ?? {}) as Record<string, unknown>; } catch { /* no tab */ }
    const { join, ...x } = said, tab = readTab(x);
    if (!this.inFront || !tab) throw new Refused("unknown");
    if (typeof join === "string") await this.allowed(); // it changes the list of hosts
    const { is, ...more } = await (this.deps.showTab ?? showTab)(tab, typeof join === "string" ? join : undefined);
    return { rex: is, ...more };
  }
  /** Ends a session. One that works, or that a chat depends on, only after a yes. */
  private async close(id: string): Promise<Asked | undefined> {
    const s = this.deps.sessions(), { name, why, chat } = s.closing(id);
    const work = async () => { await this.allowed(); await s.close(id); this.changed(); };
    if (why === undefined) { await work(); return undefined; }
    return this.wonder(name, why, work, chat && this.chatName(chat));
  }
  /** Mails that sessions wait for. The mails themselves are never read here. */
  private mail() {
    const now = this.deps.now(), watches = readState(process.env, chatPlatform("mail")).watches.filter((w) => w.expires > now), tabs = this.deps.tabs();
    let poller: { pid?: unknown; lastError?: unknown } | null = null;
    try { poller = JSON.parse(readFileSync(pollerPath(process.env, "mail"), "utf8")); process.kill(Number(poller!.pid), 0); } catch { poller = null; }
    const round = this.withPeople ? this.deps.round?.view() : undefined; // never for a phone
    return {
      ...(round ? { round: { ...round, work: this.deps.hasRex() } } : {}),
      trouble: watches.length === 0 ? "" : poller === null ? "stopped" : poller.lastError ? "unread" : "",
      items: watches.sort((a, b) => (b.answered ?? b.created) - (a.answered ?? a.created)).map((w) => ({
        id: w.id, new: w.match !== undefined, subject: w.match ? w.match.subject ?? "" : w.about?.subject ?? "", who: w.match ? w.match.from ?? "" : w.about?.who ?? "",
        owner: w.owner, from: this.sessionName(w.owner), canOpen: this.canOpen(w.owner, tabs),
        until: iso(w.expires), last: iso(w.answered), answers: w.replies.length, once: w.once === true,
      })),
    };
  }
  /** With the sessions that could repair what the desk passes on. */
  private fronted(): object | undefined { const x = this.deps.front?.view(); return x && { ...x, sessions: this.live.map((l) => ({ id: l.id, name: l.name })) }; }
  private async account(work: Accounts | undefined, verb: Verb, id: string, words: string): Promise<Asked | undefined> {
    if (!work) throw new Refused("unknown");
    return this.settle(await work.act(verb, id, words, () => this.changed()));
  }
  private async tool(verb: Verb, id: string, words: string): Promise<Asked | undefined> {
    if (!this.deps.tools || !this.withPeople) throw new Refused("unknown");
    return this.settle(await this.deps.tools.act(verb, id, words, this.locale ?? localeOf(this.desk.get("locale"))));
  }
  private async goThrough(verb: Verb, id: string): Promise<Asked | { tab: FarTab } | undefined> {
    if (!this.deps.round || !this.withPeople) throw new Refused("unknown");
    const alone = verb === "ml-work" && !this.deps.hasRex();
    if (alone && this.offersRex()) throw new Refused("rex", "Rex is not installed");
    let there: string | undefined;
    const got = this.settle(await this.deps.round.act(verb, id, this.locale ?? localeOf(this.desk.get("locale")), { run: this.deps.run, cwd: () => project(this.desk), ...(this.far ? { show: async (block) => (await this.deps.run("rex", "block", "inspect", block, "-s", block, "--json")) !== null && (there = block) !== "" } : {}), ...(alone ? { open: async (title, prompt, dir) => { const { command, cwd } = workCommand(prompt, dir, this.lang()); return (await this.deps.sessions().start(randomUUID(), title, command, cwd)) !== null; } } : {}) }));
    return there === undefined ? got : this.tabFor(there);
  }
  private async date(verb: Verb, id: string, words: string): Promise<Asked | undefined> {
    // A phone takes back what it can see.
    if (!this.deps.dates || !(this.withPeople || verb === "dt-undo")) throw new Refused("unknown");
    return this.settle(await this.deps.dates.act(verb, id, words, this.locale ?? localeOf(this.desk.get("locale")), this.desks.filter((d) => d.plan()).map((d) => d.app)));
  }
  /** What is to be asked at a time, in every chat app. The reasons are in the app's language; the rest it says itself. */
  private follows() { return this.desks.filter(this.shows).flatMap((d) => this.followRows(d, this.statusOf(d).followups.list)); }
  private followRows(d: Desk, list: Followed[]) {
    const l = this.locale ?? localeOf(this.desk.get("locale")), now = this.deps.now(), off = halted(d, this.desk);
    return list.map((f) => {
      const who = f.scope === "person" ? this.whoIn(d, f.chat) : undefined;
      return { id: d.ref + ":" + f.id, app: d.app, chat: f.chat, name: f.name, scope: f.scope === "person" ? "person" : "group", ...(this.withPeople && who ? { who } : {}), what: f.wish, state: f.state, halted: off,
        due: iso(f.due), before: iso(f.before), then: iso(f.then), asked: iso(f.asked), ended: iso(f.ended), every: f.repeat ? everyText(f.repeat, l) : "", ...(f.repeat && f.state === "set" && nextTime(f.repeat, f.before ?? f.due) !== null ? { canSkip: true } : {}), from: f.owner ? this.sessionName(f.owner) : "",
        text: f.text ?? "", result: f.result ? followWords[l].result[f.result] : "", why: f.why ?? "", times: f.state === "done" ? [] : otherTimes(f, now) };
    });
  }
  /** Another time for one of them, not this once, or not at all. */
  private askLater(verb: Verb, id: string, time: string): undefined {
    const at = id.lastIndexOf(":"), d = this.desks.find((x) => x.ref === id.slice(0, at)), n = id.slice(at + 1), now = this.deps.now();
    if (!d || !this.statusOf(d).followups.list.some((f) => f.id === n && f.state !== "done")) throw new Refused("gone");
    try {
      if (verb === "fu-move") move(d, n, time, now);
      else if (verb === "fu-skip") skip(d, n);
      else cancel(d, n, now);
    } catch (error) {
      throw error instanceof Unclear ? new Refused("unclear", followWords[this.locale ?? localeOf(this.desk.get("locale"))].doubt[error.why]) : error;
    }
    this.done();
    return undefined;
  }
  private async todo(verb: Verb, id: string, words: string): Promise<Asked | undefined> {
    if (!this.deps.todos || !this.withPeople) throw new Refused("unknown");
    return this.settle(await this.deps.todos.act(verb, id, words, this.locale ?? localeOf(this.desk.get("locale"))));
  }
  /** What came of a button: done, or a question first. */
  private settle(got: Awaited<ReturnType<Accounts["act"]>>): Asked | undefined {
    const ended = (x: "gone" | "failed" | undefined) => { this.changed(); if (x) throw new Refused(x); };
    if (typeof got !== "object") { ended(got); return undefined; }
    return this.wonder(got.name, "", async () => { await this.allowed(); ended(await got.do()); }, got.detail);
  }
  /** The session is not told: it only is not woken any more. */
  private unwatch(id: string): Asked {
    const mail = chatPlatform("mail"), w = readState(process.env, mail).watches.find((x) => x.id === id);
    if (!w) throw new Refused("gone");
    return this.wonder(this.sessionName(w.owner), "", async () => {
      await this.allowed();
      if (!removeWatch(id, process.env, mail)) throw new Refused("gone");
      this.changed();
    }, w.about?.subject || [w.match?.from, w.match?.subject].filter(Boolean).join(", "));
  }
  /** A request with what else the user should know before they agree, such as that the session's own check stopped it. */
  /** The request as the app shows it. */
  private stands(a: Ask): string { return a.message_for ? this.request(a, this.message(a)) : a.calm && !a.wait ? a.text : this.request(a, a.reply ? firstLine(a.text) : a.text); }
  private request(a: Ask, text: string): string { const l = this.locale ?? localeOf(this.desk.get("locale")); return [this.follow(a, text, l), ...marks(a, l)].join("\n\n"); }
  /** On-call wrote what is around a follow-up's text in its own language. The text itself is shown as it goes out. */
  private follow(a: Ask, text: string, l: Locale): string {
    if (!a.follow) return text;
    const f = this.desks.flatMap((d) => d.status().followups.list.filter((x) => d.ref + ":" + x.id === a.follow))[0], w = followWords[l];
    if (!f) return text;
    for (const [was, o] of Object.entries(followWords) as [Locale, typeof w][]) {
      if (text === o.late(f.name, clockText(f.due, was), f.wish)) return w.late(f.name, clockText(f.due, l), f.wish);
      const top = o.show(f.name) + "\n\n", why = "\n\n" + o.because;
      if (!text.startsWith(top)) continue;
      const body = text.slice(top.length), at = body.lastIndexOf(why);
      return w.show(f.name) + "\n\n" + (at < 0 ? body : body.slice(0, at) + "\n\n" + w.because + body.slice(at + why.length));
    }
    return text;
  }
  /** A message that waits for a yes, without the line before it. */
  private message(a: Ask): string { return a.text.replace(/^[^\n]*\n\n/, ""); }
  private chatName(chat: string): string { const d = this.desks.find((x) => this.member(x, chat) || this.target(x, chat)); return this.names.get(chat) || (d ? this.nameOf(d, chat) : chat); }
  /** The sessions there are, for the app's page of them. */
  private async past(query: string, all: boolean) {
    const s = this.deps.sessions();
    s.refresh();
    const { items, hidden, more, reading, old } = await s.list(query, all, LISTED);
    const put = readPuts(process.env);
    return { ...(process.platform === "darwin" ? { putAway: { on: put.on, minutes: Math.round(put.after / 60_000) } } : {}), hidden, reading, more, ...(old ? { old } : {}), items: items.map((p) => ({ id: p.id, name: p.title, agent: p.agent, dir: p.dir, project: p.project, state: p.state, app: p.app, chat: p.chat && this.chatName(p.chat), last: iso(p.last),
      pinned: p.pinned, missing: p.missing, ...(p.waits ? { waits: true } : {}), ...(p.listening ? { listening: true } : {}), ...(p.denied ? { denied: p.denied } : {}), ...(p.asks ? { asks: p.asks } : {}), command: typed(p) })) };
  }

  private done(): void { this.deps.touched(); this.changed(); }

  /** A chat by its ID: covered, paused, turned off, seen lately, or shown by find(). */
  private target(d: Desk, chat: string): Target | undefined {
    const p = d.plan();
    return p?.exceptions?.[chat] ?? p?.targets[chat] ?? this.roomsOf(d).find((r) => r.target.chat === chat)?.target
      ?? d.get<Paused | null>("paused")?.targets[chat] ?? [...this.found].flatMap(([k, f]) => (k.startsWith(d.ref + " ") ? f.items : [])).filter((t) => t.chat === chat).map(plain)[0];
  }
  private member(d: Desk, chat: string) { const x = this.statusOf(d).coverage.separate.find((x) => (x.party || x.by !== undefined) && x.chat === chat); return x && { ...x, owner: x.owner ?? x.by }; }
  private nameOf(d: Desk, chat: string): string { return this.target(d, chat)?.name || this.member(d, chat)?.name || this.names.get(chat) || (d === this.desk ? chat : unnamed(d.app, (this.target(d, chat) ?? this.member(d, chat))?.scope !== "person", this.lang())); }

  /** What a wish means for the desks. */
  private parts(w: Wish): { parts: Part[]; name?: string; detail?: string } {
    const all = this.desks;
    const lark = this.desk;
    if (!lark.isSetUp()) throw new Refused("gone", "On-call is not set up");
    // The rest is about people and messages in Lark.
    if (!lark.plan() && ((["trustall", "distrustall"] as Verb[]).includes(w.do) || (w.do === "delegate" && this.decider(w.id).desk === lark))) throw new Refused("gone", "Lark is not connected");
    if (all.length === 0 && (["pause", "resume", "trial", "live", "learn", "readnow"] as Verb[]).includes(w.do)) throw new Refused("gone", "No chat app is connected");
    const each = (act: Act, which: (d: Desk) => boolean) => ({ parts: all.filter(which).map((desk) => ({ desk, act: { ...act } as Act })) });
    const paused = (d: Desk) => !!d.get<Paused | null>("paused");
    switch (w.do) {
      // Pausing twice would forget what the first pause stopped.
      case "pause": return each({ do: "pause" }, (d) => !paused(d) && pausable(d, lark));
      case "resume": return each({ do: "resume" }, paused);
      case "trial": return each({ do: "trial" }, (d) => !d.trial());
      // An app still on its first trial goes live only when nothing else is meant.
      case "live": {
        const proven = all.some((d) => d.trial() && !d.untried()), ends = (d: Desk) => d.trial() && !(proven && d.untried());
        const detail = listed(this.sides().filter((x) => ends(x.desk)), (o) => this.sessionName(this.addressIn(o)), this.locale ?? localeOf(lark.get("locale")));
        return { ...each({ do: "live" }, ends), ...(detail ? { detail } : {}) };
      }
      case "all": case "unall": return { parts: [{ desk: this.on(w.app, w.id && w.id + "~"), act: { do: w.do } }] }; // id: of two accounts the one that is not the first
      case "trustall": return { parts: [{ desk: lark, act: { do: "trust", id: EVERYBODY, name: "" } }] };
      case "distrustall": return { parts: [{ desk: lark, act: { do: "distrust", id: EVERYBODY, name: "" } }] };
      case "free": case "unfree": return { parts: [{ desk: lark, act: { do: "free", on: w.do === "free" } }] };
      case "delegate": case "nodelegate": {
        const { desk: d, key } = this.decider(w.id), x = wishes(d, this.deps.now()).find((x) => x.key === key), l = this.locale ?? localeOf(lark.get("locale"));
        if (!x) throw new Refused("gone");
        return w.do === "nodelegate" ? { parts: [{ desk: d, act: { do: "nodelegate", key: x.key } }] }
          : { parts: [{ desk: d, act: { do: "delegate", key: x.key, at: x.at } }], name: x.people.map((p) => p.name).join(", "), detail: d === lark ? delegateWords[l].confirm(x.scope, x.people, x.grave) : confirmText(d, x, l) };
      }
      case "undelegate": case "grave": case "ungrave": {
        const { desk: d, key } = this.decider(w.id), x = settingOf(d, key), l = this.locale ?? localeOf(lark.get("locale")), who = x?.people.find((p) => p.id === w.person);
        if (!x || (w.person !== "" && !who) || (d !== lark && w.do !== "undelegate")) throw new Refused("gone");
        const name = who?.name ?? x.people.map((p) => p.name).join(", ");
        if (w.do === "undelegate") return { parts: [{ desk: d, act: { do: "undelegate", key: x.key, ...(who ? { id: who.id } : {}) } }], name };
        return { parts: [{ desk: lark, act: { do: "grave", key: x.key, at: x.at, on: w.do === "grave" } }], name, ...(w.do === "grave" ? { detail: delegateWords[l].confirmGrave(x.scope, x.people) } : {}) };
      }
      case "leave-end": return { parts: [{ desk: lark, act: { do: "back" } }] };
      case "leave-mind": return { parts: [{ desk: lark, act: { do: "mind", id: w.id } }] };
      case "leave-seen": return { parts: [{ desk: lark, act: { do: "seen" } }] };
      case "readnow":
        if (!learning(lark).on) throw new Refused("gone");
        return { parts: [{ desk: lark, act: { do: "know", what: "again" } }] };
      case "learn": case "stoplearn": case "forget":
        return { parts: [{ desk: lark, act: { do: "know", what: w.do === "learn" ? "start" : w.do === "forget" ? "forget" : "stop" } }] };
      case "agree": case "refuse": {
        const a = sessionAsks(lark).find((x) => x.id === w.id);
        if (!a) throw new Refused("gone", "Already answered");
        if (w.do === "agree") this.sealed(a);
        return { parts: [{ desk: lark, act: { do: "answer", id: a.id, yes: w.do === "agree" } }], name: this.sessionName(a.owner), detail: this.request(a, a.message_for ? toChat(a.message_for.title ?? this.nameOf(lark, a.message_for.chat), this.locale ?? localeOf(lark.get("locale"))) + "\n\n" + this.message(a) : a.text) };
      }
      case "later": {
        if (!sessionAsks(lark).some((x) => x.id === w.id)) throw new Refused("gone", "Already answered");
        return { parts: [{ desk: lark, act: { do: "later", id: w.id, to: "morning" } }] };
      }
      case "right": case "wrong": return { parts: [{ desk: lark, act: { do: "fact", id: w.id, ok: w.do === "right" } }] };
      case "rule":
        if (w.tag === "" || !["off", "asks", "all"].includes(w.rule)) throw new Refused("unknown");
        return { parts: [{ desk: lark, act: { do: "rule", tag: w.tag, rule: w.rule as Rule } }] };
      case "tag": {
        const who = this.contacts().find((c) => c.app === "lark" && c.id === w.id);
        if (!who || w.tag === "") throw new Refused("gone");
        return { parts: [{ desk: lark, act: { do: "tag", who: who.id, name: who.name, tag: w.tag } }] };
      }
    }
    const desk = this.on(w.app, w.id), chat = w.id, target = this.target(desk, chat), member = this.member(desk, chat);
    if (w.do === "trust" || w.do === "distrust") {
      const known = target || member, person = known ? undefined : this.contacts().find((c) => c.app === w.app && c.id === w.id);
      if (!known && !person) throw new Refused("gone");
      const name = person?.name ?? this.nameOf(desk, chat), id = person?.id ?? desk.trustOf(chat).id, act: Act = { do: w.do, id, name };
      // Trusted both as a chat and as the person in it: taking it back takes both.
      const also = w.do === "distrust" && id !== chat && Object.hasOwn(desk.trusted(), chat) ? [{ desk, act: { ...act, id: chat } }] : [];
      return { parts: [{ desk, act }, ...also], name };
    }
    if (!target && !member) throw new Refused("gone");
    const name = this.nameOf(desk, chat);
    const one = (act: Act) => ({ parts: [{ desk, act }], name });
    // An app on a phone may still say "off".
    if (w.do === "hold" || w.do === "off") return one({ do: "hold", target: target ?? { chat, name, scope: member!.scope === "person" ? "person" : "group", since: 0 } });
    if (w.do === "unhold") return one({ do: "unhold", chat });
    if (w.do === "admit") return one({ do: "admit", chat });
    if (member) {
      switch (w.do) {
        case "cover": return one({ do: "admit", chat });
        case "leave": return one({ do: "leave", chat, name, owner: member.owner ?? "", direct: member.scope === "person" });
        case "review": case "direct": return one({ do: "review", chat, on: w.do === "review" });
      }
    } else if (target && w.do === "cover") return one({ do: "start", target });
    throw new Refused("gone");
  }

  /** It runs, in whatever terminal, or has a tab in Rex. */
  private canOpen(owner: string, tabs: Tabs): boolean { return this.live.some((l) => l.keys.includes(owner.toLowerCase())) || (this.deps.hasRex() && tabs[owner]?.block !== undefined); }
  /** Goes to a tab of Rex, and brings Rex to the front once it shows the tab: it may be behind other windows (#656). */
  private async toRex(to: Parameters<typeof jump>[0], make: Parameters<typeof jump>[1] = async () => null, again?: Parameters<typeof jump>[3]) {
    const got = await jump(to, make, this.deps.run, again);
    if (got === "ok") await this.deps.run("open", "-a", "Rex");
    return got;
  }
  /** Shows a chat or a session. A new or closed session is only opened for a program that may act. */
  private async open(w: Wish): Promise<Asked | { app: string; tty: string } | { page: string } | { tab: FarTab } | undefined> {
    const owner = (o: string) => this.live.find((s) => s.keys.includes(o.toLowerCase()) || s.id === o);
    const tabs = this.deps.tabs(), again = (o: string, n: string) => this.desk.reopen.open(o, n);
    const show = async (to: Parameters<typeof jump>[0], make: Parameters<typeof jump>[1] = async () => null) => {
      if (this.far && to.kind !== "chat") return this.tabFor(to.kind === "pane" ? to.block : to.kind === "reopen" ? await again(to.owner, to.name) : await make(to.chat, to.name));
      const got = await this.toRex(to, make, again);
      if (got === "blocked") { const block = to.kind === "pane" ? to.block : kept?.block; throw new Refused("blocked", undefined, block ? await spotOf(block, this.deps.run) : undefined); }
      if (got !== "ok") throw new Refused("gone");
      return undefined;
    };
    if (w.do === "chat") {
      const address = this.desks.find((d) => d.app === w.app && d.holds(w.id))?.address(w.id);
      // Nobody sits in front of this Mac: the other one opens it, where the app has an address for a chat.
      if (this.far) {
        const page = w.app === "lark" ? (/^oc_[A-Za-z0-9]{1,128}$/.test(w.id) ? "lark" + chatLink(w.id) : undefined) : address;
        if (page === undefined) throw new Refused("readonly");
        return { page };
      }
      if (!(await openChat(w.app, w.id, address, async () => (await this.deps.help?.show(w.app, w.id)) ?? false, this.deps.run))) throw new Refused("gone");
      return undefined;
    }
    const d = this.desks.find((x) => x.app === w.app && x.holds(w.id)), member = d && this.member(d, w.id), ask = sessionAsks(this.desk).find((a) => a.id === w.id);
    const own = d && !member && this.target(d, w.id) !== undefined, kept = own ? d.get<ChatSession & { block: string } | null>("session:" + w.id) : null;
    const address = member?.owner ?? ask?.owner ?? w.id, tab = tabs[address], runs = owner(keptAddress(kept) ?? address);
    // Only what a new tab would answer is worth installing it for. What runs is shown where it is.
    if (!this.deps.hasRex()) {
      if (runs && this.withPeople) { await this.allowed(); return this.resume(runs.id); }
      if (this.far) return { app: "", tty: "" }; // a terminal would open where nobody sees it
      if (!this.withPeople || !own && !(tab?.gone && reopenable(tab))) throw new Refused("gone", "Rex is not installed");
      if (this.offersRex()) throw new Refused("rex", "Rex is not installed");
      await this.allowed();
      return own ? this.chatInTerminal(d!, w.id) : this.resume(address);
    }
    if (own) {
      await this.allowed();
      if (kept?.block === "" && runs) return this.resume(runs.id); // opened before there was Rex
      return show({ kind: "session", chat: w.id, name: this.nameOf(d, w.id) }, (chat, name) => sessionFor(d, chat, name, this.deps.run));
    }
    if (w.do === "reopen" && member && /^codex-[0-9a-f]{8}$/i.test(address)) {
      await this.allowed();
      return this.resume(address);
    }
    if (runs && (!tab?.block || tab.gone)) { await this.allowed(); return this.resume(runs.id); }
    if (tab?.gone && reopenable(tab)) {
      await this.allowed();
      return show({ kind: "reopen", owner: address, name: tab.name ?? address });
    }
    const block = (runs?.pid === undefined ? null : rexBlockOf(runs.pid)) ?? tab?.block;
    if (!block) throw new Refused("gone");
    return show({ kind: "pane", block });
  }

  /** The button beside a fault: start the service again, or sign in to Lark in a new tab. */
  private async retry(): Promise<undefined> {
    const fault = this.fault();
    if (fault === "stopped" && !this.away() && (this.desk.standsStill() || !this.desk.plan())) { this.desk.restartReceiver(); return undefined; }
    // Nothing to sign in to again: the service goes on by itself, and until then this looks once more.
    if (this.unreached()) { await this.lookAtApps(); return undefined; }
    const got = fault === "stopped" && !this.away() ? await this.desk.restartPoller()
      : fault === "stopped" && process.platform === "win32" ? await this.deps.run(schtasks, "/Run", "/TN", taskName())
      : fault === "stopped" ? await this.deps.run("/bin/launchctl", "kickstart", "gui/" + process.getuid!() + "/" + serviceLabel)
      : fault === "lark" ? await this.signIn() : null;
    if (got === null && fault !== "") throw new Refused("failed");
    return undefined;
  }
  /** In a tab of Rex, else in Terminal, which every Mac has (#233). */
  private async signIn(): Promise<string | null> {
    return this.inTab("lark-login.command", ["lark-cli", ...larkLogin("login")]);
  }
  private async inTab(file: string, command: string[], dir?: string): Promise<string | null> {
    if (this.deps.hasRex() && (await this.deps.run("rex", "run", "--focus=true", "--interactive", ...(dir ? ["--cwd", dir] : []), "--", ...command)) !== null) {
      await this.deps.run("open", "-a", "Rex"); // the new tab may be behind this window
      return "";
    }
    return this.script(file, command, dir);
  }
  private script(file: string, command: string[], dir?: string): Promise<string | null> {
    const quoted = (s: string) => (/^[\w@%+=:,./-]+$/.test(s) ? s : "'" + s.replaceAll("'", "'\\''") + "'");
    return this.inTerminal(file, "#!/bin/sh\nexport PATH=" + quoted(process.env.PATH ?? "/usr/bin:/bin") + "\n" + (dir ? "cd " + quoted(dir) + "\n" : "") + "exec " + command.map(quoted).join(" ") + "\n");
  }
  /** What the tab of Rex showed before on-call ran in the background. Closing it ends nothing. */
  private async watch(): Promise<undefined> {
    if (this.deps.hasRex() && (await showOnCall(this.desk, this.deps.run))) { await this.deps.run("open", "-a", "Rex"); return undefined; }
    const place = process.env.SHIKIGAMI_HOME, command = [...(place ? ["/usr/bin/env", "SHIKIGAMI_HOME=" + place] : []), ...selfCommand(), "lark", "oncall", "watch"];
    if ((await this.script("oncall-watch.command", command)) === null) throw new Refused("failed");
    return undefined;
  }
  /** Whether a folder is still to be confirmed: "needed" when it is the one in which the next session for a chat would start. */
  private folder(): "needed" | "open" | undefined {
    const dir = project(this.desk), next = unconfirmed(dir);
    return next === undefined || (sessionAi(process.env) ?? agent()) !== "claude" ? undefined : next === dir || noProject(dir) ? "needed" : "open";
  }
  /** Claude Code asks there, the user answers, and the tab closes by itself. */
  private async confirmFolder(): Promise<undefined> {
    const dir = unconfirmed(project(this.desk));
    if (dir === undefined) throw new Refused("gone");
    if (dir === deskDir(process.env)) mkdirSync(dir, { recursive: true, mode: 0o700 });
    if ((await this.inTab("confirm-folder.command", confirmCommand, dir)) === null) throw new Refused("failed");
    return undefined;
  }
  /** Terminal opens a file of this kind without asking to control it. */
  private inTerminal(name: string, script: string): Promise<string | null> {
    const path = join(home(), name);
    writeFileSync(path, script, { mode: 0o700 });
    chmodSync(path, 0o700);
    return this.deps.run("open", "-a", "Terminal", path);
  }

  /** Chats by name, for covering one: the recent ones, and whatever the app itself finds. A covered one is only named when it goes by another name there. */
  async find(app: Desk["app"], scope: Target["scope"], query: string) {
    const all = this.desks.filter((x) => x.app === app);
    if (all.length < 2) return all[0] ? this.findIn(all[0], scope, query) : [];
    // One account that cannot be read does not hide the other.
    const got = await Promise.allSettled(all.map((d) => this.findIn(d, scope, query))), found = got.flatMap((g) => (g.status === "fulfilled" ? [g.value] : []));
    if (found.length === 0) throw (got[0] as PromiseRejectedResult).reason;
    return Array.from({ length: SHOWN }, (_, i) => found.flatMap((f) => f[i] ?? [])).flat().slice(0, SHOWN);
  }
  /** Everybody whom an app named here, by key: their names are the app's, whatever the page sends. */
  private met = new Map<string, string>();
  private get named() { return [...this.met].map(([key, name]) => ({ key, name })); }
  private asked = new Map<string, { at: number; got: Promise<Folk[]> }>();
  /** People by name in one app, also those the user never wrote with. `in`: where it looked; "" where the app is not
   * connected, "failed" where it gave no answer now. Neither is an error: whoever is known can still be chosen. */
  async folk(app: Desk["app"], query: string) {
    if (!this.withPeople) throw new Refused("unknown");
    const q = query.trim().slice(0, 50), desks = this.desks.filter((d) => d.app === app), now = this.deps.now();
    if (desks.length === 0) return { items: [], in: "" };
    if (q === "") return { items: [], in: desks[0]!.book() };
    for (const [k, x] of this.asked) if (now - x.at > FOUND_MS) this.asked.delete(k);
    const all = await Promise.allSettled(desks.map((d) => {
      const k = d.ref + " " + q.toLowerCase(), had = this.asked.get(k);
      if (had) return had.got;
      const got = d.whois(q);
      this.asked.set(k, { at: now, got });
      got.catch(() => this.asked.delete(k));
      return got;
    }));
    const items = all.flatMap((r, i) => (r.status === "fulfilled" ? r.value.filter((f) => f.peer !== desks[i]!.plan().owner) : []));
    // Why it cannot be searched: without the permission, signed out, or what the app said.
    const no = all.every((r) => r.status === "rejected") ? (all[0] as PromiseRejectedResult).reason : undefined;
    if (no !== undefined) return { items: [], in: "failed", why: no instanceof AppTrouble && no.login ? "signin" : why(no).why, say: reasonOf(no instanceof Error ? no.message : String(no), {}, () => []).message };
    const gone = app === "lark" ? leftIn(this.desk.db) : new Map(), last = (f: Folk) => Number(gone.has(f.peer));
    const out = items.sort((a, b) => last(a) - last(b)).slice(0, SHOWN).map((f) => ({ key: keyOf(app, f.peer), name: f.name, app, ...(f.team ? { team: f.team } : {}), ...(f.match ? { match: f.match } : {}), ...(f.chat === "" ? { never: true } : {}) }));
    for (const x of out) { this.met.delete(x.key); this.met.set(x.key, x.name); }
    for (const k of [...this.met.keys()].slice(0, -1_000)) this.met.delete(k);
    return { items: out, in: desks[0]!.book() };
  }
  /** Chats by a name, for a question about them: also those that a session follows or that are covered, which find() leaves out.
   * The app's own search comes first, and its list of chats only when that has nothing. WeChat's address book has every group and
   * everybody in it, and its list takes much longer: what is not in the one is not looked for in the other. */
  async seek(app: Desk["app"], query: string): Promise<{ id: string; name: string; app: Desk["app"]; state: string }[]> {
    const got = await Promise.allSettled(this.desks.filter((x) => x.app === app).map((d) => this.seekIn(d, query.trim()))), found = got.flatMap((g) => (g.status === "fulfilled" ? g.value : [])), failed = got.find((g) => g.status === "rejected");
    if (found.length === 0 && failed) throw (failed as PromiseRejectedResult).reason;
    return found;
  }
  private async seekIn(d: Desk, query: string) {
    const now = this.deps.now(), scopes = ["person", "group"] as const, tried = await Promise.allSettled(scopes.map((s) => d.search(s, query))), out = new Map<string, Target>();
    const keep = (scope: Target["scope"], items: Target[]) => { if (items.length > 0) this.found.set(d.ref + " " + scope + " " + query.toLowerCase(), { at: now, items }); for (const t of items) out.set(t.chat, t); };
    tried.forEach((t, i) => { if (t.status === "fulfilled") keep(scopes[i]!, t.value); });
    if (out.size === 0 && (d.app !== "wechat" || tried.some((t) => t.status === "rejected"))) await Promise.all(scopes.map(async (scope, i) => {
      const could = tried[i]!.status === "fulfilled";
      for (let page = 0, token: string | undefined; page === 0 || (token !== undefined && page < PAGES && !could); page++) {
        const more = await d.candidates(scope, token, true), hits = like(more.items, query, (t) => [t.name]);
        keep(scope, hits);
        token = more.token;
        if (hits.length > 0) return;
        // It was neither searched nor read to its end.
        if (!could && (d !== this.desk || (token !== undefined && page === PAGES - 1))) throw (tried[i] as PromiseRejectedResult).reason;
      }
    }));
    const p = d.plan(), taken = new Set(d.status().coverage.separate.map((x) => x.chat));
    return [...out.values()].slice(0, SHOWN).map((t) => {
      if (taken.has(t.chat)) this.names.set(t.chat, t.name);
      const on = p.targets[t.chat] !== undefined || (p.allSince > 0 && (d === this.desk || t.scope === "person"));
      return { id: t.chat, name: t.name, app: d.app, state: on && !p.excluded.includes(t.chat) && !taken.has(t.chat) ? "covered" : "off" };
    });
  }
  /** What the lists of chats said of them, to tell two of one name apart: the department, or what a group is for and who owns it. */
  private about = new Map<string, { about?: string; head?: string }>();
  private tell(app: Desk["app"], items: Hit[]): void {
    let news = false;
    for (const t of items) {
      if (!t.about && !t.head) continue;
      const x = { ...(t.about ? { about: t.about } : {}), ...(t.head ? { head: keyOf(app, t.head) } : {}) }, had = this.about.get(t.chat);
      if (had?.about === x.about && had?.head === x.head) continue;
      this.about.set(t.chat, x);
      news = true;
    }
    for (const k of [...this.about.keys()].slice(0, -2_000)) this.about.delete(k);
    if (news) this.changed(); // the ones in the list already have theirs too
  }
  private async findIn(d: Desk, scope: Target["scope"], query: string) {
    const app = d.app, key = d.ref + " " + scope, now = this.deps.now(), wanted = query.trim().toLowerCase(), old = this.found.get(key);
    if (old === undefined || now - old.at > FOUND_MS) {
      // WeChat takes seconds, and the next letter is typed before that.
      const work = this.finding.get(key) ?? d.candidates(scope).then((got) => { this.found.set(key, { at: now, ...got }); }).finally(() => this.finding.delete(key));
      this.finding.set(key, work);
      await work;
    }
    let f = this.found.get(key), wide: Hit[] | undefined;
    if (wanted !== "") {
      // Kept like the recent ones: a wish about one of them is looked up there.
      const k = key + " " + wanted, had = this.found.get(k);
      if (had && now - had.at <= FOUND_MS) wide = had.items;
      else {
        const work = this.finding.get(k) ?? d.search(scope, query.trim()).then((items) => { this.found.set(k, { at: now, items }); }).catch(() => {}).finally(() => this.finding.delete(k));
        this.finding.set(k, work);
        await work;
        wide = this.found.get(k)?.items;
        for (const [x, y] of this.found) if (x.split(" ").length > 2 && now - y.at > 10 * FOUND_MS) this.found.delete(x);
      }
    }
    if (this.withPeople) this.tell(app, [...f?.items ?? [], ...(f as { beside?: Hit[] } | undefined)?.beside ?? [], ...wide ?? []]);
    const p = d.plan(), wake = d.wake(), all = p.allSince > 0 && (app === "lark" || scope === "person");
    const free = (t: Target) => binding(wake, t.chat) === undefined && p.targets[t.chat] === undefined && !p.excluded.includes(t.chat);
    const listed = new Set(wide?.some((t) => t.match) ? (this.chats(d, this.deps.tabs()) as { id: string }[]).map((c) => c.id) : []);
    const hits = (): Hit[] => {
      const out = new Map<string, Hit>();
      for (const t of wide ?? []) if (free(t) || (t.match && listed.has(t.chat))) out.set(t.chat, t);
      for (const t of f?.items ?? []) if (!out.has(t.chat) && t.name.toLowerCase().includes(wanted) && free(t)) out.set(t.chat, t);
      return [...out.values()];
    };
    // Only when it could not be searched.
    for (let i = 1; i < PAGES && wanted !== "" && wide === undefined && hits().length === 0 && f?.token !== undefined; i++) {
      const more = await d.candidates(scope, f.token);
      f = { at: f.at, items: [...f.items, ...more.items], token: more.token };
      this.found.set(key, f);
    }
    // Who left the company comes last.
    const gone = app === "lark" ? leftIn(d.db) : new Map(), last = (t: Target) => Number(gone.has(t.peer ?? ""));
    return hits().sort((a, b) => last(a) - last(b)).slice(0, SHOWN).map((t) => ({ id: t.chat, name: t.name, ...(t.match ? { match: t.match, query: wanted } : {}), app, ...(d.label ? { account: d.label } : {}), scope, ...(this.withPeople && t.peer ? { who: keyOf(app, t.peer) } : {}), ...this.about.get(t.chat), state: all ? "covered" : "off", trusted: d.trustOf(t.chat).on }));
  }

  // ---- what the app shows ----

  private does = new Map<string, Doing | undefined>();
  private wanted = new Set<string>();
  /** Only for the app on this Mac: what was said in a session does not go to a phone. */
  private doing(owner: string): Doing | undefined {
    if (!this.withPeople) return undefined;
    const id = this.live.find((s) => s.keys.includes(owner.toLowerCase()))?.id ?? owner;
    this.wanted.add(id);
    return this.does.get(id);
  }
  /** Reads what the sessions shown since the last time do. A long transcript takes a moment, so others get their turn. */
  async lookAtDoings(): Promise<void> {
    if (!this.withPeople || !this.deps.doing) return;
    const ids = [...this.wanted];
    this.wanted.clear();
    for (const id of this.does.keys()) if (!ids.includes(id)) this.does.delete(id);
    for (const id of ids) {
      try { this.does.set(id, this.deps.doing(id)); } catch { /* as before */ }
      await Bun.sleep(0);
    }
  }
  private blocked: Seen["blocked"] = [];
  private awaits: Seen["blocked"] = [];
  /** What is open, without what waits for the user: that is above it already. */
  private board() {
    const all = lines(this.desk, { state: waits(this.desk), chat: (c) => { const n = this.chatName(c); return n === c ? "" : n; }, blocked: [] }, this.deps.now(), this.locale ?? localeOf(this.desk.get("locale"))).filter((x) => x.waits !== "me" || (x.own && x.ask === undefined));
    return all.slice(0, 40).map((x) => ({ ...(x.own ? { id: x.id } : {}), what: x.what, session: x.owner, from: x.owner ? this.sessionName(x.owner) : x.seen?.source ?? "", ...(x.seen?.due !== undefined ? { due: iso(x.seen.due) } : {}), ...(x.waits ? { waits: x.waits } : {}), since: iso(x.since), ...(x.next ? { next: x.next } : {}), ...(x.answered ? { answered: true } : {}), ...(x.back ? { for: x.back.to, ...(x.back.ready ? { ready: true } : {}) } : {}) }));
  }
  /** Everything that goes to the app, without the ids of programs where somebody reads it. */
  shown<T extends object>(m: T): T { return forApp(this.desk, m, this.locale ?? localeOf(this.desk.get("locale")), (o) => this.sessionName(o)); }
  /** What the user knows a session by: the title that the page of sessions has too. */
  private sessionName(owner: string): string { return this.doing(owner)?.title || this.sessionCode(owner); }
  private sessionCode(owner: string): string {
    return this.live.find((s) => s.keys.includes(owner.toLowerCase()))?.name ?? this.tabs()[owner]?.name ?? owner;
  }
  private fault(): string {
    if (!this.desk.isSetUp()) return "setup";
    // Without Lark there is no sign-in that could be the reason.
    return this.away() ? "stopped" : this.desk.isOnline() ? "" : !this.desk.plan() || this.hung() || this.desk.standsStill() ? "stopped" : "lark";
  }
  /** The service itself does not run. */
  private away(): boolean { return this.deps.now() - (this.desk.get<number>("heartbeat") ?? 0) > 60_000; }
  /** Lark can be read, but what reads the groups does nothing. */
  private hung(): boolean { return hangs(process.env, this.deps.now()); }

  private chats(d: Desk, tabs: Tabs) {
    const s = this.statusOf(d), v = s.coverage, p = d.plan(), rooms = new Map(this.roomsOf(d).map((r) => [r.target.chat, r])), shut = new Set(shutOf(p).map((t) => t.chat));
    const paused = d.get<Paused | null>("paused"), stopped = new Set(paused?.groups.map((g) => g.chat));
    const out = new Map<string, object>(), marks = shownMarks(), voices = chatVoices(), learning = learningHere(this.desk, this.learner ??= new ChatLearner(this.desk)), ends = endings(d, this.deps.now()), spare = spareOf(process.env) !== undefined;
    // Why, and what a message was about, stays on this Mac: a phone gets no more than the outcome.
    const ended = (e: Ending | undefined) => (!e ? {} : { ending: this.withPeople ? { ...e, at: iso(e.at) } : { is: e.is, at: iso(e.at) } });
    const setBy = origins();
    const markOf = (chat: string, person: boolean) => marks?.chats[chat] ?? (person ? marks?.people[this.whoIn(d, chat) ?? ""] : undefined);
    const put = (chat: string, name: string, scope: string, state: string, more: object = {}) => {
      if (out.has(chat)) return;
      const r = rooms.get(chat), followed = "followed" in more, own = markOf(chat, scope === "person");
      const most = this.hourly(d, chat, followed, followed || r?.why === "limit"), why = state === "stuck" ? { reason: r?.why ?? (r?.status === "unread" ? "unread" : "run") } : {};
      const levels = this.levels(scope === "person" ? "person" : "group", followed), manner = mannerOf(d, chat), share = shareOf(d, chat, this.deps.now());
      const end = state === "covered" || state === "stuck" ? ends.get(chat) : undefined;
      out.set(chat, { id: chat, name: this.names.get(chat) || name || (d === this.desk ? chat : unnamed(d.app, scope !== "person", this.lang())), app: d.app, ...(d.label ? { account: d.label } : {}), scope: scope === "person" ? "person" : "group", state, ...why, ...(this.withPeople && scope === "person" ? { who: this.whoIn(d, chat) } : {}), ...this.about.get(chat), trusted: d.trustOf(chat).on, ...(own === undefined ? {} : { mark: own ? "on" : "off" }), ...(marks && isMarked({ chat, person: scope === "person" ? this.whoIn(d, chat) : undefined }) ? { marked: true } : {}), ...voiced(voices[chat], this.withPeople), ...(learning(chat) ? { learn: learning(chat) } : {}), ...(followed ? (d === this.desk ? { follow: this.followed(chat) } : {}) : { wish: d.get<string | null>("note:" + chat) ?? "" }), ...this.setBy(d, chat, setBy), ...(this.withPeople && !followed && spare ? { spare: d.maySpare(chat) ? "on" : "off" } : {}), ...levelsShown(levels, manner), ...(scope === "person" || share === undefined ? {} : { share }), review: manner === "careful", ...(most ? { limit: { most: most.most ?? 0, ...(most.until === undefined ? {} : { until: clockMinute(most.until) }), ...(followed && d === this.desk ? { free: true } : {}) } } : {}), last: iso(r?.at), session: this.chatSession(d, chat), ...ended(end), ...this.hosted(d, chat, scope !== "person", end), ...more });
    };
    for (const x of v.separate) {
      // One that a session wrote in and waits for, or was handed, is just as taken: on-call stays out of it.
      if (!x.party && x.by === undefined) continue;
      const owner = x.owner ?? x.by ?? "", tab = tabs[owner], live = this.live.find((l) => l.keys.includes(owner.toLowerCase()));
      const closed = tab?.gone === true && live === undefined;
      const state = x.priority === "manual" && !stopped.has(x.chat) ? (shut.has(x.chat) ? "held" : p.excluded.includes(x.chat) ? "off" : "yours") : closed ? "stuck" : "covered";
      const title = this.doing(owner)?.title ?? "", dir = tab?.start?.cwd;
      // A phone gets no title, which may be what the user typed.
      const by = title !== "" && !hasId(title) ? title : live?.project || (dir ? projectOf(dir).name : "");
      put(x.chat, x.name, x.scope, state, { ...(state === "yours" ? { until: clockMinute(x.rest) } : {}), followed: true, ...(by ? { sessionName: by } : {}), session: live ? (live.busy ? "working" : "idle") : reopenable(tab) ? "closed" : "", ...(state === "stuck" ? { reason: "offline" } : {}) });
    }
    for (const x of [...v.people, ...v.groups]) put(x.chat, x.name, x.scope, rooms.get(x.chat)?.status === "unread" ? "stuck" : "covered");
    // A draft that waits for Send is in the list of who waits.
    for (const x of v.review) put(x.chat, x.name, x.scope, rooms.get(x.chat)?.why === "shown" ? "covered" : "stuck");
    // "Pause everything" remembers them; they go on together.
    for (const t of Object.values(paused?.targets ?? {})) if (!p.excluded.includes(t.chat)) put(t.chat, t.name, t.scope, "covered");
    for (const x of v.manual) {
      const state = rooms.get(x.chat)?.status === "handoff" ? "yours" : shut.has(x.chat) ? "held" : "off";
      put(x.chat, x.name, x.scope, state, state === "yours" ? { until: clockMinute(d.restsUntil(x.chat)) } : {});
    }
    return [...out.values()];
  }
  /** The session the service opened for a covered chat. */
  private chatSession(d: Desk, chat: string): string {
    const s = d.get<ChatSession | null>("session:" + chat), address = keptAddress(s);
    if (!s || !address) return "";
    const live = this.live.find((l) => l.id === address);
    return live ? (live.busy ? "working" : "idle") : this.file(s) ? "closed" : "";
  }
  private file({ id = "", agent }: ChatSession): string | null {
    if (!this.files.has(id)) this.files.set(id, talkOf(id, agent));
    return this.files.get(id)!;
  }

  private contacts() {
    type Contact = { id: string; name: string; app: Desk["app"]; tags: { id: string; text: string; sure: boolean }[]; trusted: boolean };
    const out = new Map<string, Contact>();
    for (const d of this.desks) {
      const t = d.trust();
      const put = (id: string, name: string, more: Partial<Contact> = {}) => {
        const old = out.get(id) ?? { id, name, app: d.app, tags: [], trusted: Object.hasOwn(t.people, id) || (t.all !== undefined && !Object.hasOwn(t.except ?? {}, id)) };
        out.set(id, { ...old, ...more });
      };
      const p = d.plan();
      for (const x of [...Object.values(p.targets), ...Object.values(p.exceptions ?? {}), ...Object.values(d.get<Paused | null>("paused")?.targets ?? {}), ...this.roomsOf(d).map((r) => r.target)])
        if (x.scope === "person" && x.peer) put(x.peer, x.name, { trusted: d.trustOf(x.chat).on });
      if (d === this.desk) for (const x of this.statusOf(d).know?.tags.people ?? []) put(x.who, x.name, { tags: x.tags });
      for (const [id, x] of [...Object.entries(t.people), ...Object.entries(t.except ?? {})]) if (!this.target(d, id) && !this.member(d, id) && !out.has(id)) put(id, x.name);
    }
    // Who left the company comes last.
    const gone = leftIn(this.desk.db), last = (c: Contact) => Number(c.app === "lark" && gone.has(c.id));
    return [...out.values()].sort((a, b) => last(a) - last(b) || a.name.localeCompare(b.name));
  }

  /** What the user says to the assistant, or presses on one of its cards ("<sentence>:<card>"). The service does it. */
  private talk(verb: Verb, id: string, said: string): undefined | Promise<undefined> {
    const now = this.deps.now(), [entry, part] = id.split(":");
    if (verb === "tk-work") return this.work(entry!, Number(/^\d$/.exec(part ?? "")?.[0] ?? -1));
    const ok = verb === "tk-say" || verb === "tk-hear" ? sayTo(this.desk, id, said, this.inFront ? "mac" : "phone", now, verb === "tk-hear")
      : /^\d$/.test(part ?? "") && press(this.desk, entry!, { do: verb.slice(3) as Press["do"], part: Number(part), ...(verb === "tk-pick" ? { n: Number(said) } : verb === "tk-yes" && said ? { words: said } : {}) }, now);
    if (!ok) throw new Refused("gone");
    this.talked();
    return undefined;
  }
  /** The button on a card: a session does it, the one that has the chat or a new one. This press is what lets it read there, for
   * this one job, so it is noted here, by the app's own process, and nowhere else. */
  private async work(entry: string, n: number): Promise<undefined> {
    const now = this.deps.now(), from = this.inFront ? "mac" as const : "phone" as const;
    let was: TalkPart | undefined;
    // Pressed twice, or on two devices, it is still one session.
    changeTalk(this.desk, entry, "done", now, (e) => {
      const p = e.parts[n];
      if (p?.kind !== "state" || !p.job) return undefined;
      was = p;
      return { parts: e.parts.map((x, i): TalkPart => (i === n ? { kind: "work", things: p.things, job: p.job, ...(p.of ? { of: p.of } : {}) } : x)) };
    });
    const j = was && job(this.desk, was.job!);
    if (!j) throw new Refused("gone");
    const agreed = keep(this.desk, { ...j, agreed: { at: now, from }, given: now });
    this.talked();
    try {
      const has = this.follower(j.app, j.chat);
      if (!(has && await this.hire(agreed, has.owner)) && !(await this.start(agreed))) throw new Refused("failed");
    } catch (error) {
      keep(this.desk, j);
      changeTalk(this.desk, entry, "done", this.deps.now(), (e) => ({ parts: e.parts.map((x, i) => (i === n ? was! : x)) }));
      this.talked();
      throw error;
    }
    this.talked();
    return undefined;
  }
  /** The session that has a chat, by its address. whole: the user gave it the chat, to read as well. */
  follower(app: Desk["app"], chat: string): { owner: string; whole: boolean } | undefined {
    const d = this.desks.find((x) => x.app === app && x.holds(chat));
    if (!d) return undefined;
    const owner = this.member(d, chat)?.owner, own = keptAddress(d.get<ChatSession | null>("session:" + chat));
    return owner ? { owner, whole: false } : own && this.target(d, chat) ? { owner: own, whole: true } : undefined;
  }
  isGroup(app: Desk["app"], chat: string): boolean {
    const d = this.on(app, chat);
    return (this.target(d, chat) ?? this.member(d, chat))?.scope !== "person";
  }
  private jobText(j: Job, opened: boolean): string {
    const d = this.on(j.app, j.chat), p = d.plan();
    const work = jobPrompt(j, localeOf(this.desk.get("locale")), { opened, covered: !this.member(d, j.chat) && !!p?.targets[j.chat] && !p.exceptions?.[j.chat], trial: d.trial() });
    return withHabits(howIn(d, j.chat), (how) => below(work, how));
  }
  /** Hands a job to a session that runs. False when it did not get there. */
  async hire(j: Job, owner: string): Promise<boolean> {
    if (!reaches(await dm(this.deps.run, owner, this.jobText(j, false), { about: { chat: j.chat } }), owner)) return false;
    keep(this.desk, { ...j, owner, given: this.deps.now() });
    return true;
  }
  /** Opens a session for a job. */
  private async start(j: Job): Promise<boolean> {
    const id = randomUUID(), text = this.jobText(j, true), l = localeOf(this.desk.get("locale")), dir = project(this.desk), title = j.name;
    const { command, cwd, known } = workCommand(text, dir, l, id);
    let block: string | null = null;
    if (this.deps.hasRex()) {
      block = await sessionWith(this.deps.run, dir, title, text, l, undefined, id);
      if (block === null) return false;
    } else if ((await this.deps.sessions().start(id, title, command, cwd)) === null) return false;
    const now = job(this.desk, j.id) ?? j;
    keep(this.desk, { ...now, ...(known ? { owner: addressOf(id) } : {}) });
    // Whoever pressed it on the phone or on another Mac is not at this one.
    if (block !== null && this.inFront) await jump({ kind: "pane", block }, async () => null, this.deps.run);
    return true;
  }
  /** How it goes with a job, for its card. */
  jobView(id: string): Partial<TalkPart> {
    const j = job(this.desk, id), owner = j?.owner;
    if (!j) return { is: "over" };
    const live = owner === undefined ? undefined : this.live.find((l) => l.keys.includes(owner.toLowerCase())), name = owner === undefined ? "" : this.sessionName(owner);
    // It takes a moment until a new one is on the list, or an old one begins with it.
    const fresh = this.deps.now() - (j.given ?? j.at) < STARTS_MS, is = j.result?.state ?? (live ? (live.busy || fresh ? "working" : "idle") : fresh || owner === undefined ? "working" : "closed");
    return { is, ...(name && name !== owner ? { by: name } : {}), ...(j.result ? { text: j.result.text } : {}), ...(owner && this.withPeople ? { ref: owner } : {}) };
  }
  /** "Open its session", said on this Mac: done here, where it is known which sessions run. */
  async openWanted(): Promise<void> {
    const now = this.deps.now();
    if (!this.inFront) return;
    for (const e of talkEntries(this.desk, now)) {
      const n = e.parts.findIndex((p) => p.kind === "state" && p.open === "want"), p = e.parts[n];
      if (!p || e.state !== "done" || e.from !== "mac" || now - e.at > WANTED_MS) continue;
      const put = (open: TalkPart["open"]) => changeTalk(this.desk, e.id, "done", now, (x) => (x.parts[n]?.open === (open === "no" ? "done" : "want") ? { parts: x.parts.map((y, i) => (i === n ? { ...y, open } : y)) } : undefined));
      if (!put("done")) continue;
      const t = p.things![0]!;
      try { await this.open({ do: "session", id: t.id, app: t.app, tag: "", rule: "", person: "" }); } catch { put("no"); }
      this.talked();
    }
  }
  /** Set for a program that shows the conversation: called when something of it is new. */
  talked: () => void = () => {};
  /** How long a message can be taken back. */
  undoMs = UNDO_MS;
  /** On-call gave no answer, and the user wants one: a draft for them to read. Nothing is sent. */
  private async needs(d: Desk, chat: string): Promise<undefined> {
    const x = this.withPeople ? this.listed((e, c) => e === d && c === chat)[0] : undefined;
    if (!x) throw new Refused("gone");
    if (!(await missedOne(d, x.target, this.deps.now()).catch((e) => { throw because(e); }))) throw new Refused("gone");
    return this.onWait("wt-write", d, chat, "");
  }
  /** Several New Year greetings at once: drafts for them, all of them sent, or no more of them. */
  private greet(verb: Verb, said: string): undefined {
    const now = this.deps.now();
    if (verb === "gr-stop") { stopLine(this.desk, now); this.changed(); return; }
    let list: unknown;
    try { list = JSON.parse(said); } catch { throw new Refused("unknown"); }
    const all = (Array.isArray(list) ? list as Record<string, unknown>[] : []).slice(0, 100).flatMap((x) => { const app = chatApp(x?.app), chat = text(x?.id), d = this.desks.find((e) => e.app === app && e.holds(chat)); return d && chat ? [{ desk: d, chat, text: text(x.text, 2_000).trim() }] : []; });
    const n = verb === "gr-write" ? all.filter((x) => askAnswer(x.desk, x.chat, now, true)).length : sendLine(this.desk, all, now);
    if (n === 0) throw new Refused("gone");
    this.changed();
  }
  private line(): { greetings?: { left: number; by?: string; soon?: string } } {
    const x = lineView(this.desk, this.deps.now());
    return x ? { greetings: { left: x.left, by: iso(x.by), ...(x.soon ? { soon: iso(x.soon) } : {}) } } : {};
  }
  /** What the user does with a chat that waits for them. */
  private onWait(verb: Verb, d: Desk, chat: string, said: string): undefined {
    const now = this.deps.now();
    if (verb === "wt-send") {
      if (said === "") throw new Refused("unknown");
      const id = pressAnswer(d, chat, said, now);
      if (id === undefined) throw new Refused("gone");
      // In this process on purpose: once the app is closed, nothing goes out.
      setTimeout(() => { if (goAnswer(d, chat, id, this.deps.now())) this.changed(); }, this.undoMs);
    } else if (!(verb === "wt-write" ? askAnswer(d, chat, now) : verb === "wt-undo" ? undoAnswer(d, chat, now) : dropWaiting(d, chat))) throw new Refused("gone");
    if (verb === "wt-drop") dropAnswer(d, chat, now);
    this.changed();
  }
  /** Which session got what they wrote, and what can be seen of it. Lark tells the time of a message by the minute. */
  private givenTo(state: ReturnType<typeof readState>, chat: string, from: number) {
    const g = state.given?.[chat], key = g?.owner.toLowerCase() ?? "";
    if (g === undefined || g.at < from - 60_000) return {};
    const live = this.live.find((l) => l.keys.includes(key)), name = this.sessionName(g.owner);
    const is = state.unclear?.[g.id] !== undefined ? "unsure" : live ? (live.silent ? "" : live.busy ? "working" : "idle") : this.there && !key.includes("@") && !this.there.has(key) ? "closed" : "";
    return { given: { name: name === g.owner ? "" : name, at: iso(g.at), state: is, ...(this.withPeople && this.canOpen(g.owner, this.tabs()) ? { session: g.owner } : {}) } };
  }
  private waiting(tagged: readonly { who: string; tags: readonly { text: string }[] }[]) {
    const tags = new Map(tagged.map((x) => [x.who, x.tags.map((t) => t.text)])), states = new Map<Desk, ReturnType<typeof readState>>();
    const stateOf = (d: Desk) => { const s = states.get(d) ?? (d === this.desk ? this.wake() : d.wake()); states.set(d, s); return s; };
    let called: ReturnType<typeof calledBy> | undefined;
    return waitingView(this.desks.filter(this.shows), this.deps.now(), (d, peer) => (d === this.desk ? tags.get(peer) : undefined) ?? [], askingChats(this.desk)).map(({ peer, ...w }) => ({ ...w, ...(w.greeting ? { greeting: { ...w.greeting, ...((called ??= calledBy(this.desk))(w.app, peer) ? {} : { unnamed: true }) } } : {}), ...(w.idle ? {} : this.givenTo(stateOf(this.on(w.app, w.id)), w.id, w.from)), ...(this.withPeople && peer ? { peer: keyOf(w.app, peer) } : {}), at: iso(w.at), from: iso(w.from), ...(shutFor(this.on(w.app, w.id), w.id) ? { shut: true } : w.idle ? {} : { answer: answerView(this.on(w.app, w.id), w.id, this.deps.now()) }) }));
  }
  private leave() {
    const x = leaveView(this.desk, this.locale ?? localeOf(this.desk.get("locale")), this.deps.now());
    const others = lately(this.desk, this.deps.now()), page = { ...(this.withPeople ? leavePage(this.desk, this.deps.now()) : {}), ...(others.length > 0 ? { lately: others.map((d) => ({ ...d, at: iso(d.at) })) } : {}) };
    if (x && !this.withPeople && "plan" in x) delete (x as { plan?: unknown }).plan; // who they are is for this Mac only
    return x ? { ...page, leave: { ...x, ...(this.withPeople && x.on ? this.opens() : {}), decided: x.decided.map((d) => ({ ...d, at: iso(d.at) })), did: x.did.map((d) => ({ ...d, by: this.sessionName(d.by), at: iso(d.at) })) } } : page;
  }
  /** How what is sent now begins, "-" for no mark, and for how many people and chats the user wants none. */
  private opens(): { opens?: string; plain?: number } {
    try { return { opens: opening(this.locale ?? localeOf(this.desk.get("locale"))) || "-", plain: without() }; } catch { return {}; }
  }
  /** The desks that can have people who decide: Lark's, and those of the other apps that are connected. */
  private deciders(): Desk[] { return [this.desk, ...this.desk.others.filter((d) => d.plan())]; }
  private decides(d: Desk, x: { key: string; scope: Scope; people: Person[] }) { return { id: d === this.desk ? x.key : d.ref + "|" + x.key, ...(d === this.desk ? {} : { app: d.app }), ...this.scope(x.scope), people: x.people.map(({ id, name }) => ({ id, name })) }; }
  /** Which setting an id of the snapshot means. */
  private decider(id: string): { desk: Desk; key: string } {
    const desk = this.desk.others.find((d) => id.startsWith(d.ref + "|") && d.plan());
    return desk ? { desk, key: id.slice(desk.ref.length + 1) } : { desk: this.desk, key: id };
  }
  private scope(s: Scope) { return { scope: s.kind, ...(s.kind === "group" && s.direct ? { direct: true } : {}), name: s.kind === "group" ? s.title : s.kind === "project" ? [s.project, ...s.names].join(" / ") : "" }; }
  state() {
    this.read = { status: new Map(), rooms: new Map() };
    try { return this.snapshot(); } finally { this.read = undefined; }
  }
  private pulse(): object {
    const p = pulseOf(this.desks.filter(this.shows), this.deps.now(), (d, chat) => this.names.get(chat) || this.nameOf(d, chat), (d) => this.roomsOf(d));
    return { ...p, replied: p.replied.map((x) => ({ ...x, at: iso(x.at) })), busy: this.live.filter((l) => l.busy).length };
  }
  private snapshot() {
    const lark = this.desk, fault = this.fault();
    if (fault === "setup") return { version, fault };
    const s = this.statusOf(lark), tabs = this.tabs(), wechat = this.desks.find((d) => d.app === "wechat"), h = s.health as { observedMinutes: number; healthyMinutes: number };
    const busy = this.desks.filter((d) => this.statusOf(d).coverage.mode !== "standby"), k = s.know;
    const rules = k?.tags.rules.map((r) => ({ tag: r.tag, people: r.n, rule: r.rule, ...(r.set ? { set: true } : {}) })) ?? [], listed = new Set(rules.map((r) => r.tag.toLowerCase()));
    for (const [tag, rule] of Object.entries(lark.get<Record<string, Rule> | null>(RULES) ?? {})) if (!listed.has(tag)) rules.push({ tag, people: 0, rule, set: true });
    const checked = lark.get<number>("lastPoll") ?? 0, marks = shownMarks();
    return {
      version, fault, started: iso(s.started), checked: iso(checked - (checked % 15_000)), // every poll would redraw the window
      healthy: h.observedMinutes > 0 ? Math.round((1000 * h.healthyMinutes) / h.observedMinutes) / 1000 : -1,
      // Another app that still answers is not a pause of everything.
      paused: (lark.plan() ? [lark] : this.desks).some((d) => !!d.get<Paused | null>("paused")) && !busy.some((d) => d !== lark),
      all: s.coverage.mode === "all" || lark.get<Paused | null>("paused")?.all === true,
      ...(this.desks.some((d) => d.label) ? { accounts: this.desks.filter((d) => d.label && this.shows(d)).map((d) => ({ app: d.app, id: d.acct, name: d.label, all: d.plan().allSince > 0 || d.get<Paused | null>("paused")?.all === true })) } : {}),
      ...(this.inFront && wechat !== undefined && !this.desk.get(WECHAT_NEWS) ? { weChatNews: true } : {}),
      ...(this.inFront && this.folder() ? { folder: this.folder() } : {}),
      ...(this.inFront && process.platform === "darwin" ? { screen: true, ...(heldSince(lark) === undefined ? {} : { held: iso(heldSince(lark)) }) } : {}),
      weChatReady: wechat !== undefined, weChatAll: wechat !== undefined && (wechat.plan().allSince > 0 || wechat.get<Paused | null>("paused")?.all === true),
      // While one app sends for real, this must not claim that nothing goes out.
      trial: busy.length > 0 ? busy.every((d) => d.trial()) : (lark.plan() ? lark : this.desks[0] ?? lark).trial(),
      apps: this.apps(), ...(this.withPeople ? { aside: this.desk.get<string[]>(ASIDE) ?? [] } : {}), ...(this.inFront && this.first() ? { first: this.first(), ...(this.first() === "done" ? { try: tryView(this.desk, this.deps.now()) } : {}) } : {}),
      loosened: this.loosened(),
      asks: sessionAsks(lark).sort((a, b) => Number(!!a.calm) - Number(!!b.calm) || (a.later ?? 0) - (b.later ?? 0)).map((a) => ({ id: a.id, ...(a.calm ? { calm: true } : {}), ...(a.left ? { left: true } : {}), ...(a.later ? { later: iso(a.later) } : a.follow || a.reply || a.left || a.to || a.calm ? {} : { canLater: true }), ...(a.to ? { waitsFor: waitsFor(a.to) } : {}), ...(a.wait ? { question: a.text, next: a.wait.next, ...(a.choice ? { picks: a.choice.options.join("\n"), best: a.choice.best + 1 } : {}), ...(a.wait.took ? { took: a.wait.took.best + 1 } : {}), ...codeView(a, this.deps.now()) } : {}), from: this.sessionName(a.owner), at: iso(a.at), ...(this.withPeople && yesAtOnce(a) ? { once: true } : {}), ...((this.seals || this.sealsSoon) && heavy(a) ? (this.seals ? { heavy: true } : { sealable: true }) : {}), ...(this.withPeople && a.final ? { final: a.final } : {}), ...((this.shares || this.seals || this.sealsSoon) && canShare(a) ? { same: a.same } : {}), ...(a.site ? { site: { ...a.site.at, project: a.site.project, why: a.site.why, guarded: guarded(a.site.at), here: this.sites !== undefined } } : {}), canOpen: this.canOpen(a.owner, tabs),
        ...(a.message_for ? { to: this.shown({ name: a.message_for.title ?? this.nameOf(lark, a.message_for.chat) }).name, ...(this.withPeople && this.peerOf(a.message_for.chat) ? { who: this.peerOf(a.message_for.chat) } : {}), ...(this.withPeople ? { chat: a.message_for.chat } : {}), text: this.stands(a) } : { text: this.stands(a) }) })),
      ...(this.withPeople && this.deps.outcomes ? { runs: this.deps.outcomes(agreedRuns(lark, this.deps.now())) } : {}),
      chats: this.desks.filter(this.shows).flatMap((d) => this.chats(d, tabs)), crew: this.crew(), contacts: this.contacts(), ...(this.withPeople ? { people: { ...peopleView(this.desk, this.known(), this.deps.now(), this.locale), web: this.web(), readings: readings(this.desk, this.deps.now()).map((r) => ({ ...r, ...(r.next ? { next: iso(r.next) } : {}), ...(r.until ? { until: iso(r.until) } : {}), ...(r.last ? { last: iso(r.last) } : {}) })), doubts: doubts(this.desk, this.deps.now()), faces: facesOf(this.desk), pictures: facesDir(this.desk) } } : this.withFolks ? { folks: true, ...(this.phone && this.phoneWritable ? { phoneEdit: true } : {}), ...(this.deps.memory?.phone ? { phoneMemory: true } : {}), ...(this.deps.memory?.library ? { phoneLibrary: true } : {}) } : {}), rules, rex: this.deps.hasRex(), mail: this.mail(), ...(this.deps.daily ? { daily: this.deps.daily.latest() } : {}), ...(this.withPeople && this.deps.dates ? { dates: this.deps.dates.view() } : {}), ...(this.withPeople && this.deps.todos ? { todos: this.deps.todos.view() } : {}), ...(this.withPeople && this.deps.memory ? { memory: {} } : {}), douyin: this.deps.accounts?.view(), ...(this.withPeople && this.deps.wecom ? { wecom: this.deps.wecom.view() } : {}), ...(this.withPeople && this.deps.front ? { front: this.fronted() } : {}),
      follow: this.follows(),
      delegates: this.deciders().flatMap((d) => settings(d).map((x) => ({ ...this.decides(d, x), grave: x.grave === true, at: iso(x.at), ...(x.by ? { by: this.sessionName(x.by) } : {}) }))),
      momentReplies: this.desks.filter(d => d.app === "wechat" && this.shows(d) && d.plan()).map(momentPanel),
      ...this.leave(), ...(this.withPeople ? { handover: handoverView(this.desk, this.deps.now()) } : {}), decide: [...s.asking, ...this.sides().map((x) => question(x, this.sessionName(this.addressIn(x.owner)), this.locale ?? localeOf(this.desk.get("locale"))))].map((x) => ({ ...x, at: iso(x.at) })), waiting: this.waiting(k?.tags.people ?? []), ...this.line(),
      suggested: this.deciders().flatMap((d) => wishes(d, this.deps.now()).map((x) => ({ ...this.decides(d, x), from: this.sessionName(x.by) }))),
      ...(this.withPeople && process.platform === "darwin" ? { awake: awakeView(this.desk) } : {}),
      ...(this.withPeople && this.notices ? { notify: this.notices.view() } : {}),
      ...(this.withPeople ? { pulse: this.pulse() } : {}),
      ...(this.withPeople || this.withFolks ? { blocked: this.blocked.map((b) => ({ id: b.id, name: b.title, text: b.text, at: iso(b.at) })), awaits: unasked(this.desk, this.awaits).map((a) => ({ id: a.id, name: a.title, text: a.text, at: iso(a.at), ...(this.deps.awaits ? { can: true } : {}), ...(a.picks ? { picks: a.picks.join("\n") } : {}) })) } : {}), ...(this.withPeople ? { board: this.board() } : {}),
      ...(this.withPeople && this.ai() ? { ai: this.ai() } : {}), ...(this.withPeople && this.deps.backup ? { backup: this.deps.backup.view(this.locale ?? localeOf(lark.get("locale"))) } : {}), ...(this.withPeople ? { voice: this.voice() } : {}), ...(this.withPeople && this.deps.tools ? { tools: this.deps.tools.view(this.locale ?? localeOf(lark.get("locale"))) } : {}), ...(this.withPeople && this.deps.extras ? { extras: this.deps.extras.view(this.lang()) } : {}),
      ...(this.deps.works ? { made: this.deps.works.view(this.aiInUse()) } : {}), ...(marks ? { marks: { on: marks.on } } : {}), usual: this.usual(), ...(this.inFront ? { update: updateView(version, this.locale ?? localeOf(lark.get("locale"))) } : {}),
      ...(this.withPeople && this.deps.notes?.view() ? { notes: this.deps.notes.view() } : {}),
      duty: this.duty(),
      free: { on: s.free !== null, done: s.free?.count ?? 0 }, trustAll: s.trustAll, except: s.trustAll ? s.except.map((x) => ({ ...x, app: "lark" })) : [], allowed: this.allowances(), ...(this.withPeople && this.deps.receiving ? { receive: this.deps.receiving.view([...new Set(this.desks.map((d) => d.app))]) } : {}), ...(this.withPeople && this.deps.plugins ? { plugins: this.deps.plugins.list() } : {}), trusts: this.desks.filter(this.shows).flatMap((d) => Object.entries(d.trusted()).map(([id, x]) => ({ id, name: x.name, app: d.app, group: this.member(d, id) !== undefined || this.target(d, id)?.scope === "group" }))),
      learning: { ...(k?.why ? { why: k.why } : {}), ...(k?.on && k.nothing ? { nothing: true } : {}), waits: this.studyWaits(), known: k?.noted ?? 0, on: k?.on ?? false, last: iso(k?.at), ...(k?.on && k.trouble ? { trouble: k.trouble } : friendTrouble(this.desk) ? { trouble: friendTrouble(this.desk) } : {}), ...(k?.on && k.left > 0 ? { done: k.total - k.left + 1, total: k.total } : {}) },
    };
  }

  /** The apps beside Lark whose chats are not read for learning now, and why. Of two accounts both have to wait. */
  private studyWaits(): Record<string, "paused" | "unread"> {
    const why = (d: Desk) => (held(this.desk, d) ? "paused" as const : d.get("error") ? "unread" as const : undefined), out: Record<string, "paused" | "unread"> = {};
    for (const d of this.desk.others.filter((x) => x.plan())) { const all = this.desk.others.filter((x) => x.app === d.app && x.plan()).map(why), w = all[0]; if (w && all.every(Boolean)) out[d.app] = w; }
    return out;
  }
  /** Looks at the sessions on this Mac. */
  async lookAtSessions(): Promise<void> {
    const data = await who(process.env, () => this.deps.run("ocs", "who", "--json"), { need: [] });
    if (data === null) return this.lookAtTabs();
    try {
      const pids = new Map((data.entries as { id?: string; pid?: number }[]).map((e) => [e.id, e.pid]));
      const found = roster(data);
      if (found) { this.there = found.keys; this.live = found.sessions.map((s) => ({ id: s.id, name: s.name, project: s.project, busy: s.busy, ...(s.silent ? { silent: s.silent } : {}), keys: s.keys, pid: pids.get(s.id), agent: s.agent, cwd: s.cwd })); }
      this.files.clear();
      await this.lookAtStarts();
    } catch { /* next look */ }
    await this.lookAtTabs();
  }
  private async lookAtTabs(): Promise<void> {
    if (this.withPeople) await this.deps.names?.().catch(() => {});
    if (this.withPeople || this.withFolks) try { this.blocked = this.deps.blocked?.() ?? []; this.awaits = await this.deps.awaits?.() ?? []; } catch { /* as before */ }
    await this.lookAtDoings();
  }
  /** Names cost a request to Lark each. */
  async lookAtNames(): Promise<void> {
    if (this.desk.plan()) for (const x of (await this.desk.details(this.desk.status())).coverage.separate) if (x.name) this.names.set(x.chat, x.name);
    for (const d of this.desks) if (d !== this.desk) await this.lookBeside(d).catch(() => {});
  }
  private besideAt = new Map<string, number>();
  /** In the other apps a chat that only a session follows has no name yet. */
  private async lookBeside(d: Desk): Promise<void> {
    const now = this.deps.now(), bare = d.status().coverage.separate.filter((x) => !x.name && !this.names.has(x.chat) && now - (this.besideAt.get(x.chat) ?? 0) >= UNNAMED_MS);
    for (const x of bare) this.besideAt.set(x.chat, now);
    for (const scope of ["group", "person"] as const) {
      const of = bare.filter((x) => (x.scope === "person") === (scope === "person"));
      if (of.length === 0) continue;
      // WeChat finds one by its id, without the account before it; its list of people would read each chat.
      const found = d.app === "wechat" ? (await Promise.all(of.map((x) => d.search(scope, x.chat.slice(x.chat.indexOf("~") + 1))))).flat() : (await d.candidates(scope, undefined, true)).items;
      for (const t of found) if (t.name && of.some((x) => x.chat === t.chat)) this.names.set(t.chat, t.name);
    }
  }
}

/** Follows links, also where the end of the path does not exist yet. */
function real(path: string): string {
  const at = resolve(path);
  try { return realpathSync(at); } catch { return dirname(at) === at ? at : join(real(dirname(at)), basename(at)); }
}
/** A home made for trying things out: on-call's and the sessions' state are both somewhere else than the user's own.
 * The user's home comes from the system, as HOME can be set to anything. */
export function testHome(env: NodeJS.ProcessEnv = process.env, mine = userInfo().homedir): boolean {
  if (!env.SHIKIGAMI_HOME || !env.OCS_HOME) return false;
  const own = [mine, homedir()].flatMap((h) => [join(h, ".shikigami"), join(h, ".ocs")]).map(real);
  const used = [home(), ocsHome(env), ...CHAT_APPS.flatMap((a) => [join(home(), a === "lark" ? "" : a, "desk.sqlite"), join(ocsHome(env), a, "state.json")])].map(real);
  return used.every((u) => own.every((o) => u !== o && !u.startsWith(o + "/")));
}

/** Asks them in a process of its own, so that one that hangs holds up nothing here. */
export async function askApart(ms = 45_000): Promise<Programs> {
  const [bin, ...self] = selfCommand(), r = await cliRunner(bin!, process.env, ms)([...self, ASK_COMMAND]);
  forgetShell(); // what the user sets there may be new, too
  if (r.code !== 0) throw Error("The programs could not be asked");
  return JSON.parse(r.stdout) as Programs;
}

async function modelsApart(): Promise<Models> {
  const [bin, ...self] = selfCommand(), r = await cliRunner(bin!, process.env, 60_000)([...self, MODELS_COMMAND]);
  if (r.code !== 0) throw Error("The models could not be listed");
  return JSON.parse(r.stdout) as Models;
}

/** `shikigami oncall app` */
export async function app(make: (at: (step: string) => void) => Desk, accounts?: Accounts, round?: MailRound, dates?: DatesPage, daily?: (desk: Desk) => DailyPage, apps?: (desk: Desk, told: (s: Standing) => void) => Promise<Standings>, tools?: (desk: Desk) => Toolbox, join?: (desk: Desk) => Record<string, Joining>, wecom?: Accounts, help?: (desk: Desk) => Helping, front?: Accounts, todos?: TodosPage, memory?: (desk: Desk) => MemoryPage, backup?: (desk: Desk) => Backups, skip: readonly string[] = [], notes?: (desk: Desk) => NotesPage, receiving?: Receiving): Promise<void> {
  // Said before each thing that is opened, and written at once: whoever waits for an answer knows then where this stands still.
  const at = (step: string) => { writeSync(1, JSON.stringify({ event: "step", step }) + "\n"); };
  const parent = process.ppid, trying = testHome();
  // Started by our signed app, or working on a home made for tests. Anything else, also a build of the app signed
  // for this Mac only, may look and not touch.
  const mayAct = async () => trying || (process.ppid === parent && (await meets(parent, OUR_APP)));
  const say = (m: object) => process.stdout.write(JSON.stringify(s.shown(m)) + "\n");
  console.log = console.error; // only messages belong on the pipe
  const sys = systemDeps();
  let past: Sessions | undefined, names: Sessions | undefined;
  const mine = () => (names ??= new Sessions(sys));
  const extras = trying ? undefined : new Recommended();
  at("data");
  const desk = make(at);
  at("ready");
  const box = trying ? undefined : tools?.(desk), kept = trying ? undefined : notes?.(desk), s = new AppSession(desk, {
    ...(box ? { tools: box } : {}), ...(kept ? { notes: kept } : {}), ...(extras ? { extras } : {}), ...(trying ? {} : { works: new Works() }), outcomes, plugins: { list: () => knownPlugins(), drop: (name) => dropPlugin(name) }, inbound: { on: () => letsIn(), off: () => shutInbound() }, ...(receiving && !trying ? { receiving } : {}), ...(join && !trying ? { join: join(desk) } : {}), ...(help && !trying ? { help: help(desk) } : {}),
    now: Date.now, mayAct, run: sys.run, running: () => receiverRunning(), touched: () => { if (!trying) touchBar(); }, ...(trying ? { prepare: async () => desk.prepare() } : {}), tabs: () => readTabs(process.env),
    hasRex: () => sys.has("rex"), sessions: () => (past ??= new Sessions(sys)), accounts, wecom, front, round, dates, todos, daily: daily?.(desk), memory: memory?.(desk), backup: backup?.(desk), ...(apps ? { apps: (told: (s: Standing) => void) => apps(desk, told) } : {}),
    doing: (owner) => mine().history.doing(owner), names: () => mine().tabs(), blocked: () => mine().blocked(), awaits: () => mine().awaits(), ask: () => askApart(), models: () => modelsApart(), skipped: skip,
  });
  let before = "", greeted = false, looking: Promise<void> | undefined;
  /** What it finds goes out with the next push. */
  const look = () => (looking ??= s.lookAtFaces().catch(() => {}).finally(() => { looking = undefined; }));
  const push = () => {
    if (!greeted) return;
    let state: object;
    try { state = s.state(); } catch (error) { console.error(error instanceof Error ? error.message : error); return; }
    const next = JSON.stringify(state);
    if (next === before) return;
    before = next;
    say({ event: "state", state });
  };
  s.changed = push;
  if (receiving) receiving.changed = push;
  let talked = "", saidAt = 0;
  const tell = () => {
    const talk = talkView(desk, Date.now(), !s.withPeople, s.cards, localeOf(desk.get("locale")), (id) => s.jobView(id)), next = JSON.stringify(talk);
    void s.openWanted().catch(() => {});
    saidAt = Date.now();
    if (!greeted || next === talked) return;
    talked = next;
    say({ event: "talk", talk });
  };
  s.talked = tell;
  if (box) box.changed = push;
  if (kept) kept.changed = push;
  if (extras) extras.changed = () => s.extrasChanged();
  const lines = createInterface({ input: process.stdin });
  lines.on("line", (line) => {
    if (line.trim() === "") return;
    // A paired phone's own process never hears this: the app writes its greeting anew.
    if (!s.phones && !s.far && line.includes('"phones":true')) s.phones = new Phones(desk, { now: Date.now, mayAct, say });
    if (!s.shares && !s.far && line.includes('"shares":true')) s.shares = new Shares(desk, { now: Date.now, mayAct, say });
    if (!s.sites && !s.far && line.includes('"sites":true')) s.sites = new Sites(desk, { now: Date.now, mayAct, say });
    if (!s.notices && line.includes('"notifies":true')) { const n = (s.notices = s.notes(say)); void mayAct().then((may) => { n.on = may; }); }
    void s.handle(line).then(async (answer) => {
      say(answer);
      if (!("ok" in answer) || !line.includes('"hello"')) return;
      if (greeted) return push();
      greeted = true;
      const apps = s.lookAtApps(), around = s.lookAround();
      await Promise.race([Promise.all([s.lookAtSessions(), s.lookAtNames().catch(() => {}), Promise.race([apps, Bun.sleep(1_500)])]), Bun.sleep(5_000)]);
      for (const later of [apps, around]) void later.then(push, () => {});
      try { s.state(); } catch { /* push() tells */ } // which sessions there are to look at
      const told = s.lookAtDoings();
      await Promise.race([told, Bun.sleep(1_500)]);
      tell();
      push();
      void told.then(push);
      if (!trying) void look();
    });
  });
  // The app is gone, or this program was replaced by an upgrade: the app starts the new one. Open questions end here.
  const path = program(), self = () => { try { const f = statSync(path); return f.ino + " " + f.mtimeMs; } catch { return ""; } }, began = self(); // "" for a moment while Homebrew changes the link
  lines.on("close", () => process.exit(0));
  const every = (ms: number, work: () => unknown) => { void (async () => { while (true) { await Bun.sleep(ms); try { await work(); } catch { /* next time */ } } })(); };
  every(PUSH_MS, () => { if (process.ppid !== parent || ![began, ""].includes(self())) process.exit(0); if (greeted) s.beat(); });
  if (!trying) every(60_000, () => { keepCurrent(); keepCounted(); ensureKeeper(); });
  // The page of tools is read ahead once things are quiet: asking after every tool takes seconds, and minutes on a busy computer.
  if (box?.warm) void (async () => { do await Bun.sleep(20_000); while (loadavg()[0]! > cpus().length); await box.warm!(); })().catch(() => {});
  if (kept) every(60 * 60_000, () => kept.remind());
  if (kept?.round) every(10 * 60_000, () => kept.round!());
  every(500, () => { if (greeted && (s.front || Date.now() - saidAt >= PUSH_MS)) tell(); });
  every(1_000, () => (greeted ? s.phones?.look() : undefined));
  every(500, () => (greeted ? s.shares?.look() : undefined));
  every(500, () => (greeted ? s.sites?.look() : undefined));
  every(1_000, () => (greeted ? s.notices?.look() : undefined));
  let rounds = 0;
  every(ROSTER_MS, () => greeted && (s.front || ++rounds % 4 === 0) && s.lookAtSessions());
  // Which sessions run changes by itself; only looked at once the app has shown them.
  let ran = "";
  every(RUN_MS, () => {
    if (past === undefined || !s.front) return;
    const next = running(sys).map((r) => r.id + r.busy + r.waits + r.background + (r.put !== undefined)).sort().join() + past.reading();
    if (next !== ran) { ran = next; say({ event: "sessions" }); }
  });
  every(NAMES_MS, () => greeted && s.lookAtNames());
  let asked = 0;
  every(NAMES_MS, () => greeted && (s.front || ++asked % 5 === 0) && s.lookAtApps());
  // Somebody waits in front of it for a sign-in to show.
  every(FIRST_MS, () => greeted && (s.first() === "app" || s.waits) && s.lookAtApps());
  every(FIRST_MS, () => greeted && s.waitsAi && s.lookAtSigningAi());
  if (!trying) every(FACES_MS, () => greeted && look());
  await new Promise(() => {});
}
