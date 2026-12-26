// The directory a long-running process stands in. When that directory is deleted (a merged worktree, a temporary
// folder), recent macOS (seen on 27, not on 15) fails every program the process starts with ENOENT, whatever its path: a poller once read nothing for 32
// minutes that way. The poller goes home at the start; on call keeps its project and moves when it is gone.
import { statSync } from "node:fs";
import { homedir } from "node:os";
import { projectOf } from "./sessions/history.ts";

const inode = (dir: string) => { try { const s = statSync(dir); return s.dev + ":" + s.ino; } catch { return undefined; } };
const go = (...dirs: string[]) => {
  for (const dir of dirs) try { process.chdir(dir); return dir; } catch { /* the next one */ }
  return "/";
};

/** Away from whatever directory the command was typed in. */
export function goHome(): void { go(homedir(), "/"); }

/** Stay in this directory while it is there; when it was deleted, or deleted and made again, go to the new one, its repository or home.
 * Returns the look at it, which a test calls itself. */
export function keepPlace(everyMs = 5_000): () => void {
  let dir: string;
  try { dir = process.cwd(); } catch { goHome(); dir = process.cwd(); }
  const main = projectOf(dir).dir;
  let was = inode(dir);
  const look = () => {
    if (was !== undefined && inode(dir) === was) return;
    dir = go(dir, main, homedir(), "/");
    was = inode(dir);
  };
  look();
  setInterval(look, everyMs).unref();
  return look;
}
