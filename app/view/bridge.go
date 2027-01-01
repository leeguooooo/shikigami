package view

import (
	"context"
	"encoding/json"
	"errors"
	"time"

	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/icons"
)

// bridge is a tab of Rex on another Mac that the Rex of this one could not show
// yet, and what is in the way: see desk.NoBridge.
type bridge struct {
	tab  desk.FarTab
	name string // of that Mac
	why  desk.NoBridge
}

// rexSettings is the page of Rex on which the user does what is missing.
const rexSettings = "rex://settings"

// bridgeAgain is how long it takes until the tab is tried again while the user
// does something about it.
var bridgeAgain = 4 * time.Second

// showHere has the Rex of this Mac show a tab of the one that is looked at.
func (m *Model) showHere(tab desk.FarTab) {
	m.root().cross(&bridge{tab: tab, name: ui.Untrack(m.name)})
}

// cross tries it. What only the user can change is said in a window, and as long
// as that is open the tab is tried again by itself.
func (m *Model) cross(b *bridge) {
	text, err := json.Marshal(b.tab)
	if err != nil {
		m.fail(err)
		return
	}
	waits := m.bridge.Peek() == b
	go func() {
		_, err := m.svc.Do(context.Background(), desk.Action{Do: desk.ShowFarTab, Text: string(text)})
		m.post(func() {
			if waits && m.bridge.Peek() != b {
				return // closed meanwhile
			}
			var no *desk.NoBridge
			if !errors.As(err, &no) {
				m.bridge.Set(nil)
				if err != nil {
					m.fail(err)
				}
				return
			}
			t := m.T.Macs
			switch no.Why {
			case "norex":
				m.bridge.Set(nil)
				m.say(ui.Toast{Title: t.NoRexHere(b.name)})
				return
			case "unsure":
				m.bridge.Set(nil)
				m.say(ui.Toast{Title: t.RexUnsure, Timeout: 20 * time.Second})
				return
			}
			next := &bridge{tab: b.tab, name: b.name, why: *no}
			next.tab.Join = "" // a yes is for one try
			if waits && next.why == b.why && b.tab.Join == "" {
				next = b
			}
			m.bridge.Set(next)
			time.AfterFunc(bridgeAgain, func() {
				m.post(func() {
					if m.bridge.Peek() == next {
						m.cross(next)
					}
				})
			})
		})
	}()
}

// addHost is the user's yes to that Mac becoming a host of their Rex.
func (m *Model) addHost(b *bridge) {
	yes := *b
	yes.tab.Join = b.name
	m.bridge.Set(&yes)
	m.cross(&yes)
}

// bridgeDialog says what is in the way, with the way out of it.
func (m *Model) bridgeDialog() {
	ui.DialogFor(m.bridge, func(b *bridge, panel ui.Element) {
		t := m.T.Macs
		title, body := t.RexApart(b.name), t.RexApartSub(b.name)
		switch {
		case b.why.Why == "blocked":
			title, body = t.RexShut, t.RexShutSub
		case b.why.Can:
			body = t.RexJoinSub(b.name)
		}
		panel.Label(title).Style(s.Width(440), s.Padding(24), s.Radius(14))
		ui.Column().Style(s.Gap(10)).Children(func() {
			ui.Text(title).Style(heading)
			ui.Text(body).Style(normal, s.TextColor(s.Palette.TextMuted))
			ui.Row().Style(s.Gap(8), s.Align(s.Center), s.Justify(s.End), s.Margin(8, 0, 0, 0)).Children(func() {
				if b.tab.Join != "" {
					ui.Spinner().Style(s.Width(16), s.Height(16))
				}
				button(m.T.Cancel, nil, plain, func() { m.bridge.Set(nil) }).Focus()
				switch {
				case b.tab.Join != "":
				case b.why.Can:
					button(t.RexJoin, nil, primary, func() { m.addHost(b) })
				default:
					button(t.RexSettings, icons.ExternalLink, primary, func() { openLink(rexSettings) })
				}
			})
		})
	})
}
