package demo

import (
	"context"
	"slices"
	"time"

	"github.com/leeguooooo/shikigami/app/desk"
)

// What the service would say of a day, and the titles of the user and of the
// one colleague who shows theirs.
var days = map[string]struct{ busy, clear, blank, leave, call, review, home, team string }{
	"zh-Hans": {"日历上 14:00–15:30 在忙", "日历上这会儿没有安排", "日历上这几天什么都没写，说不准有没有空", "今天休假（日历上写的）", "和诺拉通话", "新版首页评审", "家里", "设计组"},
	"en":      {"Their calendar is taken 14:00–15:30", "Nothing in their calendar right now", "Their calendar is empty for days, so it cannot tell whether they have time", "On leave today (from their calendar)", "Call with Nora", "Homepage review", "Home", "Design team"},
	"ja":      {"カレンダーでは 14:00–15:30 が埋まっています", "カレンダーでは今の時間に予定はありません", "カレンダーに数日間何も書かれていないため、空いているかは分かりません", "今日は休暇です（本人のカレンダー）", "ノラと通話", "新トップページのレビュー", "家", "デザインチーム"},
	"es":      {"Su calendario está ocupado de 14:00 a 15:30", "No tiene nada en el calendario ahora mismo", "Su calendario lleva días vacío, así que no dice si tiene tiempo", "De vacaciones hoy (según su calendario)", "Llamada con Nora", "Revisión de la portada", "Casa", "Equipo de diseño"},
}

// Calendars makes up a day for everybody.
func (d *Service) Calendars(ctx context.Context, ids []string, keep bool) (x desk.Calendars, err error) {
	if err := d.wait(ctx); err != nil {
		return x, err
	}
	d.mu.Lock()
	defer d.mu.Unlock()
	if d.scene == Failed {
		return x, ErrDown
	}
	if d.scene == Empty || d.scene == NoLark || d.s.Net == nil {
		return x, nil
	}
	if keep {
		d.beside = slices.Clone(ids)
	}
	alone := len(ids) == 1 && !keep
	if len(ids) == 0 && !keep {
		if ids = d.beside; ids == nil {
			ids = []string{"p1", "p2", "p3", "p4"}
		}
	}
	t, now := days[d.lang], d.Now().Local()
	at := func(h, m int) time.Time { return time.Date(now.Year(), now.Month(), now.Day(), h, m, 0, 0, time.Local) }
	slot := func(h, m, h2, m2 int, title string) desk.Slot {
		return desk.Slot{From: at(h, m), To: at(h2, m2), Title: title}
	}
	if !alone {
		x.People = append(x.People, desk.Calendar{ID: "me", State: "clear", Line: t.clear, Slots: []desk.Slot{slot(10, 0, 10, 30, t.call), slot(16, 0, 17, 0, t.review)}})
	}
	for _, id := range ids {
		for _, k := range d.s.Net.People {
			if k.ID != id && !slices.ContainsFunc(k.Accounts, func(h desk.Handle) bool { return h.Key == id }) {
				continue
			}
			c := desk.Calendar{ID: k.ID, Name: k.Name, State: "blank", Line: t.blank}
			switch k.ID {
			case "p1":
				c.State, c.Line, c.Slots = "busy", t.busy, []desk.Slot{slot(9, 30, 10, 0, ""), slot(14, 0, 15, 30, "")}
			case "p4":
				c.State, c.Line, c.Slots = "clear", t.clear, []desk.Slot{slot(11, 0, 12, 0, t.review), slot(16, 30, 18, 0, "")}
			case "p2": // on leave, as the page says below
				c.State, c.Line, c.Slots = "leave", t.leave, []desk.Slot{{From: at(0, 0), To: at(0, 0).AddDate(0, 0, 1), Whole: true}}
			}
			c.Shelf = d.shelves[k.ID]
			if c.Shelf != "" && c.State == "blank" {
				c.State, c.Line, c.Slots = "clear", t.clear, []desk.Slot{slot(17, 0, 18, 0, t.call)}
			}
			x.People = append(x.People, c)
			break
		}
	}
	x.Shelves = []desk.Shelf{{ID: "home", Title: t.home, From: "iCloud"}, {ID: "team", Title: t.team, From: "Google"}}
	return x, nil
}

// Shelve keeps whose calendar it is.
func (d *Service) Shelve(ctx context.Context, who, shelf string) error {
	if err := d.wait(ctx); err != nil {
		return err
	}
	d.mu.Lock()
	defer d.mu.Unlock()
	if d.shelves == nil {
		d.shelves = map[string]string{}
	}
	d.shelves[who] = shelf
	return nil
}
