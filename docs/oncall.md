# On call from one Mac

Install once from a trusted Git checkout. Use the build from main that includes `lark oncall`. The initial v0.2.0 release predates this command. Run `shikigami lark oncall status` to confirm the command is present.

```sh
shikigami lark oncall install
```

Keep the Mac awake, signed in and online. Sign into Lark CLI as yourself and send a note to yourself once so the conversation exists. OCS and Codex run as your user in the installation directory. Chinese replies require stop-slop. External conversations also require lark-cli-ext and the matching Lark account in Chrome. On macOS Rex runs the receiver in your user session when available. The login item watches the receiver. Reinstalling puts it back on standby.

## Send a private message to yourself

| Message | Effect |
| --- | --- |
| `Shikigami cover Alex` | Cover one direct chat by exact contact name. |
| `Shikigami cover group Login QA` | Add an existing group by exact title. |
| `Shikigami cover all` | Replace the selection with Lark-wide discovery, including new conversations. |
| `Shikigami take back group Login QA` | Leave that group to you while continuing elsewhere. |
| `Shikigami status` | Show scope and conversations awaiting you. |
| `Shikigami take back` | End coverage and return a short handoff report. |

Chinese examples include `式神 接管小林`, `式神 接管群 登录联调`, `式神 接管整个 IM`, `式神 接管状态` and `式神 我回来了`. The same phrases work after `shikigami lark oncall` in a terminal. Only commands from your own private self-chat control the receiver. Wait for confirmation before leaving.

Send an ordinary message in a covered conversation to reclaim just that conversation. The receiver checks for new activity before sending, cancels a pending draft when you step in and leaves the chat on hold until explicitly covered again. A send already in transit can still arrive. To hand all conversations back from a terminal, run `shikigami lark oncall off`. To remove the login item, run `shikigami lark oncall uninstall`.

## Scope and operating limits

- This is **live automatic messaging** from your account. Use only with conversations whose contents you are authorized to process with your model. It runs in your current environment. Choose a trusted checkout and review the host's tool permissions. The prompt asks for a draft only. Do not rely on a prompt to enforce access controls.
- Full coverage uses Lark message search with overlapping time windows. Search visibility, indexing delays, service quotas and connectivity affect delivery. Existing party groups and reply watches keep their own routing. Separate foreground cover commands should be stopped before starting service coverage.
- The receiver handles new user text, with up to three draft runs and a ten-send limit per chat in a rolling hour. A model can choose silence. Unsupported messages, ambiguous delivery and other review cases pause that chat for owner attention. A handoff report contains up to twelve recent chat statuses. Inspect the original conversation for details.
- No application registration, second computer or separate worker account is required. The service cannot operate during sleep, a closed-lid suspension, logout or expired authentication. It does not guarantee an incident resolution, run deployments, or page a second person.
- `shikigami lark oncall status` shows the last poll, heartbeat, active scope, held chats, recent events and healthy minutes observed in the past 24 hours. A healthy minute means at least one successful control check with a recent poll. It does not prove a message was delivered in that minute. Local records are under `~/.shikigami/oncall`. Event metadata expires after seven days. OCS and your model host keep their own histories.

## Rehearse with a second account

```sh
shikigami lark oncall install drill ou_test_contact oc_direct_chat oc_two_person_group
```

During a drill, even `cover all` uses a sender filter and only permits the two specified conversations. Before drafting or sending to the test group the receiver checks both people and rejects additional members or bots. Test a direct question, a group question, a manual reply during drafting, a follow-up and a restart. Verify delivery on the other account. End with `take back`. To leave drill mode, run the ordinary install command and confirm standby before choosing a live scope.
