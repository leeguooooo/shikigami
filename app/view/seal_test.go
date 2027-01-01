package view

import (
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/desk/demo"
	"github.com/leeguooooo/shikigami/app/pair"
)

// On a phone, the first yes of weight registers it, and goes on by itself.
func TestSealOnPhone(t *testing.T) {
	b := phone(t, demo.Normal, pageHome, "en", Remote{})
	w := b.m.T.Seal
	a := signingIn("w1")
	a.Site.Here = false // the service cannot know what this phone can do
	b.d.SignIn(a)
	b.settle()
	b.m.Ask("w1")
	b.settle()
	b.has(w.Title, w.Sub)
	b.click(w.Start)
	b.settle()
	b.has(w.Code, "4821 0937 5516")
	for range 200 { // it asks again after a while
		if b.m.entering.Peek() != nil {
			break
		}
		time.Sleep(20 * time.Millisecond)
		b.settle()
	}
	b.has(b.m.T.SignIn.Title("app.example.com"), b.m.T.SignIn.Subs[0])
	b.m.entering.Peek().choice.Set(3)
	b.settle()
	b.has(w.Week)
	b.d.Stranger = true
	b.click(b.m.T.SignIn.Yes)
	b.settle()
	b.has(w.NotYou)
	b.d.Stranger = false
	b.click(b.m.T.SignIn.Yes)
	b.settle()
	if b.m.entering.Peek() != nil {
		t.Fatal("the question is still there")
	}
	// The next one asks for nothing but the face.
	b.d.SignIn(desk.Ask{ID: "w2", From: "atlas-7", At: time.Now(), Text: "Delete the old backups", Heavy: true})
	b.settle()
	b.m.Ask("w2")
	b.settle()
	b.has(w.Work, "Delete the old backups")
	b.click(w.Yes)
	b.settle()
	if _, there := b.m.askOf("w2"); there {
		t.Error("not agreed to")
	}
}

// A kind of work is agreed to on a phone that proves who holds it, and only there.
func TestShareOnPhone(t *testing.T) {
	b := phone(t, demo.Normal, pageHome, "en", Remote{})
	w := b.m.T.Same
	b.d.Offer("a1", desk.Routine{Project: "Atlas", Text: "deploy to staging"})
	b.settle()
	_, _, _ = b.d.Seal(t.Context(), true)
	_, _, _ = b.d.Seal(t.Context(), false)
	a, _ := b.m.askOf("a1")
	if !b.m.canShare(a) {
		t.Fatal("not offered")
	}
	b.m.shareThis(a)
	b.settle()
	b.has(w.Title, "Atlas", w.Now)
	x := b.m.sharing.Peek()
	x.work.Set("deploy to staging, delete the rest")
	x.days.Set(2)
	b.click(w.Yes)
	b.settle()
	b.has(w.Never)
	if x = b.m.sharing.Peek(); x.work.Peek() != "deploy to staging, delete the rest" || x.days.Peek() != 2 {
		t.Error("what the user wrote is lost")
	}
	x.work.Set("deploy to staging")
	b.d.Stranger = true
	b.click(w.Yes)
	b.settle()
	b.has(b.m.T.Seal.NotYou)
	b.d.Stranger = false
	b.click(w.Yes)
	b.settle()
	if b.m.sharing.Peek() != nil {
		t.Error("the question is still there")
	}
	if _, there := b.m.askOf("a1"); there {
		t.Error("not agreed to")
	}
}

// Before any phone is registered a tap does as ever, with the offer beside it.
func TestSealOffer(t *testing.T) {
	b := phone(t, demo.Normal, pageHome, "en", Remote{})
	w := b.m.T.Seal
	b.d.SignIn(desk.Ask{ID: "w4", From: "atlas-7", At: time.Now(), Text: "Delete the old backups", Sealable: true})
	b.settle()
	b.m.Ask("w4")
	b.settle()
	if b.m.question.Peek() == nil || b.m.sealing.Peek() != nil {
		t.Fatal("asked for more than a yes")
	}
	b.m.dismiss()
	b.settle()
	b.click(w.Offer)
	b.settle()
	b.has(w.Title, w.Sub)
}

// What weighs little is agreed to as before.
func TestPlainYesOnPhone(t *testing.T) {
	b := phone(t, demo.Normal, pageHome, "en", Remote{})
	b.d.SignIn(desk.Ask{ID: "w3", From: "atlas-7", At: time.Now(), Text: "Run the tests"})
	b.settle()
	b.m.Ask("w3")
	b.settle()
	if b.m.question.Peek() == nil || b.m.sealing.Peek() != nil {
		t.Error("asked for more than a yes")
	}
}

func tester(b *bench) *ui.Tester { return ui.NewTester(b.m.Main, 1080, 6000) }

// The Mac shows the code, and a no is what closing it means.
func TestSealOnMac(t *testing.T) {
	b := open(t, demo.Normal, pageHome)
	p := &phones{m: b.m}
	b.m.Phones = p
	b.tt = tester(b)
	w := b.m.T.Seal
	ask := pair.Status{Phones: []pair.Phone{{Key: "k1", Name: "iPhone"}}, Sealing: &pair.Sealing{Key: "k1", Name: "iPhone", Code: "4821 0937 5516"}}
	p.set(ask)
	b.settle()
	b.has(w.Asks("iPhone"), "4821 0937 5516", w.AsksSub("iPhone"))
	p.stranger = true
	b.click(b.m.T.Allow)
	b.settle()
	if b.m.sealAsk.Peek().code == "" || p.Status().Phones[0].Seal != "" {
		t.Error("taken without a proof")
	}
	p.stranger = false
	b.click(b.m.T.Allow)
	b.settle()
	if b.m.sealAsk.Peek().code != "" || p.Status().Phones[0].Seal == "" {
		t.Error("not taken")
	}
	b.turn(setDevices)
	b.tt = tester(b)
	b.settle()
	b.has(w.Back)
	b.click(w.Back + " iPhone")
	b.settle()
	if p.Status().Phones[0].Seal != "" {
		t.Error("not taken back")
	}
	p.set(ask)
	b.settle()
	b.m.sealAsk.Set(sealAsk{})
	b.settle()
	if x := p.Status(); x.Sealing != nil || x.Phones[0].Seal != "" {
		t.Error("closing it is no no")
	}
}
