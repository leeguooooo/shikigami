// Package view is the app's interface. It knows the service only as a
// desk.Service.
package view

import (
	"context"
	"errors"
	"reflect"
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
	pageDaily    = "daily"
	pageChats    = "chats"
	pageSessions = "sessions"
	pageMail     = "mail"
	pageDouyin   = "douyin"
	pageWeCom    = "wecom"
	pageFront    = "front"
	pagePeople   = "people"
	pageDates    = "dates"
	pageTodos    = "todos"
	pageMemory   = "memory"
	pageHandover = "handover"
	pageTools    = "tools"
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
	// answers is what the user is writing to questions without hurry, by ID.
	answers map[string]*ui.Signal[string]

	page *ui.Signal[string]
	// toolOn is the ID of the tool whose page is open, empty for all.
	toolOn    *ui.Signal[string]
	peopleTab *ui.Signal[int]
	// told is the last change on the page of people.
	told *ui.Signal[told]
	// bitmaps are the pictures of people that were read, nil for bad ones.
	bitmaps map[string]*ui.Bitmap
	// openCard is the ID of the person whose card the page of people opens with.
	openCard string

	// past is the sessions found for wanted, and with all also those that are
	// not worth a place in the list.
	past   *ui.Signal[desk.History]
	wanted *ui.Signal[string]
	all    *ui.Signal[bool]
	look   context.CancelFunc

	// memo is what the page of memory shows, and memoAsk what is asked there.
	memo     *ui.Signal[memoed]
	memoAsk  *ui.Signal[string]
	memoLook context.CancelFunc

	// day is the daily report that shows, and dayOpen the matters of it that
	// are unfolded. Kept, on a phone, are those it looked at last.
	day     *ui.Signal[dayView]
	dayOpen *ui.Signal[map[string]bool]
	dayLook context.CancelFunc
	// beside are the calendars of today on the page of dates.
	beside *ui.Signal[[]desk.Calendar]
	Kept   Kept
	// yearOn is the review that is open, 0 for none.
	yearOn *ui.Signal[int]
	// Picture is the window as a PNG, for saving the review; nil where there
	// is none.
	Picture func() ([]byte, error)

	question *ui.Signal[*desk.Question]
	// wanting is what waits for the user to choose an AI.
	wanting *ui.Signal[*desk.Action]
	// rexFor is what waits for Rex to be installed, rexKnown that the user read
	// what comes after it.
	rexFor   *ui.Signal[*desk.Action]
	rexKnown *ui.Signal[bool]
	// steps is the window that leads through connecting a chat app.
	steps   *ui.Signal[*stepped]
	sending *ui.Signal[bool]
	// starting is the set-up from the welcome page.
	starting *ui.Signal[starting]
	agreed   bool // the question closed because it was agreed to
	finding  *command.State

	// Look chosen in the settings: 0 the system's, 1 light, 2 dark.
	Appearance *ui.Signal[int]
	// Calendar is whether the app may write the dates into the user's calendar:
	// granted, unasked or denied, and empty where it does not write them.
	Calendar *ui.Signal[string]
	// chosen are the mails that the user ticked, to go to one session.
	chosen *ui.Signal[map[string]bool]
	// AskCalendar has macOS ask the user, or shows where to change it.
	AskCalendar func()
	// ReadShared reads again what others share on this Mac, for a calendar that
	// has just become somebody's.
	ReadShared func(done func())
	// linked are the accounts of those whose calendar is on this Mac.
	linked []string
	// AllowNotices shows where the user lets the app show notifications.
	AllowNotices func()
	// NoIsland: this system has no island at the top of the screen, and shows a
	// notification instead.
	NoIsland bool
	// say shows a message in the main window.
	say func(ui.Toast)
	// Demo: the data is made up.
	Demo bool

	// Phones may connect to this Mac; nil where none can.
	Phones  Phones
	phones  *ui.Signal[pair.Status]
	linking *ui.Signal[bool] // the code for a new one shows
	opening *ui.Signal[bool]
	// AppVersion is this app's own. Updater brings a newer one; nil where
	// something else does.
	AppVersion string
	Updater    Updater
	Updates    *ui.Signal[Updates]
	// Counter passes the user's word on the anonymous count to shikigami and says
	// how it stands; nil where this app has no say. letter: the report shows.
	Counter func(word string) (desk.Stats, error)
	Stats   *ui.Signal[desk.Stats]
	letter  *ui.Signal[bool]
	// leaving is the user's own leave in its window, and absent a colleague's.
	leaving *ui.Signal[*planned]
	absent  *ui.Signal[*absent]
	// whatsNew: what the last versions brought shows.
	whatsNew *ui.Signal[bool]
	// remote is set on a phone, and invited is the link that it was opened with.
	remote  Remote
	invited *ui.Signal[string]
	// paired is the service that made-up data stands in for while the user
	// tries the app without a Mac, else nil.
	paired desk.Service

	stop   func()
	cancel context.CancelFunc
}

func NewModel(svc desk.Service, t *words.Text, post func(func())) *Model {
	return &Model{
		svc: svc, T: t, post: post, spoken: ui.NewSignal(t.Locale), Language: ui.NewSignal(""), Choose: func(string) {},
		snap: ui.NewSignalFunc(desk.Snapshot{}, nil), phase: ui.NewSignal(loading), fault: ui.NewSignal(desk.NoFault), locked: ui.NewSignal(false), now: ui.NewSignal(time.Now()), undone: ui.NewSignal(0),
		page: ui.NewSignal(pageHome), toolOn: ui.NewSignal(""), peopleTab: ui.NewSignal(0), told: ui.NewSignal(told{}), bitmaps: map[string]*ui.Bitmap{},
		past: ui.NewSignalFunc(desk.History{Reading: true}, nil), wanted: ui.NewSignal(""), all: ui.NewSignal(false),
		beside: ui.NewSignalFunc([]desk.Calendar(nil), nil),
		day:    ui.NewSignalFunc(dayView{}, sameDay), dayOpen: ui.NewSignalFunc(map[string]bool{}, nil), yearOn: ui.NewSignal(0),
		question: ui.NewSignal[*desk.Question](nil), wanting: ui.NewSignal[*desk.Action](nil), rexFor: ui.NewSignal[*desk.Action](nil), rexKnown: ui.NewSignal(false), steps: ui.NewSignal[*stepped](nil), sending: ui.NewSignal(false), starting: ui.NewSignal(starting{}), finding: command.NewState(),
		chosen: ui.NewSignalFunc(map[string]bool{}, nil), Calendar: ui.NewSignal(""), AskCalendar: func() {}, ReadShared: func(done func()) { done() }, AllowNotices: func() {},
		Appearance: ui.NewSignal(0), say: func(ui.Toast) {},
		phones: ui.NewSignalFunc(pair.Status{}, nil), linking: ui.NewSignal(false), opening: ui.NewSignal(false), invited: ui.NewSignal(""),
		Updates: ui.NewSignal(Updates{}), whatsNew: ui.NewSignal(false), leaving: ui.NewSignal[*planned](nil), memo: ui.NewSignalFunc(memoed{}, func(a, b memoed) bool { return reflect.DeepEqual(a, b) }), memoAsk: ui.NewSignal(""), absent: ui.NewSignal[*absent](nil), Stats: ui.NewSignal(desk.Stats{}), letter: ui.NewSignal(false),
	}
}

// Start reads the service, and again whenever it changes.
func (m *Model) Start() {
	m.stop = m.svc.Watch(func() {
		m.post(func() {
			m.load()
			switch m.page.Peek() {
			case pageSessions:
				m.remember(0)
			case pageDaily:
				m.readDay(m.day.Peek().Day)
			case pageMemory:
				if x := m.memo.Peek(); x.Open != "" || x.Found == "" && !x.Answering {
					m.readMemory()
				}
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
			case m.wantsRex(a, err):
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
	}{{desk.ErrExpired, m.T.Expired}, {desk.ErrReadOnly, m.T.ReadOnly}, {desk.ErrBlocked, m.T.Blocked}, {desk.ErrGone, m.T.Gone}, {desk.ErrUnsure, m.T.Unsure}, {desk.ErrNoRex, m.T.Extras.Needs}} {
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
	switch a.Do {
	case desk.SetAway:
		m.leaving.Set(nil)
	case desk.EndAway:
		if a.Name != "" {
			fn = m.T.Leaves.Cancelled
		}
	case desk.NoteAbsence:
		fn = m.T.Leaves.Changed
	}
	if m.Demo && (a.Do == desk.MailWork || a.Do == desk.OpenSession || a.Do == desk.OpenChat || a.Do == desk.Open) {
		fn = func(string) string { return m.T.DemoOpen }
	}
	if a.Do == desk.UseAI {
		fn = func(string) string { return m.T.AI.Changed }
	}
	if a.Do == desk.UseVoice || a.Do == desk.DropVoice {
		fn = func(string) string { return m.T.Voice.Changed }
	}
	if fn == nil {
		return
	}
	if a.Do == desk.ForgetThing {
		m.recalled(func(x *memoed) { x.Open = "" })
	}
	if m.page.Peek() == pageMemory && (a.Do == desk.ForgetThing || a.Do == desk.NameThing || a.Do == desk.Untie) {
		m.readMemory()
	}
	t := ui.Toast{Title: fn(a.Name)}
	if a.Do == desk.Hold {
		back := a
		back.Do = desk.Cover
		t.Action, t.OnAction = m.T.Undo, func() { m.Do(back) }
	}
	if a.Do == desk.MarkDone {
		back := a
		back.Do = desk.MarkOpen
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

// Ask shows a whole request, to be agreed to or left.
func (m *Model) Ask(id string) { m.Do(desk.Action{Do: desk.Agree, ID: id}) }

// Fail says why something did not happen.
func (m *Model) Fail(err error) { m.fail(err) }

// Go shows a page.
func (m *Model) Go(page string) {
	m.yearOn.Set(0)
	m.toolOn.Set("")
	m.page.Set(page)
}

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

// options is a row of labels, one of them what the service says now.
func (m *Model) options(label string, now func() int, pick func(int), labels ...string) ui.Element {
	type seen struct{ now, undone int }
	v := ui.NewSignal(ui.Untrack(now))
	ui.Watch(func() seen { return seen{now(), m.undone.Get()} }, func(x, _ seen) { v.Set(x.now) })
	return ui.Segmented(v, labels...).Label(label).Disabled(m.locked).OnChange(func() { pick(v.Peek()) })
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
