package view

import (
	"image/png"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/leeguooooo/shikigami/app/desk/demo"
	"github.com/leeguooooo/shikigami/app/words"
)

// Those the user works with stand beside each other, and can be taken away. An
// empty calendar is not shown as a free day.
func TestCalendars(t *testing.T) {
	b := open(t, demo.Normal, pageDates)
	w := b.m.T.Calendars
	b.has(w.Title, "14:00–15:30", "说不准有没有空")
	if n := len(b.m.beside.Peek()); n != 5 {
		t.Fatalf("%d days", n)
	}
	name := b.m.beside.Peek()[1].Name
	b.click(w.Drop + " " + name)
	for _, x := range b.m.beside.Peek() {
		if x.Name == name {
			t.Error("still there")
		}
	}
	// It stays so.
	b.m.readBeside(nil, false)
	b.settle()
	if n := len(b.m.beside.Peek()); n != 4 {
		t.Errorf("%d days", n)
	}
	b.m.readBeside([]string{"p2", "p3", "p4", "p1"}, true)
	b.settle()
	if n := len(b.m.beside.Peek()); n != 5 {
		t.Errorf("%d days", n)
	}
	b.m.readBeside([]string{}, true)
	b.settle()
	b.has(w.Nobody)
	if x := open(t, demo.Empty, pageDates); x.tt.HasText(w.Title) {
		t.Error("shown without anybody")
	}
	for _, lang := range words.Tags {
		if x := words.For(lang).Calendars; x.Title == "" || x.Sub == "" || x.Add == "" || x.Drop == "" || x.Whole == "" || x.Nobody == "" || x.Taken == "" || x.Shelf == "" || x.NoShelf == "" || x.Today == "" {
			t.Errorf("%s: %+v", lang, x)
		}
	}
}

// The card of somebody has their day, with a title only where they show it.
func TestTheirDay(t *testing.T) {
	b := open(t, demo.Normal, pageDates)
	b.m.openCard = "p4"
	b.m.Go(pagePeople)
	b.settle()
	b.settle() // the card asks once it is drawn
	b.has("11:00–12:00  新版首页评审", "16:30–18:00  "+b.m.T.Calendars.Taken)
}

// A calendar of this Mac becomes somebody's by choosing it on their card.
func TestShelf(t *testing.T) {
	b := open(t, demo.Normal, pageDates)
	read := 0
	b.m.ReadShared = func(done func()) { read++; done() }
	b.m.openCard = "p3"
	b.m.Go(pagePeople)
	b.settle()
	b.settle()
	w := b.m.T.Calendars
	b.has(w.Shelf, w.NoShelf, "说不准有没有空")
	b.click(w.Shelf)
	b.settle()
	b.click("设计组")
	b.settle()
	b.settle()
	b.has("设计组", "17:00–18:00  和诺拉通话")
	if read != 1 {
		t.Errorf("read %d times", read)
	}
}

func TestCalendarsShots(t *testing.T) {
	dir := os.Getenv("SHOTS")
	if dir == "" {
		t.Skip()
	}
	for _, x := range []struct {
		name, lang, page string
		dark             bool
	}{{"zh", "zh-Hans", pageDates, false}, {"en-dark", "en", pageDates, true}, {"es", "es", pageDates, false}, {"card-ja", "ja", pagePeople, false}, {"card-zh", "zh-Hans", pagePeople, false}, {"card-en", "en", pagePeople, true}, {"card-es", "es", pagePeople, false}} {
		b := open(t, demo.Normal, pageHome)
		b.d.Speak(x.lang)
		b.m.Speak(words.For(x.lang))
		b.m.Go(x.page)
		b.settle()
		b.m.openCard = "p4" // the next window takes it
		b.tt = ui.NewTester(b.m.Main, 1080, 860)
		b.tt.SetDark(x.dark)
		b.settle()
		b.settle()
		b.tt.Advance(time.Second)
		f, err := os.Create(filepath.Join(dir, "calendars-"+x.name+".png"))
		if err != nil {
			t.Fatal(err)
		}
		if err := png.Encode(f, b.tt.Image()); err != nil {
			t.Fatal(err)
		}
		_ = f.Close()
	}
}
