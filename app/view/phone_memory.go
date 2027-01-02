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
	"github.com/leeguooooo/shikigami/app/icons"
)

const phoneMemoryPage = "phone-memory"

func (m *Model) phoneLibrary() {
	ui.Show(func() bool { x := m.snap.Get(); return x.Folks || x.PhoneMemory || x.PhoneLibrary }, func() {
		ui.Row().Style(s.Gap(10), s.NoShrink(true)).Children(func() {
			ui.Show(func() bool { return m.snap.Get().Folks }, func() {
				button(m.T.Folks.Title, icons.Users, plain, func() { m.Go(pagePeople) }).Style(s.Grow(1), s.Basis(0), s.Height(44))
			})
			ui.Show(func() bool { x := m.snap.Get(); return x.PhoneMemory || x.PhoneLibrary }, func() {
				button(m.T.Memory.Title, icons.Brain, plain, func() { m.Go(phoneMemoryPage) }).Style(s.Grow(1), s.Basis(0), s.Height(44))
			})
		})
	})
}

func (m *Model) phoneMemory() {
	m.libraryHeader(m.T.Memory.Title, func() {
		ui.Spacer()
		if _, ok := m.svc.(desk.PhoneLibrary); ok {
			ui.Show(func() bool { return m.snap.Get().PhoneLibrary }, func() {
				v := m.root().MemoryList
				ui.Segmented(v, m.T.Net.AsMap, m.T.Net.AsList).Label(m.T.Memory.Title).OnChange(func() { m.root().KeepMemoryList(v.Peek() == 1) })
			})
		}
	})
	ui.ScrollView().TrackScroll(m.scrolled("page")).Style(s.Grow(1), s.MinHeight(0)).Children(func() {
		ui.Column().Style(s.Width(s.Fill), s.MaxWidth(808), s.AlignSelf(s.Center), s.Padding(10, 16, 30, 16), s.Gap(12), s.NoShrink(true)).Children(func() { m.phoneMatters("") })
	})
}

// Results belong to this view, not to the snapshot or the phone's offline cache.
func (m *Model) phoneMatters(who string) {
	// Dispose the entire shelf on edits or a capability change. This also
	// cancels pending reads and drops the sheet's cached visits and drafts.
	type shelfKey struct {
		library, edit bool
		revision      int
	}
	ui.DynamicOn(func() shelfKey {
		x := m.snap.Get()
		return shelfKey{x.PhoneLibrary, x.PhoneEdit, m.phoneRevision.Get()}
	}, func(key shelfKey) {
		if service, ok := m.svc.(desk.PhoneLibrary); key.library && ok {
			ui.Column().Style(s.Gap(28), s.NoShrink(true)).Children(func() {
				(&phoneShelf{Model: m, service: service}).browse(who)
			})
			return
		}
		service, ok := m.svc.(desk.PhoneReader)
		if !ok {
			ui.Text(m.T.Memory.None).Style(small)
			return
		}
		m.phoneList(who, func(ctx context.Context, key, _, q string, from int) (desk.Things, error) {
			return service.PhoneMatters(ctx, key, q, from)
		}, nil)
	})
}

func (m *Model) phoneList(who string, list func(context.Context, string, string, string, int) (desk.Things, error), detail func(string)) {
	t := m.T.Memory
	query := ui.NewSignal("")
	month := ui.NewSignal("")
	data := ui.NewSignalFunc(desk.Things{}, nil)
	busy := ui.NewSignal(false)
	failed := ui.NewSignal("")
	stop := func() {}
	ui.OnCleanup(func() { stop() })
	read := func(more bool) {
		stop()
		ctx, cancel := context.WithCancel(context.Background())
		stop = cancel
		term, filter := strings.TrimSpace(query.Peek()), month.Peek()
		prev := desk.Things{}
		if more {
			prev = data.Peek()
		} else {
			data.Set(prev)
		}
		busy.Set(true)
		failed.Set("")
		go func() {
			if !more && !typed(ctx, term) {
				return
			}
			page, err := list(ctx, who, filter, term, len(prev.Matters))
			m.post(func() {
				if ctx.Err() != nil {
					return
				}
				busy.Set(false)
				if err != nil {
					failed.Set(m.words(err))
					return
				}
				page.Matters = append(prev.Matters, page.Matters...)
				if more {
					page.Pair = prev.Pair
				}
				data.Set(page)
			})
		}()
	}
	if detail == nil || who != "" {
		searchField(query).Placeholder(t.PhoneSearch).Label(t.PhoneSearch).Style(s.Height(34))
	}
	ui.Watch(func() [2]string { return [2]string{query.Get(), month.Get()} }, func(_, _ [2]string) { read(false) })
	if detail != nil {
		ui.DynamicOn(func() string { return strings.Join(data.Get().Months, ",") + "|" + month.Get() }, func(_ string) {
			opts := append([]string{""}, data.Peek().Months...)
			if month.Peek() != "" && !slices.Contains(opts, month.Peek()) {
				opts = append(opts, month.Peek())
			}
			ui.Row().Style(s.Align(s.Center), s.Gap(8), s.NoShrink(true)).Children(func() {
				ui.Text(func() string { return fmt.Sprintf(t.HistoryTotal, data.Get().Total) }).Style(strong)
				ui.Spacer()
				if len(opts) > 1 {
					ui.SelectNamed(month, opts, func(key string) string {
						if key == "" {
							return t.AllDates
						}
						return key
					}).Label(t.ActivityDate).Style(s.Width(166))
				}
			})
		})
	}
	read(false)
	if who == "" && detail != nil && m.snap.Peek().PhoneEdit {
		ui.DynamicOn(func() *desk.Pair { return data.Get().Pair }, func(pair *desk.Pair) {
			if pair != nil && pair.ID != "" {
				m.phonePair(*pair, detail)
			}
		})
	}
	ui.DynamicOn(func() string { return fmt.Sprintf("%+v", data.Get().Matters) }, func(string) {
		if detail != nil {
			var groups [3][]desk.Thing
			for _, x := range data.Peek().Matters {
				i := 0
				if x.State == "done" {
					i = 1
				} else if x.Quiet {
					i = 2
				}
				x.Origins = phoneOrigins(x.Origins)
				x.People = x.People[:min(2, len(x.People))]
				groups[i] = append(groups[i], x)
			}
			for i, list := range groups {
				if len(list) == 0 {
					continue
				}
				section([]string{t.Open, t.Settled, t.Quiet}[i], func() {
					for j, x := range list {
						if j > 0 {
							line()
						}
						m.thingRowTo(x, detail)
					}
				})
			}
			return
		}
		groups := phoneGroups(data.Peek().Matters)
		for i, rows := range groups {
			if len(rows) == 0 {
				continue
			}
			label := []string{t.PhoneWaiting, t.Going, t.Done}[i]
			ui.Row().Style(s.Align(s.Center), s.Gap(8), s.NoShrink(true)).Children(func() {
				pill(label, []tone{toneWait, toneAccent, toneGood}[i])
				ui.Text(fmt.Sprint(len(rows))).Style(small)
			})
			ui.Column().Style(card, s.NoShrink(true)).Children(func() {
				for j, v := range rows {
					if j > 0 {
						line()
					}
					ui.Column().Style(s.Padding(12, 14), s.Gap(5), s.NoShrink(true), s.Width(s.Fill)).Children(func() {
						ui.Row().Style(s.Align(s.Start), s.Gap(8)).Children(func() {
							ui.Text(v.Title).Style(strong, s.Grow(1), s.MinWidth(0)).Selectable()
							if !v.To.IsZero() {
								ui.Text(v.To.Local().Format(time.DateOnly)).Style(small, s.NoShrink(true))
							}
						})
						if v.Outcome != "" {
							ui.Text(v.Outcome).Style(normal).Selectable()
						}
					})
				}
			})
		}
	})
	ui.Show(busy.Get, func() { ui.Spinner().Style(s.Width(18), s.Height(18)) })
	ui.Show(func() bool { return failed.Get() != "" }, func() {
		ui.Text(failed.Get).Style(small)
		button(m.T.Net.TryAgain, icons.RefreshCw, plain, func() { read(len(data.Peek().Matters) > 0) })
	})
	ui.Show(func() bool { return !busy.Get() && failed.Get() == "" && len(data.Get().Matters) == 0 }, func() {
		ui.Text(func() string {
			if query.Get() != "" {
				return t.NotFound
			}
			if who != "" {
				return t.NoneWith
			}
			return t.None
		}).Style(small)
	})
	ui.Show(func() bool { x := data.Get(); return !busy.Get() && failed.Get() == "" && len(x.Matters) < x.Total }, func() {
		button(func() string { x := data.Get(); return t.More(x.Total - len(x.Matters)) }, nil, plain, func() { read(true) })
	})
}

// Preserve the Mac's ranking within each group, including after paging.
func phoneGroups(rows []desk.Thing) (groups [3][]desk.Thing) {
	for _, v := range rows {
		i := 1
		switch v.State {
		case "waits":
			i = 0
		case "done":
			i = 2
		}
		groups[i] = append(groups[i], v)
	}
	return groups
}
