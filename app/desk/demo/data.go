package demo

import (
	"os"
	"slices"
	"strings"
	"time"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/words"
)

// others are the chats that can still be covered.
func others(n names) []desk.Chat {
	return []desk.Chat{
		{ID: "o1", Name: n["o1"], App: desk.Lark, Scope: desk.Person, Who: "o1"},
		{ID: "o2", Name: n["o2"], App: desk.Lark, Scope: desk.Person, Who: "o2"},
		{ID: "o3", Name: n["o3"], App: desk.Lark, Scope: desk.Person, Who: "o3"},
		{ID: "o4", Name: n["o4"], App: desk.Lark, Scope: desk.Person, Who: "o4"},
		{ID: "o5", Name: n["o5"], App: desk.Lark, Scope: desk.Group},
		{ID: "o6", Name: n["o6"], App: desk.Lark, Scope: desk.Group},
		{ID: "o7", Name: n["o7"], App: desk.Lark, Scope: desk.Group},
		{ID: "o8", Name: n["o8"], App: desk.WeChat, Scope: desk.Person, Who: "wechat:o8"},
		{ID: "o9", Name: n["o9"], App: desk.WeChat, Scope: desk.Group},
	}
}

func snapshot(scene Scene, now time.Time, lang string) desk.Snapshot {
	n, tags := cast[lang], words.For(lang).PresetTags
	ago := func(m int) time.Time { return now.Add(-time.Duration(m) * time.Minute) }
	s := desk.Snapshot{
		Version: "0.28.0", Started: ago(3*24*60 + 75), Checked: now.Add(-12 * time.Second), Healthy: 0.992, WeChatReady: true,
	}
	s.Apps = []desk.Connection{{App: desk.Lark, Connected: true, State: "ready"}, {App: desk.WeChat, Connected: scene != Empty, State: "ready"}, {App: desk.DingTalk, State: "missing"}, {App: desk.Slack, State: "missing"}, {App: desk.Telegram, State: "missing"}, {App: desk.WhatsApp, State: "missing"}}
	if scene == Empty {
		s.Apps[1].State = "missing"
	}
	s.Receive, s.Aside = receive(s.Apps), []string{}
	s.Mail, s.Delegates, s.Douyin = &desk.Mailbox{Round: round(scene, now, lang)}, []desk.Delegate{}, douyin(scene, now, n)
	s.WeCom, s.Front, s.Memory = wecom(now), offFront(), &desk.Memory{}
	s.Notes = kept(scene, now)
	s.Net, s.Dates, s.Todos = net(scene, now, lang), dates(scene, now, lang), todos(scene, now, lang)
	s.Tools, s.Extras, s.Rex = tools(scene, lang), extras(scene, lang), scene != Fresh
	if s.Made = (&desk.Made{Looked: true, AI: "claude", Here: map[string]string{"ocs": "0.9.4", "claude": "2.1.0", "lark-cli": "1.0.9", "rex": ""}}); scene != Empty && scene != Fresh {
		s.Made.Here["wechat-use"], s.Made.Here["mail-use"], s.Made.Here["memory-use"] = "1.4.0", "1.3.2", "1.4.0"
	}
	s.Notify = &desk.Notify{Decide: desk.OnIsland, Fault: desk.OnIsland, FYI: desk.List, Steady: true, Lark: true, From: 23, To: 8, Allowed: scene != Offline}
	s.Voice = &desk.Voice{State: "off", Found: []desk.FoundVoice{{ID: "a1", Name: "my-voice", Path: "/Users/demo/.claude/skills/my-voice/SKILL.md"}, {ID: "b2", Name: "team-voice", Path: "/Users/demo/.agents/skills/team-voice/SKILL.md"}}}
	s.Pulse = &desk.Pulse{Replied: []desk.Went{{Peer: desk.Peer{App: desk.Lark, Name: n["c1"]}, At: ago(2)}, {Peer: desk.Peer{App: desk.Lark, Name: n["c4"]}, At: ago(41)}}, Today: 12, Busy: 3}
	s.Backup = backup(now)
	s.AI = &desk.AI{On: "claude", Name: "Claude Code", Small: small["claude"], Saves: true, Sorter: &desk.SorterAI{ID: "claude", Name: "Claude Code"}, Sort: "auto", Found: []desk.FoundAI{{ID: "claude", Name: "Claude Code", Ready: true, Offers: offers, Own: "Opus 5.6", Light: small["claude"]}, {ID: "opencode", Name: "OpenCode"}, {ID: "ollama", Name: "Ollama", Ready: true, Models: []string{"qwen3:14b", "gemma3:12b"}}}}
	s.AI.Spent = spent()
	s.Marks, s.Waiting, s.Talk = &desk.Marks{}, []desk.Wait{}, &desk.Assist{Aloud: true}
	if scene == Empty {
		s.Healthy, s.Started, s.WeChatReady = 1, ago(4), false
		return s
	}
	s.Waiting = waitings(scene, now, lang)
	s.Asks = []desk.Ask{
		{ID: "a1", From: n["s2"], At: ago(6), CanOpen: true, CanLater: true,
			Text: n["a1"]},
		{ID: "a2", From: n["s1"], At: ago(23), CanOpen: true, CanLater: true, To: n["c2"], Chat: "c2", Once: true,
			Text: n["a2"]},
		{ID: "a6", From: n["s8"], At: ago(43), CanOpen: true, CanLater: true, Text: n["a6"], Final: n["a6f"]},
		{ID: "a3", From: n["s3"], At: ago(31), CanOpen: true, WaitsFor: n["c1"], Text: n["a3"]},
		{ID: "a4", From: n["s1"], At: ago(140), CanOpen: true, Calm: true, Text: n["a4"]},
		{ID: "a5", From: n["s3"], At: ago(260), CanOpen: true, Calm: true, Text: n["a5"]},
	}
	s.Runs = []desk.PluginRun{
		{ID: "7c1d20aa", Plugin: "crew", Title: n["run1"], State: "accepted", At: ago(12)},
		{ID: "5e0b93f1", Plugin: "crew", Title: n["run2"], State: "completed", At: ago(95)},
	}
	s.Screen = true
	s.Awake = &desk.Awake{}
	s.Blocked = []desk.Halted{{ID: "s3", Name: n["s3"], Text: n["bdt"], At: ago(12)}}
	s.Board = []desk.Pending{
		{ID: "0b1e", What: n["bd1"], Session: "s1", From: n["s1"], Waits: n["c1"], Since: ago(26 * 60), Next: n["bdn"]},
		{What: n["bd2"], Session: "s2", From: n["s2"], Waits: n["c5"], Since: ago(180), Answered: true},
		{ID: "0b3e", What: n["bd3"], Session: "s1", From: n["s1"], Since: ago(40)},
	}
	s.Chats = []desk.Chat{
		{ID: "c1", Name: n["c1"], App: desk.Lark, Scope: desk.Person, State: desk.Covered, Session: desk.Idle, Trusted: true, Last: ago(2), Who: "p1"},
		{ID: "c2", Name: n["c2"], App: desk.Lark, Scope: desk.Group, State: desk.Covered, Followed: true, Session: desk.Working, SessionName: n["s1"], Review: true, Last: ago(4)},
		{ID: "c3", Name: n["c3"], App: desk.Lark, Scope: desk.Group, State: desk.Covered, Followed: true, Session: desk.Idle, SessionName: n["s2"], Last: ago(17)},
		{ID: "c4", Name: n["c4"], App: desk.Lark, Scope: desk.Person, State: desk.Covered, Session: desk.Idle, Last: ago(41), Who: "p2"},
		{ID: "c5", Name: n["c5"], App: desk.Lark, Scope: desk.Person, State: desk.Covered, Session: desk.Idle, Last: ago(66), Who: "p3"},
		{ID: "c6", Name: n["c6"], App: desk.WeChat, Scope: desk.Person, State: desk.Covered, Last: ago(88), Who: "wechat:p6"},
		{ID: "c7", Name: n["c7"], App: desk.Lark, Scope: desk.Group, State: desk.Stuck, Reason: desk.ReasonUnread, Session: desk.Idle, Last: ago(35)},
		{ID: "c8", Name: n["c8"], App: desk.Lark, Scope: desk.Group, State: desk.Stuck, Reason: desk.ReasonOffline, Followed: true, Session: desk.Closed, SessionName: n["s4"], Last: ago(54)},
		{ID: "c9", Name: n["c9"], App: desk.Lark, Scope: desk.Person, State: desk.Yours, Session: desk.Idle, Last: ago(2), Until: now.Add(3 * time.Minute), Who: "p4"},
		{ID: "c10", Name: n["c10"], App: desk.Lark, Scope: desk.Group, State: desk.Held, Session: desk.Idle, Last: ago(60 * 5)},
		{ID: "c11", Name: n["c11"], App: desk.WeChat, Scope: desk.Group, State: desk.Off, Last: ago(60 * 27)},
	}
	usual := map[string]string{
		"en": "One thing at a time, in two or three short lines.\nThe result first, the reason when asked.",
		"ja": "一つの話を短く 2、3 行に分ける。\n結論が先。理由は聞かれたら。",
		"es": "Una cosa por mensaje, en dos o tres líneas.\nPrimero el resultado; el porqué, si preguntan.",
	}[lang]
	if usual == "" {
		usual = "一件事拆成两三条发，不写长段。\n先说结果，对方问了再说原因。\n不用句号结尾，不说「好的收到」。"
	}
	s.Usual = &usual
	endings(&s, lang)
	for i := range s.Chats {
		c := &s.Chats[i]
		if c.Followed {
			c.Limit = &desk.Limit{Free: true}
		} else {
			c.Limit, c.Wish = &desk.Limit{Most: 10}, new(string)
		}
		c.Level, c.Levels = desk.Normal, []desk.Level{desk.Careful, desk.Normal}
		if c.Review {
			c.Level = desk.Careful
		}
		if c.Scope == desk.Group && !c.Followed {
			c.Levels = append(c.Levels, desk.Casual)
			c.Sparing, c.Share = new(bool), &desk.Share{AI: 3, All: 25}
			if c.ID == "c11" {
				c.Share = &desk.Share{AI: 45, All: 112, Much: true}
			}
		}
	}
	manned(&s, now, lang)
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
		{Tag: tags[3], People: 1, Rule: desk.RuleAll, Set: true},
		{Tag: tags[1], People: 2, Rule: desk.RuleOff},
		{Tag: tags[2], People: 1, Rule: desk.RuleOff},
		{Tag: tags[4], People: 1, Rule: desk.RuleAsks, Set: true},
		{Tag: tags[5], People: 1, Rule: desk.RuleOff},
	}
	s.Free = &desk.FreeHand{On: true, Done: 3}
	s.Delegates = []desk.Delegate{{ID: "group:c2", Scope: "group", Name: n["c2"], By: n["s1"], At: ago(3 * 24 * 60), People: []desk.Decider{{ID: "p1", Name: n["c1"]}, {ID: "p2", Name: n["c4"]}}}}
	s.Suggested = []desk.Delegate{{ID: "all", Scope: "all", From: n["s2"], People: []desk.Decider{{ID: "p5", Name: n["p5"]}}}}
	s.Learning = desk.Learning{On: true, Last: ago(140), Known: 7}
	leaves(&s, now)
	switch scene {
	case Paused:
		s.Paused = true
	case Trial:
		s.Trial = true
	case Offline:
		s.Fault, s.Checked, s.Healthy = desk.LarkOffline, ago(48), 0.91
		s.Apps[0].State = "signin"
	case NoLark:
		withoutLark(&s)
	case Fresh:
		withoutLark(&s)
		s.Apps[1] = desk.Connection{App: desk.WeChat, State: "missing"}
		s.Apps[0].State = "missing"
		s.Net.Readings = nil
		s.Chats, s.Contacts, s.Asks, s.Runs, s.Board, s.Blocked, s.Trusts, s.Trial, s.WeChatReady = nil, nil, nil, nil, nil, nil, nil, true, false
	}
	return s
}

// withoutLark takes out all that comes from Lark.
func withoutLark(s *desk.Snapshot) {
	s.Apps[0] = desk.Connection{App: desk.Lark, State: "ready"}
	s.Receive = receive(s.Apps)
	s.Chats = slices.DeleteFunc(s.Chats, func(c desk.Chat) bool { return c.App != desk.WeChat })
	s.Contacts = slices.DeleteFunc(s.Contacts, func(c desk.Contact) bool { return c.App != desk.WeChat && !c.Me })
	s.Asks = slices.DeleteFunc(s.Asks, func(a desk.Ask) bool { return a.To != "" || a.WaitsFor != "" })
	s.Trusts = slices.DeleteFunc(s.Trusts, func(x desk.Trusted) bool { return x.App != desk.WeChat })
	s.Away, s.AwayWith, s.Absent, s.Decide = nil, nil, []desk.Absence{}, nil
	s.Delegates, s.Suggested, s.Learning, s.TrustAll = []desk.Delegate{}, nil, desk.Learning{}, false
	if i := slices.IndexFunc(s.Contacts, func(c desk.Contact) bool { return c.App == desk.WeChat && !c.Me }); i >= 0 {
		who := []desk.Decider{{ID: s.Contacts[i].ID, Name: s.Contacts[i].Name}}
		s.Delegates = []desk.Delegate{{ID: "wechat|project:atlas", Scope: "project", Name: "Atlas", App: desk.WeChat, People: who}}
		s.Suggested = []desk.Delegate{{ID: "wechat|all", Scope: "all", App: desk.WeChat, From: "Atlas", People: who}}
	}
	n := *s.Net
	n.Asks, n.Nicks, n.Org, n.Gone, n.Web = nil, nil, desk.Org{}, nil, desk.Web{}
	n.Doubts, n.Declined = nil, desk.Declined{}
	n.Readings = slices.DeleteFunc(slices.Clone(n.Readings), func(r desk.Reading) bool { return r.App == desk.Lark })
	n.People = slices.DeleteFunc(slices.Clone(n.People), func(k desk.Known) bool {
		return !slices.ContainsFunc(k.Sides, func(x desk.Side) bool { return strings.HasPrefix(x.Key, "wechat:") }) || len(k.Sides) > 1
	})
	n.Heard = slices.DeleteFunc(slices.Clone(n.Heard), func(h desk.Heard) bool { return h.Circle != desk.Life })
	s.Net = &n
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
	out[2].Listening = true
	out[3].Chat, out[5].Pinned, out[6].Agent, out[8].Missing = n["c8"], true, "codex", true
	return out
}

// small is the smaller model of an AI.
var offers = []desk.Offer{{ID: "opus", Name: "Opus 5.6", Kind: "strong"}, {ID: "fable", Name: "Fable 5.2", Kind: "top"}, {ID: "sonnet", Name: "Sonnet 5.6", Kind: "even"}, {ID: "haiku", Name: "Haiku 5.5", Kind: "quick"}}

var small = map[string]string{"codex": "GPT-6.1 Terra", "claude": "Haiku"}
