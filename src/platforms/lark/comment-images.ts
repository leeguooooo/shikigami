import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, isAbsolute } from "node:path";
import { randomUUID } from "node:crypto";
import type { BrowserSettings } from "../types.ts";
import type { User } from "./tasks.ts";

export type { BrowserSettings };
export const hasImage = (content: unknown) =>
  typeof content === "string" && /\[(?:Image|图片)\]/i.test(content);

// The Task API can return a placeholder instead of the pasted image.
// Only export rendered images in the requested task and comment. No credential extraction.
function canvasScript(task: string, comment: string, origin: string) {
  const target = JSON.stringify({ task, comment, origin });
  return `(()=>{
 const target=${target};
 if(location.origin!==target.origin||new URL(location.href).searchParams.get("task")!==target.task)throw Error("wrong task");
 const nodes=[...document.querySelectorAll("img[data-image-key]")];
 const roots=new Map();
 for(const img of nodes){
  const box=img.closest("[data-comment-id]");
  if(!box||box.dataset.commentId!==target.comment)continue;
  if(!roots.has(box))roots.set(box,new Map());
  roots.get(box).set(img.dataset.imageKey,img);
 }
 const hit=[...roots.keys()].filter(box=>box.dataset.commentId===target.comment);
 const root=hit.length===1?hit[0]:null;
 if(!root)throw Error("ambiguous comment");
 const images=[...roots.get(root).values()];
 if(images.length>8)throw Error("too many images");
 const pictures=images.map(img=>{
   if(!img.complete||!img.naturalWidth||img.naturalWidth*img.naturalHeight>12000000)throw Error("image unavailable");
   const canvas=document.createElement("canvas");
   canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;
   canvas.getContext("2d").drawImage(img,0,0);
   return canvas.toDataURL("image/png");
 });
 return "SHIKIGAMI_IMAGES="+JSON.stringify({task:target.task,comment:target.comment,pictures});
})()`;
}

export function exportComment(
  api: User,
  task: string,
  comment: string,
  browser: BrowserSettings,
  run?: (args: string[]) => string,
) {
  const { bin, profile, origin } = browser;
  const url = new URL(origin);
  if (
    !isAbsolute(bin) ||
    !profile ||
    url.protocol !== "https:" ||
    url.origin !== origin ||
    !/(^|\.)(larksuite\.com|feishu\.cn)$/.test(url.hostname) ||
    !/^[a-zA-Z0-9_-]+$/.test(comment)
  )
    throw Error("Invalid Lark browser settings");
  const comments = [
    ...api.list("items", "task", "comments", "list", "--resource-id", task),
  ].filter((c) => hasImage(c.content));
  if (
    !comments.some(
      (c) =>
        c.id === comment &&
        c.creator?.type === "user" &&
        c.creator.id === api.config.owner,
    )
  )
    throw Error("No matching comment");
  const session = "shiki-" + randomUUID();
  const chrome =
    run ??
    ((args: string[]) => {
      const r = spawnSync(
        bin,
        ["--session", session, "--browser", profile, ...args],
        { encoding: "utf8", timeout: 30000, maxBuffer: 24 * 1024 * 1024 },
      );
      if (r.status !== 0) throw Error("Cannot export comment images");
      return r.stdout;
    });
  const dir = mkdtempSync(join(tmpdir(), "shiki-comment-"));
  const prior = process.cwd();
  try {
    chrome([
      "open",
      origin +
        "/next/task/my-tasks?task=" +
        encodeURIComponent(task) +
        "&autoScrollTarget=comments",
      "--open-profile-window",
    ]);
    chrome(["wait", "img[data-image-key]"]);
    const raw = chrome(["eval", canvasScript(task, comment, origin)]);
    const marker = "SHIKIGAMI_IMAGES=",
      at = raw.lastIndexOf(marker);
    if (at < 0) throw Error("Missing comment marker");
    const data = JSON.parse(raw.slice(at + marker.length).trim());
    if (
      data.task !== task ||
      data.comment !== comment ||
      !Array.isArray(data.pictures) ||
      !data.pictures.length ||
      data.pictures.length > 8
    )
      throw Error("Wrong image group");
    const files = data.pictures.map((uri: unknown, i: number) => {
      if (typeof uri !== "string" || !uri.startsWith("data:image/png;base64,"))
        throw Error("Invalid picture");
      const bytes = Buffer.from(uri.slice(22), "base64");
      if (
        bytes.length < 24 ||
        bytes.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a"
      )
        throw Error("Invalid PNG");
      const file = "comment-" + comment + "-" + (i + 1) + ".png";
      writeFileSync(join(dir, file), bytes, { mode: 0o600, flag: "wx" });
      return file;
    });
    process.chdir(dir);
    for (const file of files)
      api.call(
        "task",
        "+upload-attachment",
        "--resource-id",
        task,
        "--file",
        file,
      );
    return files.length;
  } finally {
    process.chdir(prior);
    rmSync(dir, { recursive: true, force: true });
    try {
      chrome(["done"]);
    } catch {}
  }
}
