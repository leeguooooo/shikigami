package demo

import (
	"context"
	"slices"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/words"
)

// SignOut has the sign-in of a chat app run out.
func (d *Service) SignOut(app desk.App) {
	d.mu.Lock()
	d.fill()
	d.stand(app, "signin")
	d.mu.Unlock()
	d.changed()
}

// stand is called with mu held.
func (d *Service) stand(app desk.App, state string) {
	d.s.Apps = slices.Clone(d.s.Apps)
	i := slices.IndexFunc(d.s.Apps, func(c desk.Connection) bool { return c.App == app })
	if i < 0 {
		d.s.Apps = append(d.s.Apps, desk.Connection{App: app})
		i = len(d.s.Apps) - 1
	}
	d.s.Apps[i].Connected, d.s.Apps[i].State, d.s.Apps[i].How = true, state, ""
	if app == desk.Lark {
		d.s.Fault = map[bool]desk.Fault{true: desk.LarkOffline, false: desk.NoFault}[state == "signin"]
	}
}

// Back goes through it by itself: a code, and then it is done.
func (d *Service) Back(ctx context.Context, app desk.App, stop bool) (desk.Joined, error) {
	if err := d.wait(ctx); err != nil {
		return desk.Joined{}, err
	}
	d.mu.Lock()
	if stop {
		d.mu.Unlock()
		return desk.Joined{}, nil
	}
	x := words.For(d.lang)
	if d.back++; d.back < 3 {
		d.mu.Unlock()
		j := desk.Joined{Next: "wait", Text: x.Loading}
		if d.back == 2 {
			j.Text, j.Code = x.Back.Sub, "ABCD-1234"
			if app != desk.WhatsApp {
				j.Link = &desk.Link{URL: "https://example.com/", Label: x.Back.Yes}
			}
		}
		return j, nil
	}
	d.stand(app, "ready")
	d.mu.Unlock()
	d.changed()
	return desk.Joined{Done: true, Text: x.Back.Done(string(app))}, nil
}
