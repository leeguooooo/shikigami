package view

import (
	"os"
	"testing"
	"time"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/desk/demo"
)

// A sign-in that ran out is renewed from a registered phone, with a face each
// time. The apps that need the Mac say so.
func TestSignInAgainOnPhone(t *testing.T) {
	was := stepEvery
	stepEvery = 400 * time.Millisecond
	t.Cleanup(func() { stepEvery = was })
	for _, app := range []desk.App{desk.Lark, desk.WhatsApp} {
		b := phone(t, demo.Normal, pageHome, "zh-Hans", Remote{})
		w := b.m.T.Back
		name := b.m.appPlain(app)
		b.d.SignOut(app)
		b.settle()
		_, _, _ = b.d.Seal(t.Context(), true)
		_, _, _ = b.d.Seal(t.Context(), false)
		if app == desk.WhatsApp {
			b.alter(func(x *desk.Snapshot) {
				x.Chats = append(x.Chats, desk.Chat{ID: "wa", Name: "x", App: app, State: desk.Covered})
			})
			b.settle()
		}
		b.has(b.m.T.Menu.Unread(name), w.Yes)
		b.click(w.Yes)
		b.settle()
		b.has(w.Title(name), w.Sub)
		b.shot(t, string(app)+"-1")
		b.d.Stranger = true
		b.click(w.Yes)
		b.settle()
		b.has(b.m.T.Seal.NotYou)
		b.d.Stranger = false
		b.click(w.Yes)
		seen := false
		for range 300 {
			b.settle()
			if x := b.m.renewing.Peek(); x != nil && x.now.Peek().Code != "" && !seen {
				seen = true
				b.has("ABCD-1234", w.Copy)
				b.shot(t, string(app)+"-2")
			} else if x == nil && seen {
				break
			}
			time.Sleep(5 * time.Millisecond)
		}
		if !seen || b.m.renewing.Peek() != nil || b.tt.HasText(b.m.T.Menu.Unread(name)) {
			t.Errorf("%s: seen %v, still there %v", app, seen, b.m.renewing.Peek() != nil)
		}
	}
	b := phone(t, demo.Normal, pageHome, "zh-Hans", Remote{})
	b.d.SignOut(desk.Slack)
	b.settle()
	b.alter(func(x *desk.Snapshot) {
		x.Chats = append(x.Chats, desk.Chat{ID: "sl", Name: "x", App: desk.Slack, State: desk.Covered})
	})
	b.settle()
	if bad := b.m.trouble(); bad == nil || bad.fix != "" || bad.back != "" {
		t.Errorf("%+v", bad)
	}
	b.m.agreeHere(desk.BackAsk(desk.Slack), false)
	b.settle()
	if b.m.entering.Peek() != nil {
		t.Error("asks for what cannot be done here")
	}
}

// shot draws it where SHOTS names a folder.
func (b *bench) shot(t *testing.T, name string) {
	if dir := os.Getenv("SHOTS"); dir != "" {
		b.tt.Advance(time.Second)
		shoot(t, dir+"/back-"+name+".png", b.tt.Image())
	}
}
