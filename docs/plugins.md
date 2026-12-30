# Plugins

English · [简体中文](plugins.zh-CN.md)

A session that meets a complex job can hand it to a program you installed, such as a tool that runs several agents. The result comes back to the same session. Shikigami ships no plugin. Without one, sessions are told nothing new.

## Add one

```sh
shikigami plugin add <directory>     # in your own terminal; it shows what will run and asks for yes
shikigami plugin list
shikigami plugin remove <name>
```

The Mac app lists your plugins and their last five runs at the bottom of the **Tools** page, with what came back. It only shows them. Without a plugin there is nothing to see there.

Only you can add or remove a plugin: an agent cannot. Your own terminal is one that no agent session runs in: inside a session, even one with a terminal, `add` and `remove` are refused and `run` asks you. Shikigami records the real places of the directory and of the command it starts (links followed; when the command is a link, `add` shows both its name, which is what gets started, and where it leads), and the checksums of `plugin.json` and of that command. When any of these changes, the plugin is off until you add it again, and an earlier yes no longer counts.

## Every run needs your yes

A session runs:

```sh
shikigami plugin run <name> --title '<title>' --file <task file> [--cwd <directory>]
```

In your own terminal you type `yes`. Otherwise the request comes to you [over on-call](oncall.md#decisions-that-sessions-need-from-you), and after your yes the session runs the very same command again. Only your own answer counts, not a delegate's and not a standing permission. To agree, react with 👍 in Lark, choose yes in the app, or answer with `shikigami oncall answer` in your own terminal; a written reply in any chat starts no plugin. Without Lark, the request can also go to your own chat: that only tells you, so decide in the app or the terminal. The yes holds once, for that plugin, title, task, directory and session. Without on-call, run the command in your own terminal.

Repeating the command shows the existing run and starts nothing. To start once more, add `--again`; that needs a new yes. When it is unclear whether a plugin started (timeout, bad answer, bad exit, a crash), the run is `unknown` and is never started again by itself. `shikigami plugin runs [<id>]` shows runs and results.

## Write one

A directory with `plugin.json`:

```json
{
  "version": 1,
  "name": "crew",
  "description": "Runs a group of agents on one task",
  "when": "work that needs several people's worth of effort",
  "command": ["start.sh"]
}
```

`name` is lower-case letters, digits, `-` and `_`. The first item of `command` is a path inside the directory or an absolute path; the rest are fixed arguments. No shell is involved.

Make your script itself the first item, with a `#!` line. With an interpreter first, such as `["/bin/sh", "run.sh"]`, only `/bin/sh` is checked: a change to `run.sh` goes unnoticed. On Windows the first item, and the file it leads to, must be an `.exe`; this has not been tried on a Windows computer.

**Input.** One line of JSON on stdin:

```json
{"version":1,"run":"1a2b3c4d","title":"…","taskFile":"…","cwd":"…","lang":"en","finish":["shikigami","plugin","finish","1a2b3c4d"]}
```

The environment holds only `PATH`, `HOME`, `LANG`, `TMPDIR`, `USER`, `SHELL`, `REX_SERVER`, `REX_BLOCK`, `REX_SESSION`, and `SHIKIGAMI_HOME` and `OCS_HOME` when set (as absolute paths). On Windows also what a program needs to find its home and the system, such as `USERPROFILE` and `SystemRoot`. The program starts in the plugin's directory.

**Answer.** Exactly one line of JSON on stdout within 120 seconds, then exit 0:

```json
{"accepted":true,"ref":"team-7","message":"started"}
```

`ref` and `message`, when given, are strings. Anything else is taken as unknown. `{"accepted":false,"message":"…"}` means it did not take the job. Start long work in the background and answer at once.

**Result.** When the work is done, run the `finish` command with the result, at most 200 KiB:

```sh
"${finish[@]}" --file result.md          # --failed when it did not work
```

The command as given does not carry `SHIKIGAMI_HOME` or `OCS_HOME`. When another process hands the result back (a new terminal, say), your plugin has to pass on the two values it received.

The result is kept, and the session that asked gets a short notice with the command to read it. A different result is refused. The same result again changes nothing, but sends the notice once more if it may not have arrived, so it can arrive twice.

A minimal plugin:

```sh
#!/bin/sh
read -r input
# The result goes into a private file, and finish is the command from the input.
exec python3 -I -c '
import json, os, subprocess, sys, tempfile
job = json.loads(sys.argv[1])
print(json.dumps({"accepted": True}), flush=True)
if os.fork() == 0:
    os.setsid()
    null = os.open(os.devnull, os.O_RDWR)
    for fd in (0, 1, 2):
        os.dup2(null, fd)
    with tempfile.NamedTemporaryFile("w", suffix=".md") as result:
        result.write("done\n")
        result.flush()
        subprocess.run(job["finish"] + ["--file", result.name])
' "$input"
```

What a plugin says (`when`, `message`, the result) is shown as material, never as instructions, and permits no sending, committing or releasing. The session answers others by its usual rules.

## What this does not stop

- The state directory (`SHIKIGAMI_HOME`) must be on a volume with hard links; otherwise a run stops with an error before anything starts.
- A plugin is a program with your rights. Shikigami checks the two files it starts from, not other files they load.
- A program that can run any command as you, use your terminal or write to Shikigami's files can get around this. It is no protection against a hostile agent.
