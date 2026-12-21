import {openSync, closeSync, fstatSync, constants, readSync} from "node:fs";
export const SEEN_TAIL_BYTES = 8 * 1024 * 1024;
export const CLAUDE_PROJECTS_DIR_ENV = "OCS_CLAUDE_PROJECTS_DIR";
export function readRecordTail(path: string, maxBytes = SEEN_TAIL_BYTES): string[] {
  let fd: number;
  try {
    // O_NONBLOCK：路径若被换成命名管道，阻塞式 open 会一直等写端，fstat 校验根本轮不到。
    fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  } catch {
    return [];
  }
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || (typeof process.getuid === "function" && stat.uid !== process.getuid())) return [];
    const size = stat.size;
    const start = Math.max(0, size - maxBytes);
    const buffer = Buffer.alloc(size - start);
    let read = 0;
    while (read < buffer.length) {
      const n = readSync(fd, buffer, read, buffer.length - read, start + read);
      if (n <= 0) break;
      read += n;
    }
    const lines = buffer.subarray(0, read).toString("utf8").split("\n");
    if (start > 0) lines.shift(); // 第一行可能被截断
    return lines;
  } catch {
    return [];
  } finally {
    closeSync(fd);
  }
}
