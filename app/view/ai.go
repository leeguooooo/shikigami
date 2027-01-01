package view

import (
	"context"
	"fmt"
	"slices"
	"strings"
	"time"

	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/words"
)

// ai puts the name of the AI in use where a text speaks of it.
func (m *Model) ai(text string) string {
	name := ""
	if x := m.snap.Get().AI; x != nil {
		name = x.Name
	}
	if x := m.snap.Get().AI; x != nil && x.Old != nil {
		text = strings.ReplaceAll(text, "{OLD}", m.T.AI.Old(x.Old.Version, x.Old.Least))
	}
	return words.Named(text, name)
}

// quotaFor is how long a chat without a reply still tells that the allowance is
// used up. What comes in later says so anew.
const quotaFor = 5 * time.Hour

// noAI says that no replies can be written, for want of an AI or of allowance;
// nil where they can. An older service does not tell.
func (m *Model) noAI() *trouble {
	x, t := m.snap.Get(), m.T.AI
	if x.AI == nil {
		return nil
	}
	out := &trouble{title: t.Missing, sub: t.NoReplies + m.T.Space + t.MissingSub, fix: t.HowTo, set: "which ai"}
	if !x.AI.Usable() {
		if y, ok := x.AI.Lacking(); ok {
			out.sub = t.NoReplies + m.T.Space + t.Lack(y.Why, y.Name, y.Lacks)
		}
	} else {
		n := 0
		for _, c := range x.Chats {
			if c.State == desk.Stuck && c.Reason == desk.ReasonQuota && m.now.Get().Sub(c.Last) < quotaFor {
				n++
			}
		}
		if n == 0 {
			return nil
		}
		out.title, out.sub = m.ai(m.T.Net.Troubles["quota"]), t.QuotaSub(n)
	}
	if m.narrow() {
		out.fix = "" // that is done at the Mac
	}
	return out
}

// getAI installs the one that is recommended, where this Mac has none.
func (m *Model) getAI() {
	of := func() []desk.Extra { return m.firstAI() }
	on := newTicks()
	ui.Show(func() bool { return len(of()) > 0 }, func() {
		ui.Column().Style(card).Children(func() { m.extraRows(on, of) })
		m.getExtras(on, of)
	})
}

func (m *Model) firstAI() (out []desk.Extra) {
	if x := m.snap.Get().AI; m.narrow() || x == nil || len(x.Found) > 0 {
		return nil
	}
	for _, x := range m.more().Items {
		if x.ID == "codex" {
			out = append(out, x)
		}
	}
	return out
}

// howAI says how to come by one.
func (m *Model) howAI() string {
	if len(m.firstAI()) > 0 {
		return m.T.AI.Others
	}
	return m.T.AI.NoneSub
}

// picked is an AI that the user is about to choose.
type picked struct{ id, model string }

// takes tells whether a question is about handing texts to the AI, so that it
// is chosen there.
func takes(v desk.Verb) bool {
	return v == desk.Learn || v == desk.LearnAll || v == desk.DatesOn || v == desk.TodoLevel || v == desk.MailRound
}

// newPick begins with the AI in use, and looks again for what is there.
func (m *Model) newPick() *ui.Signal[picked] {
	p := ui.NewSignal(picked{})
	ui.Watch(func() *desk.AI { return m.snap.Get().AI }, func(x, _ *desk.AI) {
		if now, ok := x.Of(p.Peek().id); !ok || !now.Ready {
			p.Set(started(x))
		}
	})
	p.Set(started(ui.Untrack(m.snap.Get).AI))
	go func() { _, _ = m.svc.Do(context.Background(), desk.Action{Do: desk.LookAI}) }()
	return p
}

func started(x *desk.AI) picked {
	if now, ok := x.Of(on(x)); ok && now.Ready {
		return picked{now.ID, x.Model}
	}
	if x != nil {
		for _, y := range x.Found {
			if y.Ready {
				return picked{y.ID, first(y.Models)}
			}
		}
	}
	return picked{}
}

func on(x *desk.AI) string {
	if x == nil {
		return ""
	}
	return x.On
}

func first(of []string) string {
	if len(of) == 0 {
		return ""
	}
	return of[0]
}

// chooser lists the AIs on this Mac, with the model where one has to be named.
func (m *Model) chooser(p *ui.Signal[picked]) {
	t := m.T.AI
	found := func() []desk.FoundAI {
		if x := m.snap.Get().AI; x != nil {
			return x.Found
		}
		return nil
	}
	ui.Column().Style(s.Gap(6), s.Margin(8, 0, 0, 0)).Children(func() {
		ui.For(found, func(x desk.FoundAI) string { return x.ID }, func(was desk.FoundAI) {
			now := func() desk.FoundAI { x, _ := m.snap.Get().AI.Of(was.ID); return x }
			chosen := func() bool { return p.Get().id == was.ID }
			ui.Button("").Label(was.Name).Disabled(func() bool { return !now().Ready }).
				OnClick(func() {
					if p.Peek().id != was.ID {
						p.Set(picked{was.ID, first(ui.Untrack(now).Models)})
					}
				}).
				Style(s.Width(s.Fill), s.Padding(10, 12), s.Radius(10), s.Justify(s.Start), s.Background(quiet), s.BorderWidth(1.5), s.BorderColor(func() s.Color {
					if chosen() {
						return accent
					}
					return s.Transparent
				})).Children(func() {
				ui.Column().Style(s.Grow(1), s.MinWidth(0), s.Align(s.Start)).Children(func() {
					ui.Text(was.Name).Style(strong, oneLine)
					ui.Text(func() string {
						switch x := now(); {
						case !x.Ready && x.Why != "" && x.Why != "signin":
							return t.Lack(x.Why, x.Name, x.Lacks)
						case !x.Ready:
							return t.SignedOut
						case x.ID == "magpie":
							return t.Relay
						case x.Models != nil:
							return t.Here
						}
						return t.Ready
					}).Style(small)
				})
			})
		})
		ui.DynamicOn(func() string { return p.Get().id }, func(id string) {
			x, _ := ui.Untrack(m.snap.Get).AI.Of(id)
			if len(x.Models) == 0 {
				return
			}
			model := ui.NewSignal(p.Peek().model)
			if !slices.Contains(x.Models, model.Peek()) {
				model.Set(x.Models[0])
				p.Set(picked{id, x.Models[0]})
			}
			ui.Row().Style(s.Gap(10), s.Align(s.Center), s.Padding(4, 12, 0, 12)).Children(func() {
				ui.Text(t.Model).Style(small, s.Grow(1))
				ui.Select(model, x.Models).Label(t.Model).Style(s.Width(250)).OnChange(func() { p.Set(picked{id, model.Peek()}) })
			})
		})
		ui.Show(func() bool { return p.Get().id == "" }, func() {
			ui.Text(t.None).Style(strong)
			ui.Text(func() string {
				if x, ok := m.snap.Get().AI.Lacking(); ok && x.Why != "signin" && x.Why != "" {
					return t.Lack(x.Why, x.Name, x.Lacks)
				}
				return m.howAI()
			}).Style(small)
			m.getAI()
			ui.Row().Style(s.Gap(8), s.Wrap(true)).Children(func() {
				m.aiSignIns()
				button(t.Again, nil, plain, func() { m.Do(desk.Action{Do: desk.LookAI}) }).Disabled(m.locked)
			})
		})
	})
}

// lacking says of the AI in use what keeps it from working and what to do.
func (m *Model) lacking() {
	t := m.T.AI
	type lack struct {
		id, name, why, key string
		signs              bool
	}
	ui.DynamicOn(func() lack {
		x, ok := m.snap.Get().AI.Lacking()
		if !ok {
			return lack{}
		}
		return lack{x.ID, x.Name, x.Why, x.Lacks, x.Signs()}
	}, func(x lack) {
		if x.id == "" {
			return
		}
		ui.Column().Style(s.Gap(8), s.Padding(0, 16, 14, 16)).Children(func() {
			ui.Text(t.Lack(x.why, x.name, x.key)).Style(small, s.TextColor(amber)).Selectable()
			ui.Row().Style(s.Gap(8)).Children(func() {
				if x.signs && !m.afar() {
					button(m.T.Extras.SignIn(x.name), nil, primary, func() { m.Do(desk.Action{Do: desk.SignInAI, ID: x.id}) }).Disabled(m.locked)
				}
				button(t.Again, nil, plain, func() { m.Do(desk.Action{Do: desk.LookAI}) }).Disabled(m.locked)
			})
		})
	})
}

// use has an AI read and write from now on, and then goes on.
func (m *Model) use(p picked, then func()) {
	if x := m.snap.Peek().AI; x == nil || x.Chosen && x.On == p.id && x.Model == p.model {
		then()
		return
	}
	go func() {
		_, err := m.svc.Do(context.Background(), desk.Action{Do: desk.UseAI, ID: p.id, Text: p.model})
		m.post(func() {
			if err != nil {
				m.fail(err)
				return
			}
			then()
		})
	}()
}

// learnWith does what hands somebody's chat to the AI, once the user has
// chosen one.
func (m *Model) learnWith(a desk.Action) {
	if x := m.snap.Peek().AI; x == nil || x.Chosen || m.locked.Peek() {
		m.note(a)
		return
	}
	m.wanting.Set(&a)
}

// choosing is the dialog for that.
func (m *Model) choosing() {
	t, went := m.T.AI, false
	ui.DialogFor(m.wanting, func(a *desk.Action, panel ui.Element) {
		went = false
		panel.Label(t.Which).Style(s.Width(440), s.Padding(24), s.Gap(8), s.Radius(14))
		ui.Text(t.Which).Style(s.FontSize(16), s.FontWeight(s.Semibold), s.LineHeight(1.45))
		ui.Text(t.Sub).Style(normal, s.TextColor(s.Palette.TextMuted))
		p := m.newPick()
		m.chooser(p)
		ui.Row().Style(s.Gap(8), s.Justify(s.End), s.Margin(12, 0, 0, 0)).Children(func() {
			button(m.T.Cancel, nil, plain, func() { m.wanting.Set(nil) }).Focus()
			button(t.Use, nil, primary, func() {
				went = true
				m.wanting.Set(nil)
				m.use(p.Peek(), func() { m.note(*a) })
			}).Disabled(func() bool { return p.Get().id == "" })
		})
	})
	ui.Watch(func() bool { return m.wanting.Get() != nil }, func(open, was bool) {
		if was && !open && !went {
			m.undone.Update(func(n int) int { return n + 1 }) // the switch goes back
		}
	})
}

// aiSetting is where the AI is changed later.
func (m *Model) aiSetting() {
	t := m.T.AI
	ui.Show(func() bool { x := m.snap.Get().AI; return x != nil }, func() {
		m.item("which ai", func() {
			setting(t.Setting, t.SettingSub, func() {
				// Made anew with what is there.
				ui.DynamicOn(func() string { return modelsKey(m.snap.Get().AI) }, func(string) {
					x := ui.Untrack(m.snap.Get).AI
					if x == nil {
						return
					}
					ids := readyOr(x, x.On)
					if len(ids) == 0 {
						button(t.Again, nil, plain, func() { m.Do(desk.Action{Do: desk.LookAI}) }).Disabled(m.locked)
						return
					}
					m.whichModel(t.Setting, x, ids, x.On, x.Model, false, func(id, model string) {
						m.Do(desk.Action{Do: desk.UseAI, ID: id, Text: model})
					})
				})
			})
		})
		m.refusedModels()
		m.lacking()
		ui.Show(func() bool { x := m.snap.Get().AI; return x != nil && len(x.Found) == 0 }, func() {
			ui.Column().Style(s.Gap(10), s.Padding(0, 16, 14, 16)).Children(func() {
				ui.Text(m.howAI).Style(small)
				m.getAI()
			})
		})
		line()
	})
	m.sorterSetting()
	// An older Shikigami has only the one switch for it.
	ui.Show(func() bool { x := m.snap.Get().AI; return x != nil && x.Sorter == nil && x.Small != "" }, func() {
		m.item("small", func() {
			setting(t.Small, func() string {
				if x := m.snap.Get().AI; x != nil {
					return t.SmallSub(x.Small)
				}
				return ""
			}, func() {
				m.toggle(t.Small, func() bool { x := m.snap.Get().AI; return x != nil && x.Saves }, func(on bool) {
					to := "off"
					if on {
						to = "on"
					}
					m.Do(desk.Action{Do: desk.SmallAI, Text: to})
				})
			})
		})
		line()
	})
	m.spareSetting()
	m.aiSpent()
	ui.Show(m.sorts, func() {
		m.item("sort", func() {
			setting(t.Sort, func() string { return t.SortSub }, func() {
				m.options(t.Sort, func() int {
					if x := m.snap.Get().AI; x != nil {
						return max(slices.Index(sortLevels, x.Sort), 0)
					}
					return 0
				}, func(i int) { m.Do(desk.Action{Do: desk.SortBy, Text: sortLevels[i]}) }, t.Sorts[:]...)
			})
		})
		line()
	})
}

// spares are the AIs that could stand in, and the one that does.
func spares(x *desk.AI) (ids []string) {
	if x == nil || x.On == "" {
		return nil
	}
	for _, y := range x.Found {
		if y.Ready && y.ID != x.On {
			ids = append(ids, y.ID)
		}
	}
	if x.Spare != nil && !slices.Contains(ids, x.Spare.ID) {
		ids = append(ids, x.Spare.ID)
	}
	return ids
}

// spareSetting names the AI that replies while the allowance is used up.
func (m *Model) spareSetting() {
	t := m.T.AI
	ui.Show(func() bool { return len(spares(m.snap.Get().AI)) > 0 }, func() {
		m.item("spare", func() {
			setting(t.Spare, func() string {
				if x := m.snap.Get().AI; x != nil && x.Spare != nil && !x.Spare.Since.IsZero() {
					return t.SpareNow(x.Spare.Name) + "\n" + t.SpareSub
				}
				return t.SpareSub
			}, func() {
				ui.DynamicOn(func() string { return modelsKey(m.snap.Get().AI) }, func(string) {
					x := ui.Untrack(m.snap.Get).AI
					if x == nil {
						return
					}
					on, model := "", ""
					if x.Spare != nil {
						on, model = x.Spare.ID, x.Spare.Model
					}
					m.whichModel(t.Spare, x, append([]string{""}, spares(x)...), on, model, false, func(id, model string) {
						m.Do(desk.Action{Do: desk.UseSpare, ID: id, Text: model})
					})
				})
			})
		})
		line()
	})
}

// sorts: so far only for the sessions in direct chats of Lark.
func (m *Model) sorts() bool {
	x := m.snap.Get().AI
	return x != nil && x.On != "" && x.Sort != "" && !m.noLark()
}

// aiSpent says what the background took today, and unfolds to the last seven
// days, one line for each feature.
func (m *Model) aiSpent() {
	t := m.T.AI
	ui.DynamicOn(func() string {
		x := m.snap.Get().AI
		if x == nil || x.Spent == nil || len(x.Spent.Week) == 0 {
			return ""
		}
		return fmt.Sprint(*x.Spent)
	}, func(key string) {
		if key == "" {
			return
		}
		x := *ui.Untrack(m.snap.Get).AI.Spent
		sub := t.SpentNone
		if n := x.Today; n.N > 0 {
			sub = t.SpentSub(t.Took(n.Tokens, n.Unknown, n.N), t.Purpose(n.Top))
		}
		m.item("spent", func() {
			m.fold("ai spent", t.Spent, func() {}, func() string { return sub }, nil, "", func() {
				ui.Column().Style(s.Gap(6)).Children(func() {
					ui.Text(t.Week).Style(strong)
					for _, f := range x.Week {
						ui.Row().Style(s.Gap(12)).Children(func() {
							ui.Column().Style(s.Grow(1), s.MinWidth(0)).Children(func() {
								ui.Text(t.Purpose(f.For)).Style(normal)
								ui.Text(strings.Join(f.With, " · ")).Style(small)
							})
							ui.Text(t.Times(f.N)+" · "+t.Took(f.Tokens, f.Unknown, f.N)).Style(small, s.NoShrink(true), digits)
						})
					}
					ui.Text(t.SpentNote).Style(small)
				})
			})
		})
		line()
	})
}

// sortLevels are the values of desk.AI.Sort, in the order of the choices.
var sortLevels = []string{"auto", "hint", "off"}
