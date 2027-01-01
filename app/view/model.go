// Package view is the app's interface. It knows the service only as a
// desk.Service.
package view

import (
	"cmp"
	"context"
	"errors"
	"image"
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
	pageAssist   = "assist"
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
	// ticks are the New Year greetings to answer, and greetOpen shows them.
	ticks     map[string]*ui.Signal[bool]
	greetOpen *ui.Signal[bool]

	page *ui.Signal[string]
	// trail is how one got here (way.go), jumping that it is being added to, and
	// returned counts the ways back. holding is what the page keeps by itself, and
	// returning what one that is returned to takes from it.
	trail     *ui.Signal[[]trace]
	jumping   bool
	returned  int
	holding   map[string]*holder
	returning map[string]any
	// folksOn: a phone shows those the user knows, on the page of chats.
	folksOn *ui.Signal[bool]
	// toolOn is the ID of the tool whose page is open, empty for all.
	toolOn *ui.Signal[string]
	// madeOn is which page of the settings is open, empty for the first: one of
	// shelves after madeShelf and a colon, madeRules, with the place after a colon,
	// or one about what Shikigami is made with.
	madeOn *ui.Signal[string]
	// supporting: the window about supporting the project is open.
	supporting *ui.Signal[bool]
	// aim is the setting that one was just led to, which stands out for a moment.
	aim *ui.Signal[string]
	// madeFind is what is searched among the packages.
	madeFind  *ui.Signal[string]
	peopleTab *ui.Signal[int]
	// lookedBy is a sentence that somebody is looked for by.
	lookedBy *ui.Signal[string]
	// onlyGuesses: the list of people has only those with something to confirm.
	onlyGuesses *ui.Signal[bool]
	// told is the last change on the page of people.
	told *ui.Signal[told]
	// bitmaps are the pictures of people that were read, nil for bad ones.
	bitmaps map[string]*ui.Bitmap
	// toRead are those still to be read, readingFaces that some are being
	// read, and newFaces changes when they are there.
	toRead       []string
	readingFaces bool
	newFaces     *ui.Signal[int]
	// known finds the people of the last state.
	known *lookup
	// openCard is the ID of the person whose card the page of people opens with.
	openCard string

	// past is the sessions found for wanted, and with all also those that are
	// not worth a place in the list.
	past *ui.Signal[desk.History]
	// unread: the last search failed, and past is from before it.
	unread *ui.Signal[bool]
	wanted *ui.Signal[string]
	all    *ui.Signal[bool]
	look   context.CancelFunc

	// memo is what the page of memory shows, and memoAsk what is asked there.
	memo    *ui.Signal[memoed]
	memoAsk *ui.Signal[string]
	// only is the one kind of things that the map shows, by its place in sieves.
	only *ui.Signal[int]
	// datesOpen: the settings of the page of dates show.
	datesOpen *ui.Signal[bool]
	memoLook  context.CancelFunc

	// day is the daily report that shows, and dayOpen the matters of it that
	// are unfolded. Kept, on a phone, are those it looked at last.
	day     *ui.Signal[dayView]
	dayOpen *ui.Signal[map[string]bool]
	dayLook context.CancelFunc
	// dayGo is the part of the report to scroll to.
	dayGo *ui.Signal[string]
	// agenda is what the page of dates shows, agendaAsk the last time it asked
	// for it, and moved the times that questions had before the user changed them.
	agenda    *ui.Signal[calendar]
	agendaAsk int
	moved     map[string]string
	Kept      Kept
	// chatTab is the list that shows on the page of chats: who waits, all,
	// people, groups. KeptWaits is set on a phone only.
	chatTab *ui.Signal[int]
	// twins are the chats in the list with a name that others there have too.
	twins ui.Reader[map[string]bool]
	// spot is whose chats show on that page of a Mac (talks.go), unfolded that
	// the idle sessions do, and talkScope 1 for people and 2 for groups only.
	// lastWords are the last messages by app and chat, and lifted what is being
	// dragged. AppIcon is the icon of a chat app as it is installed here, or nil.
	spot      *ui.Signal[string]
	unfolded  *ui.Signal[bool]
	talkScope *ui.Signal[int]
	lastWords *ui.Signal[map[string]desk.LastWord]
	// unrolled is the chat whose last message is shown step by step.
	unrolled  *ui.Signal[string]
	hearing   context.CancelFunc
	lifted    *ui.Signal[carried]
	AppIcon   func(app string) image.Image
	appIcons  map[desk.App]*ui.Bitmap
	KeptWaits KeptWaits
	// saying is what the user is writing to the assistant, and outbox what they
	// sent and the Mac has not shown yet. KeptTalk is set on a phone only.
	saying   *ui.Signal[string]
	outbox   *ui.Signal[[]outgoing]
	KeptTalk KeptTalk
	// Ear is for talking with the assistant; nil where there is none. KeepAloud
	// keeps the voice, and whether the sound may go to Apple.
	Ear       Ear
	KeepAloud func(voice string, apple bool)
	aloud     aloud
	// yearOn is the review that is open, 0 for none.
	yearOn *ui.Signal[int]
	// Picture is the window as a PNG, for saving the review; nil where there
	// is none.
	Picture func() ([]byte, error)

	question *ui.Signal[*desk.Question]
	// packing is the file with everything that is being saved or opened.
	packing *ui.Signal[*packing]
	// wanting is what waits for the user to choose an AI.
	wanting *ui.Signal[*desk.Action]
	// swapping is the reading that is to go on with another AI or model.
	swapping *ui.Signal[*desk.Action]
	// rexFor is what waits for Rex to be installed, rexKnown that the user read
	// what comes after it.
	rexFor *ui.Signal[*desk.Action]
	// bridge is the tab of another Mac that the Rex of this one cannot show yet.
	bridge   *ui.Signal[*bridge]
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
	// MemoryList is 1 while the memory shows as a list, and KeepMemoryList keeps
	// what the user chose.
	MemoryList     *ui.Signal[int]
	KeepMemoryList func(list bool)
	// Calendar is whether the app may write the dates into the user's calendar:
	// granted, unasked or denied, and empty where it does not write them.
	Calendar *ui.Signal[string]
	// MacEvents reads what stands in the calendars of this Mac, for the page of
	// dates and nothing else; nil where there are none. MacShown: the user wants
	// that, kept by KeepMac. MacAccess is whether macOS lets the app read them,
	// as in Calendar, and AskMac asks for it or shows where to change it.
	MacEvents func(ctx context.Context, from, to time.Time) ([]desk.Event, error)
	MacShown  *ui.Signal[bool]
	MacAccess *ui.Signal[string]
	KeepMac   func(on bool)
	AskMac    func()
	// chosen are the mails that the user ticked, to go to one session.
	chosen *ui.Signal[map[string]bool]
	// AskCalendar has macOS ask the user, or shows where to change it.
	AskCalendar func()
	// AllowNotices shows where the user lets the app show notifications.
	AllowNotices func()
	// Permits are what macOS allows the app, by Calendar and the like: read by
	// LookPermits while the settings show, else nil. Allow has macOS ask for one,
	// or shows where to change it.
	Permits     *ui.Signal[map[string]string]
	LookPermits func()
	Allow       func(what string)
	// NoIsland: this system has no island at the top of the screen, and shows a
	// notification instead.
	NoIsland bool
	// IslandAt is where the island is, and Screens are the displays there are.
	// PlaceIsland keeps a new place; nil where this app has no island of its own.
	IslandAt    *ui.Signal[IslandPlace]
	Screens     *ui.Signal[[]Screen]
	PlaceIsland func(IslandPlace) error
	// say shows a message in the main window.
	say func(ui.Toast)
	// Demo: the data is made up.
	Demo bool

	// Bonds is what was connected when that was last sure, and KeepBonds keeps
	// it for the next start.
	Bonds     map[string]bool
	KeepBonds func(map[string]bool)

	// Phones may connect to this Mac; nil where none can.
	Phones  Phones
	phones  *ui.Signal[pair.Status]
	linking *ui.Signal[bool] // the code for a new one shows
	opening *ui.Signal[bool]
	// Macs are the user's other ones; nil where none can be looked at. Reach
	// connects to the service of one, until end.
	Macs  Macs
	Reach func(id string) (svc desk.Service, end func())
	// host is the model of this Mac in one of another Mac, else nil. The rest
	// is only in the former: showing is the ID of the one to look at, empty for
	// this one, and near whether the others are connected.
	host     *Model
	fars     map[string]*far
	others   *ui.Signal[[]pair.Other]
	showing  *ui.Signal[string]
	near     bool
	fronts   int
	meeting  *ui.Signal[meeting]
	met      context.CancelFunc
	sure     chan struct{}
	renaming *ui.Signal[renamed]
	// letting is the paired Mac that the user is asked about, whether it may see
	// and do everything here.
	letting *ui.Signal[pair.Phone]
	// whole: this is the model of another Mac that lets this one do everything.
	// The window is made anew when that changes.
	whole bool
	// joined is the Mac just connected from here, until the user is asked whether
	// it may do everything on this one.
	joined string
	// relief is the change of the Mac on call that the user is asked about, and
	// changing the name of the Mac that it goes to. shifted is when the last one
	// ended, and cutOff one that somebody else began, seen since.
	relief   *ui.Signal[*change]
	sharing  *ui.Signal[*sharing]
	entering *ui.Signal[*entering]
	// sealing is the registering of this phone, sealOn whether it is, as on or
	// off, and sealAsk the phone that asks this Mac.
	sealing *ui.Signal[*sealing]
	// renewing is a sign-in to a chat app that goes on from this phone.
	renewing *ui.Signal[*goingBack]
	sealOn   *ui.Signal[string]
	sealAsk  *ui.Signal[sealAsk]
	changing *ui.Signal[string]
	shifted  time.Time
	cutOff   string
	since    time.Time
	// heard is told of every state that was read, or nil.
	heard func(desk.Snapshot)
	// AppVersion is this app's own. Updater brings a newer one; nil where
	// something else does.
	AppVersion string
	// Wrong keeps an error that the user is told of in the log of this device.
	Wrong   func(error)
	Updater Updater
	Updates *ui.Signal[Updates]
	// Counter passes the user's word on the anonymous count to shikigami and says
	// how it stands; nil where this app has no say. letter: the report shows.
	Counter func(word string) (desk.Stats, error)
	Stats   *ui.Signal[desk.Stats]
	letter  *ui.Signal[bool]
	// asked: the window that asks about it shows. popped: it came by itself once
	// since the app started.
	asked  *ui.Signal[bool]
	popped bool
	// Reporter does the same for the problems that sessions noted (problems.go).
	Reporter  func(words ...string) (desk.Problems, error)
	Problems  *ui.Signal[desk.Problems]
	reporting *ui.Signal[bool]
	// rereadAt is when reread last asked both. The clicks are what the user had
	// them do, so that an answer from before a click does not undo it.
	rereadAt                   time.Time
	statsClicks, problemClicks int
	// Checkup finds out why shikigami does not answer, and tells what it has so
	// far; nil where there is nothing to look at. lastCheck is what it said, checking
	// ends the one that runs, and checked is when the last one was through.
	Checkup   func(ctx context.Context, told func(desk.Checkup))
	lastCheck *ui.Signal[desk.Checkup]
	checking  context.CancelFunc
	checked   time.Time
	// Browse opens a page in the browser.
	Browse func(page string) error
	// leaving is the user's own leave in its window, and absent a colleague's.
	leaving *ui.Signal[*planned]
	absent  *ui.Signal[*absent]
	// tuning is the chat whose way of being answered shows (tune.go).
	tuning *ui.Signal[*desk.Chat]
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
		packing:  ui.NewSignal[*packing](nil),
		IslandAt: ui.NewSignal(IslandPlace{}), Screens: ui.NewSignalFunc([]Screen(nil), slices.Equal),
		snap: ui.NewSignalFunc(desk.Snapshot{}, nil), phase: ui.NewSignal(loading), fault: ui.NewSignal(desk.NoFault), locked: ui.NewSignal(false), now: ui.NewSignal(time.Now()), undone: ui.NewSignal(0),
		page: ui.NewSignal(pageHome), trail: ui.NewSignalFunc([]trace(nil), nil), holding: map[string]*holder{}, folksOn: ui.NewSignal(false), chatTab: ui.NewSignal(0), greetOpen: ui.NewSignal(false), spot: ui.NewSignal(spotAll), unfolded: ui.NewSignal(false), talkScope: ui.NewSignal(0), unrolled: ui.NewSignal(""), lastWords: ui.NewSignalFunc(map[string]desk.LastWord{}, nil), lifted: ui.NewSignal(carried{}), appIcons: map[desk.App]*ui.Bitmap{}, toolOn: ui.NewSignal(""), madeOn: ui.NewSignal(""), aim: ui.NewSignal(""), supporting: ui.NewSignal(false), madeFind: ui.NewSignal(""), peopleTab: ui.NewSignal(0), lookedBy: ui.NewSignal(""), onlyGuesses: ui.NewSignal(false), told: ui.NewSignal(told{}), bitmaps: map[string]*ui.Bitmap{}, newFaces: ui.NewSignal(0),
		past: ui.NewSignalFunc(desk.History{Reading: true}, nil), unread: ui.NewSignal(false), wanted: ui.NewSignal(""), all: ui.NewSignal(false),
		agenda: ui.NewSignalFunc(calendar{}, nil), moved: map[string]string{},
		aloud: newAloud(), saying: ui.NewSignal(""), outbox: ui.NewSignalFunc([]outgoing(nil), nil),
		day: ui.NewSignalFunc(dayView{}, sameDay), dayOpen: ui.NewSignalFunc(map[string]bool{}, nil), yearOn: ui.NewSignal(0), dayGo: ui.NewSignal(""),
		question: ui.NewSignal[*desk.Question](nil), wanting: ui.NewSignal[*desk.Action](nil), swapping: ui.NewSignal[*desk.Action](nil), rexFor: ui.NewSignal[*desk.Action](nil), bridge: ui.NewSignal[*bridge](nil), rexKnown: ui.NewSignal(false), steps: ui.NewSignal[*stepped](nil), sending: ui.NewSignal(false), starting: ui.NewSignal(starting{}), finding: command.NewState(),
		chosen: ui.NewSignalFunc(map[string]bool{}, nil), Calendar: ui.NewSignal(""), AskCalendar: func() {},
		MacShown: ui.NewSignal(false), MacAccess: ui.NewSignal(""), KeepMac: func(bool) {}, AskMac: func() {}, AllowNotices: func() {},
		Permits: ui.NewSignalFunc(map[string]string(nil), nil), LookPermits: func() {}, Allow: func(string) {},
		Appearance: ui.NewSignal(0), MemoryList: ui.NewSignal(0), KeepMemoryList: func(bool) {}, KeepBonds: func(map[string]bool) {}, say: func(ui.Toast) {},
		fars: map[string]*far{}, others: ui.NewSignalFunc([]pair.Other(nil), nil), showing: ui.NewSignal(""), meeting: ui.NewSignal(meeting{}), renaming: ui.NewSignal(renamed{}), letting: ui.NewSignal(pair.Phone{}), relief: ui.NewSignal[*change](nil), sharing: ui.NewSignal[*sharing](nil), entering: ui.NewSignal[*entering](nil), sealing: ui.NewSignal[*sealing](nil), renewing: ui.NewSignal[*goingBack](nil), sealOn: ui.NewSignal(""), sealAsk: ui.NewSignal(sealAsk{}), changing: ui.NewSignal(""),
		phones: ui.NewSignalFunc(pair.Status{}, nil), linking: ui.NewSignal(false), opening: ui.NewSignal(false), invited: ui.NewSignal(""),
		Updates: ui.NewSignal(Updates{}), whatsNew: ui.NewSignal(false), asked: ui.NewSignal(false), leaving: ui.NewSignal[*planned](nil), memo: ui.NewSignalFunc(memoed{}, func(a, b memoed) bool { return reflect.DeepEqual(a, b) }), memoAsk: ui.NewSignal(""), only: ui.NewSignal(0), datesOpen: ui.NewSignal(false), absent: ui.NewSignal[*absent](nil), tuning: ui.NewSignal[*desk.Chat](nil), Stats: ui.NewSignal(desk.Stats{}), Problems: ui.NewSignalFunc(desk.Problems{}, nil), reporting: ui.NewSignal(false), lastCheck: ui.NewSignalFunc(desk.Checkup{}, nil), Browse: browse, letter: ui.NewSignal(false),
	}
}

// Start reads the service, and again whenever it changes.
func (m *Model) Start() {
	m.stop = m.svc.Watch(func() {
		m.post(func() {
			m.load()
			switch m.page.Peek() {
			case pageChats:
				m.remember(0)
			case pageDaily:
				m.again()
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
	if m.narrow() {
		return
	}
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
			// Another search has taken its place.
			if ctx.Err() != nil {
				return
			}
			m.unread.Set(err != nil)
			if err != nil {
				return
			}
			m.past.Set(got)
			if got.Reading && m.page.Peek() == pageChats {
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
	if m.hearing != nil {
		m.hearing()
	}
}

// Reload shows the wait again, has the service see to what is wrong, and reads
// anew.
func (m *Model) Reload() {
	m.forget()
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
				if fault == desk.Silent {
					m.lookInto()
				}
				return
			}
			m.forget()
			m.locked.Set(got.ReadOnly)
			m.now.Set(time.Now())
			m.snap.Set(got)
			m.keep(got.Waiting)
			m.keepTalk(got.Talk)
			m.phase.Set(ready)
			if m.heard != nil {
				m.heard(got)
			}
		})
	}()
}

// Speak changes the language.
func (m *Model) Speak(t *words.Text) {
	m.T = t
	for _, f := range m.fars {
		f.m.Speak(t)
		if f.end != nil { // what the service there says is in the language too
			f.rest()
			f.start()
		}
	}
	m.spoken.Set(t.Locale)
}

// Tick moves the times shown on.
func (m *Model) Tick() {
	m.now.Set(time.Now())
	for _, f := range m.fars {
		f.m.Tick()
	}
}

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
			var chat *desk.ChatPage
			var tab *desk.FarTab
			switch {
			case errors.As(err, &tab):
				m.showHere(*tab)
			case errors.As(err, &chat):
				openLink(chat.Page)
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
				if m.words(err) == m.T.Failed && m.why(err) == "" {
					err = desk.ErrExpired // most likely, and the same to do
				}
				m.fail(err)
				return
			}
			if m.host != nil && (q.Action.Do == desk.Open || q.Action.Do == desk.OpenSession) { // it is open there now, and still to be shown here
				m.Do(q.Action)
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
	if m.host != nil && errors.Is(err, desk.ErrReadOnly) {
		return m.T.Macs.OnThat(ui.Untrack(m.name))
	}
	var shut *desk.Shut
	if errors.As(err, &shut) {
		return m.T.Board.Where(shut.Window, shut.Tab, shut.Name) + "\n" + m.T.Blocked
	}
	var unclear *desk.Unclear
	if errors.As(err, &unclear) && unclear.Say != "" {
		return unclear.Say
	}
	for _, x := range []struct {
		is   error
		text string
	}{{desk.ErrExpired, m.T.Expired}, {desk.ErrReadOnly, m.T.ReadOnly}, {desk.ErrBlocked, m.T.Blocked}, {desk.ErrGone, m.T.Gone}, {desk.ErrNotOwner, m.T.Same.NotYou}, {desk.ErrUnsure, m.T.Unsure}, {desk.ErrNoRex, m.T.Extras.Needs}} {
		if errors.Is(err, x.is) {
			return x.text
		}
	}
	var failed *desk.Failed
	if errors.As(err, &failed) && failed.Maybe {
		return m.T.Maybe
	}
	return m.T.Failed
}

// why is what stands under the words, small: the reason as it was given.
func (m *Model) why(err error) string {
	var failed *desk.Failed
	if errors.As(err, &failed) && failed.Reason == "" {
		return map[string]string{"late": m.T.Late, "lost": m.T.Lost}[failed.Code]
	}
	var fault desk.Fault
	if errors.As(err, &fault) {
		return m.T.Failures[fault].Title
	}
	return desk.ReasonOf(err)
}

// untyped is an error whose reason does not repeat what was typed.
func untyped(err error, typed []string) error {
	why := desk.ReasonOf(err)
	was := why
	for _, x := range typed {
		if len(x) > 2 {
			why = strings.ReplaceAll(why, x, "[…]")
		}
	}
	if why == was {
		return err
	}
	x := desk.Failed{Code: "failed"}
	var failed *desk.Failed
	if errors.As(err, &failed) {
		x = *failed
	}
	x.Reason, x.Err = why, nil
	return &x
}

// explained is both, for a place with one text. It notes the error as well.
func (m *Model) explained(err error) string {
	m.wrong(err)
	if why := m.why(err); why != "" {
		return m.words(err) + "\n" + why
	}
	return m.words(err)
}

func (m *Model) wrong(err error) {
	if m.Wrong != nil {
		m.Wrong(err)
	}
}

func (m *Model) fail(err error) {
	m.undone.Update(func(n int) int { return n + 1 })
	var at *desk.Elsewhere
	if errors.As(err, &at) {
		title := m.T.Elsewhere(at.App, at.TTY)
		if m.host != nil {
			title = m.T.Macs.InThat(ui.Untrack(m.name), at.App)
		}
		m.say(ui.Toast{Title: title})
		return
	}
	var shut *desk.Shut
	if errors.As(err, &shut) { // it takes a while to look for the tab
		m.say(ui.Toast{Title: m.T.Board.Where(shut.Window, shut.Tab, shut.Name), Description: m.T.Blocked, Type: "error", Timeout: 20 * time.Second})
		return
	}
	if m.host != nil && errors.Is(err, desk.ErrReadOnly) {
		m.say(ui.Toast{Title: m.words(err)})
		return
	}
	m.wrong(err)
	x := ui.Toast{Title: m.words(err), Description: m.why(err), Type: "error"}
	if x.Description != "" || len(x.Title) > 90 { // there is more to read
		x.Timeout = 10 * time.Second
	}
	m.say(x)
}

func (m *Model) done(a desk.Action) {
	if a.Do == desk.NeedsOne { // the draft shows up there
		m.toWaits()
		return
	}
	if a.Do == desk.Learn && m.held(desk.Lark) || a.Do == desk.LearnAll && m.held(cmp.Or(a.App, desk.WeChat)) {
		m.say(ui.Toast{Title: m.heldText(), Action: m.T.ResumeAll, OnAction: m.goOn})
		return
	}
	fn := m.T.Done[a.Do]
	if a.Do == desk.GiveChat || a.Do == desk.GiveThing {
		fn = func(name string) string { return m.T.Talks.Gave(name, m.calls(a.Text, desk.Chat{})) }
	}
	switch a.Do {
	case desk.SayWait:
		m.answer("tab:" + a.ID).Set("")
	case desk.SetAway:
		m.leaving.Set(nil)
	case desk.EndAway:
		if a.Name != "" {
			fn = m.T.Leaves.Cancelled
		}
	case desk.StartAway:
		fn = func(string) string { return m.T.Leaves.Started }
	case desk.NoteAbsence:
		fn = m.T.Leaves.Changed
	case desk.PickFor:
		if a.Tag == "sides" {
			fn = func(string) string { return m.T.Decide.Set }
		}
	}
	if m.Demo && (a.Do == desk.MailWork || a.Do == desk.OpenSession || a.Do == desk.OpenChat || a.Do == desk.Open) {
		fn = func(string) string { return m.T.DemoOpen }
	}
	if a.Do == desk.UseAI || a.Do == desk.SortWith {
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
	if m.page.Peek() == pageMemory && (a.Do == desk.ForgetThing || a.Do == desk.NameThing || a.Do == desk.Untie || a.Do == desk.SameThing || a.Do == desk.OtherThing || a.Do == desk.SplitThing || a.Do == desk.NameWord || a.Do == desk.DropWord || a.Do == desk.KeepWord) {
		m.readMemory()
	}
	t := ui.Toast{Title: fn(a.Name)}
	if a.Do == desk.OtherThing || a.Do == desk.SplitThing {
		back := desk.Action{Do: desk.SameThing, ID: a.ID}
		if a.Do == desk.SplitThing {
			back.ID = a.Text + ":" + a.ID
		}
		t.Action, t.OnAction = m.T.Undo, func() { m.Do(back) }
	}
	if a.Do == desk.NameWord || a.Do == desk.DropWord {
		back := desk.Action{Do: desk.KeepWord, ID: a.ID, Name: a.Name}
		t.Action, t.OnAction = m.T.Undo, func() { m.Do(back) }
	}
	if was := m.moved[a.ID]; a.Do == desk.FollowMove && was != "" {
		delete(m.moved, a.ID)
		back := a
		back.Text = was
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
func (m *Model) Ask(id string) {
	if a, ok := m.askOf(id); ok && m.weighty(a) {
		m.agreeHere(id, false)
		return
	}
	if a, ok := m.signsIn(id); ok {
		m.signIn(a)
		return
	}
	m.Do(desk.Action{Do: desk.Agree, ID: id})
}

// Fail says why something did not happen.
func (m *Model) Fail(err error) { m.fail(err) }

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
	if m.page.Peek() != pageChats {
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
