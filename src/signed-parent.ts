// Which program started this one? Asked before it may act on the user's behalf, see platforms/lark/oncall-app.ts.
// macOS checks the running process itself, not the file it came from. `codesign -R … +pid` cannot: it fails on
// every requirement that looks at a certificate.

const TEAM = "6ZPXG4KVVS", APP = "com.leeguooooo.shikigami.app";
/** Our app, signed with our Developer ID. */
export const OUR_APP = 'identifier "' + APP + '" and anchor apple generic and certificate 1[field.1.2.840.113635.100.6.2.6] exists and certificate leaf[field.1.2.840.113635.100.6.1.13] exists and certificate leaf[subject.OU] = "' + TEAM + '"';

/** Whether the process is what the requirement describes. False when in doubt. */
export async function meets(pid: number, requirement: string): Promise<boolean> {
  if (process.platform !== "darwin" || !Number.isSafeInteger(pid) || pid <= 1) return false;
  try {
    const { dlopen, ptr } = await import("bun:ffi");
    const cf = dlopen("/System/Library/Frameworks/CoreFoundation.framework/CoreFoundation", {
      CFDataCreate: { args: ["ptr", "ptr", "i64"], returns: "ptr" },
      CFPropertyListCreateWithData: { args: ["ptr", "ptr", "u64", "ptr", "ptr"], returns: "ptr" },
      CFStringCreateWithCString: { args: ["ptr", "ptr", "u32"], returns: "ptr" },
      CFRelease: { args: ["ptr"], returns: "void" },
    }).symbols;
    const sec = dlopen("/System/Library/Frameworks/Security.framework/Security", {
      SecCodeCopyGuestWithAttributes: { args: ["ptr", "ptr", "u32", "ptr"], returns: "i32" },
      SecRequirementCreateWithString: { args: ["ptr", "u32", "ptr"], returns: "i32" },
      SecCodeCheckValidity: { args: ["ptr", "u32", "ptr"], returns: "i32" },
    }).symbols;
    const made: number[] = [], own = (p: unknown) => { if (!p) throw Error("Security framework"); made.push(p as number); return p as never; };
    const out = (call: (at: never) => number) => { const at = new BigUint64Array(1); if (call(ptr(at) as never) !== 0) throw Error("Security framework"); return own(Number(at[0])); };
    try {
      // A property list is the short way to a dictionary: kSecGuestAttributePid is "pid".
      const plist = Buffer.from('<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>pid</key><integer>' + pid + "</integer></dict></plist>");
      const data = own(cf.CFDataCreate(null, ptr(plist), plist.length)), who = own(cf.CFPropertyListCreateWithData(null, data, 0, null, null));
      const text = Buffer.from(requirement + "\0"), wanted = own(cf.CFStringCreateWithCString(null, ptr(text), 0x08000100));
      const code = out((at) => sec.SecCodeCopyGuestWithAttributes(null, who, 0, at)), rule = out((at) => sec.SecRequirementCreateWithString(wanted, 0, at));
      return sec.SecCodeCheckValidity(code, 0, rule) === 0;
    } finally { for (const p of made) cf.CFRelease(p as never); }
  } catch { return false; }
}
