package demo

import (
	"os"
	"time"

	"github.com/leeguooooo/shikigami/app/desk"
)

// others are the chats that can still be covered.
var others = []desk.Chat{
	{ID: "o1", Name: "苏木", App: desk.Lark, Scope: desk.Person},
	{ID: "o2", Name: "纪南风", App: desk.Lark, Scope: desk.Person},
	{ID: "o3", Name: "Mira Okafor", App: desk.Lark, Scope: desk.Person},
	{ID: "o4", Name: "温时雨", App: desk.Lark, Scope: desk.Person},
	{ID: "o5", Name: "年会筹备", App: desk.Lark, Scope: desk.Group},
	{ID: "o6", Name: "星图客户端周会", App: desk.Lark, Scope: desk.Group},
	{ID: "o7", Name: "新人答疑", App: desk.Lark, Scope: desk.Group},
	{ID: "o8", Name: "阿澈", App: desk.WeChat, Scope: desk.Person},
	{ID: "o9", Name: "周末爬山", App: desk.WeChat, Scope: desk.Group},
}

func snapshot(scene Scene, now time.Time) desk.Snapshot {
	ago := func(m int) time.Time { return now.Add(-time.Duration(m) * time.Minute) }
	s := desk.Snapshot{
		Version: "0.27.0", Started: ago(3*24*60 + 75), Checked: now.Add(-12 * time.Second), Healthy: 0.992, WeChatReady: true,
	}
	if scene == Empty {
		s.Healthy, s.Started, s.WeChatReady = 1, ago(4), false
		return s
	}
	s.Asks = []desk.Ask{
		{ID: "a1", From: "星图发布", At: ago(6), CanOpen: true,
			Text: "把星图 v1.8.2 发到生产。\n会重启两台服务，每台约 10 秒，期间请求会自动重试。\n撤回：切回 v1.8.1，大约 1 分钟。"},
		{ID: "a2", From: "对账脚本", At: ago(23), CanOpen: true, To: "对账联调",
			Text: "8 月的流水我这边少了 3 笔，单号发你了。麻烦今天下班前帮忙看下是不是漏推，我好把月报关掉。"},
	}
	s.Chats = []desk.Chat{
		{ID: "c1", Name: "林知夏", App: desk.Lark, Scope: desk.Person, State: desk.Covered, Session: desk.Idle, Trusted: true, Last: ago(2)},
		{ID: "c2", Name: "对账联调", App: desk.Lark, Scope: desk.Group, State: desk.Covered, Followed: true, Session: desk.Working, Review: true, Last: ago(4)},
		{ID: "c3", Name: "星图上线群", App: desk.Lark, Scope: desk.Group, State: desk.Covered, Followed: true, Session: desk.Idle, Last: ago(17)},
		{ID: "c4", Name: "顾北辰", App: desk.Lark, Scope: desk.Person, State: desk.Covered, Session: desk.Idle, Last: ago(41)},
		{ID: "c5", Name: "Theo Lindqvist", App: desk.Lark, Scope: desk.Person, State: desk.Covered, Session: desk.Idle, Last: ago(66)},
		{ID: "c6", Name: "小满", App: desk.WeChat, Scope: desk.Person, State: desk.Covered, Last: ago(88)},
		{ID: "c7", Name: "设计走查", App: desk.Lark, Scope: desk.Group, State: desk.Stuck, Reason: desk.ReasonUnread, Session: desk.Idle, Last: ago(35)},
		{ID: "c8", Name: "登录改造", App: desk.Lark, Scope: desk.Group, State: desk.Stuck, Reason: desk.ReasonOffline, Followed: true, Session: desk.Closed, Last: ago(54)},
		{ID: "c9", Name: "白鹭", App: desk.Lark, Scope: desk.Person, State: desk.Yours, Session: desk.Idle, Last: ago(12)},
		{ID: "c10", Name: "供应商对接", App: desk.Lark, Scope: desk.Group, State: desk.Held, Session: desk.Idle, Last: ago(60 * 5)},
		{ID: "c11", Name: "午饭吃什么", App: desk.WeChat, Scope: desk.Group, State: desk.Off, Last: ago(60 * 27)},
	}
	s.Contacts = []desk.Contact{
		{ID: "me", Name: "我", Me: true, App: desk.Lark},
		{ID: "p1", Name: "林知夏", App: desk.Lark, Trusted: true, Tags: []desk.Tag{{ID: "t1", Text: "同事", Sure: true}}},
		{ID: "p2", Name: "顾北辰", App: desk.Lark, Tags: []desk.Tag{{ID: "t2", Text: "老板", Sure: true}}},
		{ID: "p3", Name: "Theo Lindqvist", App: desk.Lark, Tags: []desk.Tag{{ID: "t3", Text: "客户", Sure: true}}},
		{ID: "p4", Name: "白鹭", App: desk.Lark, Tags: []desk.Tag{{ID: "t4", Text: "同事", Sure: true}, {ID: "t5", Text: "供应商"}}},
		{ID: "p5", Name: "沈砚", App: desk.Lark, Tags: []desk.Tag{{ID: "t6", Text: "下属"}}},
		{ID: "p6", Name: "小满", App: desk.WeChat, Tags: []desk.Tag{{ID: "t7", Text: "朋友", Sure: true}}},
		{ID: "p7", Name: "江迟", App: desk.Lark},
	}
	s.Rules = []desk.TagRule{
		{Tag: "老板", People: 1, Rule: desk.RuleAsks},
		{Tag: "客户", People: 1, Rule: desk.RuleAll},
		{Tag: "同事", People: 2, Rule: desk.RuleOff},
		{Tag: "下属", People: 1, Rule: desk.RuleOff},
		{Tag: "供应商", People: 1, Rule: desk.RuleAsks},
		{Tag: "朋友", People: 1, Rule: desk.RuleOff},
	}
	s.Learning = desk.Learning{On: true, Last: ago(140), Known: 7}
	switch scene {
	case Paused:
		s.Paused = true
	case Trial:
		s.Trial = true
	case Offline:
		s.Fault, s.Checked, s.Healthy = desk.LarkOffline, ago(48), 0.91
	}
	return s
}

// scripts are the sessions that nobody typed in.
var scripts = map[string]bool{"s11": true, "s12": true, "s13": true}

func threads(scene Scene, now time.Time) []desk.Thread {
	if scene == Empty {
		return nil
	}
	home, _ := os.UserHomeDir()
	t := func(id, name, project, dir string, minutes int) desk.Thread {
		return desk.Thread{ID: id, Name: name, Agent: "claude", Project: project, Dir: home + "/code/" + dir, State: desk.Closed, Last: now.Add(-time.Duration(minutes) * time.Minute), Command: "claude --resume " + id}
	}
	open := func(x desk.Thread, state desk.Session, in, chat string) desk.Thread {
		x.State, x.In, x.Chat = state, in, chat
		return x
	}
	const day = 24 * 60
	out := []desk.Thread{
		open(t("s1", "对账脚本", "ledger", "ledger", 4), desk.Working, "Rex", "对账联调"),
		open(t("s2", "星图发布", "starmap", "starmap", 6), desk.Working, "Rex", "星图上线群"),
		open(t("s3", "导出接口分页", "ledger", "ledger", 38), desk.Idle, "Rex", ""),
		t("s4", "登录页改造", "starmap", "starmap-login", 54),
		open(t("s5", "埋点方案", "starmap", "starmap", 60*3), desk.Idle, "iTerm", ""),
		t("s6", "周报草稿", "notes", "notes", 60*20),
		t("s7", "图片压缩选型", "starmap", "starmap", 2*day),
		t("s8", "修复时区错误", "ledger", "ledger", 3*day),
		t("s9", "旧版迁移", "ledger", "ledger-old", 24*day),
		t("s10", "搬家清单", "home", "home", 40*day),
		t("s11", "每日巡检", "ledger", "ledger", 60*5),
		t("s12", "每日巡检", "ledger", "ledger", 29*60),
		t("s13", "生成更新日志", "starmap", "starmap", 4*day),
	}
	out[3].Chat, out[5].Pinned, out[6].Agent, out[8].Missing = "登录改造", true, "codex", true
	return out
}
