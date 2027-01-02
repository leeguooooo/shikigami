package view

import (
	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/icons"
)

const weChatReport = "https://ithome.com/1/036/601.htm"

// weChatCode is the bot that activation codes are asked of.
const weChatCode = "https://t.me/WechatCliBot"

// These diagnostics need setup even when the dedicated WeChat can be opened.
func weChatNeedsSetup(step string) bool {
	switch step {
	case "components", "system_authorization", "runtime_custody", "permissions", "service", "identity":
		return true
	}
	return false
}

func weChatSetupAction() desk.Action {
	return desk.Action{Do: desk.Connect, App: desk.WeChat, Text: "stuck"}
}

// weChatHeld tells that replies in WeChat wait for the end of an upgrade.
func (m *Model) weChatHeld() bool {
	c := find(m.snap.Get().Apps, func(c desk.Connection) bool { return c.App == desk.WeChat })
	return c.Connected && c.Step == "held" && m.looksAfter(desk.WeChat)
}

// advice is how to use WeChat and what remains of the risk, for whoever wants
// to read it again.
func (m *Model) advice() {
	t, open := m.T.WxSteps, ui.NewSignal(false)
	usable := func() bool {
		c := find(m.snap.Get().Apps, func(c desk.Connection) bool { return c.App == desk.WeChat })
		return c.State != "unfit" && c.State != "skipped"
	}
	ui.Show(usable, func() {
		ui.Column().Style(s.Padding(0, 16, 12, 60), s.Gap(8), s.Align(s.Start)).Children(func() {
			button(t.Advice, nil, bare, func() { open.Set(!open.Peek()) })
			ui.Show(open.Get, func() {
				for _, x := range t.Advised {
					ui.Row().Style(s.Gap(8), s.Align(s.Start)).Children(func() {
						ui.Text("·").Style(small, s.NoShrink(true))
						ui.Text(x).Style(small, s.Grow(1), s.MinWidth(0))
					})
				}
			})
		})
	})
}

// weChatNews tells once what WeChat announced. Whoever connects it now reads
// that before.
func (m *Model) weChatNews() {
	t := m.T.WxNews
	ui.Show(func() bool { return m.snap.Get().WeChatNews }, func() {
		ui.Column().Style(card, s.Padding(16, 18), s.Gap(12)).Children(func() {
			ui.Row().Style(s.Gap(14), s.Align(s.Start)).Children(func() {
				glyph(icons.CircleAlert, toneWait, 40)
				ui.Column().Style(s.Grow(1), s.Basis(0), s.MinWidth(0), s.Gap(4)).Children(func() {
					ui.Text(t.Title).Style(heading)
					ui.Text(t.Text).Style(small)
				})
			})
			ui.Row().Style(s.Gap(8), s.Align(s.Center), s.Wrap(true), s.Justify(s.End)).Children(func() {
				button(t.Look, icons.ExternalLink, bare, func() { openLink(weChatReport) })
				button(t.OK, nil, plain, func() { m.Do(desk.Action{Do: desk.WeChatSeen}) }).Disabled(m.locked)
			})
		})
	})
}
