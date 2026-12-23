// The longest wakes still fit in one inline note, with the trust line and the pointer to who does what.
import { LOCALES } from "../../src/i18n.ts";
import { expect, test } from "bun:test";
import { partyNoteText } from "../../src/platforms/lark/party/cli.ts";
import { partyBatchNote, partyNote, type PartyMember } from "../../src/platforms/lark/party/party.ts";
test("full rules, trust and know lines stay under 4096 bytes", () => {
  const member: PartyMember = { chat: "oc_0123456789abcdef0123456789abcdef", owner: "claude-aaaa0001", title: "产品和服务端联调群", joined: 0, active: 0, tenant: null };
  const people = { owner: "ou_me", people: { ou_a: { name: "小林", at: 1 } } };
  for (const lang of LOCALES) for (const kind of ["mention", "message"] as const) {
    const base = partyNoteText(lang), T = { ...base, silent: base.silent + "\n" + base.know };
    const items = [1, 2, 3, 4].map((i) => ({ message: { message_id: "om_" + "z".repeat(32) + i, content: "长".repeat(2000), sender: { id: "ou_a", name: "小林" } } as never, kind }));
    for (const note of [partyNote(items[0]!.message, member, kind, T, false, people), partyBatchNote(items, member, T, false, people)]) expect(Buffer.byteLength(note)).toBeLessThan(4096);
  }
});
