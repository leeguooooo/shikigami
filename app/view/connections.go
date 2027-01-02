package view

import (
	"fmt"
	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"
	"github.com/leeguooooo/shikigami/app/desk"
	"reflect"
)

func (m *Model) contactContext(now func() desk.Known, visit func(string)) {
	type summary struct {
		Hints []desk.CircleHint
		Pair  *desk.KinPair
	}
	ui.DynamicOnFunc(func() summary {
		p := now()
		return summary{p.CircleHints, p.KinPair}
	}, func(x summary) {
		t := m.T.Connections()
		if len(x.Hints) > 0 {
			ui.Column().Style(s.Margin(12, 0, 0, 0), s.Gap(6), s.NoShrink(true)).Children(func() {
				ui.Text(t.Hints).Style(small)
				ui.Row().Style(s.Wrap(true), s.Gap(6)).Children(func() {
					for _, hint := range x.Hints {
						label := t.Topics[hint.Kind]
						if label == "" || hint.Count < 1 {
							continue
						}
						if hint.Count > 1 {
							label = fmt.Sprintf("%s × %d", label, hint.Count)
						}
						pill(label, toneQuiet)
					}
				})
			})
		}
		pair := x.Pair
		if pair == nil {
			return
		}
		answer := func(value string) func() {
			return func() {
				a := desk.Action{Do: desk.NoteKin, ID: pair.Ref, Text: value, Name: pair.Name}
				if onPhone {
					m.phoneEdit(a)
				} else {
					m.Do(a)
				}
			}
		}
		ui.Column().Style(s.Background(quiet), s.Radius(10), s.Margin(12, 0, 0, 0), s.Padding(10, 12), s.Gap(5), s.NoShrink(true)).Children(func() {
			if pair.State == "ask" {
				ui.Text(t.Ask(pair.Role, pair.Other, pair.Name)).Style(normal)
			} else if pair.State == "yes" {
				ui.Text(dotted(t.Spouse, pair.Other)).Style(small)
			} else {
				ui.Text(t.Rejected).Style(small)
			}
			ui.Row().Style(s.Gap(6), s.Align(s.Center), s.Wrap(true)).Children(func() {
				if visit != nil {
					button(pair.Name, nil, bare, func() { visit(pair.ID) })
				} else {
					ui.Text(pair.Name).Style(strong, oneLine, s.MinWidth(0))
				}
				ui.Spacer()
				ui.Show(func() bool { return !m.locked.Get() && (!onPhone || m.snap.Get().PhoneEdit) }, func() {
					if pair.State == "ask" {
						button(m.T.Net.Yes, nil, plain, answer("yes"))
						button(m.T.Net.No, nil, plain, answer("no"))
					} else {
						button(t.Reset, nil, bare, answer("reset"))
					}
				})
			})
		})
	}, func(a, b summary) bool { return reflect.DeepEqual(a, b) })
}

func (m *Model) sharedTopic(k desk.Known, query string) bool {
	if len(k.CircleHints) == 0 || query == "" {
		return false
	}
	topics := m.T.Connections().Topics
	for _, h := range k.CircleHints {
		if matches(topics[h.Kind], query) {
			return true
		}
		switch h.Kind {
		case "family":
			if matches("亲戚群 家庭群 家族群 family", query) {
				return true
			}
		case "gaming":
			if matches("游戏群 开黑群 gaming games", query) {
				return true
			}
		case "primaryClass":
			if matches("小学同学群 小学群 primary school classmates", query) {
				return true
			}
		}
	}
	return false
}
