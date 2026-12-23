//go:build e2e

package main

import (
	"fmt"
	"os"
	"time"

	"github.com/egoist/mygo"

	// Lets a test drive the app from outside; see docs/plugins/automation.md
	// of mygo.
	_ "github.com/egoist/mygo/plugins/automation"
)

func init() {
	quietly = os.Getenv("SHIKIGAMI_QUIET") != ""
	if quietly {
		stateKey = ""
	}
	if v := os.Getenv("SHIKIGAMI_SIZE"); v != "" {
		_, _ = fmt.Sscanf(v, "%dx%d", &size[0], &size[1])
	}
	if os.Getenv("SHIKIGAMI_PANEL") != "" {
		// Nothing but a click on the icon opens the panel otherwise.
		panelSoon = func(a *app) {
			go func() { time.Sleep(1500 * time.Millisecond); mygo.RunOnMain(a.togglePanel) }()
		}
	}
}
