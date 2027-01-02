import { clean } from "./duty.ts";
import { ON_CARD } from "./folks.ts";
import type { People, Shown } from "./people-view.ts";

export type PhoneAct = { do: string; id: string; person: string; tag: string; text: string };
export type PhoneChange = { name: string; apply: () => boolean };

export function phoneAct(raw: unknown): PhoneAct | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return;
  const a: PhoneAct = { do: "", id: "", person: "", tag: "", text: "" };
  for (const [key, value] of Object.entries(raw)) {
    if (!Object.hasOwn(a, key) || typeof value !== "string" || value.length > 200) return;
    a[key as keyof PhoneAct] = value;
  }
  if (!a.id || /[,\p{Cc}]/u.test(a.id + a.person)) return;
  a.text = clean(a.text);
  switch (a.do) {
    case "pp-kin": return !a.tag && !a.person && ["yes","no","reset"].includes(a.text) ? a : undefined;
    case "pp-set":
      if (!Object.hasOwn(raw, "text") || (a.person && (a.tag !== "boss" || !a.text))) return;
      if (ON_CARD.includes(a.tag) || (a.text && ["recall", "phone", "email", "birthday"].includes(a.tag))) return a;
      return;
    case "pp-link": case "pp-part":
      if (a.person && a.person !== a.id && !a.tag && !a.text) return a;
      return;
    case "mm-name": case "mm-split":
      if (!a.tag && !a.person && Object.hasOwn(raw, "text") && (a.do === "mm-name" || a.text)) return a;
      return;
    case "mm-forget": case "mm-same": case "mm-two":
      if (!a.tag && !a.person && !a.text) return a;
  }
}

export function editPeople(a: PhoneAct, people: People, everybody: () => Shown[]): PhoneChange | undefined {
  const { id, person, tag, text } = a;
  function current() {
    const all = everybody();
    const find = (key: string) => all.find(p => p.sides.some(s => s.key === key));
    const p = find(id), q = person ? find(person) : undefined;
    const side = p?.sides.find(s => s.key === id);
    if (!p || !side) return;
    if (a.do === "pp-set") {
      if (side.app === "lark" && ["relation", "met", "about"].includes(tag)) return;
      if (side.app !== "lark" && ["title", "team", "office", "near", "boss"].includes(tag)) return;
      if (tag === "boss" && text && person !== "me" && (!q || q === p)) return;
    } else if (!q || (a.do === "pp-part") !== (p === q)) return;
    // Recheck both membership and the value being cleared, without putting it in the question.
    const stamp = JSON.stringify([p.id, p.sides, q && q !== p ? [q.id, q.sides] : null]);
    return { stamp, name: q && a.do !== "pp-set" ? [side.name, q.sides.find(s => s.key === person)!.name].join(" · ") : p.name };
  }
  const before = current();
  if (!before) return;
  return { name: before.name, apply() {
    if (current()?.stamp !== before.stamp) return false;
    if (a.do === "pp-set") people.set([id], tag, text, person || undefined);
    else if (a.do === "pp-link") people.link(id, person);
    // People.part only rejects a suggestion. These accounts are already joined.
    else if (a.do === "pp-part") people.unlink(person);
    else return false;
    return true;
  } };
}
