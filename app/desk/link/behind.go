package link

import (
	"context"
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"slices"
	"strings"
	"time"

	"github.com/leeguooooo/shikigami/app/desk"
)

// Wants is the oldest shikigami that has all that this app shows. An older one
// answers, but pages stay empty or fall back to what they were long ago, so it
// is brought up to date. It is the highest one that CHANGELOG.md needs.
const Wants = "0.109.0"

const (
	renewWithin = 10 * time.Minute
	// renewAgain is the pause before the next try without being asked.
	renewAgain = 6 * time.Hour
)

// behind says how a snapshot of this version stands, and begins to renew an old
// shikigami when that may happen without asking. c.mu is held.
func (c *Client) behind(version string) desk.Behind {
	if c.Dial != nil {
		return desk.UpToDate
	}
	if !desk.Older(version, Wants) {
		c.catchUp(version)
		return desk.UpToDate
	}
	if !c.renewing && c.Renews != nil && c.Renews() && time.Since(c.renewed) >= renewAgain {
		c.renewing, c.renewed = true, time.Now()
		go func() { _ = c.fetch(context.Background()) }()
	}
	switch {
	case c.renewing:
		return desk.Renewing
	case c.newest && time.Since(c.renewed) < renewAgain:
		return desk.NoNewer
	}
	return desk.Old
}

// renew is the user's word to do it now.
func (c *Client) renew(ctx context.Context) error {
	c.mu.Lock()
	busy := c.renewing
	c.renewing, c.renewed = true, time.Now()
	c.mu.Unlock()
	if busy {
		return nil
	}
	c.set(func() { c.mark(desk.Renewing) })
	return c.fetch(ctx)
}

// fetch installs the shikigami that came with this app, or else the newest
// release with shikigami's own installer. Either moves the services to it. Then
// the child starts from it.
func (c *Client) fetch(ctx context.Context) error {
	ctx, cancel := context.WithTimeout(ctx, renewWithin)
	defer cancel()
	how, err := c.Locate()
	if err == nil && c.replace(ctx, how, false) != nil {
		err = how.command(ctx, "upgrade").Run()
	}
	// The newest there is may still be older than this app wants: one that was
	// taken back, or one that is not out for Homebrew yet.
	var exit *exec.ExitError
	later := errors.As(err, &exit) && exit.ExitCode() == otherRuns
	c.set(func() {
		c.renewing, c.newest = false, err == nil || later
		c.mark(desk.Old) // until the new one says its version
		if err == nil && c.cut != nil {
			c.cut()
		}
	})
	return err
}

// Update installs the newest shikigami when there is one, as the user asked.
// The child ends by itself once its program was replaced.
func (c *Client) Update(ctx context.Context) error {
	c.mu.Lock()
	busy := c.renewing
	c.mu.Unlock()
	if busy {
		return nil
	}
	how, err := c.Locate()
	if err != nil {
		return err
	}
	ctx, cancel := context.WithTimeout(ctx, renewWithin)
	defer cancel()
	err = how.command(ctx, "upgrade").Run()
	var exit *exec.ExitError
	if errors.As(err, &exit) && exit.ExitCode() == otherRuns {
		return nil // it is under way already
	}
	return err
}

// otherRuns is how shikigami ends while another update of it runs.
const otherRuns = 75

// Home is where shikigami keeps what the user chose.
func (c *Client) Home() string {
	how, err := c.Locate()
	if err != nil {
		how.Env = os.Environ()
	}
	for _, x := range slices.Backward(how.Env) { // the last one counts
		if dir, ok := strings.CutPrefix(x, "SHIKIGAMI_HOME="); ok && dir != "" {
			return dir
		}
	}
	home, _ := os.UserHomeDir()
	return filepath.Join(home, ".shikigami")
}

// mark puts it on what shows now. c.mu is held.
func (c *Client) mark(b desk.Behind) {
	if c.snap == nil || c.snap.Behind == desk.UpToDate {
		return
	}
	s := *c.snap
	s.Behind = b
	c.snap = &s
}
