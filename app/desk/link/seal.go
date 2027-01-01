package link

import (
	"context"
	"encoding/json"
	"errors"
	"slices"
	"time"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/pair"
)

// Signer is a phone's key for agreeing; see phone/seal.
type Signer interface {
	Public(ctx context.Context, make bool) ([]byte, error)
	Sign(ctx context.Context, text []byte, why string) ([]byte, error)
}

// askMac is a question to the app on the Mac, not to the service.
func (c *Client) askMac(ctx context.Context, m map[string]any, to any) error {
	got, err := c.call(ctx, m)
	if x, ok := errors.AsType[*desk.Failed](err); ok {
		switch x.Code {
		case "unknown":
			return desk.ErrMacOld
		case "notowner":
			return desk.ErrNotOwner
		case "never":
			return desk.ErrNever
		}
	}
	if err != nil {
		return err
	}
	return json.Unmarshal(got.OK, to)
}

func (c *Client) CanSeal() bool { return c.Signer != nil }

func (c *Client) Sealed(ctx context.Context) (bool, error) {
	key, err := c.Signer.Public(ctx, false)
	if err != nil || len(key) == 0 {
		return false, err
	}
	state, err := c.sealed(ctx, key, false)
	return state == "on", err
}

func (c *Client) Seal(ctx context.Context, first bool) (state, code string, err error) {
	key, err := c.Signer.Public(ctx, true)
	if err != nil {
		return "", "", err
	}
	state, err = c.sealed(ctx, key, first)
	return state, pair.SealCode(key), err
}

func (c *Client) sealed(ctx context.Context, key []byte, first bool) (string, error) {
	var x struct{ State string }
	err := c.askMac(ctx, map[string]any{"do": "seal", "key": key, "first": first}, &x)
	return x.State, err
}

func (c *Client) Slip(ctx context.Context, ask string) (x desk.Slip, err error) {
	var got struct{ Slip string }
	if err := c.askMac(ctx, map[string]any{"do": "slip", "ask": ask}, &got); err != nil {
		return x, err
	}
	if err := json.Unmarshal([]byte(got.Slip), &x); err != nil {
		return x, err
	}
	x.Raw = got.Slip
	return x, nil
}

func (c *Client) Sign(ctx context.Context, x desk.Slip, choice, why string) error {
	sig, err := c.Signer.Sign(ctx, pair.Sealed(x.Raw, choice), why)
	if err != nil {
		return err
	}
	return c.askMac(ctx, map[string]any{"do": "sign", "nonce": x.Nonce, "choice": choice, "sig": sig}, &struct{}{})
}

func (c *Client) Back(ctx context.Context, app desk.App, stop bool) (x desk.Joined, err error) {
	err = c.askMac(ctx, map[string]any{"do": "renew", "app": app, "stop": stop}, &x)
	return x, err
}

// SignBack is a step of signing in to a chat app again for a phone; pair.Host
// saw to it that the user signed for that.
func (c *Client) SignBack(ctx context.Context, app desk.App, step string) (j desk.Joined, err error) {
	err = c.join(ctx, map[string]any{"step": "back", "app": app, "field": step}, &j)
	return j, err
}

// Asked finds a request that waits for the user, as the service says it.
func (c *Client) Asked(id string) (desk.Ask, bool) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.snap == nil {
		return desk.Ask{}, false
	}
	if app, ok := c.snap.SignedOut(id); ok {
		return desk.Ask{ID: id, Back: app}, true
	}
	i := slices.IndexFunc(c.snap.Asks, func(a desk.Ask) bool { return a.ID == id && !a.Calm && !a.Left })
	if i < 0 {
		return desk.Ask{}, false
	}
	return c.snap.Asks[i], true
}

// Agreed is a yes that a paired phone signed; pair.Host saw to that.
func (c *Client) Agreed(ctx context.Context, seen desk.Ask, choice string, now time.Time, name, key string) error {
	if seen.Back != "" {
		_, err := c.SignBack(ctx, seen.Back, "begin")
		return err
	}
	if c.Grants == nil {
		return desk.ErrReadOnly
	}
	if text, until, ok := desk.SameOf(choice); ok {
		if seen.Same.Text == "" {
			return desk.ErrGone
		}
		return c.share(ctx, seen, text, until, name, key)
	}
	if seen.Site.Host == "" {
		_, err := c.call(ctx, map[string]any{"do": "act", "act": map[string]any{"do": desk.AgreeSealed, "id": seen.ID, "request": seen.Text}})
		return err
	}
	var until time.Time
	switch choice {
	case desk.SiteToday:
		y, mo, d := now.Date()
		until = time.Date(y, mo, d+1, 0, 0, 0, 0, now.Location())
	case desk.SiteProject:
		until = now.Add(desk.PhoneProject)
	}
	return c.enter(ctx, seen, choice, until, name, key)
}

// Took ends what was agreed to on a phone, or with an empty key on any.
func (c *Client) Took(key string) {
	theirs := func(pair string) bool { return pair != "" && (key == "" || pair == key) }
	if c.Grants != nil {
		if list, err := c.Grants.List(); err == nil {
			var ids []string
			for _, x := range list {
				if theirs(x.Pair) {
					ids = append(ids, x.ID)
				}
			}
			if len(ids) > 0 {
				_ = c.Grants.Drop(ids) // gone for this run also when the keychain does not answer
				c.tellSites()
			}
		}
	}
	if c.Passes != nil {
		if list, err := c.Passes.List(); err == nil {
			var ids []string
			for _, x := range list {
				if theirs(x.Pair) {
					ids = append(ids, x.ID)
				}
			}
			if len(ids) > 0 {
				_ = c.Passes.Drop(ids)
				c.tellPasses()
			}
		}
	}
}
