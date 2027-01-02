package view

import (
	"cmp"
	"context"
	"slices"
	"strings"

	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"
	"github.com/egoist/mygo/ui/mobile"
	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/icons"
)

type phoneShelf struct {
	*Model
	service desk.PhoneLibrary
	push    func(*memoryVisit)
}

// Retain each loaded page while following links within the detail sheet.
type memoryVisit struct {
	by, key, kind string
	prev          *memoryVisit
	page          *desk.LibraryPage
}

func (p *phoneShelf) browse(who string) {
	t := p.T.Memory
	open, current := ui.NewSignal(false), ui.NewSignal((*memoryVisit)(nil))
	p.push = func(v *memoryVisit) {
		if open.Peek() {
			v.prev = current.Peek()
		}
		current.Set(v)
		open.Set(true)
	}
	tab := p.root().MemoryList
	query := ui.NewSignal("")
	submit := func() {}
	if who != "" {
		tab = ui.NewSignal(0)
		ui.Row().Style(s.Justify(s.End)).Children(func() {
			ui.Segmented(tab, p.T.Net.AsMap, p.T.Net.AsList).Label(t.Title)
		})
	} else {
		searchField(query).Placeholder(t.PhoneAsk).OnSubmit(func() { submit() }).Label(t.PhoneAsk).Style(s.Height(34), s.NoShrink(true))
	}
	ui.DynamicOn(func() string { return strings.TrimSpace(query.Get()) }, func(term string) {
		if term != "" {
			submit = p.search(term)
			return
		}
		submit = func() {}
		ui.DynamicOn(tab.Get, func(i int) {
			if i == 1 {
				p.phoneList(who, func(ctx context.Context, key, month, q string, from int) (desk.Things, error) {
					x, err := p.service.Library(ctx, "list", key, month, q, from)
					return x.Things, err
				}, p.detail)
				return
			}
			v := &memoryVisit{by: "map", key: who}
			if who != "" {
				v.kind = "person"
			}
			p.read(v)
		})
	})
	ui.Watch(open.Get, func(on, _ bool) {
		if !on {
			current.Set(nil)
		}
	})
	mobile.Sheet(open, mobile.SheetOptions{Detents: []float32{1}}, func() {
		button(t.Back, icons.ChevronLeft, bare, func() {
			if v := current.Peek(); v != nil && v.prev != nil {
				current.Set(v.prev)
			} else {
				open.Set(false)
			}
		}).Style(s.Height(42), s.AlignSelf(s.Start), s.NoShrink(true))
		ui.DynamicOn(current.Get, func(v *memoryVisit) {
			if v == nil {
				return
			}
			// The card owns a scroll view and needs the remaining height of the sheet.
			if v.by == "person" {
				p.folkSheet(v.key)
				return
			}
			ui.ScrollView().Style(s.Grow(1), s.MinHeight(0)).Children(func() {
				ui.Column().Style(s.Padding(4, 16, 36, 16), s.Gap(28)).Children(func() { p.read(v) })
			})
		})
	})
}

func (p *phoneShelf) detail(id string) { p.push(&memoryVisit{by: "detail", key: id}) }
func (p *phoneShelf) focus(kind, key string) {
	if key != "" && p.allowedNode(kind) {
		p.push(&memoryVisit{by: "map", kind: kind, key: key})
	}
}

func (p *phoneShelf) allowedNode(kind string) bool {
	return kind == "matter" || kind == "word" || kind == "project" || kind == "person"
}

func (p *phoneShelf) follow(kind, key string) {
	if key == "" || !p.allowedNode(kind) {
		return
	}
	switch {
	case kind == "matter":
		p.detail(key)
	case kind == "person" && p.snap.Peek().Folks:
		p.push(&memoryVisit{by: "person", key: key})
	default:
		p.focus(kind, key)
	}
}

func (p *phoneShelf) read(v *memoryVisit) {
	if v.page != nil {
		p.showVisit(v)
		return
	}
	ctx, cancel := context.WithCancel(context.Background())
	ui.OnCleanup(cancel)
	failed := ui.NewSignal("")
	ready := ui.NewSignal(false)
	load := func() {
		failed.Set("")
		go func() {
			x, err := p.service.Library(ctx, v.by, v.key, v.kind, "", 0)
			p.post(func() {
				if ctx.Err() != nil {
					return
				}
				if err != nil {
					failed.Set(p.words(err))
					return
				}
				v.page = &x
				ready.Set(true)
			})
		}()
	}
	load()
	ui.Show(func() bool { return !ready.Get() && failed.Get() == "" }, func() {
		ui.Spinner().Style(s.Width(18), s.Height(18))
	})
	ui.Show(func() bool { return failed.Get() != "" }, func() {
		ui.Text(failed.Get).Style(memorySmall)
		button(p.T.Net.TryAgain, icons.RefreshCw, plain, load)
	})
	ui.Show(ready.Get, func() { p.showVisit(v) })
}

func (p *phoneShelf) showVisit(v *memoryVisit) {
	switch v.by {
	case "detail":
		p.story(v.page.Thing)
	case "map":
		p.memoryMap(v.page.Around)
	}
}

// Search and its answer live under the field while a source is open.
// Only a button press or Return can start an answer.
func (p *phoneShelf) search(term string) func() {
	ctx, cancel := context.WithCancel(context.Background())
	ui.OnCleanup(cancel)
	state := ui.NewSignalFunc(memoed{}, nil)
	failed := ui.NewSignal("")
	pending := false
	clean := func(list []desk.Hit) (out []desk.Hit) {
		for _, h := range list {
			if p.allowedNode(h.Kind) {
				h.Origins = phoneOrigins(h.Origins)
				out = append(out, h)
			}
		}
		return
	}
	var ask func()
	load := func(by string) {
		failed.Set("")
		go func() {
			if by == "look" && !typed(ctx, term) {
				return
			}
			page, err := p.service.Library(ctx, by, "", "", term, 0)
			p.post(func() {
				if ctx.Err() != nil {
					return
				}
				x := state.Peek()
				x.Answering = false
				if err != nil {
					failed.Set(p.words(err))
					state.Set(x)
					return
				}
				if by == "look" {
					x.Found, x.Hits = term, clean(page.Hits.Hits)
				} else {
					x.Answered, x.Said = term, page.Said
					x.Said.From = clean(x.Said.From)
				}
				state.Set(x)
				if by == "look" && pending {
					ask()
				}
			})
		}()
	}
	ask = func() {
		x := state.Peek()
		if x.Found == "" {
			pending = true
			return
		}
		if x.Answering || x.Answered != "" || len(x.Hits) == 0 || x.Hits[0].Weak {
			return
		}
		x.Answering = true
		state.Set(x)
		load("answer")
	}
	load("look")
	ui.Show(func() bool { return state.Get().Found == "" && failed.Get() == "" }, func() { ui.Spinner().Style(s.Width(18), s.Height(18)) })
	ui.Show(func() bool { return failed.Get() != "" }, func() {
		ui.Text(failed.Get).Style(memorySmall)
		ui.Show(func() bool { return state.Get().Found == "" }, func() { button(p.T.Net.TryAgain, icons.RefreshCw, plain, func() { load("look") }) })
	})
	p.searchResults(ask, false, state.Get, func(h desk.Hit) { p.follow(h.Kind, h.Ref) })
	return ask
}

func phoneOrigins(list []desk.Whence) []desk.Whence {
	return slices.DeleteFunc(slices.Clone(list), func(o desk.Whence) bool { return o.Kind != "report" || o.Made == "said" })
}

func (p *phoneShelf) story(x desk.Thing) {
	t := p.T.Memory
	if x.ID == "" {
		ui.Text(t.NotFound).Style(memorySmall)
		return
	}
	edit := p.snap.Peek().PhoneEdit
	ui.Column().Style(s.Gap(8)).Children(func() {
		ui.Text(x.Title).Style(heading, s.FontSize(17)).Selectable()
		ui.Row().Style(s.Wrap(true), s.Gap(8), s.Align(s.Center)).Children(func() {
			if edit {
				p.phoneMatterActions(x.ID, x.Title)
			}
			button(t.OpenMap, icons.Brain, plain, func() { p.focus("matter", x.ID) })
		})
	})
	p.reportSources(t.Related, x.FollowUp)
	p.outcomeSection(func() desk.Thing { return x })
	if len(x.Steps) > 0 {
		section(t.Steps, func() {
			for i, step := range x.Steps {
				if i > 0 {
					line()
				}
				ui.Row().Style(row).Children(func() {
					ui.Text(p.ago(step.At)).Style(memorySmall, s.Width(84), s.NoShrink(true), s.NoWrap(true))
					ui.Text(step.Text).Style(memoryStrong, s.Grow(1), s.MinWidth(0)).Selectable()
					if edit && step.Apart && step.ID != "" {
						button(t.Split, nil, bare, func() {
							p.phoneEdit(desk.Action{Do: desk.SplitThing, ID: x.ID, Text: step.ID, Name: cmp.Or(step.Text, x.Title)})
						}).Label(t.Split + " " + step.Text).Disabled(p.locked)
					}
				})
			}
		})
	}
	p.reportSources(t.Whence.From, x.Origins)
	links := slices.Concat(x.Links, x.Words)
	for _, person := range x.People {
		if !slices.ContainsFunc(links, func(l desk.Tie) bool { return l.Kind == "person" && (l.ID == person.ID || l.Ref == person.ID) }) {
			links = append(links, desk.Tie{Kind: "person", ID: person.ID, Name: person.Name})
		}
	}
	for _, group := range []struct{ kind, title string }{{"person", t.People}, {"matter", t.Linked}, {"word", t.Words}} {
		var rows []desk.Tie
		for _, l := range links {
			if l.Kind == group.kind || group.kind == "word" && l.Kind == "project" {
				rows = append(rows, l)
			}
		}
		if len(rows) == 0 {
			continue
		}
		section(group.title, func() {
			for i, l := range rows {
				if i > 0 {
					line()
				}
				key := l.Ref
				if l.Kind == "person" || l.Kind == "matter" {
					key = cmp.Or(l.ID, l.Ref)
				}
				name := cmp.Or(l.Name, t.Kind[l.Kind])
				pressable(name, func() { p.follow(l.Kind, key) }, func() {
					if l.Kind == "person" {
						p.contactPortrait(key, name, 30)
					} else {
						glyph(spotIcons[l.Kind], toneQuiet, 30)
					}
					ui.Column().Style(s.Grow(1), s.MinWidth(0), s.Gap(1)).Children(func() {
						ui.Text(name).Style(memoryStrong, oneLine)
						ui.Text(t.Why[l.Why]).Style(memorySmall, oneLine)
					})
				})
			}
		})
	}
}

func (p *phoneShelf) reportSources(title string, list []desk.Whence) {
	if safe := phoneOrigins(list); len(safe) > 0 {
		section(title, func() {
			for i, o := range safe {
				if i > 0 {
					line()
				}
				ui.Row().Style(row, s.Padding(8, 12)).Children(func() {
					ui.Text(func() string { return p.originOf(o) }).Style(memorySmall, s.Grow(1), s.MinWidth(0)).Selectable()
				})
			}
		})
	}
}
