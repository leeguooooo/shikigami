package link

import (
	"context"
	"encoding/json"
	"errors"
	"time"

	"github.com/leeguooooo/shikigami/app/desk"
)

// Passes are kept by the app; see desk.Pass.
type Passes interface {
	List() ([]desk.Pass, error)
	Keep(desk.Pass) error
	Drop(ids []string) error
}

// tellPasses says to the service what the user agreed to. Without a word it
// takes it that nothing is.
func (c *Client) tellPasses() {
	if c.Passes == nil {
		return
	}
	c.passing.Lock() // so that what is said last is what is so
	defer c.passing.Unlock()
	list, err := c.Passes.List()
	if err != nil {
		return
	}
	c.mu.Lock()
	p := c.proc
	c.mu.Unlock()
	if p == nil {
		return // the next one is told when it starts
	}
	type pass struct {
		ID      string `json:"id"`
		Project string `json:"project"`
		Text    string `json:"text"`
		At      int64  `json:"at"`
		Until   int64  `json:"until"`
		Phone   string `json:"phone,omitempty"`
	}
	out := []pass{}
	for _, x := range list {
		out = append(out, pass{x.ID, x.Project, x.Text, x.At.UnixMilli(), x.Until.UnixMilli(), x.Phone})
	}
	ctx, cancel := context.WithTimeout(context.Background(), greetWithin)
	defer cancel()
	_, _ = p.call(ctx, map[string]any{"do": "same", "list": out}) // one from before this refuses, and shares nothing
}

// Share says yes to a request, and to the same kind of work until then. What
// the user saw goes along: a session could change it while they read.
func (c *Client) Share(ctx context.Context, seen desk.Ask, text string, until time.Time) error {
	if c.Passes == nil {
		return desk.ErrReadOnly
	}
	if c.Prove == nil {
		return desk.ErrNotOwner
	}
	if err := c.Prove(seen.Same.Project, text); err != nil {
		return err
	}
	return c.share(ctx, seen, text, until, "", "")
}

// share is Share after the proof, here or on a phone.
func (c *Client) share(ctx context.Context, seen desk.Ask, text string, until time.Time, phone, key string) error {
	if c.Passes == nil {
		return desk.ErrReadOnly
	}
	got, err := c.call(ctx, map[string]any{"do": "act", "act": map[string]any{"do": desk.AgreeSame, "id": seen.ID, "project": seen.Same.Project, "request": seen.Text, "text": text, "until": until.UTC().Format(time.RFC3339Nano)}})
	if err != nil {
		return err
	}
	var x desk.Pass
	if err := json.Unmarshal(got.OK, &x); err != nil {
		return err
	}
	if x.ID == "" {
		return errors.New("no answer to a yes")
	}
	x.Phone, x.Pair = phone, key
	if err := c.Passes.Keep(x); err != nil {
		return err
	}
	c.tellPasses()
	return nil
}
