package demo

import (
	"slices"
	"time"

	"github.com/leeguooooo/shikigami/app/desk"
)

func kept(scene Scene, now time.Time) *desk.Notes {
	if scene == Empty || scene == Fresh {
		return &desk.Notes{State: "none"}
	}
	return &desk.Notes{State: "synced", Dir: "~/my-notes", Repo: "demo/my-notes", Count: 38, Last: now.Add(-6 * time.Minute), Recordings: recorded(now)}
}

func (d *Service) notes(a desk.Action) error {
	if d.s.Notes == nil {
		return errGone
	}
	x := *d.s.Notes
	x.Trouble, x.Ended = nil, nil
	if d.bring(&x, a) || d.recording(&x, a) {
		d.s.Notes = &x
		return nil
	}
	switch a.Do {
	case desk.NotesStart:
		x = desk.Notes{State: "local", Dir: "~/.local/share/memory-use/notes", Count: 1}
		d.bring(&x, desk.Action{Do: desk.BringLook})
	case desk.NotesUpdate:
		x = *kept(Normal, d.Now())
	case desk.NotesSync:
		x.Problem, x.Waiting, x.Last = "", 0, d.Now()
	case desk.NotesRepos:
		x.Picking, x.Repos = true, []desk.NotesRepo{{Name: "demo/my-notes", Empty: true}, {Name: "demo/website"}, {Name: "demo/recipes"}}
	case desk.NotesNew:
		a.Text = "demo/my-notes"
		fallthrough
	case desk.NotesConnect:
		x.State, x.Repo, x.Last, x.Picking, x.Repos = "synced", a.Text, d.Now(), false, nil
	case desk.NotesStop, desk.NotesCalm:
		x.Doing, x.Code, x.Picking, x.Repos = "", "", false, nil
	}
	d.s.Notes = &x
	return nil
}

func cloneNotes(x *desk.Notes) *desk.Notes {
	if x == nil {
		return nil
	}
	c := *x
	c.Repos, c.Batches = slices.Clone(x.Repos), slices.Clone(x.Batches)
	if x.Import != nil {
		i := *x.Import
		i.Sources, i.Groups, i.Entries, i.Conflicts = slices.Clone(i.Sources), slices.Clone(i.Groups), slices.Clone(i.Entries), slices.Clone(i.Conflicts)
		c.Import = &i
	}
	if x.Recordings != nil {
		r := *x.Recordings
		r.List = slices.Clone(r.List)
		c.Recordings = &r
	}
	return &c
}
