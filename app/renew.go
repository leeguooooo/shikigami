package main

import (
	"errors"
	"io/fs"
	"log"
	"os"
	"path/filepath"
	"time"

	"github.com/egoist/mygo"
	"github.com/egoist/mygo/plugins/updater"
)

// The app stays in the menu bar for weeks, and a new version that is
// downloaded runs only when it starts again. So it starts again by itself,
// while nobody is at the Mac: soon when its window is closed, much later when
// it is open, as something may be typed there.
const (
	awayClosed = 5 * time.Minute
	awayOpen   = 2 * time.Hour
)

// inUse is what keeps the app from starting again.
type inUse struct {
	window, panel, pairing bool
	away                   time.Duration
}

func (u inUse) mayRenew() bool {
	if u.panel || u.pairing {
		return false
	}
	if u.window {
		return u.away >= awayOpen
	}
	return u.away >= awayClosed
}

// renewArgs start the new version as this one was left: on its page, with the
// window closed or behind the others.
func renewArgs(page string, window bool) []string {
	args := []string{"-renewed", "closed", "-page", page}
	if window {
		args[1] = "open"
	}
	return args
}

// renew waits for the moment to start the installed version.
func (a *app) renew() {
	for range time.Tick(time.Minute) {
		mygo.RunOnMain(func() {
			u := inUse{window: a.win.IsVisible(), panel: a.panel != nil, away: mygo.Power.IdleTime()}
			if a.host != nil {
				u.pairing = a.host.Status().Asking != nil
			}
			if u.mayRenew() {
				log.Println("update: starting the new version")
				mygo.App.Relaunch(renewArgs(a.m.Page(), u.window)...)
			}
		})
	}
}

// keepIn makes the directory for the app's settings, which mygo does only for
// one it chose itself. first: there are no choices about updates yet.
func keepIn(dir string) (first bool, err error) {
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return false, err
	}
	_, err = os.Stat(filepath.Join(dir, "updater.json"))
	return errors.Is(err, fs.ErrNotExist), nil
}

// updating installs new versions without asking, unless the user chose
// otherwise in the update window.
func (a *app) updating(first bool) {
	if first {
		updater.SetAutomaticDownloads(true)
	}
	waits := false
	updater.OnInstalled(func() {
		if !waits {
			waits = true
			go a.renew()
		}
	})
}
