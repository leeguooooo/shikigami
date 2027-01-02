package view

import (
	"os"
	"testing"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/desk/demo"
	"github.com/leeguooooo/shikigami/app/words"
)

var weChatDiagnostics = []string{"components", "system_authorization", "runtime_custody", "permissions", "service", "identity"}

// Each step of the first use says what it waits for, and has the button that
// leads on. No command is shown.
func TestWeChatSteps(t *testing.T) {
	for _, tag := range words.Tags {
		b := within(t, demo.Normal, setLinks)
		b.speak(tag)
		b.m.toSetting(setLinks)
		b.settle()
		w, a, name := b.m.T.WxSteps, b.m.T.Apps, b.m.T.Net.Apps["wechat"]
		opened, was := "", openLink
		openLink = func(url string) { opened = url }
		steps := map[string][]string{
			"code": {w.Apply, a.SetUp + " " + name}, "renew": {a.SetUp + " " + name}, "copy": {a.SetUp + " " + name},
			"shut": {a.OpenWeChat}, "scan": {w.Stuck, a.OpenWeChat}, "finish": {a.SetUp + " " + name}, "held": nil, "account": {a.SetUp + " " + name}, "repair": {a.SetUp + " " + name},
		}
		for _, step := range weChatDiagnostics {
			steps[step] = []string{a.SetUp + " " + name}
		}
		for step, buttons := range steps {
			b.alter(func(s *desk.Snapshot) {
				s.Apps = []desk.Connection{s.Apps[0], {App: desk.WeChat, State: "signin", How: "a command", Step: step}}
			})
			b.settle()
			if w.At[step] == "" {
				t.Fatalf("%s: nothing said of %s", tag, step)
			}
			b.has(w.At[step])
			if b.tt.HasText("a command") || b.tt.HasText(a.WeChatShut) {
				t.Errorf("%s: %s says the wrong thing", tag, step)
			}
			for _, x := range buttons {
				if at, ok := b.tt.AccessNamed(x); !ok || at.Disabled {
					t.Errorf("%s: %s has no %q", tag, step, x)
				}
			}
			if _, ok := b.tt.AccessNamed(a.OpenWeChat); ok && step == "held" {
				t.Errorf("%s: it can be opened during an upgrade", tag)
			}
			if step == "code" {
				b.click(w.Apply)
				if opened != weChatCode {
					t.Errorf("%s: leads to %q", tag, opened)
				}
			}
			if dir := os.Getenv("SHOTS"); dir != "" && (tag == "zh-Hans" || tag == "zh" || tag == "es") && (step == "code" || step == "scan") {
				shoot(t, dir+"/wx-"+step+"-"+tag+".png", b.tt.Image())
			}
		}
		openLink = was
		b.click(w.Advice)
		b.settle()
		b.has(w.Advised...)
		if dir := os.Getenv("SHOTS"); dir != "" {
			shoot(t, dir+"/wx-advice-"+tag+".png", b.tt.Image())
		}
	}
}

// An upgrade is no fault: the overview says what it is, and asks for nothing.
func TestWeChatHeld(t *testing.T) {
	b := open(t, demo.Normal, pageHome)
	set := func(step string) {
		b.alter(func(x *desk.Snapshot) {
			x.Apps = []desk.Connection{{App: desk.Lark, Connected: true, State: "ready"}, {App: desk.WeChat, Connected: true, State: "signin", Step: step}}
			x.Chats = append(x.Chats, desk.Chat{ID: "w1", Name: "x", App: desk.WeChat, State: desk.Covered})
		})
		b.settle()
	}
	w := b.m.T.WxSteps
	set("held")
	b.has(w.Held)
	if g := b.m.Glance(); g.Trouble || g.Title != w.Held || g.Sub != w.HeldSub || g.Fix != "" {
		t.Errorf("%+v", g)
	}
	if dir := os.Getenv("SHOTS"); dir != "" {
		shoot(t, dir+"/wx-held.png", b.tt.Image())
	}
	for _, step := range weChatDiagnostics {
		set(step)
		x := b.m.trouble()
		if x == nil || x.sub != w.At[step] || x.fix != b.m.T.Apps.SetUp || x.do.Do != desk.Connect || x.do.App != desk.WeChat || x.do.Text != "stuck" {
			t.Errorf("%s: %+v", step, x)
		}
	}
	set("scan")
	if g := b.m.Glance(); !g.Trouble || g.Fix != b.m.T.Apps.OpenWeChat || g.Sub != w.Scan {
		t.Errorf("%+v", g)
	}
	if dir := os.Getenv("SHOTS"); dir != "" {
		shoot(t, dir+"/wx-scan-home.png", b.tt.Image())
	}
}
