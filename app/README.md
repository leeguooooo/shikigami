# Shikigami for Mac

A window and a menu bar icon for Shikigami: find any Claude Code or Codex session on this Mac and
[go back to it](../docs/sessions.md), and the switches of [on-call](../docs/oncall.md#the-mac-app) with the
chats, tags and decisions that belong to them. Of a conversation it shows the last message and who answers. Drawn with
[mygo](https://github.com/egoist/mygo)'s native UI, all in Go.

```sh
cd app
go run .                                    # this Mac's sessions and on-call service
go run . -demo                              # made-up data: reads nothing of yours and sends nothing
go run . -demo -scene offline -theme dark   # normal, paused, trial, offline, failed, loading, empty
go test ./...
go tool mygo build                          # build/darwin-arm64/Shikigami.app and a .dmg
```

The app needs `shikigami` with the command `oncall app`. It takes the one that the on-call service
runs, else looks in `~/.local/bin` and Homebrew's directories. Where there is none, a released app puts the one that came with it into `~/.local/bin`, without a network; it does the same
where that one is older, and never the other way round (`desk/link/bundled.go`, `cli.sh`, `../src/bundled.ts`). On-call runs from
there and not from inside the app, so the app may be moved or deleted. An app that came from Homebrew installs the command from there instead. `SHIKIGAMI_BIN` names another one.
It keeps itself current. One that is still older than `Wants` in `desk/link/behind.go` is updated by the app with
`shikigami upgrade`, by itself unless automatic updates are off. Raise `Wants` together with "Needs shikigami …" in `CHANGELOG.md`; a test compares them.

**A build of your own can look at on-call and not change it.** Shikigami takes orders only from an app
signed by its author. Going back to a session works in every build. To try the switches, give the app a
home of its own, away from the real one:

```sh
SHIKIGAMI_HOME=/tmp/try/shikigami OCS_HOME=/tmp/try/ocs go run .
```

The app speaks English, 简体中文, 日本語 and Español: the system's language, or the one chosen, and English for
everybody else. The globe is at the bottom of the sidebar, on the first page, in the menu bar's panel and menu, in the
app's own menu and at the top of Settings. It names each language in that language, and the choice holds at once. `MYGO_LOCALE=ja go run . -demo` shows a language for one run.
What the service says to the app, such as the text of a request, follows the app's language too. On-call
keeps its own for its tab and for Lark. The bundle is `Shikigami.app`; Finder calls it 式神 in Chinese and
Japanese (`locales/`).

With `-demo`, the Demo menu changes the scene. Cmd+1 to Cmd+9 and Cmd+, change the page in the order of the
sidebar, Cmd+K searches, Cmd+Shift+P pauses everything. The sidebar, the menus and the search take their pages from
`Places` in `view/menu.go`.

## Windows

There is a trial for Windows 10 and 11 (x64). It shows on-call, your chats and your sessions, and opens a session again.
It is not signed, so it cannot change on-call: for that, send yourself `Shikigami` in Lark. It has no island at the top
of the screen, no calendar and no updates of its own: for a new version, download it again.

1. Install the `shikigami` command in PowerShell: `irm https://shikigami.leeguoo.com/install.ps1 | iex`
2. Take `shikigami-…-windows-x64-trial.zip` and the `.sha256` next to it from the newest
   [release named `app-v…`](https://github.com/leeguooooo/shikigami/releases?q=app-v) that has them.
3. Compare the two. This prints `True` when the download is whole and is the file of that release:

   ```powershell
   cd ~\Downloads
   $zip = Get-Item shikigami-*-windows-x64-trial.zip | Sort-Object LastWriteTime | Select-Object -Last 1
   (Get-FileHash $zip).Hash -eq (Get-Content "$zip.sha256").Split(" ")[0]
   ```

4. Unpack it and open `Shikigami.exe`. Windows says that it protected your PC and that the publisher is unknown,
   because nobody paid for a certificate. More info > Run anyway opens it. If the comparison said `False`, do not.

To remove it, quit it from its icon in the taskbar's corner and delete the folder. Its settings are in `%AppData%\Shikigami`.

**Tried on GitHub's Windows computer only:** every page with made-up data, the real service on standby, and sessions with a
stand-in for Claude Code. **Not tried yet:** a real Lark account, the real Claude Code, a computer that somebody uses for days,
sleep and the lock screen, virus scanners, whether a notification is seen and what a click on it does, and Windows on Arm.
Please say how it went in [#220](https://github.com/leeguooooo/shikigami/issues/220), without names or chats.

GitHub's Windows computer packs it after each release of the Mac app (`windows/app/package.ps1`). If that fails, the
release stands without it: `gh workflow run windows-app-release.yml -f tag=app-v…` tries again. To build it yourself:

```powershell
go build -ldflags "-H windowsgui" -o Shikigami.exe .
```

`test/windows/app.ps1` opens every page on GitHub's Windows computer and keeps pictures of them.

## Install and update

```sh
curl -fsSL https://github.com/leeguooooo/shikigami/releases/download/app-v0.2.0/install.sh | sh
```

This installs the newest version, also later. On a Mac without the `shikigami` command the app installs it when the user presses Start. The [releases](https://github.com/leeguooooo/shikigami/releases?q=app-v)
named `app-v…` have a disk image too. The app needs macOS 13, on Apple silicon or Intel.

From 0.2.0 on the app updates itself. Every hour, and when it starts, wakes up or comes to the front, it asks GitHub for
a newer version. Computers install it one after the other within three hours, so that a bad one can still be taken back
(`scripts/withdraw.sh`); a click on Update does it at once. The sidebar and the menu bar then offer to reopen the app on the same page. If nobody
does, it reopens by itself once it was not used for about 15 minutes, never over a text you have not sent.
Settings > Updates has the switch, both versions and a button that updates the app and Shikigami at once. The switch is
the same as `shikigami upgrade --auto on|off`. The app takes only updates signed with the author's key.
`shikigami upgrade` is for the command and leaves the app alone. An app before 0.2.0 has to be replaced once by hand.
`words/update.go` says in every language what a version brought, one line for each thing: `chats: Groups in DingTalk can be covered`, with the page where it is. The best three go first, and every language has the same lines. Add them with the entry in `CHANGELOG.md`, under `next` while the version is not known.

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

The command line's releases are built and signed ad hoc in CI, and macOS takes each of them for another program: it asks
again what the user had allowed. Right after such a release is out, add the ones signed with the app's certificate:

```sh
sh app/sign-cli.sh v<version>             # signs and tries them
sh app/sign-cli.sh --publish v<version>   # and adds them to the release
```

`install.sh`, and with it every update, prefers these and takes the usual ones where they are missing or a check fails.
The Homebrew tap takes them within a quarter of an hour.

Small updates are made from the last three versions. Their archives stay on that Mac, in
`~/Library/Application Support/shikigami-autorelease/archives`, about 300 MB (`archives.sh`). One that is missing is
downloaded first, for five minutes at most, and the next try goes on from there. Without a small update from each of
them nothing is published: everybody would have to download the whole app.

Never mark a release of the app as a prerelease to try it out: the app takes the highest version, marked or not. The
marks on 0.2.7 to 0.8.0 are there because GitHub sorts the releases of one day by the text of their tags, and apps
up to 0.15.0 take the first one they find.

## The phone

`phone` is an app for iPhone and Android with the switches, the chats and the requests of on-call. It draws the pages of
`view` in a narrow form and reaches the Mac through [Tailcat](https://github.com/tailscale/tailcat).
[How pairing works](../docs/oncall.md#on-your-phone).

```sh
cd app/phone                                        # needs Xcode
sh island/build.sh simulator                        # what draws the Dynamic Island
go tool mygo build -debug -platform ios/simulator   # build/ios-simulator/Shikigami.app
SIMCTL_CHILD_SHIKIGAMI_DEMO=normal xcrun simctl launch booted com.leeguooooo.shikigami.phone   # made-up data
```

The simulator has no camera: copy the link on the Mac and paste it there, or `xcrun simctl openurl booted <link>`.
Mail and chat apps do not open links of the app's own scheme. `shikigami oncall phone` therefore gives out one to
a small page, `pair/index.html` on the branch `gh-pages`, which opens the app. For a real phone,
`testflight.sh --upload` builds the app, has Apple sign it and sends it to TestFlight. After the Mac app is released,
`phone/autorelease.sh` does that by itself with the same version, if `ASC_KEY_ID` and `ASC_ISSUER_ID` were given to
`autorelease.sh --install` and something changed that the phone shows.

Android is built from the same code. It needs the Android SDK with its NDK, and a JDK from 17 on:

```sh
cd app/phone
go tool mygo build -platform android/arm64 -version 0.35.0   # build/android/shikigami-0.35.0.apk
adb install -r build/android/shikigami-0.35.0.apk
```

This apk is signed with the debug key of that computer. `android.sh` signs one for others, with the key that it is
given in the environment, and `--publish` adds it with its checksum to the newest release of the Mac app. Android updates
an app only with one of the same key and a higher version, so that key is needed for good. `android/arm64` is enough for the
phones of the last years; without `/arm64` the apk also has the 32-bit and Intel ones and is about three times as large.
The app does not update itself.

`PAIR_REAL=1 go test ./pair` tries the tunnel over the real relays.

| | |
|---|---|
| `desk` | the interface between the app and the service; the views know nothing else |
| `desk/link` | the real service: the child process `shikigami oncall app` |
| `desk/demo` | the made-up service |
| `pair` | pairing with a phone, the tunnel, and what a phone may ask for |
| `keep` | small secrets in the keychain |
| `phone` | the app for iPhone and Android; `phone/island` is its Dynamic Island, a widget extension in Swift that `island/build.sh` builds first, and Android's notification in Kotlin |
| `view` | the pages, the menu bar's panel and their state |
| `words` | every text; a language is one value of `Text`. A test finds what one does not say, or says in Chinese |
| `icons` | [Lucide](https://lucide.dev) 0.460.0 (ISC), and the app's fox |
| `internal/appicon` | makes `resources/icon.png`, `resources/android.png` and `icons/fox.png` from `docs/assets/shikigami.png` |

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
