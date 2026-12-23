// Package view is the app's interface. It knows the service only as a
// desk.Service.
package view

import (
	"context"
	"slices"
	"time"

	"github.com/egoist/mygo/ui"
	"github.com/egoist/mygo/ui/command"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/words"
)

type phase int

const (
	loading phase = iota
	ready
	failed
)

const (
	pageHome     = "home"
	pageChats    = "chats"
	pageSessions = "sessions"
	pagePeople   = "people"
	pageSettings = "settings"
)

// Model is what the windows show. It lives on the main thread.
type Model struct {
	svc desk.Service
	T   *words.Text
	// post runs a function on the main thread.
	post func(func())

	snap  *ui.Signal[desk.Snapshot]
	phase *ui.Signal[phase]
	now   *ui.Signal[time.Time]
	// undone counts what was asked for and did not happen, for switches to
	// go back.
	undone *ui.Signal[int]

	page      *ui.Signal[string]
	peopleTab *ui.Signal[int]

	question *ui.Signal[*desk.Question]
	sending  *ui.Signal[bool]
	agreed   bool // the question closed because it was agreed to
	finding  *command.State

	// Look chosen in the settings: 0 the system's, 1 light, 2 dark.
	Appearance *ui.Signal[int]
	// say shows a message in the main window.
	say func(ui.Toast)
	// Demo: the data is made up.
	Demo bool

	stop   func()
	cancel context.CancelFunc
}

func NewModel(svc desk.Service, t *words.Text, post func(func())) *Model {
	return &Model{
		svc: svc, T: t, post: post,
		snap: ui.NewSignalFunc(desk.Snapshot{}, nil), phase: ui.NewSignal(loading), now: ui.NewSignal(time.Now()), undone: ui.NewSignal(0),
		page: ui.NewSignal(pageHome), peopleTab: ui.NewSignal(0),
		question: ui.NewSignal[*desk.Question](nil), sending: ui.NewSignal(false), finding: command.NewState(),
		Appearance: ui.NewSignal(0), say: func(ui.Toast) {},
	}
}

// Start reads the service, and again whenever it changes.
func (m *Model) Start() {
	m.stop = m.svc.Watch(func() { m.post(m.load) })
	m.load()
}

func (m *Model) Stop() {
	if m.stop != nil {
		m.stop()
	}
	if m.cancel != nil {
		m.cancel()
	}
}

// Reload shows the wait again and reads anew.
func (m *Model) Reload() {
	m.phase.Set(loading)
	m.load()
}

func (m *Model) load() {
	if m.cancel != nil {
		m.cancel()
	}
	ctx, cancel := context.WithCancel(context.Background())
	m.cancel = cancel
	go func() {
		got, err := m.svc.Load(ctx)
		if ctx.Err() != nil {
			return
		}
		m.post(func() {
			if ctx.Err() != nil {
				return
			}
			if err != nil {
				m.phase.Set(failed)
				return
			}
			m.now.Set(time.Now())
			m.snap.Set(got)
			m.phase.Set(ready)
		})
	}()
}

// Tick moves the times shown on.
func (m *Model) Tick() { m.now.Set(time.Now()) }

// Do asks the service to act. It answers with the question to ask first, or
// is done.
func (m *Model) Do(a desk.Action) {
	go func() {
		q, err := m.svc.Do(context.Background(), a)
		m.post(func() {
			switch {
			case err != nil:
				m.fail(m.T.Failed)
			case q != nil:
				m.agreed = false
				m.question.Set(q)
			default:
				m.done(a)
			}
		})
	}()
}

func (m *Model) confirm(q *desk.Question) {
	m.sending.Set(true)
	m.agreed = true
	go func() {
		err := m.svc.Confirm(context.Background(), q.ID)
		m.post(func() {
			m.sending.Set(false)
			m.question.Set(nil)
			if err != nil {
				m.fail(m.T.Expired)
				return
			}
			m.done(q.Action)
		})
	}()
}

func (m *Model) dismiss() { m.question.Set(nil) }

func (m *Model) fail(text string) {
	m.undone.Update(func(n int) int { return n + 1 })
	m.say(ui.Toast{Title: text, Type: "error"})
}

func (m *Model) done(a desk.Action) {
	fn := m.T.Done[a.Do]
	if fn == nil {
		return
	}
	t := ui.Toast{Title: fn(a.Name)}
	if a.Do == desk.Hold {
		back := a
		back.Do = desk.Cover
		t.Action, t.OnAction = m.T.Undo, func() { m.Do(back) }
	}
	m.say(t)
}

// Go shows a page.
func (m *Model) Go(page string) { m.page.Set(page) }

// Toggle pauses everything, or goes on.
func (m *Model) Toggle() {
	if m.snap.Peek().Paused {
		m.Do(desk.Action{Do: desk.Resume})
	} else {
		m.Do(desk.Action{Do: desk.Pause})
	}
}

// Find opens the search of everything.
func (m *Model) Find() { m.finding.Open.Set(true) }

// Glance is the least that says how things are, for the menu bar.
type Glance struct {
	Ready, Paused, Trouble bool
	Asks                   int
}

func (m *Model) Glance() Glance {
	x := m.snap.Get()
	return Glance{Ready: m.phase.Get() == ready, Paused: x.Paused, Trouble: m.phase.Get() == failed || x.Fault != desk.NoFault, Asks: len(x.Asks)}
}

func (m *Model) covered() int {
	n := 0
	for _, c := range m.snap.Get().Chats {
		if c.State == desk.Covered {
			n++
		}
	}
	return n
}

func find[T any](list []T, is func(T) bool) T {
	var none T
	if i := slices.IndexFunc(list, is); i >= 0 {
		return list[i]
	}
	return none
}

func (m *Model) chatOf(id string) desk.Chat {
	return find(m.snap.Get().Chats, func(c desk.Chat) bool { return c.ID == id })
}

func (m *Model) contactOf(id string) desk.Contact {
	return find(m.snap.Get().Contacts, func(c desk.Contact) bool { return c.ID == id })
}

// ago follows the clock.
func (m *Model) ago(t time.Time) func() string {
	return func() string { return m.T.Ago(m.now.Get().Sub(t)) }
}

// toggle is a switch showing what the service says. It moves at once as the
// user flips it, and back if the service did not follow.
func (m *Model) toggle(label string, on func() bool, flip func(on bool)) ui.Element {
	type seen struct {
		on     bool
		undone int
	}
	v := ui.NewSignal(ui.Untrack(on))
	ui.Watch(func() seen { return seen{on(), m.undone.Get()} }, func(x, _ seen) { v.Set(x.on) })
	return ui.Switch(v, "").Label(label).OnChange(func() { flip(v.Peek()) })
}
