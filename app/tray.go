package main

import (
	"bytes"
	"fmt"
	"image/png"

	"github.com/egoist/mygo"
	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"

	"github.com/leeguooooo/shikigami/app/icons"
	"github.com/leeguooooo/shikigami/app/view"
)

// mark draws the fox's head for the menu bar, which tints it: faint while
// nothing is answered.
func mark(faint bool) []byte {
	ink := s.RGB(0, 0, 0)
	if faint {
		ink = s.RGBA(0, 0, 0, 0.4)
	}
	img := ui.Render(func() {
		ui.Current().Root().Style(s.Background(s.Transparent), s.Align(s.Center), s.Justify(s.Center))
		ui.Icon(icons.Head).Style(s.Width(17), s.Height(17), s.TextColor(ink))
	}, 18, 18, 2)
	var b bytes.Buffer
	_ = png.Encode(&b, img)
	return b.Bytes()
}

func (a *app) icon() (err error) {
	a.tray, err = mygo.NewTray(mygo.TrayOptions{ID: "status", Icon: mark(false), IconIsTemplate: true, ToolTip: a.t.AppName})
	if err != nil {
		return err
	}
	a.tray.OnClick(a.togglePanel)
	a.tray.OnRightClick(func() {
		if a.panel != nil {
			a.panel.Close()
		}
		label := a.t.PauseAll
		if a.shown.Paused {
			label = a.t.ResumeAll
		}
		a.tray.SetMenu(mygo.NewMenu([]*mygo.MenuItem{
			{Label: label, Disabled: !a.shown.Ready, Click: func(*mygo.MenuItem, *mygo.Window) { a.m.Toggle() }},
			{Label: a.t.OpenApp, Click: func(*mygo.MenuItem, *mygo.Window) { a.open() }},
			mygo.Separator(),
			{Label: a.t.Quit, Click: func(*mygo.MenuItem, *mygo.Window) { mygo.App.Quit() }},
		}))
		defer a.tray.SetMenu(nil)
		a.tray.PopUpMenu()
	})
	a.show(a.shown)
	return nil
}

// show says in the menu bar how things are: how many requests wait, or that
// something is wrong.
func (a *app) show(g view.Glance) {
	a.shown = g
	if a.tray == nil {
		return
	}
	title, label := "", a.t.OnDuty
	switch {
	case g.Trouble:
		title, label = "!", a.t.FaultTitle
	case g.Paused:
		label = a.t.PausedAll
	}
	if g.Asks > 0 && !g.Trouble {
		title = fmt.Sprint(g.Asks)
		label += "，" + title + " 件" + a.t.Waiting
	}
	_ = a.tray.SetIcon(mark(g.Paused || g.Trouble || !g.Ready), true)
	a.tray.SetTitle(title)
	a.tray.SetToolTip(a.t.AppName + "：" + label)
	a.tray.SetAccessibilityLabel(a.t.AppName + "，" + label)
}

func (a *app) togglePanel() {
	if a.panel != nil {
		a.panel.Close()
		return
	}
	a.panel = mygo.NewFlyout(mygo.FlyoutOptions{
		Tray: a.tray, Placement: mygo.PlacementBottom, Gap: 4, FitContent: true,
		Width: 320, Height: 300, MinWidth: 320, MaxWidth: 320, MaxHeight: 560,
		Focusable: !quietly, Shadow: true, Popover: true,
		Content: ui.View(a.m.Panel(a.open, mygo.App.Quit)),
	})
	a.panel.OnClosed(func() { a.panel = nil })
}
