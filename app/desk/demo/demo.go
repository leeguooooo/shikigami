// Package demo is a service made up for looking at the app. It reads nothing
// and sends nothing; every name in it is invented.
package demo

import (
	"context"
	"fmt"
	"slices"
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
	// Delay is how long everything takes.
	Delay time.Duration
	// Now is the clock; time.Now unless a test sets it.
	Now func() time.Time

	mu        sync.Mutex
	scene     Scene
	lang      string
	s         desk.Snapshot
	past      []desk.Thread
	beside    []string          // whose calendars the user chose
	shelves   map[string]string // the calendar on this Mac of somebody
	putAway   bool
	watchers  map[int]func()
	questions map[string]asked
	before    map[string]*desk.Net // by what takes a change back
	marked    map[string]marked
	over      map[string]bool   // what the user said of a matter in a report
	called    map[string]string // and what they call one
	n         int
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
	d.scene, d.s, d.begun = scene, desk.Snapshot{}, false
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

// Leave sets the user's own leave, or what is left to see of the last one.
func (d *Service) Leave(x *desk.Away) {
	d.mu.Lock()
	d.fill()
	d.s.Away = x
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
	c.Asks, c.Chats, c.Rules = slices.Clone(c.Asks), slices.Clone(c.Chats), slices.Clone(c.Rules)
	c.Contacts = slices.Clone(c.Contacts)
	c.Blocked, c.Board = slices.Clone(c.Blocked), slices.Clone(c.Board)
	c.Delegates, c.Suggested = slices.Clone(c.Delegates), slices.Clone(c.Suggested)
	if c.Mail != nil {
		c.Mail = &desk.Mailbox{Trouble: c.Mail.Trouble, Items: slices.Clone(c.Mail.Items), Round: cloneRound(c.Mail.Round)}
	}
	c.Douyin, c.WeCom, c.Tools = cloneSite(c.Douyin), cloneRelay(c.WeCom), cloneTools(c.Tools)
	c.Front = cloneFront(c.Front)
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
	case desk.CoverAll, desk.GoLive, desk.Leave, desk.Trust, desk.TrustAll, desk.Free, desk.Learn, desk.Forget, desk.ForgetThing, desk.AccountOn, desk.AccountRemove:
		return "", true
	case desk.Unwatch:
		for _, x := range d.s.Mail.Items {
			if x.ID == a.ID {
				return x.Subject, true
			}
		}
	case desk.MailRound:
		// Asked once, about the mailboxes it may read.
		return mailbox, d.s.Mail.Round.Last.IsZero()
	case desk.HandSend:
		return d.noteOf(a.ID), true
	case desk.SetAway:
		return d.awayCard(a), true
	case desk.ToolAdd, desk.ToolRemove, desk.ToolTry:
		return d.toolDetail(a), true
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
		c.State, c.Reason, c.Until, c.Waiting = st, "", time.Time{}, 0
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
	case desk.Cover:
		if d.chat(a.ID) == nil {
			for _, c := range others(cast[d.lang]) {
				if c.ID == a.ID {
					c.Last = d.Now()
					s.Chats = append(s.Chats, c)
				}
			}
		}
		return state(desk.Covered)
	case desk.Hold:
		return state(desk.Held)
	case desk.TurnOff:
		return state(desk.Off)
	case desk.Leave:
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
		c.Review = a.Do == desk.ReviewOn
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
	case desk.WeChatSeen:
		s.WeChatNews = false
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
	case desk.Untie:
		d.over["cut:"+a.ID+a.Tag+a.Text] = true
	case desk.NameThing:
		d.called[a.ID] = a.Text
	case desk.DatesOn, desk.DatesOff:
		s.Dates.On = a.Do == desk.DatesOn
	case desk.DatePlace:
		s.Dates.Place = a.Text
	case desk.DateNoted:
		s.Dates.Clash = slices.DeleteFunc(s.Dates.Clash, func(x desk.Clash) bool { return x.ID == a.ID })
	case desk.TodoLevel, desk.TodoKeep, desk.TodoDone, desk.TodoUndone, desk.TodoDrop, desk.TodoOpen, desk.TodoShut, desk.TodoAllow:
		return d.duty(a)
	case desk.DateUndo:
		return d.takeBack(a.ID)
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
	case desk.HandMake, desk.HandTo, desk.HandEdit, desk.HandSend:
		return d.hand(a)
	case desk.SetAway, desk.NoteAbsence, desk.EndAbsence:
		return d.leave(a)
	case desk.EndAway, desk.SeenAway:
		if s.Away == nil {
			return errGone
		}
		s.Away = nil
	case desk.Unsettle:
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
				s.Rules[i].Rule = a.Rule
				return nil
			}
		}
		s.Rules = append(s.Rules, desk.TagRule{Tag: a.Tag, Rule: a.Rule})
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
	case desk.LookAI, desk.LookExtras, desk.SignInAI:
	case desk.GetExtras:
		return d.getExtras(a.Text)
	case desk.UseAI:
		x, ok := s.AI.Of(a.ID)
		if !ok || !x.Ready {
			return errGone
		}
		s.AI.On, s.AI.Name, s.AI.Model, s.AI.Chosen, s.AI.Small = x.ID, x.Name, a.Text, true, small[x.ID]
	case desk.SmallAI:
		s.AI.Saves = a.Text == "on"
	case desk.Learn:
		s.Learning.On, s.Learning.Last = true, d.Now()
	case desk.ReadNow:
		s.Learning.Last, s.Learning.Trouble = d.Now(), ""
	case desk.StopRead:
		s.Learning.On = false
	case desk.Forget:
		s.Learning = desk.Learning{}
	case desk.Begin:
		d.begun, s.First = true, "extras"
	case desk.GoToStep:
		s.First = a.Text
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
	case desk.FrontPause, desk.FrontResume, desk.FrontCover, desk.FrontUncover, desk.FrontCap, desk.FrontLevel, desk.FrontFileAdd, desk.FrontFileOff, desk.FrontRepo, desk.FrontIssue, desk.FrontNoIssue, desk.FrontDirect, desk.FrontFixer, desk.FrontAgain, desk.FrontDone, desk.FrontSend, desk.FrontBack:
		return d.front(a)
	case desk.ToolsList, desk.ToolLook, desk.ToolAdd, desk.ToolUpgrade, desk.ToolRemove, desk.ToolFix, desk.ToolTry, desk.ToolEnd, desk.ToolCalm:
		return d.tool(a)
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
