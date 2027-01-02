package view

import (
	"context"
	"fmt"
	"time"

	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"
	"github.com/leeguooooo/shikigami/app/desk"
)

func (x memoed) span() desk.MemoryRange {
	if x.History != nil {
		return x.History.MemoryRange
	}
	return desk.MemoryRange{}
}

func (x *memoed) setHistory(page desk.HistoryPage) {
	x.List, x.History, x.Read = page.Things, page.History, true
}

func historyPage(ctx context.Context, r desk.Rememberer, who string, span desk.MemoryRange) (desk.HistoryPage, error) {
	if h, ok := r.(desk.HistoryReader); ok {
		return h.HistoryThings(ctx, who, span)
	}
	list, err := r.Things(ctx, who)
	return desk.HistoryPage{Things: list}, err
}

// Keep the current rows and their labels together until the next page arrives.
// A page change needs neither a new map nor an answer to the search field.
func (m *Model) loadHistory(span desk.MemoryRange) {
	who := m.memo.Peek().Who
	m.recall(func(ctx context.Context, r desk.Rememberer) (func(*memoed), error) {
		got, err := historyPage(ctx, r, who, span)
		return func(x *memoed) { x.setHistory(got) }, err
	})
}

func historyMonth(at time.Time, offset int) desk.MemoryRange {
	start := time.Date(at.Year(), at.Month()+time.Month(offset), 1, 0, 0, 0, 0, at.Location())
	return desk.MemoryRange{Start: start.Format(time.DateOnly), End: start.AddDate(0, 1, -1).Format(time.DateOnly)}
}

func (m *Model) historyControls(footer bool) {
	t := m.T.Memory
	ui.DynamicOn(func() *desk.MemoryHistory { return m.memo.Get().History }, func(h *desk.MemoryHistory) {
		if h == nil {
			if !footer {
				ui.Show(func() bool { x := m.memo.Get(); return x.Read && x.List.Total > len(x.List.Matters) }, func() {
					ui.Text(func() string { x := m.memo.Get().List; return fmt.Sprintf(t.HistoryLimited, len(x.Matters), x.Total) }).Style(small)
				})
			}
			return
		}
		if footer && h.Pages < 2 {
			return
		}
		span := h.MemoryRange
		ui.Row().Style(s.Gap(8), s.Wrap(true), s.Align(s.Center), s.NoShrink(true)).Children(func() {
			if !footer {
				ui.Text(func() string { return fmt.Sprintf(t.HistoryTotal, m.memo.Get().List.Total) }).Style(strong, digits)
			}
			if h.Pages > 1 {
				turn := func(delta int) func() { return func() { next := span; next.Page += delta; m.loadHistory(next) } }
				button(t.PreviousPage, nil, plain, turn(-1)).Disabled(func() bool { return h.Page == 0 })
				ui.Text(fmt.Sprintf("%d / %d", h.Page+1, h.Pages)).Style(small, digits)
				button(t.NextPage, nil, plain, turn(1)).Disabled(func() bool { return h.Page+1 >= h.Pages })
			}
			if footer {
				return
			}
			picking := ui.NewSignal(false)
			label := t.ActivityDate
			if span.Start != "" {
				label += " · " + span.Start + " – " + span.End
			}
			button(label, nil, bare, func() { picking.Set(!picking.Peek()) })
			if span.Start != "" {
				button(t.AllDates, nil, plain, func() { m.loadHistory(desk.MemoryRange{}) })
			}
			ui.Show(picking.Get, func() {
				r := ui.NewSignal(ui.DateRange{Start: dayOf(span.Start), End: dayOf(span.End)}).OwnedWrite()
				apply := func(next desk.MemoryRange) { picking.Set(false); m.loadHistory(next) }
				ui.Column().Style(s.Gap(8), s.Width(s.Fill), s.NoShrink(true)).Children(func() {
					now := m.now.Peek().Local()
					ui.Row().Style(s.Gap(6), s.Wrap(true)).Children(func() {
						button(t.ThisMonth, nil, plain, func() { apply(historyMonth(now, 0)) })
						button(t.LastMonth, nil, plain, func() { apply(historyMonth(now, -1)) })
						if span.Start != "" {
							for _, delta := range []int{-1, 0, 1} {
								month := historyMonth(dayOf(span.Start), delta)
								if month != historyMonth(now, 0) && month != historyMonth(now, -1) {
									button(month.Start[:7], nil, plain, func() { apply(month) })
								}
							}
						}
					})
					ui.Row().Children(func() {
						ui.RangeCalendar(r).OnChoose(func(x ui.DateRange) {
							apply(desk.MemoryRange{Start: x.Start.Format(time.DateOnly), End: x.End.Format(time.DateOnly)})
						}).Label(t.ActivityDate)
					})
					ui.Text(t.PickDates).Style(small)
				})
			})
		})
	})
}
