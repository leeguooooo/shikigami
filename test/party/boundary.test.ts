import { expect, test } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve, dirname } from "node:path";

// Module boundaries (docs/platforms.md):
// - core (src/*.ts) reaches a platform only through src/platforms/index.ts and src/platforms/types.ts;
// - a platform (src/platforms/<id>/) never imports another platform;
// - agent party is a Lark add-on (docs/party.md): only the Lark command layer imports it, and party never
//   imports the command layers above it.
const SRC = join(import.meta.dir, "..", "..", "src");
const imports = (file: string) => [...readFileSync(file, "utf8").matchAll(/from\s+"([^"]+)"|import\(\s*"([^"]+)"\s*\)/g)].map((m) => m[1] ?? m[2]!);
const walk = (dir: string): string[] => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? walk(p) : f.endsWith(".ts") ? [p] : [];
});
const targets = (file: string) => imports(file).filter((i) => i.startsWith(".")).map((i) => relative(SRC, resolve(dirname(file), i)));

test("core reaches platforms only through the registry and the shared types", () => {
  const offenders = readdirSync(SRC).filter((f) => f.endsWith(".ts"))
    .flatMap((f) => targets(join(SRC, f)).filter((t) => t.startsWith("platforms/") && !["platforms/index.ts", "platforms/types.ts"].includes(t)).map((t) => f + " → " + t));
  expect(offenders).toEqual([]);
});

test("platforms do not import each other", () => {
  const root = join(SRC, "platforms");
  const bad = walk(root).flatMap((file) => {
    const own = relative(root, file).split("/")[0]!;
    if (own.endsWith(".ts")) return [];
    return targets(file).filter((t) => t.startsWith("platforms/") && t.split("/").length > 2 && t.split("/")[1] !== own)
      .map((t) => relative(SRC, file) + " → " + t);
  });
  expect(bad).toEqual([]);
});

test("only the Lark command layer imports agent party", () => {
  const offenders = walk(SRC).filter((f) => !relative(SRC, f).startsWith("platforms/lark/party/") && relative(SRC, f) !== "platforms/lark/cli.ts")
    .filter((f) => targets(f).some((t) => t.startsWith("platforms/lark/party/")))
    .map((f) => relative(SRC, f));
  expect(offenders).toEqual([]);
});

test("agent party does not import the command layers (platforms/lark/cli.ts, cli.ts)", () => {
  const dir = join(SRC, "platforms", "lark", "party");
  const bad = walk(dir).flatMap((f) => targets(f).filter((t) => t === "platforms/lark/cli.ts" || t === "cli.ts").map((t) => relative(SRC, f) + " → " + t));
  expect(bad).toEqual([]);
});
