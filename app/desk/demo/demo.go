// Package demo is a service made up for looking at the app. It reads nothing
// and sends nothing; every name in it is invented.
package demo

import (
	"context"
	"fmt"
	"maps"
	"slices"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/leeguooooo/shikigami/app/desk"
	"github.com/leeguooooo/shikigami/app/words"
)

// Scene is a state of the service to look at.
type Scene string

const (
	Normal  Scene = "normal"
	Empty   Scene = "empty"
	Loading Scene = "loading"
	Failed  Scene = "failed"  // nothing can be read
	Offline Scene = "offline" // the sign-in to Lark expired
	Paused  Scene = "paused"
	Trial   Scene = "trial"
	NoLark  Scene = "nolark" // only WeChat is connected
	Fresh   Scene = "new"    // the first use
)

var Scenes = []Scene{Normal, Paused, Trial, Offline, Failed, Loading, Empty, NoLark, Fresh}

var (
	ErrDown    = desk.Silent
	ErrExpired = desk.ErrExpired
	errGone    = desk.ErrGone
)

type Service struct {
	// Stranger: whoever sits there cannot prove that the Mac is theirs.
	Stranger bool

	// Delay is how long everything takes.
	Delay time.Duration
	// Now is the clock; time.Now unless a test sets it.
	Now func() time.Time
	// Mac tells this one from others, and Groups, Missing, OnStep and OnStepped
	// are what a test wants of Shift.
	Mac               string
	Groups, Missing   []string
	OnStep, OnStepped func(desk.ShiftStep) error

	mu        sync.Mutex
	shift     shift
	scene     Scene
	lang      string
	s         desk.Snapshot
	past      []desk.Thread
	beside    []string // whose calendars the user chose
	putAway   bool
	watchers  map[int]func()
	questions map[string]asked
	before    map[string]*desk.Net // by what takes a change back
	marked    map[string]marked
	whole     []desk.Known      // the people before an app was left out
	split     string            // how a report is put together
	over      map[string]bool   // what the user said of a matter in a report
	called    map[string]string // and what they call one
	n         int
	back      int  // how often it was asked how far a sign-in is
	sealed    int  // how often the Mac was asked about this phone
	begun     bool // the first use, in the scene of it
	scans     int
	asked     []string
}

type asked struct {
	action desk.Action
	at     time.Time
}

// New makes one up in a language of words.Tags.
func New(scene Scene, lang string) *Service {
	d := &Service{Delay: 180 * time.Millisecond, Now: time.Now, watchers: map[int]func(){}, questions: map[string]asked{}, before: map[string]*desk.Net{}, marked: map[string]marked{}, over: map[string]bool{}, called: map[string]string{}}
	d.scene, d.lang = scene, lang
	return d
}

// Speak makes everything up again in another language.
func (d *Service) Speak(lang string) {
	d.mu.Lock()
	d.lang = lang
	d.mu.Unlock()
	d.Show(d.Scene())
}

// Show changes to another scene.
func (d *Service) Show(scene Scene) {
	d.mu.Lock()
	d.scene, d.s, d.begun, d.shift = scene, desk.Snapshot{}, false, shift{}
	clear(d.questions)
	d.mu.Unlock()
	d.changed()
}

func (d *Service) Scene() Scene {
	d.mu.Lock()
	defer d.mu.Unlock()
	return d.scene
}

func (d *Service) changed() {
	d.mu.Lock()
	fns := make([]func(), 0, len(d.watchers))
	for _, fn := range d.watchers {
		fns = append(fns, fn)
	}
	d.mu.Unlock()
	for _, fn := range fns {
		fn()
	}
}

func (d *Service) Watch(fn func()) (stop func()) {
	d.mu.Lock()
	defer d.mu.Unlock()
	d.n++
	id := d.n
	d.watchers[id] = fn
	return func() {
		d.mu.Lock()
		defer d.mu.Unlock()
		delete(d.watchers, id)
	}
}

func (d *Service) wait(ctx context.Context) error {
	if d.Delay == 0 {
		return ctx.Err()
	}
	select {
	case <-ctx.Done():
		return ctx.Err()
	case <-time.After(d.Delay):
		return nil
	}
}

// fill makes up what there is, for whoever reads first after a change.
func (d *Service) fill() {
	if d.s.Version == "" {
		d.s = snapshot(d.scene, d.Now(), d.lang)
		d.s.Folks = d.s.Net != nil
		d.s.Follow = follow(d.scene, d.Now(), d.lang, d.s.Chats)
		d.past = threads(d.scene, d.Now(), cast[d.lang])
	}
}

// Ask has the sessions of others ask the user.
func (d *Service) Ask(q ...desk.Dilemma) {
	d.mu.Lock()
	d.fill()
	d.s.Decide = q
	d.mu.Unlock()
	d.changed()
}

// unfollow sets a rule back to the default.
func unfollow(c *desk.Chat, rule string) {
	c.Origins = maps.Clone(c.Origins)
	delete(c.Origins, rule)
	if c.Follow == nil {
		return
	}
	f := *c.Follow
	switch rule {
	case "wish":
		f.Wish = ""
	case "acks":
		f.Acks = false
	case "results":
		f.Results = 0
	case "trust":
		f.Trusted = false
	}
	c.Follow = &f
}

// Loosen has a session set a wish and a higher number in a chat.
func (d *Service) Loosen(id, who, wish string) {
	d.mu.Lock()
	d.fill()
	if c := d.chat(id); c != nil {
		o := desk.Origin{By: "session", Who: who, At: time.Now().Add(-time.Hour)}
		c.Origins = map[string]desk.Origin{"wish": o, "limit": o, "mark": {By: "user"}}
		c.Wish, c.Limit, c.Mark = &wish, &desk.Limit{Most: 30}, "on"
		d.s.Loosened = []desk.Looser{{Chat: id, Name: c.Name, App: c.App, Rule: "limit", Who: who, From: "10", To: "30", At: o.At}}
	}
	d.mu.Unlock()
	d.changed()
}

// Allow has some things allowed: a job, reading, a note, and what comes into
// Claude, with a plugin and a colleague left out. The session of the chat is
// woken by less than usual.
func (d *Service) Allow(id, who, job, note, wish string) {
	d.mu.Lock()
	d.fill()
	now := time.Now()
	d.s.Allowed = []desk.Allowed{
		{Kind: "mandate", ID: "m1", Who: who, Text: job, At: now.Add(-3 * time.Hour), Until: now.Add(21 * time.Hour), Count: 4, Last: now.Add(-time.Hour)},
		{Kind: "reads", ID: "r1", Who: who, Until: now.Add(100 * time.Hour), Count: 12},
		{Kind: "note", ID: "n1", Text: note, At: now},
		{Kind: "inbound", ID: "claude"},
	}
	d.s.Plugins = []desk.Plugin{{Name: "crew", Description: job, Ready: true, Added: now}, {Name: "old-crew", Added: now}}
	d.s.TrustAll, d.s.Except = true, []desk.Trusted{{ID: "o9", Name: who, App: desk.Lark}}
	if c := d.chat(id); c != nil {
		c.Follow = &desk.Following{Wakes: "all", Words: []string{"deploy"}, Bots: "2", Keep: true, Acks: true, Results: 5, Trusted: true, Told: "shikigami lark party read oc_demo", Wish: wish}
		c.Origins = map[string]desk.Origin{"acks": {By: "session", Who: who, At: now}, "results": {By: "user", At: now}, "trust": {}}
	}
	d.mu.Unlock()
	d.changed()
}

// Leave sets the user's own leave, or what is left to see of the last one.
func (d *Service) Leave(x *desk.Away) {
	d.mu.Lock()
	d.fill()
	d.s.Away = x
	d.mu.Unlock()
	d.changed()
}

// Lately sets what others decided for the user while they were not on leave.
func (d *Service) Lately(x ...desk.Settled) {
	d.mu.Lock()
	d.fill()
	d.s.Lately = x
	d.mu.Unlock()
	d.changed()
}

func (d *Service) Load(ctx context.Context) (desk.Snapshot, error) {
	if d.Scene() == Loading {
		<-ctx.Done()
		return desk.Snapshot{}, ctx.Err()
	}
	if err := d.wait(ctx); err != nil {
		return desk.Snapshot{}, err
	}
	d.mu.Lock()
	defer d.mu.Unlock()
	if d.scene == Failed {
		return desk.Snapshot{}, ErrDown
	}
	d.fill()
	if d.scene == Fresh && !d.begun {
		return desk.Snapshot{}, desk.NotSetUp
	}
	c := d.s
	c.Crew = d.crew()
	c.Loosened = slices.Clone(c.Loosened)
	if x := c.Receive; x != nil {
		y := *x
		y.Apps, y.Hooks = slices.Clone(x.Apps), slices.Clone(x.Hooks)
		if x.X != nil {
			p := *x.X
			y.X = &p
		}
		c.Receive = &y
	}
	c.Allowed, c.Plugins, c.Except = slices.Clone(c.Allowed), slices.Clone(c.Plugins), slices.Clone(c.Except)
	c.Asks, c.Chats, c.Rules = slices.Clone(c.Asks), slices.Clone(c.Chats), slices.Clone(c.Rules)
	c.Contacts, c.Waiting = slices.Clone(c.Contacts), slices.Clone(c.Waiting)
	c.Blocked, c.Board = slices.Clone(c.Blocked), slices.Clone(c.Board)
	c.Delegates, c.Suggested = slices.Clone(c.Delegates), slices.Clone(c.Suggested)
	if c.Mail != nil {
		c.Mail = &desk.Mailbox{Trouble: c.Mail.Trouble, Items: slices.Clone(c.Mail.Items), Round: cloneRound(c.Mail.Round)}
	}
	c.Douyin, c.WeCom, c.Tools = cloneSite(c.Douyin), cloneRelay(c.WeCom), cloneTools(c.Tools)
	c.Front, c.Notes = cloneFront(c.Front), cloneNotes(c.Notes)
	c.Net, c.Dates, c.Handover = cloneNet(c.Net), cloneDates(c.Dates), cloneHandover(c.Handover)
	c.Todos = cloneTodos(c.Todos)
	if c.AI != nil {
		x := *c.AI
		c.AI = &x
	}
	if c.Voice != nil {
		x := *c.Voice
		c.Voice = &x
	}
	if c.Notify != nil {
		n := *c.Notify
		c.Notify = &n
	}
	for i := range c.Contacts {
		c.Contacts[i].Tags = slices.Clone(c.Contacts[i].Tags)
	}
	for _, x := range c.Chats {
		if x.Trusted {
			c.Trusts = append(c.Trusts, desk.Trusted{ID: x.ID, Name: x.Name, App: x.App, Group: x.Scope == desk.Group})
		}
	}
	for _, x := range c.Contacts {
		if x.Trusted && !slices.ContainsFunc(c.Trusts, func(y desk.Trusted) bool { return y.Name == x.Name }) {
			c.Trusts = append(c.Trusts, desk.Trusted{ID: x.ID, Name: x.Name, App: x.App})
		}
	}
	c.Duty = d.shifts(c)
	return c, nil
}

// needs says whether a must be confirmed, as the real service decides it.
func (d *Service) needs(a desk.Action) (detail string, yes bool) {
	switch a.Do {
	case desk.Agree:
		for _, x := range d.s.Asks {
			if x.ID == a.ID {
				if x.To != "" {
					return words.For(d.lang).ToChat(x.To) + "\n" + x.Text, true
				}
				return x.Text, true
			}
		}
		return "", true
	case desk.Appoint, desk.Grave:
		for _, x := range slices.Concat(d.s.Suggested, d.s.Delegates) {
			if x.ID == a.ID {
				var names []string
				for _, p := range x.People {
					names = append(names, p.Name)
				}
				return words.For(d.lang).ScopeName(x.Scope, x.Name) + ": " + strings.Join(names, ", "), true
			}
		}
		return "", true
	case desk.HandOver:
		return find(d.s.Net.Web.Sessions, a.Person), true
	case desk.CoverAll, desk.GoLive, desk.Leave, desk.Trust, desk.TrustAll, desk.Include, desk.DropPlugin, desk.Free, desk.Learn, desk.Forget, desk.LearnAll, desk.ForgetAll, desk.ForgetThing, desk.GoBack, desk.OpenCopy, desk.AccountOn, desk.AccountRemove:
		return "", true
	case desk.Unwatch:
		for _, x := range d.s.Mail.Items {
			if x.ID == a.ID {
				return x.Subject, true
			}
		}
	case desk.MailCut:
		return words.For(d.lang).Ask[desk.Unwatch].Body(""), true
	case desk.MailRound:
		// Asked once, about the mailboxes it may read.
		return mailbox, d.s.Mail.Round.Last.IsZero()
	case desk.HandSend:
		return d.noteOf(a.ID), true
	case desk.SetAway:
		return d.awayCard(a), true
	case desk.ToolAdd, desk.ToolRemove, desk.ToolTry, desk.ToolGuard:
		return d.toolDetail(a), true
	case desk.NotesStart, desk.NotesNew, desk.NotesConnect, desk.BringTake, desk.BringUndo, desk.RecRead, desk.RecLocal:
		return "", true
	case desk.RecAuto:
		return "", d.s.Notes != nil && d.s.Notes.Recordings != nil && !d.s.Notes.Recordings.Auto
	case desk.RecSkip:
		return "", d.s.Notes != nil && d.s.Notes.Recordings != nil && slices.ContainsFunc(d.s.Notes.Recordings.List, func(r desk.Recording) bool { return r.ID == a.Text && r.Count > 0 })
	case desk.DatesOn:
		return "Lark\n" + mailbox, true
	case desk.TodoLevel:
		// Asked once, about the mailboxes it reads.
		return mailbox, a.Text != "off" && d.s.Todos.Looked.IsZero()
	case desk.Cover:
		// Going on after a pause needs no question; a new chat does.
		c := d.chat(a.ID)
		return "", c == nil || c.State == desk.Off
	}
	return "", false
}

func (d *Service) Do(ctx context.Context, a desk.Action) (*desk.Question, error) {
	if err := d.wait(ctx); err != nil {
		return nil, err
	}
	if a.Do == desk.NotesLook { // nothing is new, so nobody hears of it
		return nil, nil
	}
	if a.Do == desk.Skip {
		d.Show(Normal)
		return nil, nil
	}
	if a.Do == desk.OpenCopy {
		if err := fits(a.Text); err != nil {
			return nil, err
		}
	}
	d.mu.Lock()
	why := ""
	if a.Do == desk.Close {
		for _, x := range d.past {
			if x.ID == a.ID && x.State == desk.Working {
				why = "working"
			} else if x.ID == a.ID && x.Chat != "" {
				why = "chat"
			}
		}
	}
	if detail, yes := d.needs(a); yes || why != "" {
		d.n++
		id := fmt.Sprint("q", d.n)
		d.questions[id] = asked{a, d.Now()}
		d.mu.Unlock()
		return &desk.Question{ID: id, Action: a, Detail: detail, Why: why}, nil
	}
	err := d.apply(a)
	d.mu.Unlock()
	if err == nil {
		d.changed()
	}
	return nil, err
}

func (d *Service) Confirm(ctx context.Context, id string) error {
	if err := d.wait(ctx); err != nil {
		return err
	}
	d.mu.Lock()
	q, ok := d.questions[id]
	delete(d.questions, id)
	if !ok || d.Now().Sub(q.at) > 2*time.Minute {
		d.mu.Unlock()
		return ErrExpired
	}
	err := d.apply(q.action)
	d.mu.Unlock()
	if err == nil {
		d.changed()
	}
	return err
}

func (d *Service) chat(id string) *desk.Chat {
	for i := range d.s.Chats {
		if d.s.Chats[i].ID == id {
			return &d.s.Chats[i]
		}
	}
	return nil
}

func (d *Service) named(name string) *desk.Chat {
	for i := range d.s.Chats {
		if d.s.Chats[i].Name == name {
			return &d.s.Chats[i]
		}
	}
	return nil
}

func (d *Service) contact(id string) *desk.Contact {
	for i := range d.s.Contacts {
		if d.s.Contacts[i].ID == id {
			return &d.s.Contacts[i]
		}
	}
	return nil
}

func (d *Service) apply(a desk.Action) error {
	s := &d.s
	state := func(st desk.State) error {
		c := d.chat(a.ID)
		if c == nil {
			return errGone
		}
		c.State, c.Reason, c.Until = st, "", time.Time{}
		return nil
	}
	switch a.Do {
	case desk.Pause:
		s.Paused = true
	case desk.Resume:
		s.Paused = false
	case desk.CoverAll:
		if a.App == desk.WeChat {
			s.WeChatAll = true
		} else {
			s.All = true
		}
	case desk.UncoverAll:
		if a.App == desk.WeChat {
			s.WeChatAll = false
		} else {
			s.All = false
		}
	case desk.NoticeSet:
		return s.Notify.Set(a.ID, a.Text)
	case desk.NoticeTest:
	case desk.StartTry:
		s.Trial = true
	case desk.GoLive:
		s.Trial = false
	case desk.GiveNot:
		for i := range s.Chats {
			c := &s.Chats[i]
			if c.ID == a.ID {
				c.Giving = nil
			}
			c.Things = slices.Clone(c.Things)
			for j := range c.Things {
				if c.Things[j].ID == a.ID {
					c.Things[j].Giving = nil
				}
			}
		}
	case desk.Cover, desk.Hold:
		if d.chat(a.ID) == nil {
			for _, c := range others(cast[d.lang]) {
				if c.ID == a.ID {
					c.Last = d.Now()
					s.Chats = append(s.Chats, c)
				}
			}
		}
		if a.Do == desk.Hold {
			return state(desk.Held)
		}
		if c := d.chat(a.ID); c != nil && c.By == "" {
			c.By = desk.OnCall
		}
		return state(desk.Covered)
	case desk.Leave, desk.Admit:
		n := len(s.Chats)
		s.Chats = slices.DeleteFunc(s.Chats, func(c desk.Chat) bool { return c.ID == a.ID })
		if len(s.Chats) == n {
			return errGone
		}
	case desk.ReviewOn, desk.Direct:
		c := d.chat(a.ID)
		if c == nil {
			return errGone
		}
		c.Review, c.Level = a.Do == desk.ReviewOn, desk.Normal
		if c.Review {
			c.Level = desk.Careful
		}
	case desk.ChatLevel:
		c, to := d.chat(a.ID), desk.Level(a.Text)
		if c == nil || !slices.Contains(c.Manners(), to) {
			return errGone
		}
		c.Level, c.Review = to, to == desk.Careful
		if c.Sparing != nil {
			c.Sparing = new(bool)
			if *c.Sparing = to == desk.Sparing; *c.Sparing {
				c.Level = desk.Normal
			}
		}
		if !c.Followed {
			c.Limit = &desk.Limit{Most: map[bool]int{true: 20, false: 10}[to == desk.Casual]}
		}
	case desk.SetVoice, desk.SetWish:
		c := d.chat(a.ID)
		if c == nil || a.Do == desk.SetWish && c.Wish == nil {
			return errGone
		}
		if a.Do == desk.SetWish {
			c.Wish = &a.Text
			break
		}
		to := desk.ChatVoice{Text: a.Text, At: time.Now()}
		if c.Voice != nil {
			to.Before = c.Voice.Text
		}
		c.Voice = &to
	case desk.Disallow:
		n := len(d.s.Allowed)
		d.s.Allowed = slices.DeleteFunc(d.s.Allowed, func(x desk.Allowed) bool { return x.ID == a.ID && x.Kind == a.Tag })
		if len(d.s.Allowed) == n {
			return errGone
		}
	case desk.PutAside:
		d.s.Aside = slices.DeleteFunc(slices.Clone(d.s.Aside), func(x string) bool { return x == a.ID })
		if a.Text == "on" {
			d.s.Aside = append(d.s.Aside, a.ID)
		}
	case desk.ReceiveAuto, desk.ReceiveHook, desk.ReceiveX:
		return received(d.s.Receive, a)
	case desk.DropPlugin:
		d.s.Plugins = slices.DeleteFunc(d.s.Plugins, func(x desk.Plugin) bool { return x.Name == a.ID })
	case desk.Include:
		d.s.Except = slices.DeleteFunc(d.s.Except, func(x desk.Trusted) bool { return x.ID == a.ID })
	case desk.RulePlain:
		c := d.chat(a.ID)
		if c == nil || c.Follow == nil {
			return errGone
		}
		unfollow(c, a.Text)
	case desk.RuleBack, desk.RuleKeep:
		c := d.chat(a.ID)
		if c == nil || c.Origins[a.Text].By != "session" {
			return errGone
		}
		c.Origins = maps.Clone(c.Origins)
		if a.Do == desk.RuleKeep {
			c.Origins[a.Text] = desk.Origin{By: "user", At: time.Now()}
		} else {
			unfollow(c, a.Text)
			if a.Text == "wish" {
				c.Wish = new(string)
			}
			for _, x := range d.s.Loosened {
				if n, err := strconv.Atoi(x.From); x.Chat == a.ID && x.Rule == a.Text && x.Rule == "limit" && err == nil {
					c.Limit = &desk.Limit{Most: n, Free: c.Limit != nil && c.Limit.Free}
				}
			}
		}
		d.s.Loosened = slices.DeleteFunc(d.s.Loosened, func(x desk.Looser) bool { return x.Chat == a.ID && x.Rule == a.Text })
	case desk.OpenUsual:
	case desk.LearnVoice:
		c := d.chat(a.ID)
		if c == nil {
			return errGone
		}
		drop, dropped := strings.CutPrefix(a.Text, "drop ")
		switch l := c.Learn; {
		case a.Text == "stop":
			c.Learn = nil
		case a.Text == "" || a.Text == "again":
			c.Learn = learnt(d.lang)
		case l == nil:
			return errGone
		case dropped:
			next := *l
			next.Examples = slices.DeleteFunc(slices.Clone(l.Examples), func(e string) bool { return e == drop })
			c.Learn = &next
		case a.Text == "use":
			to := desk.ChatVoice{Text: strings.Join(append([]string{learntRules[d.lang]}, l.Examples...), "\n"), At: time.Now(), Learnt: l.N}
			if c.Voice != nil {
				to.Before = c.Voice.Text
			}
			c.Voice, c.Learn = &to, nil
		}
	case desk.ChatLimit:
		c := d.chat(a.ID)
		if c == nil || c.Limit == nil {
			return errGone
		}
		to := desk.Limit{Most: 10, Free: c.Limit.Free}
		if n, err := strconv.Atoi(a.Text); err == nil {
			to.Most = n
		} else if to.Free {
			to.Most = 0
		}
		c.Limit = &to
	case desk.NoteMark:
		_, err := d.note(a)
		return err
	case desk.Reopen:
		// Either a session, or the one that follows a chat.
		for i := range d.past {
			x := &d.past[i]
			c := d.named(x.Chat)
			if x.ID != a.ID && (c == nil || c.ID != a.ID) {
				continue
			}
			x.State, x.Last = desk.Idle, d.Now()
			if c != nil {
				c.Session = desk.Idle
				if c.Reason == desk.ReasonOffline {
					c.State, c.Reason = desk.Covered, ""
				}
			}
			return nil
		}
		return errGone
	case desk.Later:
		i := slices.IndexFunc(s.Asks, func(x desk.Ask) bool { return x.ID == a.ID })
		if i < 0 {
			return errGone
		}
		y, mo, day := d.Now().Date()
		x := s.Asks[i]
		x.CanLater, x.Later = false, time.Date(y, mo, day+1, 9, 0, 0, 0, d.Now().Location())
		s.Asks = append(slices.Delete(s.Asks, i, i+1), x)
	case desk.AgreeOnce, desk.Agree, desk.Refuse, desk.Reply:
		if a.Do == desk.AgreeOnce && !slices.ContainsFunc(s.Asks, func(x desk.Ask) bool { return x.ID == a.ID && x.Once }) {
			return errGone
		}
		n := len(s.Asks)
		s.Asks = slices.DeleteFunc(s.Asks, func(x desk.Ask) bool { return x.ID == a.ID })
		if len(s.Asks) == n {
			return errGone
		}
	case desk.Unwatch:
		n := len(s.Mail.Items)
		s.Mail.Items = slices.DeleteFunc(s.Mail.Items, func(x desk.Mail) bool { return x.ID == a.ID })
		if len(s.Mail.Items) == n {
			return errGone
		}
	case desk.ConfirmFolder:
		s.Folder = ""
	case desk.ShowOnCall:
	case desk.MoveAgain:
		s.Held = time.Time{}
	case desk.WeChatSeen:
		s.WeChatNews = false
	case desk.StayAwake, desk.MaySleep:
		s.Awake = &desk.Awake{On: a.Do == desk.StayAwake}
	case desk.LateSeen:
		if s.Update != nil {
			s.Update = &desk.Update{Latest: s.Update.Latest, Checked: s.Update.Checked, Failed: s.Update.Failed, News: s.Update.News}
		}
	case desk.Tick:
		n := len(s.Board)
		s.Board = slices.DeleteFunc(s.Board, func(x desk.Pending) bool { return x.ID != "" && x.ID == a.ID })
		if len(s.Board) == n {
			return errGone
		}
	case desk.MarkDone, desk.MarkOpen:
		d.over[a.ID] = a.Do == desk.MarkDone
	case desk.ForgetThing:
		d.over["gone:"+a.ID] = true
	case desk.OtherThing:
		d.over["asked"] = true
	case desk.SameThing:
		switch {
		case a.ID != "t1:t2":
			d.over["split:t1"] = false
		case d.over["asked"]:
			d.over["asked"] = false
		default:
			d.over["asked"], d.over["gone:t2"] = true, true
		}
	case desk.SplitThing:
		d.over["split:t1"] = true
	case desk.Untie:
		d.over["cut:"+a.ID+a.Tag+a.Text] = true
	case desk.NameThing:
		d.called[a.ID] = a.Text
	case desk.NameWord:
		d.called["word:"+a.ID] = a.Text
	case desk.DropWord:
		d.over["no:"+a.ID] = true
	case desk.KeepWord:
		delete(d.called, "word:"+a.ID)
		delete(d.over, "no:"+a.ID)
	case desk.DatesOn, desk.DatesOff:
		s.Dates.On = a.Do == desk.DatesOn
	case desk.DatePlace:
		s.Dates.Place = a.Text
	case desk.FollowMove, desk.FollowSkip, desk.FollowCancel:
		return d.askLater(a)
	case desk.DateNoted:
		s.Dates.Clash = slices.DeleteFunc(s.Dates.Clash, func(x desk.Clash) bool { return x.ID == a.ID })
	case desk.TodoLevel, desk.TodoKeep, desk.TodoDone, desk.TodoUndone, desk.TodoDrop, desk.TodoOpen, desk.TodoShut, desk.TodoAllow:
		return d.duty(a)
	case desk.DateNew:
		return d.keep(a.Text)
	case desk.DateUndo:
		return d.takeBack(a.ID)
	case desk.MailCut:
		s.Mail.Round.Boxes = slices.DeleteFunc(slices.Clone(s.Mail.Round.Boxes), func(x string) bool { return x == a.ID })
	case desk.MailStart:
		s.Mail.Trouble = ""
	case desk.MailRound:
		d.goThrough()
	case desk.MailStop:
		if r := s.Mail.Round; r.Running {
			r.Running, r.Stopped, r.Last, r.Read = false, true, d.Now(), r.Done
		}
	case desk.MailWork:
		if d.offersRex() {
			return desk.ErrNoRex
		}
		ids := strings.Split(a.ID, ",")
		for i, x := range s.Mail.Round.Items {
			if slices.Contains(ids, x.ID) {
				s.Mail.Round.Items[i].Working = true
			}
		}
	case desk.MailCalm:
		s.Mail.Round.Trouble = ""
	case desk.MailShut:
		s.Mail.Round.Open = nil
	case desk.MailOpen, desk.MailNote:
		r := s.Mail.Round
		i := slices.IndexFunc(r.Items, func(x desk.Finding) bool { return x.ID == a.ID })
		if i < 0 {
			return errGone
		}
		if a.Do == desk.MailNote {
			r.Items[i].Noted = true
			return nil
		}
		r.Open = &struct{ ID, Text string }{a.ID, r.Items[i].Subject + "\n\n" + r.Items[i].Why}
	case desk.MailDismiss:
		r := s.Mail.Round
		n := len(r.Items)
		r.Items = slices.DeleteFunc(r.Items, func(x desk.Finding) bool { return x.ID == a.ID })
		if len(r.Items) == n {
			return errGone
		}
	case desk.Trust, desk.Distrust:
		on := a.Do == desk.Trust
		if c := d.chat(a.ID); c != nil {
			c.Trusted = on
		} else if p := d.contact(a.ID); p != nil {
			p.Trusted = on
		} else {
			return errGone
		}
	case desk.PickFor, desk.SayFor, desk.DropFor:
		i := slices.IndexFunc(s.Decide, func(q desk.Dilemma) bool { return q.ID == a.ID })
		if i < 0 {
			return errGone
		}
		s.Decide = slices.Delete(slices.Clone(s.Decide), i, i+1)
	case desk.Say, desk.Hear, desk.SayPick, desk.SayYes, desk.SayNo, desk.SayUndo, desk.SayAgain, desk.SayWork:
		return d.talk(a)
	case desk.NeedsOne:
		c := d.chat(a.ID)
		if c == nil {
			return errGone
		}
		s.Waiting = slices.DeleteFunc(slices.Clone(s.Waiting), func(w desk.Wait) bool { return w.ID == a.ID })
		s.Waiting = append(s.Waiting, desk.Wait{ID: c.ID, App: c.App, Scope: c.Scope, Name: c.Name, Peer: c.Who, Text: spoken[d.lang][c.ID], Type: "text", At: c.Last, From: c.Last, Answer: &desk.Answer{ID: "answer-" + c.ID, State: "writing"}})
	case desk.GreetWrite, desk.GreetSend, desk.GreetStop:
		return d.greet(a)
	case desk.WriteFor, desk.SendIt, desk.UndoIt:
		i := slices.IndexFunc(s.Waiting, func(w desk.Wait) bool { return w.ID == a.ID && w.Idle == "" })
		if i < 0 {
			return errGone
		}
		s.Waiting = slices.Clone(s.Waiting)
		x := waitDraft[d.lang][a.ID]
		x.ID, x.State = "answer-"+a.ID, "draft"
		if old := s.Waiting[i].Answer; old != nil && a.Do == desk.UndoIt {
			x.Text = old.Text
		}
		if a.Do == desk.SendIt {
			x.State, x.Text = "sending", a.Text
			time.AfterFunc(10*time.Second, func() { d.sent(a.ID) })
		}
		s.Waiting[i].Answer = &x
	case desk.NoAnswer:
		i := slices.IndexFunc(s.Waiting, func(w desk.Wait) bool { return w.ID == a.ID && w.Idle == "" })
		if i < 0 {
			return errGone
		}
		s.Waiting = slices.Clone(s.Waiting)
		s.Waiting[i].Idle = "dropped"
	case desk.HandMake, desk.HandTo, desk.HandEdit, desk.HandSend:
		return d.hand(a)
	case desk.SetAway, desk.MarkAway, desk.StartAway, desk.NoteAbsence, desk.EndAbsence:
		return d.leave(a)
	case desk.EndAway, desk.SeenAway:
		if s.Away == nil && len(s.Lately) == 0 {
			return errGone
		}
		s.Away = nil
		s.Lately = nil
	case desk.Unsettle:
		if i := slices.IndexFunc(s.Lately, func(y desk.Settled) bool { return y.ID == a.ID && y.Change }); i >= 0 {
			s.Lately = slices.Delete(slices.Clone(s.Lately), i, i+1)
			break
		}
		if s.Away == nil {
			return errGone
		}
		x := *s.Away
		i := slices.IndexFunc(x.Decided, func(y desk.Settled) bool { return y.ID == a.ID && y.Change })
		if i < 0 {
			return errGone
		}
		x.Decided = slices.Delete(slices.Clone(x.Decided), i, i+1)
		s.Away = &x
	case desk.Free:
		s.Free = &desk.FreeHand{On: true}
	case desk.Unfree:
		s.Free = &desk.FreeHand{}
	case desk.Appoint, desk.Dismiss:
		i := slices.IndexFunc(s.Suggested, func(x desk.Delegate) bool { return x.ID == a.ID })
		if i < 0 {
			return errGone
		}
		x := s.Suggested[i]
		s.Suggested = slices.Delete(slices.Clone(s.Suggested), i, i+1)
		if a.Do == desk.Appoint {
			x.From = ""
			s.Delegates = append(slices.DeleteFunc(slices.Clone(s.Delegates), func(y desk.Delegate) bool { return y.ID == x.ID }), x)
		}
	case desk.Unappoint, desk.Grave, desk.Ungrave:
		i := slices.IndexFunc(s.Delegates, func(x desk.Delegate) bool { return x.ID == a.ID })
		if i < 0 {
			return errGone
		}
		s.Delegates = slices.Clone(s.Delegates)
		x := &s.Delegates[i]
		if a.Do != desk.Unappoint {
			x.Grave = a.Do == desk.Grave
			return nil
		}
		x.People = slices.DeleteFunc(slices.Clone(x.People), func(p desk.Decider) bool { return a.Person == "" || p.ID == a.Person })
		if len(x.People) == 0 {
			s.Delegates = slices.Delete(s.Delegates, i, i+1)
		}
	case desk.TrustAll:
		s.TrustAll = true
	case desk.DistrustAll:
		s.TrustAll = false
	case desk.AddTag:
		p := d.contact(a.ID)
		if p == nil {
			return errGone
		}
		if slices.ContainsFunc(p.Tags, func(t desk.Tag) bool { return t.Text == a.Tag }) {
			return nil
		}
		d.n++
		p.Tags = append(p.Tags, desk.Tag{ID: fmt.Sprint("t", d.n), Text: a.Tag, Sure: true})
		d.count()
	case desk.SetRule:
		for i := range s.Rules {
			if s.Rules[i].Tag == a.Tag {
				s.Rules[i].Rule, s.Rules[i].Set = a.Rule, true
				return nil
			}
		}
		s.Rules = append(s.Rules, desk.TagRule{Tag: a.Tag, Rule: a.Rule, Set: true})
	case desk.Right, desk.Wrong:
		return d.judge(a.ID, a.Do == desk.Right)
	case desk.UseVoice:
		i := slices.IndexFunc(s.Voice.Found, func(x desk.FoundVoice) bool { return x.ID == a.ID })
		if i < 0 {
			return errGone
		}
		x := s.Voice.Found[i]
		s.Voice.On, s.Voice.Name, s.Voice.Path, s.Voice.State = true, x.Name, x.Path, "ok"
	case desk.DropVoice:
		s.Voice.On, s.Voice.Name, s.Voice.Path, s.Voice.State, s.Voice.Cut = false, "", "", "off", false
	case desk.LookAI, desk.LookExtras, desk.LookMade, desk.SignInAI:
	case desk.GetExtras:
		return d.getExtras(a.Text)
	case desk.UseAI:
		x, ok := s.AI.Of(a.ID)
		if !ok || !x.Ready {
			return errGone
		}
		s.AI.On, s.AI.Name, s.AI.Model, s.AI.Chosen, s.AI.Small = x.ID, x.Name, a.Text, true, small[x.ID]
		if s.AI.Sorter == nil || s.AI.Sorter.ID != "ollama" {
			s.AI.Sorter = &desk.SorterAI{ID: x.ID, Name: x.Name}
		}
	case desk.SortWith:
		return sortWith(s, a)
	case desk.SaveCopy:
		return nil
	case desk.OpenCopy:
		next := *s.Backup
		next.Last = &desk.WentBack{At: d.Now(), To: d.Now(), Moved: true}
		next.Last.People.Met, next.Last.People.All = 21, 24
		s.Backup = &next
	case desk.GoBack:
		return d.goBack(a.ID)
	case desk.UseSpare:
		s.AI.Spare = nil
		if x, ok := s.AI.Of(a.ID); ok && x.Ready && x.ID != s.AI.On {
			s.AI.Spare = &desk.SpareAI{ID: x.ID, Name: x.Name, Model: a.Text}
		} else if a.ID != "" {
			return errGone
		}
		s.Chats = slices.Clone(s.Chats)
		for i := range s.Chats {
			if s.Chats[i].Spare = ""; s.AI.Spare != nil && s.Chats[i].Follow == nil {
				s.Chats[i].Spare = "on"
			}
		}
	case desk.SpareIn:
		s.Chats = slices.Clone(s.Chats)
		for i := range s.Chats {
			if s.Chats[i].ID == a.ID {
				s.Chats[i].Spare = a.Text
			}
		}
	case desk.SmallAI:
		s.AI.Saves = a.Text == "on"
	case desk.SortBy:
		s.AI.Sort = a.Text
	case desk.Learn:
		s.Learning.On, s.Learning.Last = true, d.Now()
		s.Net = reads(s.Net, desk.Lark, func(r *desk.Reading) { r.On, r.State, r.Why, r.Known, r.Last = true, "done", "", 7, d.Now() })
	case desk.ReadNow:
		s.Learning.Last, s.Learning.Trouble = d.Now(), ""
	case desk.StopRead:
		s.Learning.On = false
		s.Net = reads(s.Net, desk.Lark, closed)
	case desk.LearnAll:
		s.Net = reads(s.Net, a.App, func(r *desk.Reading) {
			r.On, r.State, r.Why, r.Done, r.Total, r.Of, r.Minutes = true, "read", "", 35, 221, "chats", 4
			r.Shown, r.Since = 21, "2026-09-06"
		})
	case desk.LearnAgain:
		s.Net = reads(s.Net, a.App, func(r *desk.Reading) {
			r.On, r.State, r.Why, r.Done, r.Total, r.Of, r.Minutes = true, "read", "", 0, 221, "chats", 5
		})
	case desk.LearnOn:
		if a.ID != "" {
			if err := sortWith(s, a); err != nil {
				return err
			}
		}
		s.Net = reads(s.Net, a.App, func(r *desk.Reading) {
			r.State, r.Why, r.Left, r.Goes, r.Asks, r.First, r.Next = "read", "", 0, false, 0, 0, time.Time{}
		})
	case desk.LearnMore:
		s.Net = reads(s.Net, a.App, func(r *desk.Reading) {
			r.State, r.Why, r.Asks, r.More, r.First, r.Next = "read", "", 0, 0, 0, time.Time{}
		})
	case desk.StopAll:
		s.Net = reads(s.Net, a.App, closed)
	case desk.ForgetAll:
		s.Net = reads(s.Net, a.App, func(r *desk.Reading) { *r = desk.Reading{App: r.App, Named: r.Named, State: "off", Why: "never"} })
	case desk.Forget:
		s.Learning = desk.Learning{}
		for _, r := range s.Net.Readings {
			s.Net = reads(s.Net, r.App, func(r *desk.Reading) { *r = desk.Reading{App: r.App, State: "off", Why: "never"} })
		}
	case desk.Begin:
		d.begun, s.First = true, "extras"
	case desk.GoToStep:
		s.First, s.Try = a.Text, nil
		if a.Text == "done" {
			s.Try = d.sample("", "ready")
		}
	case desk.TryOne, desk.TryNext:
		if s.Try == nil {
			return errGone
		}
		if a.Do == desk.TryOne {
			s.Try = d.sample(s.Try.Name, "draft")
		} else {
			s.Try = d.sample(s.Try.Name+"!", "ready")
		}
	case desk.Connect:
		for i := range s.Apps {
			if s.Apps[i].App == a.App {
				s.Apps[i].Connected, s.Apps[i].State = true, "ready"
			}
		}
	case desk.Retry:
		if s.Fault != desk.NoFault {
			s.Fault, s.Checked = desk.NoFault, d.Now()
		}
	case desk.PutAwayOn, desk.PutAwayOff:
		d.putAway = a.Do == desk.PutAwayOn
	case desk.Open, desk.Close, desk.Pin, desk.Unpin:
		for i := range d.past {
			x := &d.past[i]
			if x.ID != a.ID {
				continue
			}
			switch a.Do {
			case desk.Open:
				x.Listening = false
				if x.State == desk.Closed {
					x.State, x.In = desk.Idle, "Rex"
				}
			case desk.Close:
				x.State, x.In, x.Listening = desk.Closed, "", false
			default:
				x.Pinned = a.Do == desk.Pin
			}
			return nil
		}
		return errGone
	case desk.HandOver:
		x := cloneNet(s.Net)
		for i := range x.Web.Matters {
			if x.Web.Matters[i].Chat == a.ID {
				x.Web.Matters[i].Session, x.Web.Matters[i].Kind = a.Person, "follows"
			}
		}
		s.Net = x
	case desk.BrowserList, desk.BrowserConnect, desk.SignInOpen, desk.SignInCheck, desk.SignInCancel, desk.AccountLook, desk.AccountOn, desk.AccountOff, desk.AccountRemove, desk.AccountOpen, desk.CommentReply, desk.CommentDismiss, desk.CommentVisit, desk.ToolInstall:
		return d.site(a)
	case desk.RelayOn, desk.RelayOff, desk.RelayLook, desk.RelayCover, desk.RelayUncover, desk.RelayTake, desk.RelayAgain, desk.RelayDone:
		return d.relay(a)
	case desk.FrontCover, desk.FrontUncover, desk.FrontLevel, desk.FrontFileAdd, desk.FrontFileOff, desk.FrontRepo, desk.FrontIssue, desk.FrontNoIssue, desk.FrontDirect, desk.FrontFixer, desk.FrontAgain, desk.FrontDone, desk.FrontSend, desk.FrontBack:
		return d.front(a)
	case desk.ToolsList, desk.ToolLook, desk.ToolAdd, desk.ToolUpgrade, desk.ToolRemove, desk.ToolFix, desk.ToolGuard, desk.ToolTry, desk.ToolEnd, desk.ToolCalm:
		return d.tool(a)
	case desk.NotesOpen:
	case desk.NotesStart, desk.NotesUpdate, desk.NotesSync, desk.NotesRepos, desk.NotesNew, desk.NotesConnect, desk.NotesStop, desk.NotesCalm,
		desk.BringLook, desk.BringShut, desk.BringBack, desk.BringFrom, desk.BringFolder, desk.BringWeb, desk.BringPaste, desk.BringRead, desk.BringOpen, desk.BringAll, desk.BringGroup, desk.BringOne, desk.BringPick, desk.BringTake, desk.BringUndo,
		desk.RecLook, desk.RecShow, desk.RecShut, desk.RecOne, desk.RecAll, desk.RecOpen, desk.RecRead, desk.RecStop, desk.RecCalm, desk.RecDrop, desk.RecSkip, desk.RecUnskip, desk.RecAuto, desk.RecLocal:
		return d.notes(a)
	case desk.NoRex:
		x := *s.Extras
		x.Items = slices.Clone(x.Items)
		for i := range x.Items {
			x.Items[i].Declined = x.Items[i].ID == "rex"
		}
		s.Extras = &x
	case desk.OpenSession:
		if d.offersRex() {
			return desk.ErrNoRex
		}
	case desk.OpenRex, desk.OpenChat:
		// Nothing to open in a made-up service.
	}
	return nil
}

func (d *Service) judge(id string, right bool) error {
	for i := range d.s.Contacts {
		p := &d.s.Contacts[i]
		for j := range p.Tags {
			if p.Tags[j].ID == id {
				if right {
					p.Tags[j].Sure = true
				} else {
					p.Tags = slices.Delete(p.Tags, j, j+1)
				}
				d.count()
				return nil
			}
		}
	}
	return errGone
}

// count keeps the numbers of the rules true.
func (d *Service) count() {
	n := map[string]int{}
	for _, p := range d.s.Contacts {
		for _, t := range p.Tags {
			n[t.Text]++
		}
	}
	for i := range d.s.Rules {
		d.s.Rules[i].People = n[d.s.Rules[i].Tag]
		delete(n, d.s.Rules[i].Tag)
	}
	for tag, k := range n {
		d.s.Rules = append(d.s.Rules, desk.TagRule{Tag: tag, People: k, Rule: desk.RuleOff})
	}
}

func (d *Service) Find(ctx context.Context, app desk.App, scope desk.Scope, query string) (desk.Page, error) {
	if err := d.wait(ctx); err != nil {
		return desk.Page{}, err
	}
	d.mu.Lock()
	defer d.mu.Unlock()
	var p desk.Page
	for _, c := range others(cast[d.lang]) {
		if d.scene == NoLark && app == desk.Lark || d.scene == Fresh && app == desk.WeChat {
			break
		}
		if c.App == app && c.Scope == scope && d.chat(c.ID) == nil && strings.Contains(strings.ToLower(c.Name), strings.ToLower(query)) {
			c.State = desk.Off
			p.Items = append(p.Items, c)
		}
	}
	return p, nil
}

// colleague is somebody whom only the directory has. One has the name of a
// contact, in another department.
type colleague struct{ id, name, team string }

func (d *Service) directory() []colleague {
	n := map[string][3]string{"en": {"Ines Calder", "Design", "Finance"}, "ja": {"水野 澪", "デザイン部", "経理部"}, "es": {"Irene Calvo", "Diseño", "Finanzas"}}[string(d.lang)]
	if n[0] == "" {
		n = [3]string{"温以宁", "设计部", "财务部"}
	}
	out := []colleague{{"b1", n[0], n[1]}}
	if c := d.contact("p5"); c != nil {
		out = append(out, colleague{"b2", c.Name, n[2]})
	}
	return out
}

func (d *Service) Folk(ctx context.Context, app desk.App, query string) (desk.Folk, error) {
	if err := d.wait(ctx); err != nil {
		return desk.Folk{}, err
	}
	d.mu.Lock()
	defer d.mu.Unlock()
	var f desk.Folk
	switch {
	case d.scene == NoLark && app == desk.Lark || d.scene == Fresh:
		return f, nil
	case app == desk.WhatsApp:
		f.In = "chats"
	case app == desk.WeChat || app == desk.Telegram:
		f.In = "contacts"
	default:
		f.In = "directory"
	}
	fits := func(name string) bool {
		return query != "" && strings.Contains(strings.ToLower(name), strings.ToLower(query))
	}
	if app == desk.Lark {
		for _, c := range d.directory() {
			if fits(c.name) {
				f.Items = append(f.Items, desk.Found{Key: c.id, Name: c.name, Team: c.team, App: app, Never: true})
			}
		}
	}
	return f, nil
}

func (d *Service) Sessions(ctx context.Context, query string, all bool) (desk.History, error) {
	if err := d.wait(ctx); err != nil {
		return desk.History{}, err
	}
	d.mu.Lock()
	defer d.mu.Unlock()
	d.fill()
	h := desk.History{PutAway: &desk.PutAway{On: d.putAway, Minutes: 60}}
	for _, x := range d.past {
		switch {
		case !strings.Contains(strings.ToLower(x.Name+x.Dir+x.Chat), strings.ToLower(strings.TrimSpace(query))):
		case scripts[x.ID] && query == "" && !all && !x.Pinned && x.State == desk.Closed:
			h.Hidden++
		default:
			h.Items = append(h.Items, x)
		}
	}
	return h, nil
}

// sample is a message for the first draft: of the chat with that name, or
// with "!" behind it of another one.
func (d *Service) sample(name, state string) *desk.Sample {
	var all []desk.Sample
	for _, w := range d.s.Waiting {
		if x := waitDraft[d.lang][w.ID]; w.Text != "" && x.Text != "" {
			all = append(all, desk.Sample{Name: w.Name, App: w.App, Text: w.Text, At: w.At, State: state, Draft: x.Text})
		}
	}
	if len(all) == 0 {
		return nil
	}
	i := max(0, slices.IndexFunc(all, func(x desk.Sample) bool { return x.Name == strings.TrimSuffix(name, "!") }))
	if strings.HasSuffix(name, "!") {
		i = (i + 1) % len(all)
	}
	x := all[i]
	if state != "draft" {
		x.Draft = ""
	}
	return &x
}
