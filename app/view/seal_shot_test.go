package view

import (
	"os"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/desk/demo"
	"github.com/leeguooooo/shikigami/app/pair"
)

// SHOTS=dir draws them, to look at.
func TestSealShots(t *testing.T) {
	dir := os.Getenv("SHOTS")
	if dir == "" {
		t.Skip("SHOTS is not set")
	}
	shot := func(b *bench, name string) {
		b.settle()
		b.tt.Advance(time.Second)
		shoot(t, dir+"/"+name+".png", b.tt.Image())
	}
	for _, tag := range []string{"zh-Hans", "es"} {
		b := phone(t, demo.Normal, pageHome, tag, Remote{})
		b.m.sealing.Set(&sealing{over: make(chan struct{})})
		shot(b, tag+"-1")
		b.m.sealing.Set(&sealing{at: "wait", code: "4821 0937 5516", over: make(chan struct{})})
		shot(b, tag+"-2")
		b.m.sealing.Set(nil)
		b.d.SignIn(desk.Ask{ID: "w0", From: "atlas-7", At: time.Now(), Text: "Delete the old backups on the test server.", Sealable: true})
		shot(b, tag+"-0")
		b.d.SignIn(signingIn("w1"))
		b.d.SignIn(desk.Ask{ID: "w2", From: "atlas-7", At: time.Now(), Text: "Delete the old backups on the test server. How to undo: they cannot be restored.", Heavy: true})
		b.settle()
		_, _, _ = b.d.Seal(t.Context(), true)
		_, _, _ = b.d.Seal(t.Context(), false)
		b.m.Ask("w1")
		b.settle()
		b.m.entering.Peek().choice.Set(3)
		shot(b, tag+"-3")
		b.m.entering.Set(nil)
		b.settle()
		b.m.Ask("w2")
		shot(b, tag+"-4")
		b.m.entering.Set(nil)
		b.d.Offer("a1", desk.Routine{Project: "Atlas", Text: "Merge into test and deploy to staging"})
		b.settle()
		a, _ := b.m.askOf("a1")
		b.m.shareThis(a)
		shot(b, tag+"-5")
	}
	b := open(t, demo.Normal, pageHome)
	p := &phones{m: b.m}
	b.m.Phones = p
	b.tt = ui.NewTester(b.m.Main, 1080, 760)
	p.set(pair.Status{Phones: []pair.Phone{{Key: "k1", Name: "iPhone", Seal: "s"}}, Sealing: &pair.Sealing{Key: "k1", Name: "iPhone", Code: "4821 0937 5516"}})
	shot(b, "mac")
}
