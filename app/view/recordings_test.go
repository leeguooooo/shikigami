package view

import (
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/desk/demo"
	"github.com/leeguooooo/shikigami/app/words"
)

// One recording is chosen and read after a yes, and what is wrong is taken out.
func TestPickRecordings(t *testing.T) {
	b := open(t, demo.Normal, pageMemory)
	w := b.m.T
	r := w.Rec
	title := r.Title["wetype"]
	b.has(title, r.Count(4)+" · "+r.Fresh(2))
	b.click(r.Go + " " + title)
	b.has(r.Ask, "Tea shop weekly", "Doctor", r.States["skipped"], r.Read(0))
	b.click("Call with the printer")
	b.click(r.Read(1))
	b.has(w.Ask[desk.RecRead].Title("1"))
	b.click(w.Ask[desk.RecRead].Yes)
	b.has("The menu has twelve teas", "“Kim sends the menu to the printer”", r.Kinds["task"], r.Found(2), w.Memory.Whence.Nowhere)
	b.click(r.Drop + " The menu has twelve teas")
	if b.tt.HasText("“Twelve teas on the menu”") {
		t.Error("what was taken out is still there")
	}
	b.click(r.Skip + " Call with the printer")
	b.click(w.Ask[desk.RecSkip].Yes)
	b.has(r.Unskip)
	b.click(r.Close)
	b.has(r.Count(4) + " · " + r.Fresh(1))
}

func TestNoRecordings(t *testing.T) {
	b := open(t, demo.Empty, pageMemory)
	b.startNotes()
	for _, x := range b.m.T.Rec.Title {
		if b.tt.HasText(x) {
			t.Errorf("%q shows where nobody records", x)
		}
	}
}

// Everything the service calls something has words in every language.
func TestRecordingsWords(t *testing.T) {
	for _, l := range words.Tags {
		r := words.For(l).Rec
		for name, x := range map[string]struct {
			m    map[string]string
			keys []string
		}{
			"states":   {r.States, []string{"changed", "read", "failed", "skipped"}},
			"kinds":    {r.Kinds, []string{"decided", "task", "open"}},
			"doing":    {r.Doing, []string{"list", "update"}},
			"troubles": {r.Troubles, []string{"list", "update", "read", "ai", "skip", "local"}},
			"whys":     {r.Whys, []string{"answer", "long", "slow", "quota", "key", "net", "model", "signin", "start", "old", "failed", "download"}},
		} {
			for _, k := range x.keys {
				if x.m[k] == "" {
					t.Errorf("%s: no words for %s %q", l, name, k)
				}
			}
		}
	}
}

func manyRecordings() *desk.Recordings {
	x := &desk.Recordings{Shown: true, App: "wetype", Count: 26, Fresh: 24, Ticked: 1, Synced: true, Waiting: 1,
		Doing: &desk.RecordingsDoing{What: "read", N: 2, Of: 5, Title: "Tea shop weekly, with the printer and the baker"}, Trouble: &desk.NotesTrouble{What: "read", Why: "quota"}}
	states := []string{"new", "read", "changed", "failed", "skipped"}
	for i := range 26 {
		r := desk.Recording{App: "wetype", ID: "r" + itoa(i), Title: "Tea shop weekly, with the printer and the baker " + itoa(i), At: time.Date(2026, 12, 28-i, 9, 30, 0, 0, time.Local), Exact: i%2 == 0, State: states[i%5], Why: "answer"}
		if r.Exact {
			r.Seconds = 613
		}
		if r.State == "read" {
			r.Count, r.Open = 2, i == 1
			r.Items = []desk.RecordedItem{{ID: "a", Kind: "task", Text: "Send the menu to the printer", Who: "Kim", Due: "2026-12-30", Quote: "Kim sends the menu to the printer by Wednesday"}, {ID: "b", Kind: "open", Text: "Whether there is room for twelve tables upstairs", Quote: "Twelve tables upstairs, to be confirmed"}}
		}
		x.List = append(x.List, r)
	}
	return x
}

func TestManyRecordings(t *testing.T) {
	b := open(t, demo.Normal, pageMemory)
	r := b.m.T.Rec
	b.noted(&desk.Notes{State: "synced", Repo: "kim/my-notes", Count: 3, Recordings: manyRecordings()})
	b.has(r.Progress(3, 5, "Tea shop weekly, with the printer and the baker"), r.Stop, r.Whys["answer"], r.Synced, r.More(14))
	b.click(r.More(14))
	b.has("Tea shop weekly, with the printer and the baker 25")
}

// SHOTS=dir draws them, to look at.
func TestRecordingsShots(t *testing.T) {
	dir := os.Getenv("SHOTS")
	if dir == "" {
		t.Skip("SHOTS is not set")
	}
	for _, lang := range []string{"zh-Hans", "es"} {
		b := open(t, demo.Normal, pageMemory)
		b.d.Speak(lang)
		b.m.Speak(words.For(lang))
		b.settle()
		b.tt = ui.NewTester(b.m.Main, 1000, 1700)
		b.settle()
		b.noted(&desk.Notes{State: "synced", Repo: "kim/my-notes", Dir: "~/my-notes", Count: 250, Last: time.Now(), Recordings: manyRecordings()})
		b.tt.Advance(time.Second)
		shoot(t, filepath.Join(dir, "recordings-"+lang+".png"), b.tt.Image())
	}
}
