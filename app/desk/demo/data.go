package demo

import (
	"os"
	"time"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/words"
)

// others are the chats that can still be covered.
func others(n names) []desk.Chat {
	return []desk.Chat{
		{ID: "o1", Name: n["o1"], App: desk.Lark, Scope: desk.Person},
		{ID: "o2", Name: n["o2"], App: desk.Lark, Scope: desk.Person},
		{ID: "o3", Name: n["o3"], App: desk.Lark, Scope: desk.Person},
		{ID: "o4", Name: n["o4"], App: desk.Lark, Scope: desk.Person},
		{ID: "o5", Name: n["o5"], App: desk.Lark, Scope: desk.Group},
		{ID: "o6", Name: n["o6"], App: desk.Lark, Scope: desk.Group},
		{ID: "o7", Name: n["o7"], App: desk.Lark, Scope: desk.Group},
		{ID: "o8", Name: n["o8"], App: desk.WeChat, Scope: desk.Person},
		{ID: "o9", Name: n["o9"], App: desk.WeChat, Scope: desk.Group},
	}
}

func snapshot(scene Scene, now time.Time, lang string) desk.Snapshot {
	n, tags := cast[lang], words.For(lang).PresetTags
	ago := func(m int) time.Time { return now.Add(-time.Duration(m) * time.Minute) }
	s := desk.Snapshot{
		Version: "0.27.0", Started: ago(3*24*60 + 75), Checked: now.Add(-12 * time.Second), Healthy: 0.992, WeChatReady: true,
	}
	s.Mail, s.Delegates = &desk.Mailbox{}, []desk.Delegate{}
	if scene == Empty {
		s.Healthy, s.Started, s.WeChatReady = 1, ago(4), false
		return s
	}
	s.Asks = []desk.Ask{
		{ID: "a1", From: n["s2"], At: ago(6), CanOpen: true, CanLater: true,
			Text: n["a1"]},
		{ID: "a2", From: n["s1"], At: ago(23), CanOpen: true, CanLater: true, To: n["c2"],
			Text: n["a2"]},
		{ID: "a3", From: n["s3"], At: ago(31), CanOpen: true, WaitsFor: n["c1"], Text: n["a3"]},
	}
	s.Chats = []desk.Chat{
		{ID: "c1", Name: n["c1"], App: desk.Lark, Scope: desk.Person, State: desk.Covered, Session: desk.Idle, Trusted: true, Last: ago(2)},
		{ID: "c2", Name: n["c2"], App: desk.Lark, Scope: desk.Group, State: desk.Covered, Followed: true, Session: desk.Working, Review: true, Last: ago(4)},
		{ID: "c3", Name: n["c3"], App: desk.Lark, Scope: desk.Group, State: desk.Covered, Followed: true, Session: desk.Idle, Last: ago(17)},
		{ID: "c4", Name: n["c4"], App: desk.Lark, Scope: desk.Person, State: desk.Covered, Session: desk.Idle, Last: ago(41)},
		{ID: "c5", Name: n["c5"], App: desk.Lark, Scope: desk.Person, State: desk.Covered, Session: desk.Idle, Last: ago(66)},
		{ID: "c6", Name: n["c6"], App: desk.WeChat, Scope: desk.Person, State: desk.Covered, Last: ago(88)},
		{ID: "c7", Name: n["c7"], App: desk.Lark, Scope: desk.Group, State: desk.Stuck, Reason: desk.ReasonUnread, Session: desk.Idle, Last: ago(35)},
		{ID: "c8", Name: n["c8"], App: desk.Lark, Scope: desk.Group, State: desk.Stuck, Reason: desk.ReasonOffline, Followed: true, Session: desk.Closed, Last: ago(54)},
		{ID: "c9", Name: n["c9"], App: desk.Lark, Scope: desk.Person, State: desk.Yours, Session: desk.Idle, Last: ago(12)},
		{ID: "c10", Name: n["c10"], App: desk.Lark, Scope: desk.Group, State: desk.Held, Session: desk.Idle, Last: ago(60 * 5)},
		{ID: "c11", Name: n["c11"], App: desk.WeChat, Scope: desk.Group, State: desk.Off, Last: ago(60 * 27)},
	}
	s.Contacts = []desk.Contact{
		{ID: "me", Name: n["me"], Me: true, App: desk.Lark},
		{ID: "p1", Name: n["c1"], App: desk.Lark, Trusted: true, Tags: []desk.Tag{{ID: "t1", Text: tags[1], Sure: true}}},
		{ID: "p2", Name: n["c4"], App: desk.Lark, Tags: []desk.Tag{{ID: "t2", Text: tags[0], Sure: true}}},
		{ID: "p3", Name: n["c5"], App: desk.Lark, Tags: []desk.Tag{{ID: "t3", Text: tags[3], Sure: true}}},
		{ID: "p4", Name: n["c9"], App: desk.Lark, Tags: []desk.Tag{{ID: "t4", Text: tags[1], Sure: true}, {ID: "t5", Text: tags[4]}}},
		{ID: "p5", Name: n["p5"], App: desk.Lark, Tags: []desk.Tag{{ID: "t6", Text: tags[2]}}},
		{ID: "p6", Name: n["c6"], App: desk.WeChat, Tags: []desk.Tag{{ID: "t7", Text: tags[5], Sure: true}}},
		{ID: "p7", Name: n["p7"], App: desk.Lark},
	}
	left := func(h int) time.Time { return now.Add(time.Duration(h)*time.Hour + time.Minute) }
	s.Mail.Items = []desk.Mail{
		{ID: "m1", Subject: n["m1"], Who: "nora@example.com", Owner: "s1", From: n["s1"], CanOpen: true, Until: left(21), Last: ago(14), Answers: 2},
		{ID: "m2", Subject: n["m2"], Who: "venue@example.org", Owner: "s6", From: n["s6"], Until: left(24 * 5), Once: true},
		{ID: "m3", New: true, Subject: n["m3"], Who: "@example.net", Owner: "s3", From: n["s3"], CanOpen: true, Until: left(24 * 3)},
	}
	if scene == Offline {
		s.Mail.Trouble = "unread"
	} else if scene == Paused {
		s.Mail.Trouble = "stopped"
	}
	s.Rules = []desk.TagRule{
		{Tag: tags[0], People: 1, Rule: desk.RuleAsks},
		{Tag: tags[3], People: 1, Rule: desk.RuleAll},
		{Tag: tags[1], People: 2, Rule: desk.RuleOff},
		{Tag: tags[2], People: 1, Rule: desk.RuleOff},
		{Tag: tags[4], People: 1, Rule: desk.RuleAsks},
		{Tag: tags[5], People: 1, Rule: desk.RuleOff},
	}
	s.Free = &desk.FreeHand{On: true, Done: 3}
	s.Delegates = []desk.Delegate{{ID: "group:c2", Scope: "group", Name: n["c2"], People: []desk.Decider{{ID: "p1", Name: n["c1"]}, {ID: "p2", Name: n["c4"]}}}}
	s.Suggested = []desk.Delegate{{ID: "all", Scope: "all", From: n["s2"], People: []desk.Decider{{ID: "p5", Name: n["p5"]}}}}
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

func threads(scene Scene, now time.Time, n names) []desk.Thread {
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
		open(t("s1", n["s1"], "ledger", "ledger", 4), desk.Working, "Rex", n["c2"]),
		open(t("s2", n["s2"], "starmap", "starmap", 6), desk.Working, "Rex", n["c3"]),
		open(t("s3", n["s3"], "ledger", "ledger", 38), desk.Idle, "Rex", ""),
		t("s4", n["s4"], "starmap", "starmap-login", 54),
		open(t("s5", n["s5"], "starmap", "starmap", 60*3), desk.Waiting, "iTerm", ""),
		t("s6", n["s6"], "notes", "notes", 60*20),
		t("s7", n["s7"], "starmap", "starmap", 2*day),
		t("s8", n["s8"], "ledger", "ledger", 3*day),
		t("s9", n["s9"], "ledger", "ledger-old", 24*day),
		t("s10", n["s10"], "home", "home", 40*day),
		t("s11", n["s11"], "ledger", "ledger", 60*5),
		t("s12", n["s11"], "ledger", "ledger", 29*60),
		t("s13", n["s13"], "starmap", "starmap", 4*day),
	}
	out[3].Chat, out[5].Pinned, out[6].Agent, out[8].Missing = n["c8"], true, "codex", true
	return out
}
