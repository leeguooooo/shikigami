package link

import (
	"bufio"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"testing"

	"github.com/leeguooooo/shikigami/app/desk"
)

// The answer to a session of another Mac is its tab, which nothing here takes for
// done. An older shikigami there opened it on its own screen, and that is said.
func TestFarTab(t *testing.T) {
	answers := map[string]string{
		"rex":   `{"tab":{"server":"r","session":"s","window":"w","at":"https://studio.example"}}`,
		"iterm": `{"app":"iTerm","tty":""}`,
		"old":   `{}`,
		"apart": `{"rex":"apart","can":true}`,
		"gone":  `{"rex":"gone"}`,
		"ok":    `{"rex":"ok"}`,
	}
	c := New()
	c.Dial = func(context.Context) (io.ReadWriteCloser, error) {
		here, there := net.Pipe()
		go func() {
			for in := bufio.NewScanner(there); in.Scan(); {
				var m struct {
					ID  int
					Do  string
					Act struct{ ID string }
				}
				_ = json.Unmarshal(in.Bytes(), &m)
				ok := answers[m.Act.ID]
				if m.Do != "act" {
					ok = `{"protocol":1,"can":["pause"]}`
				}
				_, _ = fmt.Fprintf(there, `{"id":%d,"ok":%s}`+"\n", m.ID, ok)
			}
		}()
		return here, nil
	}
	c.Start()
	defer c.Close()
	do := func(v desk.Verb, id string) error {
		_, err := c.Do(within(t), desk.Action{Do: v, ID: id})
		return err
	}
	var tab *desk.FarTab
	if err := do(desk.Open, "rex"); !errors.As(err, &tab) || *tab != (desk.FarTab{Server: "r", Session: "s", Window: "w", At: "https://studio.example"}) {
		t.Error(err)
	}
	if err := do(desk.Reopen, "rex"); !errors.As(err, &tab) {
		t.Error(err)
	}
	if tab != nil && tab.Error() != "a tab to show here" {
		t.Errorf("its error tells where it is: %q", tab.Error())
	}
	var at *desk.Elsewhere
	if err := do(desk.OpenSession, "iterm"); !errors.As(err, &at) || at.App != "iTerm" {
		t.Error(err)
	}
	if err := do(desk.Open, "old"); !errors.Is(err, desk.ErrReadOnly) {
		t.Error(err)
	}
	if err := do(desk.Reopen, "old"); err != nil {
		t.Error(err)
	}
	var no *desk.NoBridge
	if err := do(desk.ShowFarTab, "apart"); !errors.As(err, &no) || *no != (desk.NoBridge{Why: "apart", Can: true}) {
		t.Error(err)
	}
	if err := do(desk.ShowFarTab, "gone"); !errors.Is(err, desk.ErrGone) {
		t.Error(err)
	}
	if err := do(desk.ShowFarTab, "ok"); err != nil {
		t.Error(err)
	}
}
