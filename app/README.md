# Shikigami for Mac

A window and a menu bar icon for Shikigami: find any Claude Code or Codex session on this Mac and
[go back to it](../docs/sessions.md), and the switches of [on-call](../docs/oncall.md#the-mac-app) with the
chats, tags and decisions that belong to them. It shows no conversations. Drawn with
[mygo](https://github.com/egoist/mygo)'s native UI, all in Go.

```sh
cd app
go run .                                    # this Mac's sessions and on-call service
go run . -demo                              # made-up data: reads nothing of yours and sends nothing
go run . -demo -scene offline -theme dark   # normal, paused, trial, offline, failed, loading, empty
go test ./...
go tool mygo build                          # build/darwin-arm64/Shikigami.app and a .dmg
```

The app needs `shikigami` with the command `lark oncall app`. It takes the one that the on-call service
runs, else looks in `~/.local/bin` and Homebrew's directories. `SHIKIGAMI_BIN` names another one.

**A build of your own can look at on-call and not change it.** Shikigami takes orders only from an app
signed by its author. Going back to a session works in every build. To try the switches, give the app a
home of its own, away from the real one:

```sh
SHIKIGAMI_HOME=/tmp/try/shikigami OCS_HOME=/tmp/try/ocs go run .
```

The app speaks English, 简体中文, 日本語 and Español: the system's language, or the one chosen in its
settings, and English for everybody else. `MYGO_LOCALE=ja go run . -demo` shows a language for one run.
What the service says to the app, such as the text of a request, follows the app's language too. On-call
keeps its own for its tab and for Lark. The bundle is `Shikigami.app`; Finder calls it 式神 in Chinese and
Japanese (`locales/`).

With `-demo`, the Demo menu changes the scene. Cmd+1 to Cmd+4 and Cmd+, change the page, Cmd+K searches,
Cmd+Shift+P pauses everything.

## Install and update

```sh
curl -fsSL https://github.com/leeguooooo/shikigami/releases/download/app-v0.2.0/install.sh | sh
```

This installs the newest version, also later. The [releases](https://github.com/leeguooooo/shikigami/releases?q=app-v)
named `app-v…` have a disk image too. The app needs macOS 13, on Apple silicon or Intel.

From 0.2.0 on the app updates itself. Once a day it asks GitHub for a newer version, and it asks you before it
installs one. Settings > About > Check for updates looks at once. It takes only updates signed with the author's
key. `shikigami upgrade` is for the command and leaves the app alone. An older app has to be replaced once by hand.

The iPhone app is another program. TestFlight can put it on a Mac, where it still asks to be paired with one: delete
it there and install this one. `app/phone/testflight.sh` leaves that setting alone. It is in App Store Connect, in the
settings of every test group: Test iPhone and iPad Apps on Apple Silicon Macs, off.

### Release

A merge that changes the app is released by itself. Every 15 minutes the author's Mac looks for one whose checks
passed, then signs, notarizes and publishes it as the next patch version, with the titles of the pull requests as
notes. For another version or other notes, change `version` in `mygo.json` and add them to `CHANGELOG.md` in the pull
request. This runs on that Mac and not in CI, so that no key leaves its keychain. The Mac has to be awake.

```sh
NOTARY_PROFILE=… sh app/autorelease.sh --install   # --uninstall ends it, --dry-run says what is next
```

By hand, from a commit of main:

```sh
NOTARY_PROFILE=… sh app/release.sh             # builds, signs and notarizes, to try it
NOTARY_PROFILE=… sh app/release.sh --publish   # and puts it on GitHub as app-v<version>
```

It works apart from the command line's release and never takes its mark of the latest one. It needs the author's
Developer ID, and in the login keychain the notary profile and `shikigami-app-update-key`. Installed apps accept no
other key, so keep a copy of it in a password manager.

## The phone

`phone` is an iPhone app with the switches, the chats and the requests of on-call. It draws the pages of
`view` in a narrow form and reaches the Mac through [Tailcat](https://github.com/tailscale/tailcat).
[How pairing works](../docs/oncall.md#on-your-phone).

```sh
cd app/phone                                        # needs Xcode
go tool mygo build -debug -platform ios/simulator   # build/ios-simulator/Shikigami.app
SIMCTL_CHILD_SHIKIGAMI_DEMO=normal xcrun simctl launch booted com.leeguooooo.shikigami.phone   # made-up data
```

The simulator has no camera: copy the link on the Mac and paste it there, or `xcrun simctl openurl booted <link>`.
Mail and chat apps do not open links of the app's own scheme. `shikigami lark oncall phone` therefore gives out one to
a small page, `pair/index.html` on the branch `gh-pages`, which opens the app. For a real phone,
`testflight.sh --upload` builds the app, has Apple sign it and sends it to TestFlight. After the Mac app is released,
`phone/autorelease.sh` does that by itself with the same version, if `ASC_KEY_ID` and `ASC_ISSUER_ID` were given to
`autorelease.sh --install` and something changed that the phone shows.
`PAIR_REAL=1 go test ./pair` tries the tunnel over the real relays.

| | |
|---|---|
| `desk` | the interface between the app and the service; the views know nothing else |
| `desk/link` | the real service: the child process `shikigami lark oncall app` |
| `desk/demo` | the made-up service |
| `pair` | pairing with a phone, the tunnel, and what a phone may ask for |
| `keep` | small secrets in the keychain |
| `phone` | the iPhone app |
| `view` | the pages, the menu bar's panel and their state |
| `words` | every text; a language is one value of `Text`. A test finds what one does not say, or says in Chinese |
| `icons` | [Lucide](https://lucide.dev) 0.460.0 (ISC), and the app's fox |
| `internal/appicon` | makes `resources/icon.png` and `icons/fox.png` from `docs/assets/shikigami.png` |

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
