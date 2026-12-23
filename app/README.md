# 式神 for Mac

A window and a menu bar icon for the on-call service: switches, a list to find chats in, a list to find
sessions in, tags, and what waits for your decision. It shows no conversations. Drawn with
[mygo](https://github.com/egoist/mygo)'s native UI, all in Go.

This is a prototype. **All data is made up**: it reads nothing of yours and sends nothing.

```sh
cd app
go run .                              # the app
go run . -scene offline -theme dark   # normal, paused, trial, offline, failed, loading, empty
go test ./...
go tool mygo build                    # build/darwin-arm64/式神.app and a .dmg
```

The 演示 menu changes the scene while it runs. Cmd+1 to Cmd+4 and Cmd+, change the page, Cmd+K searches,
Cmd+Shift+P pauses everything.

| | |
|---|---|
| `desk` | the interface between the app and the service; the views know nothing else |
| `desk/demo` | the made-up service |
| `view` | the pages, the menu bar's panel and their state |
| `words` | every text; a language is one value of `Text` |
| `icons` | [Lucide](https://lucide.dev) 0.460.0 (ISC), and the app's figure |
| `internal/appicon` | draws `resources/icon.png` |

The rules of what must be confirmed belong to the service. `Do` answers with a question instead of acting,
and `Confirm` takes only that question's ID.

## mygo 1.0.0-beta.15: what to know

The version is pinned in `go.mod`. Read its changelog before raising it.

- Reading a signal with `Get` in the body of a view happens once and never again. `Tester.Untracked` finds
  these; `TestEveryPage` checks every page in every scene.
- `Element.OnChange` runs only after the user's edits, so a switch that the service did not follow has to be
  put back by hand (`Model.toggle`).
- `ui.TextInput(...).Label(...)` returns a plain `Element`: call `OnSubmit` before `Label` and `Style`.
- Changing signals from another goroutine needs `mygo.RunOnMain`.
- A `Popover` flyout closes at once while the app is not in front, and its material follows the system's
  appearance, not `Theme.SetSource`. The panel therefore paints its own background; with the two set
  differently, the arrow keeps the system's color.
- `style` has no gradients, so the icon's is computed in `internal/appicon`.
- The `e2e` build tag adds mygo's automation plugin, for driving the app from a script behind other windows
  (`SHIKIGAMI_QUIET=1 MYGO_AUTOMATION=/path/to.sock`). Release builds do not have it.
