package link

import (
	"encoding/json"
	"testing"

	"github.com/leeguooooo/shikigami/app/desk"
)

func TestDesktopHistoryWire(t *testing.T) {
	var got desk.HistoryPage
	if err := json.Unmarshal([]byte(`{"total":81,"matters":[{"id":"last"}],"history":{"page":2,"pages":3,"start":"2026-01-01","end":"2026-01-31"}}`), &got); err != nil {
		t.Fatal(err)
	}
	if got.Total != 81 || len(got.Matters) != 1 || got.History == nil || got.History.Pages != 3 || got.History.Page != 2 || got.History.End != "2026-01-31" {
		t.Fatal(got)
	}
	var old desk.HistoryPage
	if err := json.Unmarshal([]byte(`{"total":81,"matters":[{"id":"first"}]}`), &old); err != nil {
		t.Fatal(err)
	}
	if old.History != nil || old.Total != 81 || len(old.Matters) != 1 {
		t.Fatal(old)
	}
}
