package view

import (
	"cmp"
	"context"
	"fmt"
	"strings"

	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/icons"
)

// study is the switch for reading the direct chat with somebody.
func (w *webbing) study(now func() desk.Side) {
	x := ui.Untrack(now)
	w.toggle(w.T.Net.Study(w.T.Net.Apps[x.App])+" "+x.Name, func() bool { l := now().Learn; return l != nil && l.On }, func(on bool) {
		text := "off"
		if on {
			text = "on"
		}
		a := desk.Action{Do: desk.NoteLearn, ID: x.Key, Text: text}
		if on {
			w.learnWith(a)
		} else {
			w.note(a)
		}
	})
}

// sources is where the chats are read from to know people: what that is good
// for, a row for each app, the few questions there are, and what is seldom
// needed below.
func (w *webbing) sources() {
	l := w.T.Learn
	ui.Column().Style(s.Gap(2), s.Padding(8, 4, 0, 4), s.NoShrink(true)).Children(func() {
		ui.Text(l.Lead).Style(normal)
		ui.Text(l.LeadSub).Style(small)
	})
	apps := func() (out []desk.App) {
		for _, r := range w.readings() {
			if r.Why != "hidden" {
				out = append(out, r.App)
			}
		}
		return out
	}
	hidden := func() bool { return len(apps()) < len(w.readings()) }
	ui.Column().Style(card).Children(func() {
		ui.Show(func() bool { return len(w.readings()) == 0 }, func() {
			ui.Text(w.T.Apps.LearnOnly).Style(small, s.Padding(14, 16))
		})
		ui.For(apps, func(a desk.App) desk.App { return a }, func(a desk.App) {
			between(func() bool { x := apps(); return len(x) == 0 || x[0] == a })
			w.readingRow(a)
		})
		ui.Show(hidden, func() {
			ui.Show(func() bool { return len(apps()) > 0 }, line)
			setting(w.T.Fit.Hidden, "", func() { button(w.T.WeCom.See, nil, plain, func() { w.toSetting(setLinks) }).Label(w.T.Fit.Hidden) })
		})
		// Without Lark who does what comes from the chats that on-call covers.
		ui.Show(func() bool { return w.noLark() && !w.appless() }, func() {
			line()
			w.learnSetting()
		})
	})
	w.doubts()
	ui.Show(func() bool { return w.guesses() > len(w.web().Doubts) }, func() {
		ui.Column().Style(card).Children(func() {
			setting(func() string { return l.InUse(w.guesses() - len(w.web().Doubts)) }, l.InUseSub, func() {
				button(l.See, nil, plain, func() { w.everyone(); w.onlyGuesses.Set(true) })
			})
		})
	})
	w.noMore()
	w.seldom()
}

// everyone leads to the list with nothing looked for.
func (w *webbing) everyone() {
	w.circle.Set(0)
	w.query.Set("")
	w.edit.Set("")
	w.chosen.Set("")
	w.peopleTab.Set(1)
}

// readingRow is one app: its switch, where it is in one of four words, and a
// sentence for that.
func (w *webbing) readingRow(a desk.App) {
	t := w.T
	at := func() desk.Reading { return find(w.readings(), func(r desk.Reading) bool { return r.App == a }) }
	do := func(v desk.Verb) func() { return func() { w.Do(desk.Action{Do: v, App: desk.Lark}) } }
	on, off := desk.LearnAll, desk.StopAll
	if a == desk.Lark {
		on, off = desk.Learn, desk.StopRead
	}
	how := ui.NewSignal(false)
	ui.Row().Style(row, s.Gap(16)).Children(func() {
		ui.Column().Style(s.Grow(1), s.MinWidth(0), s.Gap(4)).Children(func() {
			ui.Row().Style(s.Gap(8), s.Align(s.Center)).Children(func() {
				ui.Text(t.Net.Apps[string(a)]).Style(strong)
				ui.DynamicOn(func() string {
					if r := at(); r.State != "read" || !counts(r) {
						return r.State
					}
					return "count"
				}, func(x string) {
					pill(t.Learn.States[x], stateTone(x))
				})
			})
			ui.Text(func() string { return w.readingText(at()) }).Style(small)
			ui.Show(func() bool { r := at(); return r.State == "read" || r.State == "wait" && r.Total > 0 }, func() {
				ui.ProgressBar(func() float64 {
					r := at()
					if r.Total == 0 {
						return -1
					}
					return float64(r.Done) / float64(r.Total)
				}).Label(t.Net.Apps[string(a)]).Style(s.Margin(4, 0, 0, 0), s.MaxWidth(420))
			})
			// One offer at a time: first today's have to go on. What it takes stands
			// beside it, so pressing it is the answer and nothing more is asked.
			ui.DynamicOn(func() [3]string {
				r := at()
				if r.Left > 0 && !onPhone {
					return [3]string{"", "", fmt.Sprint(r.Left, r.Goes, r.Spare, r.Until.Unix())}
				}
				return [3]string{w.stillToRead(r), w.takes(r)}
			}, func(x [3]string) {
				if x[2] != "" {
					w.keepReading(ui.Untrack(at))
				} else if x[0] != "" {
					w.spend(x[0], x[1], desk.Action{Do: desk.LearnMore, App: a})
				}
			})
			w.reaches(a, at, how)
		})
		ui.Row().Style(s.Gap(8), s.Align(s.Center), s.NoShrink(true)).Children(func() {
			ui.DynamicOn(func() string {
				r := at()
				switch {
				case r.State == "done" && r.Known > 0:
					return "who"
				case r.State == "off" && r.On:
					return r.Why
				}
				return ""
			}, func(why string) {
				switch why {
				case "", "account":
				case "who":
					button(t.Learn.Who, nil, plain, w.everyone)
				case "paused":
					w.goOnButton()
				case string(desk.LarkOffline):
					if onPhone {
						button(t.FaultFix[desk.LarkOffline], nil, plain, do(desk.Retry)).Disabled(w.locked)
						return
					}
					button(t.FaultFix[desk.LarkOffline], nil, plain, func() { w.connect(desk.Lark) }).Disabled(w.locked)
				case string(desk.Stopped):
					button(t.FaultFix[desk.Stopped], nil, plain, do(desk.Retry)).Disabled(w.locked)
				default:
					if why != "quota" && why != "failed" && !onPhone {
						button(t.AI.HowTo, nil, plain, func() { w.toSetting("which ai") })
					}
					button(t.Net.TryAgain, nil, plain, do(desk.ReadNow)).Disabled(w.locked)
				}
			})
			w.toggle(t.Net.Apps[string(a)], func() bool { return at().On }, w.pair(on, off, a))
		})
	})
}

// spend is something that uses more of the AI, with how much.
func (w *webbing) spend(label, about string, a desk.Action) {
	ui.Row().Style(s.Gap(10), s.Align(s.Center), s.Wrap(true), s.Margin(4, 0, 0, 0)).Children(func() {
		button(label, nil, plain, func() { w.Do(a) }).Disabled(w.locked)
		if about != "" {
			ui.Text(about).Style(small)
		}
	})
}

// reaches is how far back an app goes, and what helps where that is not enough.
func (w *webbing) reaches(a desk.App, at func() desk.Reading, how *ui.Signal[bool]) {
	l := w.T.Learn
	ui.Show(func() bool { return w.backTo(at()) != "" }, func() {
		ui.Row().Style(s.Gap(4), s.Align(s.Center), s.Wrap(true)).Children(func() {
			ui.Text(func() string { return w.backTo(at()) }).Style(small)
			if a == desk.WeChat {
				button(func() string {
					if how.Get() {
						return l.Shut
					}
					return l.Fetch
				}, nil, bare, func() { how.Set(!how.Peek()) })
			}
			ui.Show(func() bool { return !counts(at()) }, func() {
				button(l.Again, nil, bare, func() { w.Do(desk.Action{Do: desk.LearnAgain, App: a}) }).Disabled(w.locked)
			})
		})
		ui.Show(how.Get, func() {
			ui.Column().Style(s.Gap(4), s.Padding(8, 12), s.Radius(8), s.Background(quiet), s.MaxWidth(620)).Children(func() {
				for i, x := range l.Steps {
					if i < len(l.Steps)-1 {
						x = itoa(i+1) + ". " + x
					}
					ui.Text(x).Style(small)
				}
			})
		})
	})
}

func stateTone(state string) tone {
	switch state {
	case "read", "count":
		return toneAccent
	case "wait":
		return toneWait
	case "done":
		return toneGood
	}
	return toneQuiet
}

// doubts are asked one below the other. Everything else that was read is used
// as it is, and can be changed on the card.
func (w *webbing) doubts() {
	t, l := w.T.Net, w.T.Learn
	of := func() []desk.Doubt { return w.web().Doubts }
	ui.Show(func() bool { return len(of()) > 0 }, func() {
		section(func() string { return l.Doubts(len(of())) }, func() {
			ui.For(of, func(d desk.Doubt) string { return d.Key + " " + d.Boss }, func(d desk.Doubt) {
				between(func() bool { x := of(); return len(x) == 0 || x[0].Key == d.Key })
				why := l.Twice
				if d.Split {
					why = l.Split
				}
				setting(l.Boss(d.Name, d.BossName), why, func() {
					ui.Row().Style(s.Gap(8), s.NoShrink(true)).Children(func() {
						answer := func(label string, look look, a desk.Action) {
							button(label, nil, look, func() { w.note(a) }).Label(label + " " + d.Name).Disabled(w.locked)
						}
						answer(t.Yes, plain, desk.Action{Do: desk.NoteSettle, ID: d.Key, Person: d.Boss})
						answer(t.No, plain, desk.Action{Do: desk.NoteSettle, Text: d.Key, Person: d.Boss})
						answer(l.Unclear, bare, desk.Action{Do: desk.NoteSkip, ID: d.Key, Person: d.Boss})
					})
				})
			})
		})
	})
}

// seldom has what a switch above makes needless for most, and the way to take
// back what was read.
func (w *webbing) seldom() {
	t, l, open := w.T.Net, w.T.Learn, ui.NewSignal(false)
	ui.Column().Style(card).Children(func() {
		ui.Show(func() bool { return len(w.learnApps()) > 0 }, func() {
			setting(l.One, l.OneSub, func() {
				button(func() string {
					if open.Get() {
						return l.Shut
					}
					return l.Pick
				}, nil, plain, func() { open.Set(!open.Peek()) })
			})
			ui.Show(open.Get, func() {
				ui.For(w.learnApps, func(a desk.App) desk.App { return a }, func(a desk.App) {
					ui.Column().Children(func() {
						w.findFriend(a)
						w.chosenIn(a)
					})
				})
			})
			line()
		})
		setting(l.Clear, l.ClearSub, func() {
			button(l.Choose, icons.ChevronDown, danger, nil).Disabled(w.locked).Menu(func(menu *ui.Menu) {
				ui.Untrack(func() bool {
					for _, r := range w.readings() {
						if r.App != desk.Lark && r.Why != "never" {
							menu.Item(l.ClearOf(t.Apps[string(r.App)])).OnClick(func() { w.Do(desk.Action{Do: desk.ForgetAll, App: r.App}) })
						}
					}
					menu.Item(w.T.ForgetAll).OnClick(func() { w.Do(desk.Action{Do: desk.Forget}) })
					return true
				})
			})
		})
	})
}

// chosenIn are those whose chat in that app is read, each with a switch.
func (w *webbing) chosenIn(a desk.App) {
	ui.For(func() []string { return w.studied(a) }, func(k string) string { return k }, func(key string) {
		now := func() desk.Side {
			return find(w.web().People, func(k desk.Known) bool { return k.Side(key).Key != "" }).Side(key)
		}
		w.friend(key, func() string { return now().Name }, func() string {
			if l := now().Learn; l != nil && !l.Last.IsZero() {
				return w.T.Learned(w.ago(l.Last)())
			}
			return w.T.Net.Never
		}, func() { w.study(now) })
	})
}

// learnApps are the chat apps beside Lark in which somebody can be named to be
// learned from: those that are connected, and those where a chat is read.
func (m *Model) learnApps() (out []desk.App) {
	x := m.snap.Get()
	for _, a := range desk.Apps {
		on := a == desk.WeChat && x.WeChatReady
		for _, c := range x.Apps {
			on = on || (a != desk.WeChat && c.App == a && c.Connected)
		}
		for _, k := range m.web().People {
			for _, s := range k.Sides {
				on = on || (s.App == string(a) && s.Learn != nil && (a == desk.WeChat || s.Learn.On))
			}
		}
		if a != desk.Lark && on && !m.hides(a) {
			out = append(out, a)
		}
	}
	return out
}

// studied are the keys of those whose chat in that app is read.
func (m *Model) studied(a desk.App) (out []string) {
	for _, k := range m.web().People {
		for _, x := range k.Sides {
			if x.App == string(a) && x.Learn != nil && x.Learn.On {
				out = append(out, x.Key)
			}
		}
	}
	return out
}

// friend is a row under the heading of its app.
func (w *webbing) friend(key string, name, about func() string, control func()) {
	line()
	ui.Row().Style(row, s.Padding(10, 16, 10, 32)).Children(func() {
		w.portrait(key, ui.Untrack(name), false, 26)
		ui.Column().Style(s.Grow(1), s.MinWidth(0)).Children(func() {
			ui.Text(name).Style(strong, oneLine)
			ui.Text(about).Style(small, oneLine)
		})
		control()
	})
}

// findFriend is where somebody in that app is looked for by name and named to be
// read. Nobody is read before that.
func (w *webbing) findFriend(a desk.App) {
	t, query := w.T.Net, ui.NewSignal("")
	got := ui.NewSignalFunc([]desk.Contact(nil), nil)
	stop := func() {}
	ui.Watch(query.Get, func(q, _ string) {
		stop()
		var ctx context.Context
		ctx, stop = context.WithCancel(context.Background())
		if q = strings.TrimSpace(q); q == "" {
			got.Set(nil)
			return
		}
		go func() {
			if !typed(ctx, q) {
				return
			}
			p, err := w.svc.Find(ctx, a, desk.Person, q)
			w.post(func() {
				if ctx.Err() != nil {
					return
				}
				if err != nil {
					w.fail(err)
					return
				}
				var out []desk.Contact
				for _, c := range p.Items {
					if len(out) < 6 {
						out = append(out, desk.Contact{ID: cmp.Or(c.Who, string(a)+":"+c.ID), Name: c.Name, App: a})
					}
				}
				got.Set(out)
			})
		}()
	})
	line()
	ui.Row().Style(row, s.Padding(10, 16, 10, 32)).Children(func() {
		ui.SearchField(query).Placeholder(t.FindFriend(t.Apps[string(a)])).Label(t.FindFriend(t.Apps[string(a)])).Style(s.Grow(1), s.Height(32))
	})
	// Whoever is known already is offered at once, the others as they are found.
	of := func() (out []desk.Contact) {
		q, seen := strings.TrimSpace(query.Get()), map[string]bool{}
		for _, k := range w.studied(a) {
			seen[k] = true
		}
		put := func(key, name string) {
			if !seen[key] && len(out) < 6 {
				seen[key] = true
				out = append(out, desk.Contact{ID: key, Name: name, App: a})
			}
		}
		for _, k := range w.web().People {
			for _, x := range k.Sides {
				if x.App == string(a) && x.Learn != nil && !x.Learn.On && (matches(x.Name, q) || matches(k.Name, q)) {
					put(x.Key, x.Name)
				}
			}
		}
		for _, c := range got.Get() {
			put(c.ID, c.Name)
		}
		return out
	}
	ui.For(of, func(c desk.Contact) string { return c.ID }, func(c desk.Contact) {
		w.friend(c.ID, func() string { return c.Name }, func() string { return t.Never }, func() {
			button(t.LearnThem, nil, plain, func() {
				w.learnWith(desk.Action{Do: desk.NoteLearn, ID: c.ID, Name: c.Name, Text: "on"})
			}).Label(t.LearnThem + " " + c.Name).Disabled(w.locked)
		})
	})
}
