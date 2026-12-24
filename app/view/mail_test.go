package view

import (
	"testing"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/desk/demo"
)

func TestMail(t *testing.T) {
	b := open(t, demo.Paused, pageMail)
	for _, s := range []string{"九月报价单", "和 nora@example.com 的邮件 · 来了 2 封，最近一封 14 分钟前", "叫醒「对账脚本」 · 再等 21 小时", "和 venue@example.org 的邮件 · 还没有回信", "@example.net 发来的、标题有「发票」的新邮件", "叫醒「周报草稿」 · 再等 5 天，来一封就停"} {
		if !b.tt.HasText(s) {
			t.Errorf("%s is missing: %q", s, b.tt.Texts())
		}
	}
	b.click("开始查")
	if b.m.snap.Peek().Mail.Trouble != "" || b.tt.HasText("现在没有在查新邮件") {
		t.Error("still stopped")
	}
	b.click("不等了… 九月报价单")
	q := b.m.question.Peek()
	if q == nil || q.Action.Do != desk.Unwatch || len(b.m.snap.Peek().Mail.Items) != 3 {
		t.Fatalf("%+v", q)
	}
	b.click("不等了")
	if len(b.m.snap.Peek().Mail.Items) != 2 || b.tt.HasText("九月报价单") {
		t.Errorf("still waits: %q", b.tt.Texts())
	}
}

// A service from before this has no page for it.
func TestNoMailPage(t *testing.T) {
	b := open(t, demo.Normal, pageHome)
	if !b.tt.HasText("邮件") {
		t.Error("no page for the mails")
	}
	x := b.m.snap.Peek()
	x.Mail = nil
	b.m.snap.Set(x)
	if b.tt.HasText("邮件") {
		t.Error("a page with nothing behind it")
	}
}
