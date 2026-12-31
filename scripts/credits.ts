// What of others is built into the app and the command, with the licence of each: app/credits/packages.json, which the page
// "What it is made with" shows. Run it after go.mod or package.json changed:
//   bun scripts/credits.ts            writes the list
//   bun scripts/credits.ts --check    fails when the list is not what is built, or a licence is not known
// It asks Go which packages really go into the app on each system, and reads the licences out of the packages themselves.
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";

export interface Package { name: string; version: string; licence: string; url: string; /** app, phone or command. */ in: string[]; /** Where in `texts`. */ texts: number[] }
export interface Credits { packages: Package[]; texts: string[] }
interface Found { name: string; version: string; licence: string; url: string; in: Set<string>; texts: string[] }

const ROOT = join(import.meta.dir, ".."), APP = join(ROOT, "app"), OUT = join(APP, "credits", "packages.json");
const LEGAL = /^(licen[cs]e|copying|notice)(\.(md|txt))?$/i;
const TARGETS = [
  { os: "darwin", arch: "arm64", dir: ".", in: "app" }, { os: "darwin", arch: "amd64", dir: ".", in: "app" }, { os: "windows", arch: "amd64", dir: ".", in: "app" },
  { os: "ios", arch: "arm64", dir: "./phone", in: "phone" }, { os: "android", arch: "arm64", dir: "./phone", in: "phone" },
];
/** What Gradle adds to the app for Android comes without a text of its own; all of it is under the Apache licence. */
const APACHE_GROUPS = [/^androidx\./, /^com\.google\.android\.material$/, /^org\.jetbrains\./, /^com\.google\.zxing$/];

const flat = (s: string) => s.replace(/\s+/g, " ");
/** The licence that a text is, or "" when it is none that is known here. */
export function licenceOf(text: string): string {
  const t = flat(text), has = (s: string) => t.toLowerCase().includes(s.toLowerCase());
  const all = [
    ...(has("UNLICENSE or the BSD") ? ["Unlicense OR BSD-3-Clause"] : has("This is free and unencumbered software released into the public domain") ? ["Unlicense"] : []),
    ...(has("Apache License") && has("Version 2.0, January 2004") ? ["Apache-2.0"] : []),
    ...(has("Permission is hereby granted, free of charge, to any person obtaining a copy") ? ["MIT"] : []),
    ...(has("Permission to use, copy, modify, and distribute this software") || has("Permission to use, copy, modify, and/or distribute this software") ? ["ISC"] : []),
    ...(!has("UNLICENSE or the BSD") && has("Redistribution and use in source and binary forms") ? [has("Neither the name") || has("used to endorse or promote") ? "BSD-3-Clause" : "BSD-2-Clause"] : []),
  ];
  return all.join(" AND ");
}
const legal = (dir: string): string[] => (existsSync(dir) ? readdirSync(dir).filter((f) => LEGAL.test(f)).sort().map((f) => readFileSync(join(dir, f), "utf8")) : []);
const text = (name: string) => readFileSync(join(APP, "credits", "texts", name), "utf8");

function run(cmd: string, args: string[], env: Record<string, string> = {}): string {
  const r = spawnSync(cmd, args, { cwd: APP, env: { ...process.env, ...env }, encoding: "utf8", maxBuffer: 1 << 28 });
  if (r.status !== 0) throw Error(cmd + " " + args.join(" ") + ": " + (r.stderr || r.error?.message));
  return r.stdout;
}
/** The modules that go into the app, with the texts of those directories of theirs that are used. */
function goModules(add: (f: Omit<Found, "in">, where: string) => void): void {
  for (const t of TARGETS) {
    const dirs = new Map<string, { version: string; root: string; used: Set<string> }>();
    for (const line of run("go", ["list", "-deps", "-f", "{{if .Module}}{{if not .Module.Main}}{{.Module.Path}}\t{{.Module.Version}}\t{{.Module.Dir}}\t{{.Dir}}{{end}}{{end}}", t.dir], { GOOS: t.os, GOARCH: t.arch, CGO_ENABLED: "1" }).split("\n")) {
      const [name, version, root, dir] = line.split("\t");
      if (!dir) continue;
      const m = dirs.get(name!) ?? { version: version!, root: root!, used: new Set([root!]) };
      for (let d = dir; d.startsWith(root! + "/"); d = dirname(d)) m.used.add(d);
      dirs.set(name!, m);
    }
    for (const [name, m] of dirs) {
      const texts = [...m.used].sort().flatMap(legal);
      add({ name, version: m.version, licence: licenceOf(legal(m.root).join("\n")), url: /^github\.com\//.test(name) ? "https://" + name.split("/").slice(0, 3).join("/") : "https://pkg.go.dev/" + name, texts }, t.in);
      if (t.os === "android" && name === "github.com/egoist/mygo") gradle(m.root, m.used, (g, v) => add({ name: g, version: v, licence: APACHE_GROUPS.some((x) => x.test(g.split(":")[0]!)) ? "Apache-2.0" : "", url: "https://mvnrepository.com/artifact/" + g.replace(":", "/"), texts: [text("apache-2.0.txt")] }, "phone"));
    }
  }
}
/** What MyGo's shell for Android and the plugins in use bring. */
function gradle(root: string, used: Set<string>, add: (name: string, version: string) => void): void {
  const shell = readFileSync(join(root, "internal/mobile/android/mygo/build.gradle.kts"), "utf8").split("\n").filter((l) => /^\s*(implementation|api)\("/.test(l));
  const plugins = [...used].map((d) => join(d, "mygo-plugin.json")).filter((f) => existsSync(f)).map((f) => readFileSync(f, "utf8"));
  for (const m of [...shell, ...plugins].join("\n").matchAll(/"([\w.-]+:[\w.-]+):([\w.-]+)"/g)) add(m[1]!, m[2]!);
}
/** Under the LGPL, each with where its source is. The page says so; anything else under it stops the release. */
const LGPL: Record<string, string> = { "JavaScriptCore (WebKit)": "https://github.com/oven-sh/WebKit" };
/** Goes with our own licence, MIT. */
export function fits(licence: string, name: string): boolean {
  return licence.split(" AND ").every((all) => all.split(" OR ").some((x) => /^(MIT|ISC|0BSD|Unlicense|Zlib|BlueOak-1\.0\.0|Apache-2\.0|BSD-[23]-Clause)$/.test(x.trim()) || (/^LGPL-/.test(x.trim()) && name in LGPL)));
}
const TERMS: Record<string, string> = { mit: "mit.txt" };
/** What `bun build` can put into the command: package.json's dependencies and all of theirs. */
function npmPackages(add: (f: Omit<Found, "in">, where: string) => void): void {
  const seen = new Set<string>();
  const find = (name: string, from: string): string | null => { for (let d = from; ; d = dirname(d)) { const at = join(d, "node_modules", name); if (existsSync(join(at, "package.json"))) return at; if (relative(ROOT, d) === "") return null; } };
  const take = (name: string, from: string, optional = false): void => {
    const at = find(name, from);
    if (at === null) { if (optional) return; throw Error(name + " is not installed: bun install --frozen-lockfile --ignore-scripts"); }
    if (seen.has(at)) return;
    seen.add(at);
    const p = JSON.parse(readFileSync(join(at, "package.json"), "utf8")), ours = p.private === true, said = typeof p.license === "string" ? p.license.replace(/^\((.*)\)$/, "$1") : "";
    let texts = legal(at);
    if (texts.length === 0) {
      const readme = readdirSync(at).find((f) => /^readme(\.md)?$/i.test(f)), body = readme ? readFileSync(join(at, readme), "utf8") : "", from = body.search(/^#*\s*licen[cs]e\b/im);
      if (from >= 0 && licenceOf(body.slice(from)) !== "") texts = [body.slice(from)];
      // Names its licence and brings no text: the usual one, and that is said.
      else if (TERMS[said.toLowerCase()]) texts = ["The package names the " + said + " licence and comes without its text. This is the standard text.\nAuthor: " + (typeof p.author === "string" ? p.author : p.author?.name ?? "not named") + "\n\n" + text(TERMS[said.toLowerCase()]!)];
    }
    // Said in the file itself, and nowhere in the licence of the package.
    const words = join(at, "crypto", "words.js"), origin = p.name === "telegram" && existsSync(words) ? /^\s*\*\s*(Imported from \S+)/m.exec(readFileSync(words, "utf8"))?.[1] : undefined;
    if (origin) texts = [...texts, "A part of this package, crypto/words.js, says of itself: \"" + origin + "\". It comes with telegram, under the licence above."];
    if (!ours) add({ name: p.name, version: p.version, licence: texts.length > 0 ? said || licenceOf(texts.join("\n")) : "", url: "https://www.npmjs.com/package/" + p.name, texts }, "command");
    for (const n of Object.keys(p.dependencies ?? {})) take(n, at);
    for (const n of Object.keys(p.optionalDependencies ?? {})) take(n, at, true);
  };
  for (const n of Object.keys(JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")).dependencies)) take(n, ROOT);
}
/** Neither Go nor npm tells of these. */
function others(add: (f: Omit<Found, "in">, where: string) => void): void {
  const go = /^go (\S+)$/m.exec(readFileSync(join(APP, "go.mod"), "utf8"))![1]!, bun = /bun-version: (\S+)/.exec(readFileSync(join(ROOT, ".github/workflows/release.yml"), "utf8"))![1]!;
  for (const where of ["app", "phone"]) {
    add({ name: "Go", version: go, licence: "BSD-3-Clause", url: "https://go.dev", texts: [text("go.txt")] }, where);
    add({ name: "Lucide", version: "", licence: "ISC", url: "https://lucide.dev", texts: [readFileSync(join(APP, "icons/lucide/LICENSE"), "utf8")] }, where);
  }
  add({ name: "Bun", version: bun, licence: "MIT", url: "https://bun.sh", texts: [text("bun.md")] }, "command");
  add({ name: "JavaScriptCore (WebKit)", version: "", licence: "LGPL-2.0-or-later", url: "https://github.com/oven-sh/WebKit", texts: [text("javascriptcore.txt")] }, "command");
}

export function collect(): { credits: Credits; unknown: string[] } {
  const all = new Map<string, Found>();
  const add = (f: Omit<Found, "in">, where: string) => { const key = f.name + " " + f.version, had = all.get(key); if (had) { had.in.add(where); for (const t of f.texts) if (!had.texts.includes(t)) had.texts.push(t); } else all.set(key, { ...f, in: new Set([where]) }); };
  goModules(add); npmPackages(add); others(add);
  const texts: string[] = [], unknown: string[] = [];
  const packages = [...all.values()].sort((a, b) => (a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1)).map((f): Package => {
    if (f.texts.length === 0 || !fits(f.licence, f.name)) unknown.push(f.name + " " + f.version + " (" + (f.licence || "none known") + ")");
    return { name: f.name, version: f.version, licence: f.licence, url: f.url, in: [...f.in].sort(), texts: f.texts.map((t) => { const clean = t.replaceAll("\r\n", "\n").replace(/^\n+|\s+$/g, ""), at = texts.indexOf(clean); return at >= 0 ? at : texts.push(clean) - 1; }) };
  });
  return { credits: { packages, texts }, unknown };
}

if (import.meta.main) {
  // The app embeds the list, so Go cannot be asked without one.
  if (!existsSync(OUT)) writeFileSync(OUT, JSON.stringify({ packages: [], texts: [] }) + "\n");
  const { credits, unknown } = collect(), next = JSON.stringify(credits, null, 1) + "\n";
  if (unknown.length > 0) { console.error("No licence that goes with ours: " + unknown.join(", ") + ". Look it up before this goes out."); process.exit(1); }
  if (process.argv.includes("--check")) {
    if (!existsSync(OUT) || readFileSync(OUT, "utf8") !== next) { console.error("app/credits/packages.json is not what is built: run bun scripts/credits.ts"); process.exit(1); }
  } else writeFileSync(OUT, next);
  console.log(credits.packages.length + " packages, " + credits.texts.length + " licence texts");
}
