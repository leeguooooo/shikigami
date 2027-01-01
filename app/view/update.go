package view

import (
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/egoist/mygo"
	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/icons"
	"github.com/leeguooooo/shikigami/app/words"
)

// Updates is where the app stands with new versions of itself. What shikigami
// says of its own is in the snapshot.
type Updates struct {
	// Auto: new versions are installed without asking, shikigami's too.
	Auto bool
	// Steady: only once they have been out for three days. Stays: the app does
	// not start again by itself for them.
	Steady, Stays bool
	// Found is a newer version, and Ready means that it is installed and runs
	// once the app starts again.
	Found string
	Ready bool
	// Due: no quiet moment came to start it, or the user asked for it, so now
	// it is said.
	Due bool
	// Busy: what the user asked for is under way. Percent is how much of it is
	// loaded, 0 while that is not known.
	Busy    bool
	Percent int
	// Failed: it did not work, and Why is a key of words.Update.Why. Asked: the
	// user had asked for it.
	Failed, Asked bool
	Why           string
	Checked       time.Time
	// Brew: Homebrew is here and could look after this. Brewing: it is taking over.
	// Brewed: it did. Unbrewed: that did not work, and all is as before.
	Brew, Brewing, Brewed, Unbrewed bool
	// Fresh is the version that the app has become, or "next", until its news
	// are read. Lines are those not said before, "0 2", and those of a version
	// that was skipped: "0.43.0:1".
	Fresh, Lines string
	// Undone is a version that did not start, so that the one before is back.
	Undone string
	// Hushed is the failure or the found version that the user closed, see says.
	Hushed string
}

// says is the one thing to say beside every page, "" for nothing: what
// installs itself is not worth a word.
func (u Updates) says() string {
	is := ""
	switch {
	case u.Busy:
		return "going"
	case u.Ready && u.Due:
		return "ready"
	case u.Failed && (u.Asked || u.Found != ""):
		is = "failed"
	case u.Found != "" && !u.Ready && !u.Auto:
		is = "found"
	case u.Undone != "":
		is = "undone"
	case u.Fresh != "":
		is = "fresh"
	}
	if is != "" && u.Hushed == is+u.Found {
		return ""
	}
	return is
}

// Updater does it. The model has none where something else updates the app.
type Updater interface {
	// Update looks for new versions of the app and of shikigami, and installs
	// what there is.
	Update()
	// Restart starts the installed version, on the same page.
	Restart()
	SetAuto(on bool)
	// SetSteady has it wait for versions that have been out for a while, and
	// SetReopens has the app start again by itself afterwards.
	SetSteady(on bool)
	SetReopens(on bool)
	// Brew leaves the updates to Homebrew.
	Brew()
}

const downloads = repo + "/releases?q=app-v"

// newer is the card about a new version, out of the way of everything else.
func (m *Model) newer() {
	type shown struct{ is, found, why, fresh, lines string }
	ui.DynamicOn(func() shown {
		u := m.Updates.Get()
		if m.Updater == nil {
			return shown{}
		}
		return shown{u.says(), u.Found, u.Why, u.Fresh, u.Lines}
	}, func(x shown) {
		t := m.T.Update
		hush := func() {
			m.Updates.Update(func(u Updates) Updates {
				switch x.is {
				case "fresh": // read once is read for good, whatever is found later
					u.Fresh, u.Lines = "", ""
				case "undone":
					u.Undone = ""
				default:
					u.Hushed = x.is + u.Found
				}
				return u
			})
		}
		title, tint, closes := "", accentTint, true
		switch x.is {
		case "":
			return
		case "going":
			title, closes = t.Checking, false
		case "ready":
			title, closes = t.Ready, false
		case "failed":
			title, tint = t.Failed, redTint
		case "found":
			title = t.Found(x.found)
		case "undone":
			title, tint = t.Undone, amberTint
		case "fresh":
			title = t.Fresh
		}
		ui.Column().Label(title).Style(s.Margin(0, 10), s.Padding(10, 12), s.Gap(8), s.Radius(10), s.Background(tint), s.NoShrink(true)).Children(func() {
			ui.Row().Style(s.Gap(8), s.Align(s.Center)).Children(func() {
				ui.Text(title).Style(strong, s.Grow(1), s.MinWidth(0))
				if closes {
					iconButton(icons.X, t.Close, hush).Style(s.Width(22), s.Height(22), s.Margin(-2, -4, -2, 0))
				}
			})
			switch x.is {
			case "going":
				m.progress()
			case "ready":
				ui.Text(t.ReadyLong).Style(small)
				button(t.Restart, nil, primary, m.Updater.Restart).Style(s.Width(s.Fill))
			case "failed":
				ui.Text(t.Why[x.why]).Style(small)
				m.nextStep(x.why).Style(s.Width(s.Fill))
			case "found":
				button(t.Do, nil, primary, m.Updater.Update).Style(s.Width(s.Fill))
				ui.Show(func() bool { return len(m.coming()) > 0 }, func() {
					button(m.T.Pace.News, nil, plain, func() { m.whatsNew.Set(true) }).Style(s.Width(s.Fill))
				})
			case "undone":
				ui.Text(t.UndoneSub).Style(small)
			case "fresh":
				ui.Column().Style(s.Gap(2)).Children(func() {
					for _, n := range picked3(&m.T.Update, x.fresh, x.lines) {
						m.newsRow(n, hush)
					}
				})
				if len(strings.Fields(x.lines)) > 3 {
					button(m.T.Pace.More, nil, plain, func() { hush(); m.whatsNew.Set(true) }).Style(s.Width(s.Fill))
				}
			}
		})
	})
}

// picked3 is at most three of the news: those that were not said before.
func picked3(t *words.Update, fresh, lines string) (out []words.Item) {
	for _, n := range strings.Fields(lines) {
		all := t.Items(fresh)
		if version, line, ok := strings.Cut(n, ":"); ok {
			all, n = t.Items(version), line
		}
		if i, err := strconv.Atoi(n); err == nil && i < len(all) && len(out) < 3 {
			out = append(out, all[i])
		}
	}
	return out
}

// newsRow is one thing that is new, and leads to where it is.
func (m *Model) newsRow(n words.Item, went func()) {
	page, set, _ := strings.Cut(n.Page, ".") // "settings.links" is a page of the settings
	at := slices.IndexFunc(m.places(), func(p Place) bool { return p.ID == page })
	if at < 0 {
		ui.Row().Style(s.Gap(8), s.Padding(4, 0)).Children(func() {
			ui.Text("·").Style(small, s.Width(14), s.TextAlign(s.Center), s.NoShrink(true))
			ui.Text(n.Text).Style(small, s.Grow(1), s.MinWidth(0))
		})
		return
	}
	ui.ButtonBase().Label(n.Text).Style(s.Direction(s.Horizontal), s.Gap(8), s.Align(s.Center), s.Padding(5, 4), s.Margin(0, -4), s.Radius(6),
		s.Hover(s.Background(quiet)), s.FocusVisible(s.Background(quiet))).
		OnClick(func() {
			went()
			if set != "" {
				m.toSetting(set)
				return
			}
			m.Go(page)
		}).Children(func() {
		ui.Icon(m.places()[at].Icon).Style(s.Width(14), s.Height(14), s.TextColor(accent), s.NoShrink(true))
		ui.Text(n.Text).Style(s.FontSize(12), s.LineHeight(1.45), s.Grow(1), s.MinWidth(0))
		ui.Icon(icons.ChevronRight).Style(s.Width(13), s.Height(13), s.TextColor(s.Palette.TextMuted), s.NoShrink(true))
	})
}

func (m *Model) progress() {
	at := func() int { return m.Updates.Get().Percent }
	ui.Show(func() bool { return at() > 0 }, func() {
		ui.Column().Style(s.Gap(6)).Children(func() {
			ui.Box().Style(s.Height(4), s.Radius(2), s.Background(quietOver), s.Width(s.Fill)).Children(func() {
				ui.Box().Style(s.Height(4), s.Radius(2), s.Background(accent), s.Dynamic(func() s.Attr { return s.Width(s.Percent(float32(at()))) }))
			})
			ui.Text(func() string { return m.T.Update.Loading(at()) }).Style(small, digits)
		})
	})
	ui.Show(func() bool { return at() == 0 }, func() { ui.Spinner().Style(s.Width(14), s.Height(14)) })
}

// nextStep is the one thing to do after a failure.
func (m *Model) nextStep(why string) ui.Element {
	t := m.T.Update
	if why == "place" {
		return button(t.Download, icons.ExternalLink, plain, func() { _ = mygo.Shell.OpenExternal(downloads) })
	}
	return button(t.Again, icons.RefreshCw, plain, m.Updater.Update)
}

// newsDialog is what the last versions brought.
func (m *Model) newsDialog() {
	t := m.T.Update
	ui.DialogFor(m.whatsNew, func(_ bool, panel ui.Element) {
		shut := func() { m.whatsNew.Set(false) }
		panel.Label(m.T.Menu.News).Style(s.Width(460), s.Padding(20, 24), s.Gap(12), s.Radius(14))
		ui.Row().Style(s.Align(s.Center)).Children(func() {
			ui.Text(m.T.Menu.News).Style(s.FontSize(16), s.FontWeight(s.Semibold), s.Grow(1))
			iconButton(icons.X, t.Close, shut)
		})
		ui.ScrollView().Style(s.MaxHeight(440), s.Margin(0, -8), s.Padding(0, 8)).Children(func() {
			ui.Column().Style(s.Gap(16)).Children(func() {
				m.comingNews()
				for i, v := range t.Versions() {
					ui.Column().Style(s.Gap(2), s.NoShrink(true)).Children(func() {
						name := v
						if i == 0 {
							name = t.This
						}
						ui.Text(name).Style(strong, digits, s.Margin(0, 0, 4, 0))
						for _, n := range t.Items(v) {
							m.newsRow(n, shut)
						}
					})
				}
			})
		})
	})
}

// coming is what the versions bring that are out and not installed.
func (m *Model) coming() []desk.Brought {
	if x := m.snap.Get(); x.Update != nil {
		return x.Update.News
	}
	return nil
}

// comingNews lists them all, from the newest to the one after the installed.
func (m *Model) comingNews() {
	all := m.coming()
	if m.Updater == nil || len(all) == 0 {
		return
	}
	ui.Column().Style(s.Gap(8), s.NoShrink(true)).Children(func() {
		ui.Text(m.T.Pace.Coming).Style(strong)
		for _, x := range all {
			ui.Row().Style(s.Gap(10), s.Align(s.Start)).Children(func() {
				ui.Text(x.Version).Style(small, digits, s.Width(56), s.NoShrink(true))
				ui.Text(x.Text).Style(s.FontSize(12), s.LineHeight(1.45), s.Grow(1), s.MinWidth(0))
			})
		}
	})
	line()
}

// Unsaved: a restart would lose what the user is in the middle of.
func (m *Model) Unsaved() bool {
	if m.question.Peek() != nil || m.wanting.Peek() != nil || m.swapping.Peek() != nil || m.sending.Peek() || m.linking.Peek() || m.opening.Peek() {
		return true
	}
	for _, x := range m.answers {
		if strings.TrimSpace(x.Peek()) != "" {
			return true
		}
	}
	return false
}

// newness is how the update stands, and what can be done: check, do, restart,
// wait, or failed: with the reason.
type newness struct{ title, sub, does string }

func (m *Model) updateState() newness {
	t := m.T.Update
	u, x := m.Updates.Get(), m.snap.Get()
	late := x.Update != nil && desk.Older(x.Version, x.Update.Latest)
	looked := u.Checked
	if x.Update != nil && x.Update.Checked.After(looked) {
		looked = x.Update.Checked
	}
	found := newness{t.Is, "", "do"}
	switch {
	case u.Auto && u.Steady:
		found.sub = m.T.Pace.Wait
	case u.Auto:
		found.sub = t.Self
	}
	switch {
	case u.Busy && u.Percent > 0:
		return newness{t.Checking, t.Loading(u.Percent), "wait"}
	case u.Busy || x.Behind == desk.Renewing:
		return newness{t.Checking, "", "wait"}
	case u.Ready && u.Stays:
		return newness{t.Ready, m.T.Pace.Stay, "restart"}
	case u.Ready:
		return newness{t.Ready, t.ReadySub, "restart"}
	case u.Failed:
		return newness{t.Failed, t.Why[u.Why], "failed:" + u.Why}
	case late && x.Update.Failed:
		return newness{t.Failed, t.Why["other"], "failed:other"}
	case u.Found != "" || late:
		return found
	case looked.IsZero():
		return newness{t.Never, "", "check"}
	}
	return newness{t.Latest, t.Looked(m.ago(looked)()), "check"}
}

// updateSection is whether this is the newest, and one button for the app and
// shikigami together.
func (m *Model) updateSection() {
	t := m.T.Update
	at := m.updateState
	section(t.Title, func() {
		m.item("update", func() {
			setting(func() string { return at().title }, func() string {
				both := "App " + m.AppVersion
				if v := m.snap.Get().Version; v != "" {
					both = dotted(both, m.T.AppName+" "+v)
				}
				return dotted(both, at().sub)
			}, func() {
				ui.DynamicOn(func() string { return at().does }, func(does string) {
					switch does {
					case "wait":
						ui.Spinner().Style(s.Width(18), s.Height(18), s.Margin(0, 6))
					case "restart":
						button(t.Restart, nil, primary, m.Updater.Restart)
					case "do":
						button(t.Do, nil, primary, m.Updater.Update)
					case "check":
						button(t.Check, icons.RefreshCw, plain, m.Updater.Update)
					default:
						m.nextStep(strings.TrimPrefix(does, "failed:"))
					}
				})
			})
		})
		line()
		auto := ui.NewSignal(m.Updates.Peek().Auto)
		ui.Watch(func() bool { return m.Updates.Get().Auto }, func(on, _ bool) { auto.Set(on) })
		m.item("update auto", func() {
			setting(t.Auto, t.AutoSub, func() {
				ui.Switch(auto, "").Label(t.Auto).OnChange(func() { m.Updater.SetAuto(auto.Peek()) })
			})
		})
		m.pace()
		line()
		m.item("update news", func() {
			ui.Row().Style(row).Children(func() {
				ui.Text(func() string {
					if len(m.coming()) > 0 {
						return m.T.Pace.News
					}
					return t.What
				}).Style(strong, s.Grow(1))
				button(t.See, nil, plain, func() { m.whatsNew.Set(true) }).Label(t.What)
			})
		})
		m.itemIf("brew", m.brewRow)
	})
}

// pace is when new versions are installed, and whether the app starts again for
// them by itself.
func (m *Model) pace() {
	t := m.T.Pace
	is := func(steady bool) int {
		if steady {
			return 1
		}
		return 0
	}
	ui.Show(func() bool { return m.Updates.Get().Auto }, func() {
		ui.Column().Style(s.Width(s.Fill)).Children(func() {
			line()
			at := ui.NewSignal(is(m.Updates.Peek().Steady))
			ui.Watch(func() bool { return m.Updates.Get().Steady }, func(on, _ bool) { at.Set(is(on)) })
			m.item("update when", func() {
				setting(t.When, func() string { return t.Subs[at.Get()] }, func() {
					ui.Segmented(at, t.Whens[:]...).Label(t.When).OnChange(func() { m.Updater.SetSteady(at.Peek() == 1) })
				})
			})
		})
	})
	line()
	again := ui.NewSignal(!m.Updates.Peek().Stays)
	ui.Watch(func() bool { return m.Updates.Get().Stays }, func(stays, _ bool) { again.Set(!stays) })
	m.item("update reopen", func() {
		setting(t.Reopen, t.ReopenSub, func() {
			ui.Switch(again, "").Label(t.Reopen).OnChange(func() { m.Updater.SetReopens(again.Peek()) })
		})
	})
}

// brewing is how it stands with Homebrew, empty where that is no matter.
func (m *Model) brewing() string {
	switch u := m.Updates.Get(); {
	case u.Brewing:
		return "going"
	case u.Brewed:
		return "done"
	case u.Unbrewed:
		return "failed"
	case u.Brew:
		return "offer"
	}
	return ""
}

// brewRow offers to leave the updates to Homebrew, and says what came of it.
func (m *Model) brewRow() {
	t := m.T.Update
	ui.DynamicOn(m.brewing, func(now string) {
		if now == "" {
			return
		}
		ui.Column().Style(s.Width(s.Fill)).Children(func() {
			line()
			setting("Homebrew", map[string]string{"going": t.Brewing, "done": t.Brewed, "failed": t.BrewFailed, "offer": t.BrewSub}[now], func() {
				switch now {
				case "going":
					ui.Spinner().Style(s.Width(18), s.Height(18), s.Margin(0, 6))
				case "done":
					glyph(icons.Check, toneGood, 28)
				case "failed":
					button(t.Again, icons.RefreshCw, plain, m.Updater.Brew).Label(t.Again + " Homebrew")
				default:
					button(t.Brew, nil, plain, m.Updater.Brew)
				}
			})
		})
	})
}
