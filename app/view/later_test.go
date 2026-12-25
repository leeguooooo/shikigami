package view

import (
	"testing"
	"time"

	"github.com/leeguooooo/shikigami/app/desk"
)

// A request that was put off stays on the page and no longer counts.
func TestAskLater(t *testing.T) {
	now := time.Now()
	asks := []desk.Ask{{ID: "a"}, {ID: "b", Later: now.Add(time.Hour)}, {ID: "c", Left: true}, {ID: "d", WaitsFor: "Kit"}}
	if got := due(asks); len(got) != 1 || got[0].ID != "a" || len(asks) != 4 || asks[1].ID != "b" {
		t.Fatal(got, asks)
	}
}

// Sessions that wait for the user come first, whatever their project and also when pinned.
func TestWaitingFirst(t *testing.T) {
	now := time.Now()
	items := []desk.Thread{
		{ID: "1", Project: "p", State: desk.Working, Last: now},
		{ID: "2", Project: "q", State: desk.Closed, Pinned: true, Last: now},
		{ID: "3", Project: "p", State: desk.Waiting, Pinned: true, Last: now.Add(-30 * 24 * time.Hour)},
	}
	got := fold(items, now, false, nil)
	if len(got) != 3 || got[0].name != waitingGroup || got[0].shown[0].ID != "3" || got[1].name != pinnedGroup || got[2].name != "p" {
		t.Fatal(got)
	}
}
