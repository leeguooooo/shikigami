// The poller knows its own account through a moment in which the CLI cannot tell it.
import { expect, test } from "bun:test";
import { knownIds } from "../src/wake-cli.ts";

test("an answer without the account keeps the one we know, and is asked again soon", () => {
  const start = knownIds({}, { user: "ou_me", bot: "cli_a" });
  expect(start).toEqual({ ids: { user: "ou_me", bot: "cli_a" }, again: 1_200_000 });
  for (const told of [{}, { bot: "cli_a" }, { user: [] }, { user: undefined }]) {
    expect(knownIds(start.ids, told)).toEqual({ ids: { user: "ou_me", bot: "cli_a" }, again: 30_000 });
  }
});

test("unknown from the start: asked again soon; another account takes over", () => {
  expect(knownIds({}, {})).toEqual({ ids: {}, again: 30_000 });
  expect(knownIds({ user: "ou_me" }, { user: "ou_other" })).toEqual({ ids: { user: "ou_other" }, again: 1_200_000 });
});
