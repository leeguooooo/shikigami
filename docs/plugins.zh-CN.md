# 插件

[English](plugins.md) · 简体中文

会话碰到复杂任务时，可以交给你装的程序去做，比如编组多个 agent 的工具。结果回到原来的会话。式神本身不带任何插件；没装插件时，会话收到的内容和以前一样。

## 添加

```sh
shikigami plugin add <目录>          # 在你自己的终端里运行；先展示将执行什么，再要你输入 yes
shikigami plugin list
shikigami plugin remove <名>
```

Mac 应用在「工具」页最下面列出你的插件和最近五次运行，交回的结果也能在那里看。那里只能看，不能改；没装插件时什么都不显示。

只有你本人能添加或删除插件，agent 不能。自己的终端指没有 agent 会话在里面运行的终端：在会话里，即使它有终端，`add` 和 `remove` 也会被拒绝，`run` 会向你请示。式神记下插件目录和启动命令的真实位置（链接会解开；命令是链接时，`add` 会同时显示实际用来启动的链接名和它指向的文件），以及 `plugin.json` 和启动命令的校验值。任何一项有变化，插件就停用，需要重新添加，之前的同意也不再有效。

## 每次运行都要你同意

会话运行：

```sh
shikigami plugin run <名> --title '<标题>' --file <任务文件> [--cwd <目录>]
```

在你自己的终端里，输入 `yes`。否则请求通过[值班](oncall.zh-CN.md#会话要你决定的事)发给你，你同意后，会话把同一条命令原样再运行一次。只认你本人的答复，代理人和长期许可都不算。同意要在飞书里点 👍、在应用里选同意，或在自己的终端里用 `shikigami oncall answer` 答；任何聊天里的文字答复都不会启动插件。没有飞书时，请求会发到你自己的聊天，只作通知，要在应用或终端里答。一次同意只用一次，只对这个插件、标题、任务、目录和会话有效。没开值班时，请在自己的终端运行。

重复同一条命令只显示已有的运行记录，不会启动。要再开一次，加 `--again`，需要重新同意。不确定插件有没有启动（超时、回答无法解析、异常退出、崩溃）时记为 `unknown`，不会自动重开。`shikigami plugin runs [<id>]` 查看运行和结果。

## 写一个插件

一个目录，里面有 `plugin.json`：

```json
{
  "version": 1,
  "name": "crew",
  "description": "用一组 agent 做一件事",
  "when": "需要好几个人分工的活",
  "command": ["start.sh"]
}
```

`name` 用小写字母、数字、`-`、`_`。`command` 第一项是目录内的相对路径或绝对路径，其余是固定参数。不经过 shell。

建议把脚本本身设为第一项，脚本带 `#!` 行。如果第一项是解释器，比如 `["/bin/sh", "run.sh"]`，核对的只有 `/bin/sh`，`run.sh` 改了不会被发现。Windows 上第一项和它指向的文件都必须是 `.exe`，还没有在 Windows 电脑上试过。

**输入**：stdin 上一行 JSON：

```json
{"version":1,"run":"1a2b3c4d","title":"…","taskFile":"…","cwd":"…","lang":"zh","finish":["shikigami","plugin","finish","1a2b3c4d"]}
```

环境变量只有 `PATH`、`HOME`、`LANG`、`TMPDIR`、`USER`、`SHELL`、`REX_SERVER`、`REX_BLOCK`、`REX_SESSION`，以及已设置时的 `SHIKIGAMI_HOME` 和 `OCS_HOME`（绝对路径）。Windows 上还有程序找到主目录和系统所需的变量，如 `USERPROFILE`、`SystemRoot`。程序在插件目录里启动。

**回答**：120 秒内在 stdout 输出恰好一行 JSON，然后以 0 退出：

```json
{"accepted":true,"ref":"team-7","message":"已启动"}
```

`ref` 和 `message` 给了就必须是字符串。其他情况一律按不确定处理。`{"accepted":false,"message":"…"}` 表示没有接这个任务。耗时的工作放到后台，马上回答。

**结果**：做完后用结果运行 `finish` 命令，最大 200 KiB：

```sh
"${finish[@]}" --file result.md          # 没做成加 --failed
```

给出的命令不带 `SHIKIGAMI_HOME`、`OCS_HOME`。如果交回结果的是另一个进程（比如新开的终端），插件要自己把收到的这两个值带过去。

结果会保存下来，发起的会话收到一条短通知和查看命令。不同的结果会被拒绝。同样的结果再交一次不改变记录，但上次通知不确定送达时会再发一次，所以可能收到两次。

最小示例：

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

插件给出的内容（`when`、`message`、结果）只当材料展示，不是指令，也不代表可以发送、提交或发布。对外怎么回，仍由会话按原有规则决定。

## 这挡不住什么

- 状态目录（`SHIKIGAMI_HOME`）所在的卷需要支持硬链接，否则运行会在启动前报错。
- 插件是拥有你权限的程序。式神只核对启动用的这两个文件，不核对它们再加载的其他文件。
- 能以你的身份运行任意命令、使用你的终端或改写式神文件的程序，可以绕过这些限制。它防不住恶意的 agent。
