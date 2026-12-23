//go:build e2e

package main

import (
	"os"
	"time"

	"github.com/egoist/mygo"
	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"

	// Lets a test drive the app from outside; see docs/plugins/automation.md
	// of mygo.
	_ "github.com/egoist/mygo/plugins/automation"
)

func init() {
	// The simulator has no camera: this is what it would see.
	link := os.Getenv("SHIKIGAMI_LINK")
	if link == "" {
		return
	}
	scan = func(_ *mygo.Window, found func(string)) (show, stop func(), err error) {
		timer := time.AfterFunc(3*time.Second, func() { mygo.RunOnMain(func() { found(link) }) })
		return func() { ui.Box().Style(s.Grow(1)) }, func() { timer.Stop() }, nil
	}
}
