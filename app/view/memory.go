package view

import (
	"cmp"
	"context"
	"fmt"
	"reflect"
	"slices"
	"strings"
	"time"

	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/icons"
)

// Capture the desktop text scale before ForPhone switches the app defaults.
// The same rows and answer cards should fit the same number of lines.
var memoryStrong, memorySmall = strong, small

// memoed is what the page of it shows: everything, what was found, or one matter.
type memoed struct {
	Who, Name string // those of one person
	Open      string // the ID of the matter that is open
	List      desk.Things
	History   *desk.MemoryHistory
	One       desk.Thing
	Hits      []desk.Hit
	Said      desk.Said
	// Read: the list is there. Found is the question that Hits answer, and
	// Answered the one of Said.
	Read            bool
	Found, Answered string
	Answering       bool
	// Map is what the map shows, Way how one got to its middle, and Turn
	// counts the maps. Landed is the question whose best answer went to the
	// middle, and Hurry the one that will, once it is found.
	Map           desk.Around
	Way           []stop
	Turn          int
	Landed, Hurry string
	// Base is how many steps of Way were there when a jump led to the map.
	Base int
	// Returned: it shows again after something else did (way.go), and what is open
	// may be gone by now.
	Returned bool
}

func trimmed(x *ui.Signal[string]) string { return strings.TrimSpace(x.Peek()) }

// mapped takes in the map at the end of a way; the same one again changes nothing.
func (x *memoed) mapped(way []stop, a desk.Around) {
	if n := len(way); n > 0 && a.Centre != nil { // a word may have another name by now
		way = append(slices.Clone(way[:n-1]), stop{a.Centre.Kind, a.Centre.Ref, a.Centre.Name})
	}
	x.Way, x.Base = way, min(x.Base, len(way))
	if !reflect.DeepEqual(x.Map, a) {
		x.Map = a
		x.Turn++
	}
}

func (m *Model) rememberer() desk.Rememberer {
	r, _ := m.svc.(desk.Rememberer)
	return r
}

func (m *Model) remembers() bool {
	return !m.narrow() && m.snap.Get().Memory != nil && m.rememberer() != nil
}

// recalled changes what shows, on the main thread.
func (m *Model) recalled(fn func(x *memoed)) {
	x := m.memo.Peek()
	fn(&x)
	m.memo.Set(x)
}

// recall asks the service off the main thread; only the last question counts.
func (m *Model) recall(ask func(ctx context.Context, r desk.Rememberer) (func(x *memoed), error)) {
	r := m.rememberer()
	if r == nil {
		return
	}
	if m.memoLook != nil {
		m.memoLook()
	}
	ctx, cancel := context.WithCancel(context.Background())
	m.memoLook = cancel
	go func() {
		fn, err := ask(ctx, r)
		m.post(func() {
			switch {
			case ctx.Err() != nil:
			case err != nil && m.memo.Peek().Returned && m.memo.Peek().Open != "":
				m.recalled(func(x *memoed) { x.Returned, x.Open = false, "" })
				m.readMemory()
			case err != nil:
				m.recalled(func(x *memoed) { x.Answering, x.Read, x.Open = false, true, "" })
				m.fail(err)
			default:
				m.recalled(fn)
			}
		})
	}()
}

// readMemory gets what the page shows now.
func (m *Model) readMemory() {
	now := m.memo.Peek()
	m.recall(func(ctx context.Context, r desk.Rememberer) (func(x *memoed), error) {
		if now.Open != "" {
			got, err := r.Thing(ctx, now.Open)
			return func(x *memoed) { x.One = got }, err
		}
		got, err := historyPage(ctx, r, now.Who, now.span())
		if err != nil || now.Who != "" {
			return func(x *memoed) { x.setHistory(got) }, err
		}
		way := now.Way
		around, err := middle(ctx, r, way)
		if err != nil && len(way) > 0 && ctx.Err() == nil { // it is gone: forgotten, or a word that is not wanted
			way = way[:len(way)-1]
			if around, err = middle(ctx, r, way); err != nil {
				way = nil
				around, err = middle(ctx, r, nil)
			}
		}
		return func(x *memoed) { x.setHistory(got); x.mapped(way, around) }, err
	})
}

func middle(ctx context.Context, r desk.Rememberer, way []stop) (desk.Around, error) {
	if len(way) == 0 {
		return r.Around(ctx, "", "")
	}
	return r.Around(ctx, way[len(way)-1].Kind, way[len(way)-1].Ref)
}

// along shows the end of a way. What shows stays until that is there.
func (m *Model) along(way []stop) {
	m.only.Set(0)
	m.recall(func(ctx context.Context, r desk.Rememberer) (func(x *memoed), error) {
		got, err := middle(ctx, r, way)
		return func(x *memoed) { x.mapped(way, got) }, err
	})
}

// With shows what there is with somebody, or everything.
func (m *Model) With(who, name string) {
	m.toMemory(func() {
		m.memoAsk.Set("")
		m.memo.Set(memoed{Who: who, Name: name})
	})
}

// mapOf shows the map with somebody in the middle, or the list with them for
// those who like that better.
func (m *Model) mapOf(who, name string) {
	if m.root().MemoryList.Peek() == 1 {
		m.With(who, name)
		return
	}
	m.toMemory(func() {
		m.memoAsk.Set("")
		m.only.Set(0)
		m.memo.Set(memoed{Base: 1, Way: []stop{{"person", who, name}}})
	})
}

// toMemory leads to something in the memory, from there or from another page,
// which reads it as it opens.
func (m *Model) toMemory(set func()) {
	there := m.page.Peek() == pageMemory
	m.jump(func() {
		set()
		if !there {
			m.leadTo(pageMemory)
		}
	})
	if there {
		m.readMemory()
	}
}

// openThing shows one matter, wherever the user is.
func (m *Model) openThing(id string) {
	m.toMemory(func() {
		m.recalled(func(x *memoed) { x.Open, x.One, x.Returned = id, desk.Thing{}, false })
	})
}

func (m *Model) remembered() {
	m.readMemory()
	ui.DynamicOn(func() string { return m.memo.Get().Open }, func(id string) {
		if id != "" {
			m.thing(id)
			return
		}
		m.things()
	})
}

func (m *Model) things() {
	look := func(query string) {
		m.recall(func(ctx context.Context, r desk.Rememberer) (func(x *memoed), error) {
			select {
			case <-ctx.Done():
				return nil, ctx.Err()
			case <-time.After(250 * time.Millisecond):
			}
			got, err := r.Look(ctx, query)
			return func(x *memoed) { x.Hits, x.Found = got.Hits, query }, err
		})
	}
	ask := func() {
		q := strings.TrimSpace(m.memoAsk.Peek())
		if q == "" || m.memo.Peek().Answering {
			return
		}
		m.recalled(func(x *memoed) { x.Answering = true })
		m.recall(func(ctx context.Context, r desk.Rememberer) (func(x *memoed), error) {
			hits, err := r.Look(ctx, q)
			if err != nil {
				return nil, err
			}
			got, err := r.Answer(ctx, q)
			return func(x *memoed) { x.Hits, x.Found, x.Said, x.Answered, x.Answering = hits.Hits, q, got, q, false }, err
		})
	}
	ui.Watch(m.memoAsk.Get, func(q, _ string) {
		m.recalled(func(x *memoed) { x.Answering, x.Answered, x.Said = false, "", desk.Said{} })
		if q = strings.TrimSpace(q); q != "" {
			look(q)
		} else {
			m.recalled(func(x *memoed) { x.Found, x.Hits = "", nil })
			m.readMemory()
		}
	})
	m.lookAtNotes()
	ui.DynamicOn(m.asList, func(list bool) {
		if list {
			m.thingList(ask)
			return
		}
		m.mindMap(ask)
	})
}

func (m *Model) thingList(ask func()) {
	t := m.T.Memory
	m.column(t.Title, m.mapOrList)
	// A new page starts at the top, even when requested from the footer.
	ui.DynamicOn(func() desk.MemoryRange { return m.memo.Get().span() }, func(_ desk.MemoryRange) {
		m.sheet(func() {
			m.noReport()
			ui.Column().Style(s.Gap(8), s.NoShrink(true)).Children(func() {
				searchField(m.memoAsk).Placeholder(t.Ask).OnSubmit(ask).Label(t.Title).Style(s.Height(34))
				ui.Show(func() bool { return m.memo.Get().Found == "" }, func() {
					ui.Box().Style(s.Padding(0, 4)).Children(func() { ui.Text(t.Where).Style(small) })
				})
			})
			ui.DynamicOn(func() bool { return strings.TrimSpace(m.memoAsk.Get()) != "" }, func(asking bool) {
				if asking {
					m.lookedUp(ask, false)
					return
				}
				m.allThings()
			})
		})
	})
}

// noReport says why nothing new comes in here, and has the way to change it.
func (m *Model) noReport() {
	t := m.T.Memory
	ui.DynamicOn(func() string {
		x := m.snap.Get()
		_, lacks := x.AI.Lacking()
		switch {
		case x.Paused:
			return "paused"
		case x.AI != nil && (x.AI.On == "" || lacks):
			return "ai"
		}
		return ""
	}, func(why string) {
		switch why {
		case "paused":
			notice(t.OffPaused, func() { button(m.T.ResumeAll, nil, plain, m.Toggle).Disabled(m.locked) })
		case "ai":
			notice(t.OffAI, func() { button(t.ChooseAI, nil, plain, func() { m.toSetting("which ai") }) })
		}
	})
}

func (m *Model) allThings() {
	t := m.T.Memory
	ui.Show(func() bool { return m.memo.Get().Who == "" && m.fits(partNotes) }, m.notes)
	// A locally imported summary can be opened without a notes repository.
	ui.DynamicOnFunc(func() *desk.Recordings {
		n := m.snap.Get().Notes
		if n == nil || m.memo.Get().Who != "" || n.State == "local" || n.State == "synced" || n.Recordings == nil || !n.Recordings.Shown {
			return nil
		}
		if len(n.Recordings.List) == 0 || !strings.HasPrefix(n.Recordings.List[0].ID, "minutes:") {
			return nil
		}
		return n.Recordings
	}, func(r *desk.Recordings) {
		if r == nil {
			return
		}
		section(m.T.Rec.Title[""], func() {
			m.recordingRow(r.List[0], m.locked.Get)
			button(m.T.Rec.Close, nil, bare, m.recording(desk.RecShut, "")).Disabled(m.locked)
		})
	}, func(a, b *desk.Recordings) bool { return reflect.DeepEqual(a, b) })
	ui.Show(func() bool { return m.memo.Get().Who != "" }, func() {
		ui.Row().Style(s.Gap(8), s.Align(s.Center), s.NoShrink(true)).Children(func() {
			ui.Text(func() string { return t.With(m.memo.Get().Name) }).Style(heading, s.Grow(1), s.MinWidth(0), oneLine)
			button(t.All, nil, bare, func() { m.With("", "") })
		})
	})
	ui.DynamicOn(func() string {
		if x := m.memo.Get(); x.Who == "" && x.List.Pair != nil {
			return x.List.Pair.ID
		}
		return ""
	}, func(id string) {
		if id != "" {
			m.alike(*ui.Untrack(m.memo.Get).List.Pair)
		}
	})
	m.historyControls(false)
	const open, settled, asleep = 0, 1, 2
	at := func(x desk.Thing) int {
		switch {
		case x.State == "done":
			return settled
		case x.Quiet:
			return asleep
		}
		return open
	}
	of := func(part int) func() []desk.Thing {
		return func() (out []desk.Thing) {
			for _, x := range m.memo.Get().List.Matters {
				if at(x) == part {
					out = append(out, x)
				}
			}
			return out
		}
	}
	for _, part := range []struct {
		title string
		list  func() []desk.Thing
	}{{t.Open, of(open)}, {t.Settled, of(settled)}, {t.Quiet, of(asleep)}} { // what is quiet is not over, so it has a place of its own
		ui.Show(func() bool { return len(part.list()) > 0 }, func() {
			section(part.title, func() {
				ui.For(part.list, func(x desk.Thing) string {
					return fmt.Sprint(x.ID, x.Title, x.Outcome, x.State, x.Quiet, x.Waits, x.To.Unix(), originKey(x.Origins))
				}, func(x desk.Thing) {
					between(func() bool { l := part.list(); return len(l) == 0 || l[0].ID == x.ID })
					m.thingRow(x)
				})
			})
		})
	}
	m.historyControls(true)
	m.nameless(t.Dropped, t.PutBack, func() []desk.Term {
		if x := m.memo.Get(); x.Who == "" {
			return x.Map.Dropped
		}
		return nil
	})
	ui.Show(func() bool { x := m.memo.Get(); return x.Read && len(x.List.Matters) == 0 }, func() {
		if m.memo.Peek().span().Start != "" {
			nothing(icons.Brain, t.NoDates, "", nil)
			return
		}
		ui.DynamicOn(func() bool { return m.memo.Get().Who != "" }, func(one bool) {
			if one {
				nothing(icons.Brain, t.NoneWith, "", nil)
				return
			}
			nothing(icons.Brain, t.None, t.NoneSub, nil)
		})
	})
}

// alike asks whether two matters are one. It waits for nothing: left alone, it goes away by itself.
func (m *Model) alike(p desk.Pair) {
	m.pairSection(p, m.openThing, func(do desk.Verb) { m.Do(desk.Action{Do: do, ID: p.ID}) })
}

func (m *Model) pairSection(p desk.Pair, open func(string), answer func(desk.Verb)) {
	t := m.T.Memory
	section(t.Same, func() {
		for i, x := range []struct {
			id, title, outcome string
			to                 time.Time
		}{{p.A.ID, p.A.Title, p.A.Outcome, p.A.To}, {p.B.ID, p.B.Title, p.B.Outcome, p.B.To}} {
			if i > 0 {
				line()
			}
			pressable(x.title, func() { open(x.id) }, func() {
				ui.Column().Style(s.Grow(1), s.MinWidth(0), s.Gap(1)).Children(func() {
					ui.Text(x.title).Style(memoryStrong, oneLine)
					ui.Text(x.outcome).Style(memorySmall, oneLine)
				})
				ui.Text(m.ago(x.to)).Style(memorySmall, s.NoWrap(true), s.NoShrink(true))
			})
		}
		line()
		ui.Row().Style(row, s.Gap(8), s.Justify(s.End)).Children(func() {
			button(t.SameNo, nil, plain, func() { answer(desk.OtherThing) }).Disabled(m.locked)
			button(t.SameYes, nil, plain, func() { answer(desk.SameThing) }).Disabled(m.locked)
		})
	})
}

// waitsFor says whose turn it is; the service calls the user "me".
func (m *Model) waitsFor(who string) string {
	if who == "me" {
		return m.T.Daily.WaitsYou
	}
	return m.T.Memory.Waits(who)
}

func (m *Model) thingRow(x desk.Thing) {
	m.thingRowTo(x, m.openThing)
}

func (m *Model) thingRowTo(x desk.Thing, open func(string)) {
	pressable(x.Title, func() { open(x.ID) }, func() {
		ui.Column().Style(s.Grow(1), s.MinWidth(0), s.Gap(1)).Children(func() {
			ui.Row().Style(s.Gap(8), s.Align(s.Center)).Children(func() {
				ui.Text(x.Title).Style(memoryStrong, oneLine, s.MinWidth(0))
				if x.Waits != "" && x.State != "done" {
					pill(m.waitsFor(x.Waits), toneWait)
				}
			})
			ui.Text(x.Outcome).Style(memorySmall, oneLine)
			m.originLine(x.Origins)
		})
		for _, p := range x.People {
			if onPhone {
				m.contactPortrait(p.ID, p.Name, 22)
			} else {
				face(p.Name, false, 22)
			}
		}
		ui.Text(m.ago(x.To)).Style(memorySmall, s.NoWrap(true), s.NoShrink(true))
	})
}

// pressable is a row that opens something.
func pressable(label string, do func(), fn func()) {
	ui.ButtonBase().Label(label).OnClick(do).Style(row, s.Width(s.Fill), s.Hover(s.Background(quiet))).Children(fn)
}

// lookedUp is what was found. Beside the map it is narrow, and what is chosen
// goes to the middle.
func (m *Model) lookedUp(ask func(), beside bool) {
	m.searchResults(ask, beside, func() memoed { return m.memo.Get() }, func(h desk.Hit) { m.goTo(h, beside) })
}

func (m *Model) searchResults(ask func(), beside bool, now func() memoed, follow func(desk.Hit)) {
	t := m.T.Memory
	sure := func() bool { x := now(); return len(x.Hits) > 0 && !x.Hits[0].Weak }
	// An answer takes an AI, so it comes only when it is asked for.
	ui.Show(func() bool { return sure() && now().Answered == "" }, func() {
		ui.Row().Style(s.Gap(10), s.Align(s.Center), s.NoShrink(true)).Children(func() {
			button(func() string {
				if now().Answering {
					return t.Answering
				}
				return t.Answer
			}, icons.Sparkles, plain, ask).Disabled(func() bool { return now().Answering })
		})
	})
	ui.Show(func() bool { return now().Answered != "" && sure() }, func() {
		ui.Column().Style(card, s.Padding(14, 16), s.Gap(6)).Children(func() {
			ui.Text(func() string { return cmp.Or(now().Said.Text, t.NoAnswer) }).Style(memoryStrong, s.FontSize(14)).Selectable()
			ui.Row().Style(s.Gap(6), s.Wrap(true), s.Align(s.Center)).Children(func() {
				ui.Show(func() bool { return len(now().Said.From) > 0 }, func() { ui.Text(t.From).Style(memorySmall) })
				ui.For(func() []desk.Hit { return now().Said.From }, func(h desk.Hit) string { return h.Kind + h.Ref }, func(h desk.Hit) {
					if onPhone {
						ui.ButtonBase().Label(h.Title).OnClick(func() { follow(h) }).Style(ghost, s.Height(30), s.Padding(0, 12), s.MaxWidth(s.Fill), s.Align(s.Center)).Children(func() {
							ui.Text(h.Title).Style(memoryStrong, s.TextColor(s.Palette.TextMuted), oneLine, s.MinWidth(0))
						})
					} else {
						button(h.Title, nil, bare, func() { follow(h) })
					}
				})
			})
			ui.For(func() []desk.Hit { return now().Said.From }, func(h desk.Hit) string { return h.Kind + h.Ref }, func(h desk.Hit) { m.originLine(h.Origins) })
		})
	})
	ui.Show(func() bool { return len(now().Hits) > 0 }, func() {
		section(func() string {
			if sure() {
				return t.Found
			}
			return t.Weak
		}, func() {
			ui.For(func() []desk.Hit { return now().Hits }, func(h desk.Hit) string { return fmt.Sprint(h) }, func(h desk.Hit) {
				between(func() bool { l := now().Hits; return len(l) == 0 || l[0].Kind+l[0].Ref == h.Kind+h.Ref })
				m.hitRowTo(h, beside, follow)
			})
		})
	})
	ui.Show(func() bool { x := now(); return x.Found != "" && len(x.Hits) == 0 }, func() {
		nothing(icons.Search, t.NotFound, t.NoSecrets, nil)
	})
}

func (m *Model) hitRow(h desk.Hit, beside bool) {
	m.hitRowTo(h, beside, func(h desk.Hit) { m.goTo(h, beside) })
}

func (m *Model) hitRowTo(h desk.Hit, beside bool, follow func(desk.Hit)) {
	t := m.T.Memory
	pressable(t.Kind[h.Kind]+" "+h.Title, func() { follow(h) }, func() {
		ui.Column().Style(s.Grow(1), s.MinWidth(0), s.Gap(1)).Children(func() {
			ui.Text(h.Title).Style(memoryStrong, oneLine)
			if h.Line != "" {
				ui.Text(h.Line).Style(memorySmall, oneLine)
			}
			m.originLine(h.Origins)
		})
		pill(t.Kind[h.Kind], toneQuiet)
		if !beside {
			ui.Text(m.ago(h.At.Time)).Style(memorySmall, s.NoWrap(true), s.NoShrink(true))
		}
	})
}

// goTo goes to what was found: on the map to the middle, else to where it is.
func (m *Model) goTo(h desk.Hit, onMap bool) {
	if !onMap {
		m.openHit(h)
		return
	}
	m.recalled(func(x *memoed) { x.Landed = x.Found })
	m.stepTo(stop{h.Kind, h.Ref, h.Title})
}

func (m *Model) openHit(h desk.Hit) {
	switch h.Kind {
	case "word", "project":
		if x := m.memo.Peek(); m.page.Peek() == pageMemory && x.Open == "" && !ui.Untrack(m.asList) {
			m.stepTo(stop{h.Kind, h.Ref, h.Title})
			return
		}
		m.toMemory(func() {
			m.memoAsk.Set("")
			m.only.Set(0)
			m.root().MemoryList.Set(0)
			m.memo.Set(memoed{Base: 1, Way: []stop{{h.Kind, h.Ref, h.Title}}})
		})
	case "matter":
		m.openThing(h.Ref)
	case "person":
		m.showPerson(h.Ref)
	case "session":
		m.Do(desk.Action{Do: desk.Open, ID: h.Ref, Name: h.Title})
	case "note":
		m.copy(h.Ref)
	case "recording":
		m.toMemory(func() {
			m.root().MemoryList.Set(1)
			m.recalled(func(x *memoed) { x.Open = "" })
		})
		m.Do(desk.Action{Do: desk.RecShow, Text: h.Ref})
	case "date":
		m.Go(pageDates)
	}
}

// showPerson opens the card of somebody, by the key of any of their accounts.
func (m *Model) showPerson(key string) {
	m.jump(func() {
		if net := m.snap.Peek().Net; net != nil {
			m.openCard = find(net.People, func(k desk.Known) bool { return k.ID == key || k.Side(key).Key != "" }).ID
		}
		m.leadTo(pagePeople)
	})
}

// thing is one matter: what came of it, how it went, and what belongs to it.
func (m *Model) thing(id string) {
	t := m.T.Memory
	now := func() desk.Thing { return m.memo.Get().One }
	naming, name := ui.NewSignal(false), ui.NewSignal("")
	save := func() {
		naming.Set(false)
		m.Do(desk.Action{Do: desk.NameThing, ID: id, Text: strings.TrimSpace(name.Peek()), Name: name.Peek()})
	}
	m.below(t.Title, func() {
		m.recalled(func(x *memoed) { x.Open = "" })
		m.readMemory()
	}, func() {
		button(t.Rename, icons.PencilLine, plain, func() { name.Set(ui.Untrack(now).Title); naming.Set(true) }).Disabled(m.locked)
		button(t.Forget, icons.Trash2, danger, func() { m.Do(desk.Action{Do: desk.ForgetThing, ID: id, Name: ui.Untrack(now).Title}) }).Disabled(m.locked)
	})
	m.sheet(func() {
		ui.Row().Style(s.Gap(6), s.Align(s.Center), s.NoShrink(true)).Children(func() {
			ui.DynamicOn(naming.Get, func(on bool) {
				if !on {
					ui.Text(func() string { return now().Title }).Style(heading, s.FontSize(17), s.Grow(1), s.MinWidth(0)).Selectable()
					return
				}
				ui.TextInput(name).Placeholder(t.NewName).OnSubmit(save).Label(t.NewName).Style(s.Grow(1), s.MinWidth(0), s.Height(32), s.FontSize(14))
				button(t.Save, nil, primary, save)
			})
		})
		ui.Show(func() bool { return now().ID != "" }, func() {
			ui.Show(func() bool { return now().Newer != "" }, func() {
				ui.Text(func() string {
					if now().MeetingChanged {
						if now().Newer == "chat" {
							return t.ChatChanged
						}
						return t.MeetingChanged
					}
					if now().Newer == "chat" {
						return t.ChatNewer
					}
					return t.MeetingNewer
				}).Style(strong).Selectable()
			})
			m.sourceSection(t.Related, func() []desk.Whence { return now().FollowUp })
			m.outcomeSection(now)
			ui.Show(func() bool { return len(now().Steps) > 1 }, func() {
				section(t.Steps, func() {
					ui.For(func() []desk.Turn { return now().Steps }, func(x desk.Turn) string { return fmt.Sprint(x) }, func(x desk.Turn) {
						between(func() bool { l := now().Steps; return len(l) == 0 || l[0].At.Equal(x.At) })
						ui.Row().Style(row).Children(func() {
							ui.Text(m.ago(x.At)).Style(small, s.Width(84), s.NoShrink(true), s.NoWrap(true))
							ui.Column().Style(s.Grow(1), s.MinWidth(0), s.Gap(1)).Children(func() {
								ui.Text(x.Text).Style(strong)
								if x.Where != "" {
									ui.Text(x.Where).Style(small, oneLine)
								}
							})
							if x.Apart {
								button(t.Split, nil, bare, func() { m.Do(desk.Action{Do: desk.SplitThing, ID: id, Text: x.ID, Name: x.Text}) }).Label(t.Split + " " + x.Text).Disabled(m.locked)
							}
						})
					})
				})
			})
			m.cameFrom(func() []desk.Whence { return now().Origins })
			for _, part := range []struct{ kind, title string }{{"person", t.People}, {"chat", t.Places}, {"date", t.Dates}, {"session", t.Sessions}, {"note", t.Notes}, {"word", t.Words}} {
				list := func() (out []desk.Tie) {
					x := now()
					for _, l := range slices.Concat(x.Links, x.Words) {
						if l.Kind == part.kind || part.kind == "word" && l.Kind == "project" {
							out = append(out, l)
						}
					}
					return out
				}
				ui.Show(func() bool { return len(list()) > 0 }, func() {
					section(part.title, func() {
						ui.For(list, func(l desk.Tie) string { return fmt.Sprint(l.Ref, l.Name, l.ID) }, func(l desk.Tie) {
							between(func() bool { x := list(); return len(x) == 0 || x[0].Ref == l.Ref })
							m.tie(id, l)
						})
					})
				})
			}
		})
	})
}

func (m *Model) tie(matter string, l desk.Tie) {
	t := m.T.Memory
	name := cmp.Or(l.Name, l.Ref)
	ui.Row().Style(row).Children(func() {
		switch l.Kind {
		case "person":
			face(name, false, 30)
		case "session":
			glyph(icons.SquareTerminal, toneQuiet, 30)
		case "note":
			glyph(icons.BookOpen, toneQuiet, 30)
		case "date":
			glyph(icons.CalendarDays, toneQuiet, 30)
		case "word", "project":
			glyph(spotIcons[l.Kind], toneQuiet, 30)
		default:
			glyph(icons.MessagesSquare, toneQuiet, 30)
		}
		ui.Column().Style(s.Grow(1), s.MinWidth(0), s.Gap(1)).Children(func() {
			ui.Text(name).Style(strong, oneLine)
			about := t.Why[l.Why]
			if l.Kind == "note" {
				about = dotted(l.Ref, about)
			}
			ui.Text(about).Style(small, oneLine)
		})
		if l.ID != "" && (l.Kind == "person" || l.Kind == "session" || l.Kind == "date") {
			label := m.T.Open
			button(label, nil, plain, func() { m.openHit(desk.Hit{Kind: l.Kind, Ref: l.ID, Title: name}) }).Label(label + " " + name)
		}
		iconButton(icons.X, t.Cut+" "+name, func() {
			m.Do(desk.Action{Do: desk.Untie, ID: matter, Tag: l.Kind, Text: l.Ref, Name: name})
		}).Tooltip(t.Cut).Disabled(m.locked)
	})
}

// shared is on somebody's card: the last matters with them that the small map
// does not have, and the way to all.
func (w *webbing) shared(got *ui.Signal[dealings], id string, name func() string) {
	first := func() []desk.Thing {
		x := got.Get()
		l := x.undrawn()
		return l[:min(3, len(l))]
	}
	ui.Show(func() bool { return len(first()) > 0 }, func() {
		t := w.T.Memory
		ui.Row().Style(s.Align(s.Center), s.Margin(18, 0, 4, 0)).Children(func() {
			ui.Text(func() string { return t.With(name()) }).Style(s.FontSize(14), s.FontWeight(s.Semibold), s.Grow(1), s.MinWidth(0), oneLine)
			button(t.All, nil, bare, func() {
				if n := ui.Untrack(name); ui.Untrack(got.Get).Map.Centre != nil {
					w.mapOf(id, n)
				} else {
					w.With(id, n)
				}
			})
		})
		ui.Column().Style(card).Children(func() {
			ui.For(first, func(x desk.Thing) string { return x.ID }, func(x desk.Thing) {
				between(func() bool { l := first(); return len(l) == 0 || l[0].ID == x.ID })
				pressable(x.Title, func() { w.openThing(x.ID) }, func() {
					ui.Column().Style(s.Grow(1), s.MinWidth(0), s.Gap(1)).Children(func() {
						ui.Text(x.Title).Style(strong, oneLine)
						ui.Text(x.Outcome).Style(small, oneLine)
					})
				})
			})
		})
	})
}

func (m *Model) outcomeSection(now func() desk.Thing) {
	t := m.T.Memory
	section(t.Came, func() {
		ui.Column().Style(s.Padding(14, 16), s.Gap(4)).Children(func() {
			ui.Text(func() string { return now().Outcome }).Style(memoryStrong, s.FontSize(14)).Selectable()
			ui.Text(func() string {
				x, note := now(), t.Going
				switch {
				case x.State == "done":
					return t.Done
				case x.Waits != "":
					note = m.waitsFor(x.Waits)
				case x.State == "waits":
					note = t.PhoneWaiting
				}
				if x.Quiet {
					return dotted(note, t.Quiet)
				}
				return note
			}).Style(memorySmall)
		})
	})
}
