// Package view is the app's interface. It knows the service only as a
// desk.Service.
package view

import (
	"context"
	"errors"
	"slices"
	"strings"
	"time"

	"github.com/egoist/mygo"
	"github.com/egoist/mygo/ui"
	"github.com/egoist/mygo/ui/command"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/pair"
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
	pageMail     = "mail"
	pagePeople   = "people"
	pageSettings = "settings"
)

// Model is what the windows show. It lives on the main thread.
type Model struct {
	svc desk.Service
	T   *words.Text
	// spoken is the language of T; the windows are made anew with it.
	spoken *ui.Signal[string]
	// Language is the one chosen in the settings, empty for the system's.
	// Choose is told of a choice.
	Language *ui.Signal[string]
	Choose   func(tag string)
	// post runs a function on the main thread.
	post func(func())

	snap  *ui.Signal[desk.Snapshot]
	phase *ui.Signal[phase]
	// fault is why it failed.
	fault *ui.Signal[desk.Fault]
	// locked: the service shows everything and takes no orders.
	locked *ui.Signal[bool]
	now    *ui.Signal[time.Time]
	// undone counts what was asked for and did not happen, for switches to
	// go back.
	undone *ui.Signal[int]

	page      *ui.Signal[string]
	peopleTab *ui.Signal[int]

	// past is the sessions found for wanted, and with all also those that are
	// not worth a place in the list.
	past   *ui.Signal[desk.History]
	wanted *ui.Signal[string]
	all    *ui.Signal[bool]
	look   context.CancelFunc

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

	// Phones may connect to this Mac; nil where none can.
	Phones  Phones
	phones  *ui.Signal[pair.Status]
	linking *ui.Signal[bool] // the code for a new one shows
	opening *ui.Signal[bool]
	// AppVersion is this app's own. Update looks for a newer one; nil where
	// something else updates it.
	AppVersion string
	Update     func()
	// remote is set on a phone, and invited is the link that it was opened with.
	remote  Remote
	invited *ui.Signal[string]

	stop   func()
	cancel context.CancelFunc
}

func NewModel(svc desk.Service, t *words.Text, post func(func())) *Model {
	return &Model{
		svc: svc, T: t, post: post, spoken: ui.NewSignal(t.Locale), Language: ui.NewSignal(""), Choose: func(string) {},
		snap: ui.NewSignalFunc(desk.Snapshot{}, nil), phase: ui.NewSignal(loading), fault: ui.NewSignal(desk.NoFault), locked: ui.NewSignal(false), now: ui.NewSignal(time.Now()), undone: ui.NewSignal(0),
		page: ui.NewSignal(pageHome), peopleTab: ui.NewSignal(0),
		past: ui.NewSignalFunc(desk.History{Reading: true}, nil), wanted: ui.NewSignal(""), all: ui.NewSignal(false),
		question: ui.NewSignal[*desk.Question](nil), sending: ui.NewSignal(false), finding: command.NewState(),
		Appearance: ui.NewSignal(0), say: func(ui.Toast) {},
		phones: ui.NewSignalFunc(pair.Status{}, nil), linking: ui.NewSignal(false), opening: ui.NewSignal(false), invited: ui.NewSignal(""),
	}
}

// Start reads the service, and again whenever it changes.
func (m *Model) Start() {
	m.stop = m.svc.Watch(func() {
		m.post(func() {
			m.load()
			if m.page.Peek() == pageSessions {
				m.remember(0)
			}
		})
	})
	m.load()
}

// remember looks up the sessions for the page of them, after a while: the
// next letter may already be on its way.
func (m *Model) remember(after time.Duration) {
	if m.look != nil {
		m.look()
	}
	ctx, cancel := context.WithCancel(context.Background())
	m.look = cancel
	query, all := m.wanted.Peek(), m.all.Peek()
	go func() {
		select {
		case <-ctx.Done():
			return
		case <-time.After(after):
		}
		got, err := m.svc.Sessions(ctx, query, all)
		m.post(func() {
			if ctx.Err() != nil || err != nil {
				return
			}
			m.past.Set(got)
			if got.Reading && m.page.Peek() == pageSessions {
				m.remember(2 * time.Second)
			}
		})
	}()
}

func (m *Model) Stop() {
	if m.stop != nil {
		m.stop()
	}
	if m.cancel != nil {
		m.cancel()
	}
}

// Reload shows the wait again, has the service see to what is wrong, and reads
// anew.
func (m *Model) Reload() {
	m.phase.Set(loading)
	go func() {
		_, err := m.svc.Do(context.Background(), desk.Action{Do: desk.Retry})
		m.post(func() {
			if err != nil {
				m.fail(err)
			}
			m.load()
		})
	}()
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
				fault := desk.Silent
				errors.As(err, &fault)
				m.fault.Set(fault)
				m.phase.Set(failed)
				return
			}
			m.locked.Set(got.ReadOnly)
			m.now.Set(time.Now())
			m.snap.Set(got)
			m.phase.Set(ready)
		})
	}()
}

// Speak changes the language.
func (m *Model) Speak(t *words.Text) {
	m.T = t
	m.spoken.Set(t.Locale)
}

// Tick moves the times shown on.
func (m *Model) Tick() { m.now.Set(time.Now()) }

// Do asks the service to act. It answers with the question to ask first, or
// is done.
func (m *Model) Do(a desk.Action) {
	if m.locked.Peek() && !slices.Contains([]desk.Verb{desk.OpenChat, desk.OpenSession, desk.Open, desk.Pin, desk.Unpin}, a.Do) {
		m.fail(desk.ErrReadOnly)
		return
	}
	go func() {
		q, err := m.svc.Do(context.Background(), a)
		m.post(func() {
			switch {
			case err != nil:
				m.fail(err)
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
				if m.words(err) == m.T.Failed {
					err = desk.ErrExpired // most likely, and the same to do
				}
				m.fail(err)
				return
			}
			m.done(q.Action)
		})
	}()
}

func (m *Model) dismiss() { m.question.Set(nil) }

// words says why something did not happen.
func (m *Model) words(err error) string {
	var moved *desk.Moved
	if errors.As(err, &moved) {
		return m.T.Moved(moved.Dir)
	}
	for _, x := range []struct {
		is   error
		text string
	}{{desk.ErrExpired, m.T.Expired}, {desk.ErrReadOnly, m.T.ReadOnly}, {desk.ErrBlocked, m.T.Blocked}, {desk.ErrGone, m.T.Gone}, {desk.ErrUnsure, m.T.Unsure}} {
		if errors.Is(err, x.is) {
			return x.text
		}
	}
	return m.T.Failed
}

func (m *Model) fail(err error) {
	m.undone.Update(func(n int) int { return n + 1 })
	var at *desk.Elsewhere
	if errors.As(err, &at) {
		m.say(ui.Toast{Title: m.T.Elsewhere(at.App, at.TTY)})
		return
	}
	m.say(ui.Toast{Title: m.words(err), Type: "error"})
}

func (m *Model) done(a desk.Action) {
	fn := m.T.Done[a.Do]
	if m.Demo && (a.Do == desk.OpenSession || a.Do == desk.OpenChat || a.Do == desk.Open) {
		fn = func(string) string { return m.T.DemoOpen }
	}
	if fn == nil {
		return
	}
	t := ui.Toast{Title: fn(a.Name)}
	if a.Do == desk.Hold {
		back := a
		back.Do = desk.Cover
		t.Action, t.OnAction = m.T.Undo, func() { m.Do(back) }
	}
	if a.Do == desk.Close {
		back := a
		back.Do = desk.Open
		t.Action, t.OnAction = m.T.OpenAgain, func() { m.Do(back) }
	}
	m.say(t)
}

// copy puts the command that opens a session by hand on the clipboard.
func (m *Model) copy(command string) {
	mygo.Clipboard.WriteText(command)
	m.say(ui.Toast{Title: m.T.Copied})
}

// Go shows a page.
func (m *Model) Go(page string) { m.page.Set(page) }

// Page is the one that shows.
func (m *Model) Page() string { return m.page.Get() }

// Toggle pauses everything, or goes on.
func (m *Model) Toggle() {
	if m.snap.Peek().Paused {
		m.Do(desk.Action{Do: desk.Resume})
	} else {
		m.Do(desk.Action{Do: desk.Pause})
	}
}

// Find opens the search of everything.
func (m *Model) Find() {
	if m.page.Peek() != pageSessions {
		m.remember(0)
	}
	m.finding.Open.Set(true)
}

// Glance is the least that says how things are, for the menu bar.
type Glance struct {
	Ready, Paused, Trouble bool
	Asks                   int
}

func (m *Model) Glance() Glance {
	x := m.snap.Get()
	return Glance{Ready: m.phase.Get() == ready, Paused: x.Paused, Trouble: m.phase.Get() == failed || x.Fault != desk.NoFault, Asks: len(due(x.Asks))}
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

// ago follows the clock. It is empty for a time that is not known.
func (m *Model) ago(t time.Time) func() string {
	return func() string {
		if t.IsZero() {
			return ""
		}
		return m.T.Ago(m.now.Get().Sub(t))
	}
}

// dotted joins what there is to say.
func dotted(parts ...string) string {
	return strings.Join(slices.DeleteFunc(parts, func(x string) bool { return x == "" }), " · ")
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
	return ui.Switch(v, "").Label(label).Disabled(m.locked).OnChange(func() { flip(v.Peek()) })
}
