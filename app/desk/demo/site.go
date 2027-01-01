package demo

import (
	"context"
	"slices"
	"time"

	"github.com/leeguooooo/shikigami/app/desk"
)

// SignIn has a session want to sign in to a website.
func (d *Service) SignIn(a desk.Ask) {
	d.mu.Lock()
	d.fill()
	d.s.Asks = append([]desk.Ask{a}, d.s.Asks...)
	d.mu.Unlock()
	d.changed()
}

func (d *Service) Enter(ctx context.Context, seen desk.Ask, choice string, until time.Time) error {
	if err := d.wait(ctx); err != nil {
		return err
	}
	if d.Stranger {
		return desk.ErrNotOwner
	}
	if choice != desk.SiteOnce && (seen.Site.Guarded || seen.Site.Project == "") {
		return desk.ErrNever
	}
	d.mu.Lock()
	i := slices.IndexFunc(d.s.Asks, func(x desk.Ask) bool { return x.ID == seen.ID && x.Site == seen.Site && x.Text == seen.Text })
	if i < 0 {
		d.mu.Unlock()
		return errGone
	}
	of := d.s.Asks[i].Site
	d.s.Asks = slices.Delete(slices.Clone(d.s.Asks), i, i+1)
	if choice != desk.SiteOnce {
		x := desk.Allowed{Kind: "site", ID: seen.ID, To: of.Project, At: d.Now()}
		if choice != desk.SiteProject {
			x.Text = of.Host + " · " + of.Name
		}
		if choice == desk.SiteToday {
			x.Until = until
		}
		d.s.Allowed = append(slices.Clone(d.s.Allowed), x)
	}
	d.mu.Unlock()
	d.changed()
	return nil
}

// CanSeal and the rest make up a phone that the Mac takes at the second look.
func (d *Service) CanSeal() bool { return true }

func (d *Service) Sealed(ctx context.Context) (bool, error) {
	if err := d.wait(ctx); err != nil {
		return false, err
	}
	d.mu.Lock()
	defer d.mu.Unlock()
	return d.sealed > 1, nil
}

func (d *Service) Seal(ctx context.Context, first bool) (state, code string, err error) {
	if err := d.wait(ctx); err != nil {
		return "", "", err
	}
	d.mu.Lock()
	defer d.mu.Unlock()
	if first {
		d.sealed = 0
	}
	if d.sealed++; d.sealed > 1 {
		return "on", "4821 0937 5516", nil
	}
	return "wait", "4821 0937 5516", nil
}

func (d *Service) Slip(ctx context.Context, ask string) (desk.Slip, error) {
	if err := d.wait(ctx); err != nil {
		return desk.Slip{}, err
	}
	d.mu.Lock()
	defer d.mu.Unlock()
	if app, ok := d.s.SignedOut(ask); ok {
		return desk.Slip{Ask: ask, Back: app}, nil
	}
	i := slices.IndexFunc(d.s.Asks, func(x desk.Ask) bool { return x.ID == ask })
	if i < 0 {
		return desk.Slip{}, errGone
	}
	a := d.s.Asks[i]
	x := desk.Slip{Ask: a.ID, From: a.From, Text: a.Text}
	if a.Site.Host != "" {
		x.Text, x.Site, x.Project, x.Guarded, x.Why = "", &a.Site.Login, a.Site.Project, a.Site.Guarded, a.Site.Why
	}
	if a.Same.Text != "" {
		x.Same = &a.Same
	}
	return x, nil
}

func (d *Service) Sign(ctx context.Context, x desk.Slip, choice, _ string) error {
	d.mu.Lock()
	if x.Back != "" {
		defer d.mu.Unlock()
		if d.Stranger {
			return desk.ErrNotOwner
		}
		d.back = 0
		return nil
	}
	i := slices.IndexFunc(d.s.Asks, func(a desk.Ask) bool { return a.ID == x.Ask })
	if i < 0 {
		d.mu.Unlock()
		return errGone
	}
	a := d.s.Asks[i]
	if text, until, ok := desk.SameOf(choice); ok {
		d.mu.Unlock()
		return d.Share(ctx, a, text, until)
	}
	if x.Site != nil {
		d.mu.Unlock()
		return d.Enter(ctx, a, choice, d.Now().Add(desk.PhoneProject))
	}
	stranger := d.Stranger
	if !stranger {
		d.s.Asks = slices.Delete(slices.Clone(d.s.Asks), i, i+1)
	}
	d.mu.Unlock()
	if stranger {
		return desk.ErrNotOwner
	}
	d.changed()
	return nil
}
