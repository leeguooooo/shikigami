package main

import (
	"os"
	"path/filepath"
	"slices"
	"testing"
	"time"
)

func TestMayRenew(t *testing.T) {
	for _, c := range []struct {
		name string
		use  inUse
		want bool
	}{
		{"closed, somebody at the Mac", inUse{away: time.Minute}, false},
		{"closed, nobody there", inUse{away: 6 * time.Minute}, true},
		{"open, away for a coffee", inUse{window: true, away: 20 * time.Minute}, false},
		{"open, over night", inUse{window: true, away: 3 * time.Hour}, true},
		{"the panel is open", inUse{panel: true, away: 3 * time.Hour}, false},
		{"a phone waits to be let in", inUse{pairing: true, away: 3 * time.Hour}, false},
	} {
		if got := c.use.mayRenew(); got != c.want {
			t.Errorf("%s: %v", c.name, got)
		}
	}
}

func TestRenewArgs(t *testing.T) {
	if got := renewArgs("mail", true); !slices.Equal(got, []string{"-renewed", "open", "-page", "mail"}) {
		t.Error(got)
	}
	if got := renewArgs("home", false); got[1] != "closed" {
		t.Error(got)
	}
}

func TestKeepIn(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "a", "Shikigami")
	if first, err := keepIn(dir); err != nil || !first {
		t.Fatal(first, err)
	}
	if err := os.WriteFile(filepath.Join(dir, "updater.json"), []byte("{}"), 0o644); err != nil {
		t.Fatal(err)
	}
	if first, err := keepIn(dir); err != nil || first {
		t.Fatal(first, err)
	}
}
