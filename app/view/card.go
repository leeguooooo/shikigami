package view

import (
	"cmp"
	"fmt"
	"slices"
	"strings"

	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/icons"
)

func head(text string) {
	ui.Text(text).Style(s.FontSize(14), s.FontWeight(s.Semibold), s.LineHeight(1.4), s.Margin(14, 0, 2, 0))
}

func bullet(text string) {
	ui.Row().Style(s.Gap(8), s.Align(s.Start), s.Padding(2, 0)).Children(func() {
		ui.Box().Style(s.Width(4), s.Height(4), s.Radius(2), s.Margin(8, 0, 0, 2), s.Background(gray), s.NoShrink(true))
		ui.Text(text).Style(normal, s.Grow(1), s.MinWidth(0))
	})
}

// top is the head of a card.
func (w *webbing) cardTop(key string, name func() string, under func()) {
	ui.Row().Style(s.Gap(13), s.Align(s.Center)).Children(func() {
		w.portrait(key, ui.Untrack(name), false, 52)
		ui.Column().Style(s.Grow(1), s.MinWidth(0), s.Gap(3)).Children(func() {
			ui.Text(name).Style(s.FontSize(18), s.FontWeight(s.Semibold), s.LineHeight(1.3), oneLine).Selectable()
			under()
		})
		if key != "me" || ui.Untrack(w.chosen.Get) == "me" {
			iconButton(icons.X, w.T.Net.Close, func() { w.choose("") })
		}
	})
}

// mine is the card while nobody is chosen.
func (w *webbing) mine() {
	t := w.T.Net
	w.cardTop("me", func() string { return t.Me }, func() {
		ui.Text(func() string {
			me := desk.Side{Parts: w.web().Me}
			return dotted(me.Of("title").Text, me.Of("city").Text, me.Of("office").Text)
		}).Style(small)
	})
	head(w.T.People)
	ui.Text(func() string {
		work, life := 0, 0
		for _, k := range staying(w.web().People) {
			if k.In(desk.Work) {
				work++
			}
			if k.In(desk.Life) {
				life++
			}
		}
		if n := w.unsorted(); n > 0 {
			return dotted(t.Count(work, life), w.T.Hide.UnsortedN(n))
		}
		return t.Count(work, life)
	}).Style(normal)
	perRing := func() string {
		in, out := [4]int{}, []string(nil)
		for _, k := range staying(w.web().People) {
			if k.In(desk.Work) || k.In(desk.Life) || k.In(desk.Unsorted) {
				in[ringOf(k)]++
			}
		}
		for _, n := range []int{1, 2, 3} {
			if in[n] > 0 {
				out = append(out, t.Rings[n]+" "+itoa(in[n]))
			}
		}
		return dotted(out...)
	}
	ui.Show(func() bool { return perRing() != "" }, func() { ui.Text(perRing).Style(small) })
	ui.Text(t.Hint).Style(small, s.Margin(8, 0, 0, 0))
	ui.Show(w.works, func() {
		ui.Column().Style(s.Margin(14, 0, 0, 0)).Children(func() {
			for _, x := range []string{"title", "team", "boss", "city", "office"} {
				w.part("me", x, desk.Work, func() desk.Part { return desk.Side{Parts: w.web().Me}.Of(x) })
			}
		})
	})
	ui.For(func() []desk.Duty { return w.web().Mine }, func(d desk.Duty) string { return fmt.Sprint(d) }, func(d desk.Duty) { w.duty(t.Me, d) })
}

// card is everything about one person, each circle for itself.
func (w *webbing) card(id string) {
	t := w.T.Net
	now := func() desk.Known { return w.person(id) }
	w.cardTop(id, func() string { return now().Name }, func() {
		ui.Row().Style(s.Gap(6), s.Wrap(true), s.Align(s.Center)).Children(func() {
			// What the user calls them stands beside the name, never instead of it.
			ui.Text(func() string { return nicks(now()) }).Style(small, oneLine)
			ui.For(func() []desk.Circle {
				return slices.DeleteFunc(slices.Clone(sorts), func(c desk.Circle) bool { return !now().In(c) })
			}, func(c desk.Circle) desk.Circle { return c }, func(c desk.Circle) { pill(w.circleName(c), circleInk[c]) })
			ui.Show(func() bool { return now().Left != "" }, func() { pill(t.Left, goneTone) })
			ui.Text(func() string {
				var out []string
				for _, h := range now().Accounts {
					if app := t.Apps[h.App]; !slices.Contains(out, app) {
						out = append(out, app)
					}
				}
				return dotted(out...)
			}).Style(small, oneLine)
		})
	})
	ui.Show(func() bool { return now().Left != "" }, func() {
		ui.Text(func() string { return t.LeftSeen(w.since(now().Left)) }).Style(small, s.Margin(10, 0, 0, 0))
	})
	things := w.matters(id)
	w.contactContext(now, w.choose)
	w.recall(now)
	w.theirMap(things, id, func() string { return now().Name })
	w.reach(now)
	w.about(now)
	w.unsettled(things)
	w.loose(now)
	ui.For(func() []string { return sideKeys(now()) }, func(k string) string { return k }, func(k string) { w.side(id, func() desk.Side { return now().Side(k) }) })
	// How much they talk, and whom they report to.
	ui.Show(func() bool { return w.terms(now()) != "" || len(w.chain(id)) > 1 }, func() { head(w.T.Recall.With) })
	ui.Show(func() bool { return w.terms(now()) != "" || len(w.chain(id)) > 1 }, func() {
		ui.Column().Style(s.Margin(4, 0, 0, 0), s.Padding(9, 12), s.Gap(4), s.Radius(10), s.Background(quiet)).Children(func() {
			ui.Show(func() bool { return w.terms(now()) != "" }, func() {
				ui.Text(func() string { return w.terms(now()) }).Style(s.FontSize(13), s.LineHeight(1.5))
			})
			ui.DynamicOn(func() string { return fmt.Sprint(w.chain(id)) }, func(string) {
				list := ui.Untrack(func() []rung { return w.chain(id) })
				if len(list) < 2 {
					return
				}
				ui.Row().Style(s.Gap(7), s.Wrap(true), s.Align(s.Center)).Children(func() {
					for i, x := range list {
						if i > 0 {
							ink := upInk
							if !x.sure {
								ink = s.Palette.TextMuted
							}
							ui.Text("→").Style(s.FontSize(13), s.TextColor(ink))
						}
						if x.id == id {
							ui.Text(x.name).Style(s.FontSize(13), s.FontWeight(s.Semibold), s.NoWrap(true))
							continue
						}
						b := ui.ButtonBase().Label(x.name).OnClick(func() {
							if x.id == "me" {
								w.choose("")
							} else {
								w.choose(x.id)
							}
						}).Style(s.Radius(5), s.Hover(s.Background(paper)))
						if !x.sure {
							b.Tooltip(t.Guess)
						}
						b.Children(func() {
							ui.Text(x.name).Style(s.FontSize(13), s.FontWeight(s.Semibold), s.TextColor(accent), s.NoWrap(true))
						})
					}
				})
			})
		})
	})
	day := ui.NewSignal(false)
	ui.Row().Style(s.Margin(12, 0, 0, 0), s.Gap(8), s.Wrap(true)).Children(func() {
		if w.hasDay(id) {
			button(w.T.Calendars.Today, icons.CalendarDays, plain, func() { day.Set(!day.Peek()) })
		}
		button(w.T.Daily.Recent, icons.BookOpen, plain, func() {
			name := now().Name
			w.dayOf(subject{"person", id, name}, "")
		})
	})
	ui.Show(day.Get, func() { w.theirDay(id) })
	w.rest(func() {
		w.shared(things, id, func() string { return now().Name })
		w.passedOn(now)
		w.hands(func(m desk.Matter) bool { return m.Who != "" && now().Side(m.Who).Key != "" }, func(m desk.Matter) string {
			return find(w.web().Web.Sessions, func(x desk.Worker) bool { return x.ID == m.Session }).Name
		})
		ui.For(func() []string { return sideKeys(now()) }, func(k string) string { return k }, func(k string) { w.sideRest(id, func() desk.Side { return now().Side(k) }) })
		w.addReach(now)
		w.accounts(now)
		ui.Row().Style(s.Margin(12, 0, 0, 0), s.Gap(8), s.Wrap(true)).Children(func() {
			ui.Show(func() bool { return now().Drop }, func() {
				button(t.Drop, icons.X, plain, func() {
					w.note(desk.Action{Do: desk.NoteDrop, ID: id})
					w.choose("")
				}).Disabled(w.locked)
			})
			ui.For(func() (out []string) {
				for _, x := range now().Sides {
					if slices.Contains(desk.Apps, desk.App(x.App)) && !slices.Contains(out, x.App) {
						out = append(out, x.App)
					}
				}
				return out
			}, func(a string) string { return a }, func(a string) {
				button(w.T.Hide.App(t.Apps[a]), nil, plain, func() {
					w.note(desk.Action{Do: desk.NoteHide, Tag: a, Text: "on"})
					w.choose("")
				}).Disabled(w.locked)
			})
		})
		head(t.WillDo)
		ui.DynamicOn(func() string { return strings.Join(w.manners(now()), "\n") }, func(all string) {
			for _, x := range strings.Split(all, "\n") {
				bullet(x)
			}
		})
		w.allRules("person:" + id)
	})
}

// sideKeys are the accounts a card has a part for.
func sideKeys(k desk.Known) (out []string) {
	for _, x := range k.Sides {
		out = append(out, x.Key)
	}
	return out
}

// loose asks who has now what somebody had who left, all of it at once.
func (w *webbing) loose(now func() desk.Known) {
	t := w.T.Net
	ui.DynamicOn(func() string {
		if l := now().Loose; l != nil {
			return strings.Join(l.IDs, ",") + "|" + strings.Join(l.To, ",")
		}
		return ""
	}, func(all string) {
		ids, to, _ := strings.Cut(all, "|")
		if ids == "" {
			return
		}
		set := func(who string) func() {
			return func() { w.note(desk.Action{Do: desk.NoteHeir, ID: ids, Person: who}) }
		}
		var likely []desk.Likely
		for _, k := range strings.Split(to, ",") {
			if k != "" {
				likely = append(likely, desk.Likely{To: k})
			}
		}
		ui.Column().Style(s.Margin(14, 0, 0, 0), s.Padding(10, 12), s.Gap(8), s.Radius(10), s.Background(quiet)).Children(func() {
			ask := t.WhoNow(strings.Count(ids, ",") + 1)
			ui.Text(ask).Style(s.FontSize(13), s.FontWeight(s.Semibold), s.LineHeight(1.5))
			w.offered(ask, ui.Untrack(now).ID, "", likely, func(_, who string) { set(who)() })
			button(t.NoHeir, nil, bare, set("")).Disabled(w.locked)
		})
	})
}

// nicks are the names the user uses for somebody.
func nicks(k desk.Known) string {
	var out []string
	for _, x := range k.Sides {
		for _, what := range []string{"call", "mention"} {
			if p := x.Of(what); p.Text != "" && p.Text != "-" && p.By != "once" && !slices.Contains(out, p.Text) {
				out = append(out, p.Text)
			}
		}
	}
	return strings.Join(out, " / ")
}

// manners is what follows from the card.
func (w *webbing) manners(k desk.Known) (out []string) {
	r := w.T.Net.Rules
	if k.Left != "" {
		out = append(out, r["left"])
	} else if ringOf(k) == 3 {
		out = append(out, r["second"])
	} else if k.In(desk.Work) {
		out = append(out, r[find(k.Sides, func(x desk.Side) bool { return x.App == "lark" }).Of("near").Text])
	}
	switch {
	case both(k):
		out = append(out, r["both"])
	case k.In(desk.Work):
		out = append(out, r["work"])
	case k.In(desk.Life), k.In(desk.Unsorted):
		out = append(out, r["life"])
	}
	if k.In(desk.Fans) {
		out = append(out, r["fans"])
	}
	return out
}

func (w *webbing) side(id string, now func() desk.Side) {
	t, x := w.T.Net, ui.Untrack(now)
	circle := func() desk.Circle { return now().Circle }
	ui.Column().Style(s.NoShrink(true)).Children(func() {
		ui.Row().Style(s.Gap(8), s.Align(s.Center), s.Wrap(true), s.Margin(12, 0, 0, 0), s.MinHeight(26)).Children(func() {
			ui.Text(func() string { return w.circleName(circle()) }).Style(s.FontSize(14), s.FontWeight(s.Semibold), s.NoWrap(true))
			ui.Text(cmp.Or(t.Apps[x.App], x.App)).Style(small, s.Grow(1), s.NoShrink(true), s.NoWrap(true))
			if x.App != "lark" {
				type where struct {
					circle desk.Circle
					placed bool
				}
				ui.DynamicOn(func() where { return where{circle(), now().Placed} }, func(at where) {
					c := at.circle
					to := func(c desk.Circle, label string) {
						button(label, nil, bare, func() { w.note(desk.Action{Do: desk.NoteMove, ID: x.Key, Tag: string(c)}) }).Disabled(w.locked)
					}
					switch c {
					case desk.Fans, desk.Unsorted:
						to(desk.Life, t.ToLife)
						to(desk.Work, w.T.Hide.ToWork)
					case desk.Life:
						to(desk.Work, w.T.Hide.ToWork)
						to(desk.Unsorted, w.T.Hide.ToNone)
					case desk.Work:
						if at.placed {
							to(desk.Life, t.ToLife)
							to(desk.Unsorted, w.T.Hide.NotWork)
						}
					}
					if c != desk.Fans && ui.Untrack(func() bool { return w.fans() || len(w.site().Accounts) > 0 }) {
						to(desk.Fans, t.ToFans)
					}
				})
			}
		})
		ui.Show(func() bool { return now().Placed }, func() { ui.Text(w.T.Hide.PlacedWhy).Style(small, s.Margin(2, 0, 4, 0)) })
		whats, talk := parts(x)
		of, rows := w.lister(x, now)
		rows(of(whats, true))
		ui.Show(func() bool { return len(now().Duties) > 0 }, func() {
			ui.Row().Style(s.Gap(8), s.Align(s.Start), s.Padding(7, 0)).Children(func() {
				ui.Text(t.Duties).Style(s.FontSize(13), s.TextColor(s.Palette.TextMuted), s.LineHeight(1.5), s.Width(partWide), s.NoShrink(true))
				ui.Column().Style(s.Grow(1), s.MinWidth(0), s.Gap(2)).Children(func() {
					ui.For(func() []desk.Duty { return now().Duties }, func(d desk.Duty) string { return fmt.Sprint(d) }, func(d desk.Duty) {
						w.duty(t.Duties, d)
					})
				})
			})
		})
		wishes := w.habits(id, x.App)
		ui.Show(func() bool { return len(of(talk, true)()) > 0 || len(wishes()) > 0 }, func() { head(t.HowTo) })
		rows(of(talk, true))
		ui.For(wishes, func(x desk.Number) string { return fmt.Sprint(x) }, func(x desk.Number) { w.given("own", x, "", nil) })
	})
}

// places are where somebody works: known, but seldom looked for.
var places = []string{"city", "office", "near"}

// parts are what a card shows of somebody there: what they are, and how the
// user talks to them.
func parts(x desk.Side) (whats, talk []string) {
	if x.App == "lark" {
		return []string{"title", "team", "boss"}, []string{"tone", "call", "mention", "pron", "care"}
	}
	return []string{"relation", "city"}, []string{"tone", "call", "mention", "pron"}
}

// lister picks those of the parts that are known, or are not, and puts them in rows.
func (w *webbing) lister(x desk.Side, now func() desk.Side) (of func([]string, bool) func() []string, rows func(func() []string)) {
	of = func(list []string, known bool) func() []string {
		return func() (out []string) {
			for _, what := range list {
				// Why there is no relation yet is said as well.
				if p := now().Of(what); (p.Text != "" || what == "relation" && p.By != "") == known {
					out = append(out, what)
				}
			}
			return out
		}
	}
	return of, func(list func() []string) {
		ui.For(list, func(what string) string { return what }, func(what string) {
			w.part(x.Key, what, x.Circle, func() desk.Part { return now().Of(what) })
		})
	}
}

// sideRest is what is seldom needed about one account.
func (w *webbing) sideRest(id string, now func() desk.Side) {
	t, x := w.T.Net, ui.Untrack(now)
	whats, talk := parts(x)
	of, rows := w.lister(x, now)
	ui.Column().Style(s.NoShrink(true)).Children(func() {
		ui.Show(func() bool { return len(w.person(id).Sides) > 1 }, func() { head(cmp.Or(t.Apps[x.App], x.App)) })
		if x.App == "lark" {
			rows(of(places, true))
			whats = append(whats, places...)
		}
		w.fill(of(slices.Concat(whats, talk), false), rows)
		ui.DynamicOn(func() string { return t.Egs[now().Of("tone").Text] }, func(eg string) {
			if eg == "" {
				return
			}
			ui.Column().Style(s.Margin(6, 0, 4, 0), s.Padding(10, 14), s.Gap(4), s.Background(quiet), s.Radius(12)).Children(func() {
				ui.Text(eg).Style(normal)
				ui.Text(func() string { return t.Example(w.person(id).Name) }).Style(small)
			})
		})
		ui.Show(func() bool { return w.snap.Get().Marks != nil }, func() {
			ui.Column().Style(s.Gap(6), s.Padding(8, 0, 2, 0)).Children(func() {
				ui.Text(t.MarkTitle).Style(normal)
				w.options(t.MarkTitle, func() int { return max(0, slices.Index(marks, now().Mark)) }, func(i int) {
					w.note(desk.Action{Do: desk.NoteMark, Tag: "people", ID: x.Key, Text: marks[i]})
				}, w.follow(), t.MarkOn, t.MarkOff).Style(s.AlignSelf(s.Start))
			})
		})
		w.trust(x)
		ui.Show(func() bool { return now().Learn != nil }, func() {
			ui.Row().Style(s.Gap(8), s.Padding(8, 0, 2, 0)).Children(func() {
				ui.Text(t.Study(t.Apps[x.App])).Style(normal, s.Grow(1), s.MinWidth(0))
				w.study(now)
			})
			ui.Text(t.StudySub).Style(small)
		})
	})
}

// fill is one line for all that is not known of somebody yet.
func (w *webbing) fill(left func() []string, rows func(func() []string)) {
	open := ui.NewSignal(false)
	ui.Show(func() bool { return len(left()) > 0 }, func() {
		ui.ButtonBase().Label(w.T.Hide.Fill).Expanded(open.Get).OnClick(func() { open.Set(!open.Peek()) }).
			Style(s.Width(s.Fill), s.Justify(s.Start), s.Align(s.Center), s.Gap(8), s.Margin(4, -8, 0, -8), s.Padding(7, 8), s.Radius(9), s.Hover(s.Background(quiet))).Children(func() {
			ui.Text(w.T.Hide.Fill).Style(s.FontSize(13), s.FontWeight(s.Semibold), s.TextColor(accent), s.NoWrap(true), s.NoShrink(true))
			ui.Text(func() string {
				if open.Get() {
					return ""
				}
				var names []string
				for _, what := range left() {
					names = append(names, w.partName(what))
				}
				return strings.Join(names, w.T.Net.And)
			}).Style(small, s.Grow(1), s.MinWidth(0), oneLine)
			ui.DynamicOn(open.Get, func(up bool) {
				icon := icons.ChevronRight
				if up {
					icon = icons.ChevronDown
				}
				ui.Icon(icon).Style(s.Width(14), s.Height(14), s.TextColor(s.Palette.TextMuted), s.NoShrink(true))
			})
		})
		ui.Show(open.Get, func() { rows(left) })
	})
}

// marks are the choices for one person or chat; the first is as set for all.
var marks = []string{"", "on", "off"}

// follow names that first choice.
func (m *Model) follow() string { return m.T.Net.MarkFollow }

const partWide = 84

// part is one thing about somebody, and where it is from. A click offers other
// values under it; a guess can be confirmed as it is.
func (w *webbing) part(key, what string, circle desk.Circle, now func() desk.Part) {
	t, label := w.T.Net, w.partName(what)
	mark := key + "|" + what
	set := func(text, boss string) {
		w.edit.Set("")
		w.note(desk.Action{Do: desk.NoteSet, ID: key, Tag: what, Text: text, Person: boss})
	}
	names := w.names(what)
	words := func(p desk.Part) string {
		if p.To == "me" {
			return t.Me
		}
		if p.Text == "-" {
			return t.NoNick
		}
		if what == "boss" && p.To != "" && ui.Untrack(func() bool { return w.gone(p.To) }) {
			return dotted(p.Text, t.Left)
		}
		return cmp.Or(names[p.Text], p.Text)
	}
	open := func() bool { return w.edit.Get() == mark }
	ui.Column().Style(s.NoShrink(true), s.Margin(0, -8), s.Radius(9), s.Background(func() s.Color {
		if open() {
			return quiet
		}
		return s.Transparent
	})).Children(func() {
		// A part has a list, so it is compared by what it says.
		ui.DynamicOn(func() string { return fmt.Sprintf("%+v", now()) }, func(string) {
			p := ui.Untrack(now)
			text := words(p)
			chip := ""
			if !p.Sure && p.By != "once" {
				chip = w.T.Recall.Likely
			}
			ui.Row().Style(s.Align(s.Start)).Children(func() {
				ui.ButtonBase().Label(label+" "+cmp.Or(text, t.Add)).Disabled(w.locked).Expanded(open).OnClick(func() {
					if w.edit.Peek() == mark {
						w.edit.Set("")
					} else {
						w.edit.Set(mark)
					}
				}).Style(s.Grow(1), s.MinWidth(0), s.Justify(s.Start), s.Align(s.Start), s.Gap(8), s.Padding(4, 8), s.Radius(9), s.Hover(s.Background(quiet))).Children(func() {
					ui.Text(label).Style(s.FontSize(13), s.LineHeight(1.5), s.TextColor(s.Palette.TextMuted), s.Width(partWide), s.NoShrink(true))
					ui.Column().Style(s.Grow(1), s.MinWidth(0)).Children(func() {
						if text == "" {
							ui.Text(cmp.Or(t.By[p.By], t.Unknown)).Style(s.FontSize(13), s.LineHeight(1.5), s.TextColor(s.Palette.TextMuted))
							return
						}
						unsure(text, chip)
					})
				})
				if text != "" && !p.Sure {
					iconButton(icons.Check, t.Confirm+" "+label, func() { set(p.Text, p.To) }).Disabled(w.locked)
				}
				if what == "relation" && text == "" {
					ui.Show(func() bool { l := w.account(key).Learn; return l != nil && !l.On }, func() {
						button(t.LearnThem, nil, plain, func() { w.learnWith(desk.Action{Do: desk.NoteLearn, ID: key, Text: "on"}) }).Disabled(w.locked)
					})
				}
			})
			ui.Show(open, func() {
				if from := w.from(what, p); text != "" && from != "" {
					ui.Text(from).Style(small, s.Padding(0, 8, 6, 8))
				}
				w.choices(label, what, key, circle, p, set)
			})
		})
	})
}

// from is where something is from: it shows once it is opened.
func (w *webbing) from(what string, p desk.Part) string {
	switch {
	case what == "relation":
		return w.grounds(p)
	case what == "pron" && !p.Sure:
		return w.T.Prons.Seen
	case !p.Sure && p.By != "once":
		return w.T.Net.Perhaps + w.T.Net.By[p.By]
	}
	return w.T.Net.By[p.By]
}

// grounds is what a relation rests on: its kind, where the word is another, and
// for a guess the days and the sorts of talk that show it.
func (w *webbing) grounds(p desk.Part) string {
	t := w.T.Net
	kind := t.Relates[p.Kind]
	if kind == p.Text {
		kind = ""
	}
	if p.Sure {
		return dotted(kind, t.By[p.By])
	}
	var days, signs []string
	for _, d := range p.Why.Days {
		days = append(days, strings.TrimPrefix(d, d[:min(len(d), 5)]))
	}
	for _, x := range p.Why.Signs {
		if t.Signs[x] != "" {
			signs = append(signs, t.Signs[x])
		}
	}
	if len(signs) == 0 {
		signs = []string{t.By[p.By]}
	}
	return dotted(w.T.Guess, kind, strings.Join(days, t.And), strings.Join(signs, t.And))
}

// duty is one thing somebody takes care of. A click opens it to be changed.
func (w *webbing) duty(label string, d desk.Duty) {
	text := d.Text
	if !d.Sure {
		text = w.T.Guessed(text)
	}
	if d.ID == "" {
		ui.Text(text).Style(normal).Selectable()
		return
	}
	mark := "duty|" + d.ID
	open := func() bool { return w.edit.Get() == mark }
	set := func(to string) {
		w.edit.Set("")
		w.note(desk.Action{Do: desk.NoteSet, ID: d.ID, Tag: "duty", Text: to})
	}
	ui.Row().Style(s.Align(s.Start)).Children(func() {
		ui.ButtonBase().Label(label+" "+text).Disabled(w.locked).Expanded(open).OnClick(func() {
			if w.edit.Peek() == mark {
				w.edit.Set("")
			} else {
				w.edit.Set(mark)
			}
		}).Style(s.Grow(1), s.MinWidth(0), s.Justify(s.Start), s.Radius(6), s.Hover(s.Background(quiet))).Children(func() {
			ui.Text(text).Style(normal)
		})
		if !d.Sure {
			iconButton(icons.Check, w.T.Net.Confirm+" "+d.Text, func() { set(d.Text) }).Disabled(w.locked)
		}
	})
	ui.Show(open, func() {
		v := ui.NewSignal(d.Text)
		ui.Row().Style(s.Wrap(true), s.Gap(6), s.Padding(2, 0, 8, 0)).Children(func() {
			ui.TextInput(v).OnSubmit(func() {
				if x := strings.TrimSpace(v.Peek()); x != "" {
					set(x)
				}
			}).Label(label).Style(s.Grow(1), s.MinWidth(160), s.Height(28), s.Radius(14), s.FontSize(12.5), s.Background(paper))
			option(w.T.Net.Clear, w.T.Net.Clear+" "+d.Text, false, func() { set("") })
		})
	})
}

// option is a round button with one value.
func option(text, label string, on bool, do func()) ui.Element {
	ink, edge := s.Color(s.Palette.Text), s.Color(s.Palette.BorderStrong)
	if on {
		ink, edge = accent, accent
	}
	b := ui.ButtonBase().Label(label).Style(s.Height(28), s.Padding(0, 12), s.Radius(14), s.BorderWidth(1), s.BorderColor(edge), s.Background(paper), s.Hover(s.Background(s.Palette.SurfaceHover)), s.MaxWidth(s.Fill))
	if do != nil {
		b.OnClick(do)
	}
	b.Children(func() { ui.Text(text).Style(s.FontSize(12.5), s.TextColor(ink), oneLine) })
	return b
}

func (w *webbing) choices(label, what, key string, circle desk.Circle, p desk.Part, set func(text, boss string)) {
	t, names := w.T.Net, w.names(what)
	ui.Row().Style(s.Wrap(true), s.Gap(6), s.Padding(2, 8, 10, 8)).Children(func() {
		switch {
		case what == "boss":
			w.bosses(label, key, p, set)
		case what == "call" || what == "mention":
			list := p.Also
			if p.Text != "" && p.Text != "-" {
				list = append([]string{p.Text}, list...)
			}
			for _, v := range list {
				option(v, label+" "+v, p.Text == v && p.Sure, func() { set(v, "") })
			}
			option(t.NoNick, label+" "+t.NoNick, p.Text == "-", func() { set("-", "") })
		case names != nil:
			for _, v := range ordered(what) {
				option(names[v], names[v], p.Text == v, func() { set(v, "") })
			}
		default:
			list := w.common(what, circle, key)
			if p.Text != "" && !slices.Contains(list, p.Text) {
				list = append([]string{p.Text}, list...)
			}
			for _, v := range list {
				option(v, label+" "+v, p.Text == v, func() { set(v, "") })
			}
		}
		if what != "boss" && what != "near" && what != "care" && what != "pron" {
			v := ui.NewSignal("")
			ui.TextInput(v).Placeholder(t.Other).OnSubmit(func() {
				if x := strings.TrimSpace(v.Peek()); x != "" {
					set(x, "")
				}
			}).Label(label).Style(s.Width(112), s.Height(28), s.Radius(14), s.FontSize(12.5), s.Background(paper))
		}
		if p.Text != "" {
			option(t.Clear, t.Clear+" "+label, false, func() { set("", "") })
		}
	})
}

// common are the values that others of the circle have, the most frequent
// first, and before them those of the same team.
func (w *webbing) common(what string, circle desk.Circle, key string) []string {
	count := map[string]int{}
	var list []string
	if what == "relation" && circle == desk.Life {
		list = slices.Clone(w.T.Net.Relations)
	}
	fixed := len(list)
	team := ""
	if circle == desk.Work && what != "team" {
		team = ui.Untrack(func() desk.Side { return w.account(key) }).Of("team").Text
	}
	for _, k := range ui.Untrack(w.web).People {
		for _, x := range k.Sides {
			if p := x.Of(what); x.Circle == circle && p.Text != "" && len([]rune(p.Text)) <= 12 {
				if x.Key == key {
					continue
				}
				if count[p.Text]++; team != "" && x.Of("team").Text == team {
					count[p.Text] += 1000
				}
				if !slices.Contains(list, p.Text) {
					list = append(list, p.Text)
				}
			}
		}
	}
	slices.SortStableFunc(list[fixed:], func(a, b string) int { return count[b] - count[a] })
	return list[:min(len(list), 5)]
}

// account is the side behind a key, the user's own among them.
func (w *webbing) account(key string) desk.Side {
	if key == "me" {
		return desk.Side{Key: "me", App: "lark", Circle: desk.Work, Parts: w.web().Me}
	}
	return w.owner(key).Side(key)
}

// bosses offers whom somebody may report to: the three likeliest with the
// reason, and the others behind a search.
func (w *webbing) bosses(label, key string, p desk.Part, set func(text, boss string)) {
	apps := []desk.App{desk.Lark}
	if onPhone { // the service lets a phone look for nobody
		apps = nil
	}
	w.offered(label, key, p.To, ui.Untrack(w.web).Org.Likely[key], set, apps...)
}

// offered are people to pick one of: the likely ones, and the others behind a
// search. It also asks the apps, for those who are not on the page yet.
func (w *webbing) offered(label, key, chosen string, likely []desk.Likely, set func(name, key string), apps ...desk.App) {
	t := w.T.Net
	row := func(to, name, why string) {
		ui.ButtonBase().Label(label+" "+name).OnClick(func() { set(name, to) }).Style(s.Width(s.Fill), s.Justify(s.Start), s.Align(s.Center), s.Gap(9), s.Padding(5, 10, 5, 6), s.Radius(10), s.BorderWidth(1), s.BorderColor(s.Palette.BorderStrong), s.Background(paper), s.Hover(s.Background(s.Palette.SurfaceHover))).Children(func() {
			w.portrait(to, name, false, 28)
			ui.Column().Style(s.Grow(1), s.MinWidth(0)).Children(func() {
				ui.Text(name).Style(s.FontSize(13), s.FontWeight(s.Semibold), s.LineHeight(1.35), oneLine)
				if why != "" {
					ui.Text(why).Style(s.FontSize(11.5), s.LineHeight(1.35), s.TextColor(s.Palette.TextMuted), oneLine)
				}
			})
			if chosen == to {
				ui.Icon(icons.Check).Style(s.Width(14), s.Height(14), s.TextColor(accent), s.NoShrink(true))
			}
		})
	}
	reason := func(l desk.Likely) string {
		x := ui.Untrack(func() desk.Side { return w.account(l.To) })
		if title := x.Of("title").Text; l.Why == "title" && title != "" {
			return title
		}
		if l.Why == "" {
			return dotted(x.Of("title").Text, x.Of("team").Text)
		}
		if why := t.Whys[l.Why]; why != nil {
			return why(l.N)
		}
		return ""
	}
	ui.Column().Style(s.Width(s.Fill), s.Gap(6)).Children(func() {
		for _, l := range likely {
			if name := ui.Untrack(func() string { return w.called(l.To) }); name != "" {
				row(l.To, name, reason(l))
			}
		}
		more, query := ui.NewSignal(len(likely) == 0), ui.NewSignal("")
		ui.Show(more.Get, func() {
			searchField(query).Placeholder(t.FindOne).Label(t.FindOne).Style(s.Height(30), s.Width(s.Fill))
			none := ui.NewSignal(false).OwnedWrite()
			now := w.lookFor(query.Get, func(string) bool { return false }, apps, func(desk.Found) {})
			ui.DynamicOn(query.Get, func(q string) {
				n := 0
				for _, x := range ui.Untrack(func() []desk.Side { return w.colleagues(key) }) {
					name := ui.Untrack(func() string { return w.called(x.Key) })
					if n == 6 || !matches(name, strings.TrimSpace(q)) || slices.ContainsFunc(likely, func(l desk.Likely) bool { return l.To == x.Key }) {
						continue
					}
					row(x.Key, name, dotted(x.Of("title").Text, x.Of("team").Text))
					n++
				}
				q = strings.TrimSpace(q)
				none.Set(n == 0 && q != "" && !slices.ContainsFunc(likely, func(l desk.Likely) bool {
					return matches(ui.Untrack(func() string { return w.called(l.To) }), q)
				}))
			})
			others := func() []desk.Found {
				out := slices.DeleteFunc(slices.Clone(now.Get().found), func(p desk.Found) bool { return p.Key == key || w.Model.owner(p.Key).ID != "" })
				return out[:min(len(out), 6)]
			}
			ui.For(others, func(p desk.Found) string { return p.Key }, func(p desk.Found) { row(p.Key, p.Name, p.Team) })
			// Nobody of that name, no permission and no answer are three things.
			ui.Text(func() string {
				x := now.Get()
				switch {
				case x.left > 0:
					return w.T.Seek.Looking
				case none.Get() && len(others()) == 0:
					return w.nowhere(sought{query: strings.TrimSpace(query.Get()), in: x.in}, apps)
				}
				return ""
			}).Style(small)
			ui.For(func() []string { return w.unsearched(now.Get(), apps) }, func(x string) string { return x }, func(x string) { ui.Text(x).Style(small, s.TextColor(amber)) })
		}, func() { option(t.Others+"…", label+" "+t.Others, false, func() { more.Set(true) }) })
	})
}

// colleagues are those somebody may report to: the same team first, then who
// talked last. Nobody is offered their own people.
func (w *webbing) colleagues(key string) (out []desk.Side) {
	all := []desk.Side{w.account("me")}
	up := map[string]string{"me": all[0].Of("boss").To}
	for _, k := range w.web().People {
		for _, x := range k.Sides {
			if x.App == "lark" && k.Left == "" {
				all, up[x.Key] = append(all, x), x.Of("boss").To
			}
		}
	}
	for _, x := range all {
		at, steps := x.Key, 0
		for ; at != "" && at != key && steps < len(all); steps++ {
			at = up[at]
		}
		if at != key {
			out = append(out, x)
		}
	}
	team := w.account(key).Of("team").Text
	other := func(x desk.Side) int {
		if team != "" && x.Of("team").Text == team {
			return 0
		}
		return 1
	}
	slices.SortStableFunc(out, func(a, b desk.Side) int { return other(a) - other(b) })
	return out
}
