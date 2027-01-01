// Package link is the real on-call service: a child process,
// `shikigami lark oncall app`, that says one JSON per line. The rules of what
// needs a yes are all on its side.
package link

import (
	"bufio"
	"context"
	"encoding/json"
	"errors"
	"io"
	"os/exec"
	"runtime"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/leeguooooo/shikigami/app/desk"
)

const protocol = 1

const (
	greetWithin = 20 * time.Second
	// WeChat needs seconds to read, and a closed session to open.
	answerWithin = 90 * time.Second
	// A restart shorter than this, as after an upgrade, is not shown.
	patience = 8 * time.Second
)

// Client keeps the child running and remembers what it said last.
type Client struct {
	// Locate says how to start shikigami. It is asked again before every start.
	Locate func() (Command, error)
	// Dial, when set, reaches a service on another machine instead.
	Dial func(context.Context) (io.ReadWriteCloser, error)
	// Waits are the pauses between starts that fail, the last one repeated.
	Waits []time.Duration
	// Grace is how long a lost connection of Dial is not shown.
	Grace time.Duration
	// Greet is how long shikigami may take to answer after it started.
	Greet time.Duration
	// Pairing, when set, lets shikigami give out the link for a new phone, and
	// ask the user about the phone in Lark.
	Pairing *Pairing
	// Passes, when set, keeps what the user agrees to for a kind of work.
	Passes Passes
	// Prove has the user prove that this Mac is theirs, before such a yes.
	Prove   func(project, work string) error
	passing sync.Mutex
	// Grants and ProveSite are the same for signing in to websites.
	Grants    Grants
	ProveSite func(at desk.LoginAsk, choice string) error
	// Signer, on a phone, agrees with the phone's own key.
	Signer   Signer
	granting sync.Mutex
	telling  sync.Mutex
	looking  sync.Mutex
	// Notices, when set, shows notifications on this Mac.
	Notices *Notices
	// Renews, when set, tells whether an old shikigami may be brought up to
	// date without asking.
	Renews func() bool
	// Fetch installs shikigami where there is none.
	Fetch func(context.Context) error
	// Bundled came with the app and is taken before anything is loaded.
	Bundled Bundled
	// Log, when set, keeps what went wrong.
	Log   *Log
	tried bool // only run touches it

	mu       sync.Mutex
	proc     *proc // nil while none answers
	cmd      Command
	snap     *desk.Snapshot
	lang     string        // the app's, for what the service says to it
	away     bool          // nobody looks at the app
	fault    desk.Fault    // why there is no proc, once that is sure
	last     desk.Checkup  // how the last start failed
	skipped  []desk.App    // what shikigami starts without
	again    bool          // the child was ended to start it another way
	news     chan struct{} // closed at every change of the above
	kick     chan struct{}
	watchers map[int]func()
	n        int
	stop     context.CancelFunc
	cut      context.CancelFunc // ends the connection there is, or the child
	renewing bool
	// newest: the last try found nothing newer to install.
	newest  bool
	renewed time.Time // the last try
}

// Pairing is the Mac's side of a new phone.
type Pairing struct {
	// Now is where it stands.
	Now func() Pair
	// Open is asked for a link, and Answer is the user's word on a phone.
	Open   func() error
	Answer func(key string, yes bool)
	// Lost is told that the user lost a phone.
	Lost func()
}

type Pair struct {
	Link   string    `json:"link"`
	Until  time.Time `json:"until"`
	Asking *Asking   `json:"asking"`
	// Error is why there is no link.
	Error string `json:"error,omitempty"`
}

type Asking struct {
	Key  string `json:"key"`
	Name string `json:"name"`
	Code string `json:"code"`
	Mac  bool   `json:"mac,omitempty"`
}

type proc struct {
	in      io.WriteCloser
	mu      sync.Mutex
	n       int
	waiting map[int]chan answer
	gone    chan struct{}
	can     map[string]bool // only read() touches it, and talk
	step    string          // what it began last, before it answers; under Client.mu
	talk    *desk.Assist
}

type answer struct {
	ID    int
	OK    json.RawMessage
	Ask   *struct{ Question, Name, Detail, Why string }
	Error string
	// Message is the directory, when that is what is gone.
	Message string
	// Note is that without the names shikigami knows, for the log.
	Note string
	// Maybe: it may have been done all the same.
	Maybe bool
	// At is where the tab is that Rex did not switch to.
	At *desk.Shut

	Event string
	State *desk.Snapshot
	// Talk comes by itself, and is part of every state after it.
	Talk *desk.Assist
	// With the event "phone": a link is wanted, or the user answered.
	Want   bool
	Lost   bool
	Answer *struct {
		Key string
		Yes bool
	}
	// Drop comes with the events "same" and "site": what the user took back.
	Drop []string
	// With the event "site": it was used, at that time.
	Used string
	When int64
	// Step comes with the event "step", before the first answer.
	Step string
	// With the events "notify" and "unnotify".
	Notice *desk.Notice
	IDs    []string
}

func New() *Client {
	return &Client{Locate: Installed, Waits: []time.Duration{time.Second, 2 * time.Second, 5 * time.Second, 30 * time.Second},
		Grace: patience, Greet: greetWithin, Fetch: fetch, Bundled: bundled(), news: make(chan struct{}), kick: make(chan struct{}, 1), watchers: map[int]func(){}}
}

// Start begins to look for the service. Close ends the child.
func (c *Client) Start() {
	ctx, cancel := context.WithCancel(context.Background())
	c.stop = cancel
	go c.keep(ctx)
}

func (c *Client) Close() {
	if c.stop != nil {
		c.stop()
	}
}

// Wake connects anew at once, as after the phone slept.
func (c *Client) Wake() {
	c.mu.Lock()
	cut := c.cut
	c.mu.Unlock()
	if cut != nil {
		cut()
	}
	select {
	case c.kick <- struct{}{}:
	default:
	}
}

func (c *Client) set(fn func()) {
	c.mu.Lock()
	fn()
	close(c.news)
	c.news = make(chan struct{})
	fns := make([]func(), 0, len(c.watchers))
	for _, w := range c.watchers {
		fns = append(fns, w)
	}
	c.mu.Unlock()
	for _, w := range fns {
		w()
	}
}

func (c *Client) keep(ctx context.Context) {
	var since time.Time // since when nothing answers
	late := time.AfterFunc(time.Hour, func() {})
	defer func() { late.Stop() }()
	for try := 0; ctx.Err() == nil; {
		if since.IsZero() {
			since = time.Now()
		}
		c.mu.Lock()
		c.again = false
		c.mu.Unlock()
		fault, answered := c.run(ctx)
		c.mu.Lock()
		again := c.again
		c.mu.Unlock()
		if again && ctx.Err() == nil {
			try = 0
			continue
		}
		if answered && c.Dial != nil {
			// Dialling may take long to fail, and what shows is old.
			late.Stop()
			late = time.AfterFunc(c.Grace, func() {
				c.set(func() {
					if c.proc == nil && c.fault == desk.NoFault && ctx.Err() == nil {
						c.fault, c.snap = desk.Far, nil
					}
				})
			})
		}
		if ctx.Err() != nil {
			return
		}
		if answered {
			since, try = time.Now(), 0
		}
		wait := c.Waits[min(try, len(c.Waits)-1)]
		try++
		c.mu.Lock()
		shown := c.snap != nil && c.fault == desk.NoFault
		c.mu.Unlock()
		if (fault != desk.Silent && fault != desk.Far) || !shown || time.Since(since)+wait > patience {
			c.set(func() { c.fault, c.snap = fault, nil })
		}
		select {
		case <-ctx.Done():
		case <-time.After(wait):
		case <-c.kick:
		}
	}
}

// run is the life of one child: why it ended, and whether it ever answered.
func (c *Client) run(ctx context.Context) (why desk.Fault, answered bool) {
	if c.Dial != nil {
		return c.far(ctx)
	}
	how, err := c.Locate()
	if err != nil && c.first(ctx) {
		how, err = c.Locate()
	}
	if err != nil {
		return desk.Missing, false
	}
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()
	var cut atomic.Bool
	c.mu.Lock()
	c.cut = func() { cut.Store(true); cancel() }
	args := []string{"lark", "oncall", "app"}
	if len(c.skipped) > 0 {
		args = append(args, "skip", joined(c.skipped))
	}
	c.mu.Unlock()
	cmd := how.command(ctx, args...)
	in, err := cmd.StdinPipe()
	if err != nil {
		return desk.Silent, false
	}
	out, err := cmd.StdoutPipe()
	if err != nil {
		return desk.Silent, false
	}
	if err := cmd.Start(); err != nil {
		c.failed(desk.Checkup{Was: "start"})
		return desk.Silent, false
	}
	p := &proc{in: in, waiting: map[int]chan answer{}, gone: make(chan struct{})}
	go func() {
		defer close(p.gone)
		c.read(p, out)
		cancel()
		_ = cmd.Wait()
	}()
	defer func() { _ = in.Close(); cancel(); <-p.gone }()

	why, answered = c.talk(ctx, p, how)
	if answered && !cut.Load() {
		c.failed(desk.Checkup{Was: "lost"})
	}
	c.mu.Lock()
	step := p.step
	c.mu.Unlock()
	if answered || why != desk.Silent || ctx.Err() == nil {
		if !answered && why == desk.Silent {
			c.failed(desk.Checkup{Was: "mute", Waited: c.Greet, At: at(step)})
		}
		return why, answered
	}
	<-p.gone
	if !cut.Load() {
		c.failed(desk.Checkup{Was: "ended", Exit: cmd.ProcessState.ExitCode(), At: at(step)})
	}
	if step != "" { // one from before this command names none
		return desk.Silent, false
	}
	// It ended without a word: one from before this command, if it runs at all.
	if how.command(context.Background(), "--version").Run() == nil {
		return desk.TooOld, false
	}
	return desk.Silent, false
}

// far is the life of one connection to another machine.
func (c *Client) far(ctx context.Context) (why desk.Fault, answered bool) {
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()
	c.mu.Lock()
	c.cut = cancel
	c.mu.Unlock()
	reach, stop := context.WithTimeout(ctx, greetWithin)
	conn, err := c.Dial(reach)
	stop()
	if err != nil {
		var fault desk.Fault
		if errors.As(err, &fault) {
			return fault, false
		}
		return desk.Far, false
	}
	p := &proc{in: conn, waiting: map[int]chan answer{}, gone: make(chan struct{})}
	go func() {
		defer close(p.gone)
		c.read(p, conn)
		cancel()
	}()
	defer func() { _ = conn.Close(); <-p.gone }()
	why, answered = c.talk(ctx, p, Command{})
	if why == desk.Silent {
		why = desk.Far
	}
	return why, answered
}

// talk greets the service, and lasts as long as it answers.
func (c *Client) talk(ctx context.Context, p *proc, how Command) (why desk.Fault, answered bool) {
	hello, stop := context.WithTimeout(ctx, c.Greet)
	defer stop()
	c.mu.Lock()
	lang := c.lang
	c.mu.Unlock()
	got, err := p.call(hello, c.greeting(lang))
	if err != nil {
		if got.Error == "protocol" {
			// It names its own number only to people; an app this old is told to go.
			return desk.AppOld, false
		}
		return desk.Silent, false
	}
	var now string
	c.set(func() { c.proc, c.cmd, now = p, how, c.lang })
	if now != lang {
		c.Speak(now)
	}
	go c.Tell()
	go c.tellPasses()
	go c.tellSites()
	c.mu.Lock()
	away := c.away
	c.mu.Unlock()
	if away {
		go c.look()
	}
	select {
	case <-p.gone:
	case <-ctx.Done():
	}
	c.mu.Lock()
	c.proc = nil
	c.mu.Unlock()
	return desk.Silent, true
}

// Tell says where the pairing of a phone stands.
func (c *Client) Tell() { c.tell(nil) }

func (c *Client) tell(failed error) {
	if c.Pairing == nil {
		return
	}
	c.telling.Lock() // so that what is said last is what is so
	defer c.telling.Unlock()
	ctx, cancel := context.WithTimeout(context.Background(), greetWithin)
	defer cancel()
	var p *proc
	is := func() bool { p = c.proc; return p != nil }
	if failed != nil {
		_ = c.until(ctx, is, desk.NotSetUp) // the greeting may just be under way
	}
	c.mu.Lock()
	ok := is()
	c.mu.Unlock()
	if !ok {
		return // the next one is told when it starts
	}
	now := c.Pairing.Now()
	if failed != nil {
		now.Error = failed.Error()
	}
	_, _ = p.call(ctx, map[string]any{"do": "phones", "now": now})
}

func (c *Client) greeting(lang string) map[string]any {
	m := map[string]any{"do": "hello", "protocol": protocol, "people": true, "apps": desk.Apps, "cards": desk.Cards}
	if c.Pairing != nil {
		m["phones"] = true
	}
	if c.Passes != nil {
		m["shares"] = true
	}
	if c.Grants != nil {
		m["sites"] = true
	}
	if c.Notices != nil {
		m["notifies"] = true
	}
	if lang != "" {
		m["locale"] = lang
	}
	return m
}

// Speak has the service say what it says to the app in a language: zh, en, ja
// or es.
func (c *Client) Speak(lang string) {
	c.mu.Lock()
	p := c.proc
	c.lang = lang
	c.mu.Unlock()
	if p != nil {
		go func() {
			ctx, cancel := context.WithTimeout(context.Background(), greetWithin)
			defer cancel()
			_, _ = p.call(ctx, c.greeting(lang))
		}()
	}
}

// Front tells the service whether the user looks at the app. While they do not,
// it makes its snapshots less often.
func (c *Client) Front(on bool) {
	c.mu.Lock()
	same := c.away == !on
	c.away = !on
	c.mu.Unlock()
	if !same {
		go c.look()
	}
}

func (c *Client) look() {
	c.looking.Lock() // so that what is said last is what is so
	defer c.looking.Unlock()
	c.mu.Lock()
	p, away := c.proc, c.away
	c.mu.Unlock()
	if p == nil {
		return // the next one is told when it starts
	}
	ctx, cancel := context.WithTimeout(context.Background(), greetWithin)
	defer cancel()
	_, _ = p.call(ctx, map[string]any{"do": "front", "on": !away}) // one from before this refuses, and goes on as it did
}

func (c *Client) read(p *proc, out io.Reader) {
	lines := bufio.NewScanner(out)
	lines.Buffer(nil, 16<<20)
	for lines.Scan() {
		var a answer
		if json.Unmarshal(lines.Bytes(), &a) != nil {
			continue
		}
		if a.Event == "step" {
			c.mu.Lock()
			p.step = a.Step
			c.mu.Unlock()
			continue
		}
		if a.Event == "sessions" {
			c.set(func() {})
			continue
		}
		if a.Event == "phone" && c.Pairing != nil {
			if a.Want {
				go func() {
					if err := c.Pairing.Open(); err != nil {
						c.tell(err)
					}
				}()
			}
			if a.Lost && c.Pairing.Lost != nil {
				go c.Pairing.Lost()
			}
			if a.Answer != nil {
				go c.Pairing.Answer(a.Answer.Key, a.Answer.Yes)
			}
			continue
		}
		if a.Event == "same" && c.Passes != nil {
			go func() {
				_ = c.Passes.Drop(a.Drop) // gone for this run also when the keychain does not answer
				c.tellPasses()
			}()
			continue
		}
		if a.Event == "site" && c.Grants != nil {
			go c.sited(a.Drop, a.Used, a.When)
			continue
		}
		if a.Event == "state" && a.State != nil {
			s := *a.State
			s.ReadOnly, s.Talk = !p.can[string(desk.Pause)], p.talk
			c.set(func() {
				if s.Fault == desk.NotSetUp {
					c.fault, c.snap = desk.NotSetUp, nil
				} else {
					s.Behind = c.behind(s.Version)
					c.fault, c.snap = desk.NoFault, &s
				}
			})
			continue
		}
		if a.Event == "talk" && a.Talk != nil {
			p.talk = a.Talk
			c.set(func() {
				if c.snap != nil {
					s := *c.snap
					s.Talk = a.Talk
					c.snap = &s
				}
			})
			continue
		}
		if a.Event == "notify" && c.Notices != nil && a.Notice != nil {
			c.Notices.Show(*a.Notice)
		}
		if a.Event == "unnotify" && c.Notices != nil {
			c.Notices.Take(a.IDs)
		}
		if a.Event != "" {
			continue
		}
		if p.can == nil { // the first answer is to the greeting
			var ok struct{ Can []string }
			_ = json.Unmarshal(a.OK, &ok)
			p.can = map[string]bool{}
			for _, v := range ok.Can {
				p.can[v] = true
			}
		}
		p.mu.Lock()
		ch := p.waiting[a.ID]
		delete(p.waiting, a.ID)
		p.mu.Unlock()
		if ch != nil {
			ch <- a
		}
	}
}

var (
	errClosed = errors.New("the on-call service went away")
	errUnsent = errors.New("the on-call service was gone already")
)

func (p *proc) call(ctx context.Context, m map[string]any) (answer, error) {
	ch := make(chan answer, 1)
	p.mu.Lock()
	p.n++
	id := p.n
	m["id"] = id
	p.waiting[id] = ch
	b, err := json.Marshal(m)
	if err == nil {
		_, err = p.in.Write(append(b, '\n'))
	}
	if err != nil {
		delete(p.waiting, id)
	}
	p.mu.Unlock()
	if err != nil {
		// Its end is noticed a moment later than the closed pipe.
		select {
		case <-p.gone:
		case <-ctx.Done():
		}
		return answer{}, errUnsent
	}
	select {
	case a := <-ch:
		switch a.Error {
		case "":
			return a, nil
		case "expired":
			return a, desk.ErrExpired
		case "readonly":
			return a, desk.ErrReadOnly
		case "blocked":
			if a.At != nil {
				return a, a.At
			}
			return a, desk.ErrBlocked
		case "gone":
			return a, desk.ErrGone
		case "unsure":
			return a, desk.ErrUnsure
		case "rex":
			return a, desk.ErrNoRex
		case "never":
			return a, desk.ErrNever
		case "password":
			return a, desk.ErrPassword
		case "file":
			return a, desk.ErrFile
		case "newer":
			return a, desk.ErrNewer
		case "moved":
			return a, &desk.Moved{Dir: a.Message}
		case "unclear":
			return a, &desk.Unclear{Say: a.Message}
		}
		failed := &desk.Failed{Code: a.Error, Maybe: a.Maybe && desk.Changes(m)}
		if a.Message != a.Error {
			failed.Reason = desk.Plain(a.Message)
		}
		return a, failed
	case <-p.gone:
		return answer{}, errClosed
	case <-ctx.Done():
		p.mu.Lock()
		delete(p.waiting, id)
		p.mu.Unlock()
		return answer{}, ctx.Err()
	}
}

// until waits for what is looked for, or a fault other than but.
func (c *Client) until(ctx context.Context, is func() bool, but desk.Fault) error {
	for {
		c.mu.Lock()
		ok, fault, news := is(), c.fault, c.news
		c.mu.Unlock()
		if ok {
			return nil
		}
		if fault != desk.NoFault && fault != but {
			return fault
		}
		select {
		case <-news:
		case <-ctx.Done():
			return ctx.Err()
		}
	}
}

func (c *Client) Load(ctx context.Context) (s desk.Snapshot, err error) {
	err = c.until(ctx, func() bool {
		if c.snap != nil {
			s = *c.snap
		}
		return c.snap != nil
	}, desk.NoFault)
	return s, err
}

func (c *Client) Watch(fn func()) (stop func()) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.n++
	id := c.n
	c.watchers[id] = fn
	return func() {
		c.mu.Lock()
		defer c.mu.Unlock()
		delete(c.watchers, id)
	}
}

func (c *Client) call(ctx context.Context, m map[string]any) (got answer, err error) {
	defer func() { c.Log.noted(m, got, err) }()
	ctx, cancel := context.WithTimeout(ctx, answerWithin)
	defer cancel()
	var p, dead *proc
	for {
		if err := c.until(ctx, func() bool { p = c.proc; return p != nil && p != dead }, desk.NotSetUp); err != nil {
			if errors.Is(err, context.DeadlineExceeded) { // it was never sent
				err = &desk.Failed{Code: "late", Err: err}
			}
			return answer{}, err
		}
		got, err := p.call(ctx, m)
		if err != errUnsent {
			return got, unanswered(m, err)
		}
		dead = p // no whole line reached it, so the next one may get the same
	}
}

func (c *Client) Do(ctx context.Context, a desk.Action) (*desk.Question, error) {
	if a.Do == desk.Renew {
		return nil, c.renew(ctx)
	}
	if a.Do == desk.Skip || a.Do == desk.Unskip {
		c.skip(a.App, a.Do == desk.Skip)
		return nil, nil
	}
	if a.Do == desk.Begin && c.Dial == nil {
		if err := c.install(ctx); err != nil {
			return nil, err
		}
	}
	if a.Do == desk.Retry {
		if done, err := c.repair(ctx); done {
			return nil, err
		}
	}
	got, err := c.call(ctx, map[string]any{"do": "act", "act": a})
	if err != nil {
		return nil, err
	}
	if a.Do == desk.OpenChat && c.Dial != nil {
		var at struct{ Page string }
		if json.Unmarshal(got.OK, &at) != nil || !opensChat(at.Page) {
			return nil, desk.ErrReadOnly // an older shikigami opened it over there
		}
		return nil, &desk.ChatPage{Page: at.Page}
	}
	if got.Ask == nil {
		var at struct {
			App, TTY *string
			Tab      *desk.FarTab
			Rex      string
			Can      bool
		}
		if json.Unmarshal(got.OK, &at) != nil {
			return nil, nil
		}
		switch {
		case at.App != nil && at.TTY != nil:
			return nil, &desk.Elsewhere{App: *at.App, TTY: *at.TTY}
		case at.Tab != nil && c.Dial != nil:
			return nil, at.Tab
		case at.Rex == "gone":
			return nil, desk.ErrGone
		case at.Rex != "" && at.Rex != "ok":
			return nil, &desk.NoBridge{Why: at.Rex, Can: at.Can}
		case c.Dial != nil && (a.Do == desk.Open || a.Do == desk.OpenSession):
			return nil, desk.ErrReadOnly // an older shikigami opened it over there
		}
		return nil, nil
	}
	// The name is the service's: what the yes is about, not what was clicked.
	a.Name = got.Ask.Name
	return &desk.Question{ID: got.Ask.Question, Action: a, Detail: got.Ask.Detail, Why: got.Ask.Why}, nil
}

// opensChat tells whether an address from another Mac shows a chat in its app,
// and is nothing else that this Mac would open.
func opensChat(page string) bool {
	for _, x := range []string{"lark://applink.larksuite.com/client/chat/open?", "lark://applink.feishu.cn/client/chat/open?", "slack://channel?", "whatsapp://send?phone="} {
		if strings.HasPrefix(page, x) {
			return true
		}
	}
	return page == "whatsapp://"
}

func (c *Client) Give(ctx context.Context, a desk.Action) (g desk.Gave, err error) {
	got, err := c.call(ctx, map[string]any{"do": "act", "act": a})
	if err != nil {
		return g, err
	}
	if got.Ask != nil {
		g.Ask = &desk.Question{ID: got.Ask.Question, Action: a, Detail: got.Ask.Detail, Why: got.Ask.Why}
		return g, nil
	}
	return g, json.Unmarshal(got.OK, &g)
}

func (c *Client) Steps(ctx context.Context, of desk.Chat) ([]desk.Trace, error) {
	got, err := c.call(ctx, map[string]any{"do": "steps", "app": of.App, "chat": of.ID})
	if err != nil {
		return nil, err
	}
	var x struct{ Items []desk.Trace }
	return x.Items, json.Unmarshal(got.OK, &x)
}

func (c *Client) Said(ctx context.Context, of []desk.Chat) ([]desk.LastWord, error) {
	list := make([]map[string]any, len(of))
	for i, x := range of {
		list[i] = map[string]any{"app": x.App, "id": x.ID}
	}
	got, err := c.call(ctx, map[string]any{"do": "said", "chats": list})
	if err != nil {
		return nil, err
	}
	var x struct{ Items []desk.LastWord }
	return x.Items, json.Unmarshal(got.OK, &x)
}

func (c *Client) Confirm(ctx context.Context, id string) error {
	_, err := c.call(ctx, map[string]any{"do": "confirm", "question": id})
	return err
}

func (c *Client) Find(ctx context.Context, app desk.App, scope desk.Scope, query string) (p desk.Page, err error) {
	got, err := c.call(ctx, map[string]any{"do": "find", "app": app, "scope": scope, "query": query})
	if err == nil {
		err = json.Unmarshal(got.OK, &p)
	}
	return p, err
}

func (c *Client) Folk(ctx context.Context, app desk.App, query string) (f desk.Folk, err error) {
	got, err := c.call(ctx, map[string]any{"do": "folk", "app": app, "query": query})
	if err == nil {
		err = json.Unmarshal(got.OK, &f)
	}
	return f, err
}

func (c *Client) Sessions(ctx context.Context, query string, all bool) (h desk.History, err error) {
	got, err := c.call(ctx, map[string]any{"do": "sessions", "query": query, "all": all})
	if err == nil {
		err = json.Unmarshal(got.OK, &h)
	}
	for i := range h.Items {
		if h.Items[i].Waits {
			h.Items[i].State = desk.Waiting
		}
	}
	return h, err
}

func (c *Client) Daily(ctx context.Context, ask desk.DailyAsk) (d desk.Daily, err error) {
	got, err := c.call(ctx, map[string]any{"do": "daily", "day": ask.Day, "kind": ask.Kind, "key": ask.Key, "by": ask.By, "span": ask.Span})
	if err == nil {
		err = json.Unmarshal(got.OK, &d)
	}
	return d, err
}

func (c *Client) Year(ctx context.Context, year int) (y desk.Year, err error) {
	got, err := c.call(ctx, map[string]any{"do": "year", "year": year})
	if err == nil {
		err = json.Unmarshal(got.OK, &y)
	}
	return y, err
}

func (c *Client) Folks(ctx context.Context, ask desk.FolksAsk) (x desk.Folks, err error) {
	got, err := c.call(ctx, map[string]any{"do": "folks", "query": ask.Query, "circle": ask.Circle, "from": ask.From})
	if err == nil {
		err = json.Unmarshal(got.OK, &x)
	}
	return x, err
}

func (c *Client) Card(ctx context.Context, id string) (x desk.Card, err error) {
	got, err := c.call(ctx, map[string]any{"do": "person", "key": id})
	if err == nil {
		err = json.Unmarshal(got.OK, &x)
	}
	return x, err
}

func (c *Client) Calendars(ctx context.Context, ids []string, keep bool) (x desk.Calendars, err error) {
	if ids == nil {
		ids = []string{}
	}
	got, err := c.call(ctx, map[string]any{"do": "free", "ids": ids, "keep": keep})
	if err == nil {
		err = json.Unmarshal(got.OK, &x)
	}
	return x, err
}

func (c *Client) Agenda(ctx context.Context, a desk.AgendaAsk) (x desk.Agenda, err error) {
	m := map[string]any{"do": "agenda", "from": a.From.Format(time.DateOnly), "days": a.Days, "ids": append([]string{}, a.With...)}
	if a.Keep != nil {
		m["keep"] = a.Keep
	}
	got, err := c.call(ctx, m)
	if err == nil {
		err = json.Unmarshal(got.OK, &x)
	}
	return x, err
}

func (c *Client) Draft(ctx context.Context, text string, at time.Time) (x desk.Draft, err error) {
	m := map[string]any{"do": "draft", "text": text}
	if !at.IsZero() {
		m["at"] = at
	}
	got, err := c.call(ctx, m)
	if err == nil {
		err = json.Unmarshal(got.OK, &x)
	}
	return x, err
}

func (c *Client) Taken(ctx context.Context, at time.Time) ([]string, error) {
	got, err := c.call(ctx, map[string]any{"do": "taken", "at": at})
	var x struct{ Titles []string }
	if err == nil {
		err = json.Unmarshal(got.OK, &x)
	}
	return x.Titles, err
}

func (c *Client) Shift(ctx context.Context, s desk.ShiftStep) (r desk.ShiftDone, err error) {
	m := map[string]any{"do": "shift", "app": s.App, "who": s.Who, "step": s.Do, "shift": s.ID}
	if s.To != nil {
		m["to"] = s.To
	}
	if s.Cover != nil {
		m["cover"] = s.Cover
	}
	got, err := c.call(ctx, m)
	if err == nil {
		err = json.Unmarshal(got.OK, &r)
	}
	return r, err
}

func (c *Client) Note(ctx context.Context, a desk.Action) (n desk.Noted, err error) {
	got, err := c.call(ctx, map[string]any{"do": "act", "act": a})
	if err == nil {
		err = json.Unmarshal(got.OK, &n)
	}
	return n, err
}

func (c *Client) Where(ctx context.Context, app desk.App) (p desk.Place, err error) {
	err = c.join(ctx, map[string]any{"step": "where", "app": app}, &p)
	return p, err
}

func (c *Client) Join(ctx context.Context, app desk.App, field, key string) (j desk.Joined, err error) {
	err = c.join(ctx, map[string]any{"step": "connect", "app": app, "field": field, "key": key}, &j)
	return j, err
}

func (c *Client) Part(ctx context.Context, app desk.App) (j desk.Joined, err error) {
	err = c.join(ctx, map[string]any{"step": "disconnect", "app": app}, &j)
	return j, err
}

func (c *Client) join(ctx context.Context, m map[string]any, to any) error {
	m["do"] = "join"
	got, err := c.call(ctx, m)
	if err != nil {
		return err
	}
	return json.Unmarshal(got.OK, to)
}

// install puts shikigami on this Mac if there is none, and has it started.
func (c *Client) install(ctx context.Context) error {
	if _, err := c.Locate(); err == nil {
		return nil
	}
	ctx, cancel := context.WithTimeout(ctx, 15*time.Minute)
	defer cancel()
	if c.place(ctx) != nil {
		if err := c.Fetch(ctx); err != nil {
			return err
		}
	}
	c.set(func() { c.fault = desk.NoFault })
	select {
	case c.kick <- struct{}{}:
	default:
	}
	return nil
}

// installer gets shikigami's own installer and runs it, as the guide has it.
var installer = `set -e; f=$(mktemp); trap 'rm -f "$f"' EXIT
curl -fsSL https://raw.githubusercontent.com/leeguooooo/shikigami/main/install.sh -o "$f"; /bin/sh "$f"`

// fetch runs the installer, which checks what it downloads. The app is here
// already.
func fetch(ctx context.Context) error {
	// Who has the app from Homebrew gets the command from there too. If that does
	// not work, the installer has it as well, and Homebrew can take over later.
	if p := brewPrefix(); fromBrew(p) && (brewInstall(ctx, p) == nil || ctx.Err() != nil) {
		return ctx.Err()
	}
	cmd := exec.CommandContext(ctx, "/bin/sh", "-c", installer)
	if runtime.GOOS == "windows" {
		cmd = exec.CommandContext(ctx, "powershell.exe", "-NoProfile", "-NonInteractive", "-Command",
			"irm https://raw.githubusercontent.com/leeguooooo/shikigami/main/install.ps1 | iex")
		quietly(cmd)
	}
	cmd.Env = env("SHIKIGAMI_INSTALL_APP", "0", "SHIKIGAMI_INSTALL_DIR", "", "SHIKIGAMI_VERSION", "")
	cmd.WaitDelay = 3 * time.Second
	if out, err := cmd.CombinedOutput(); err != nil {
		return errors.Join(err, errors.New(string(out)))
	}
	return nil
}

// repair is what the app does itself while there is no child to ask: it brings
// an old shikigami up to date, or looks again. Done is false when the service
// answers and can see to its own fault.
func (c *Client) repair(ctx context.Context) (done bool, err error) {
	c.mu.Lock()
	fault, alive := c.fault, c.proc != nil
	c.mu.Unlock()
	if alive && fault != desk.NotSetUp {
		return false, nil
	}
	if fault == desk.TooOld && c.Dial == nil {
		how, err := c.Locate()
		if err != nil {
			return true, err
		}
		// Else it downloads the newest release with shikigami's own installer.
		if c.replace(ctx, how, false) != nil {
			if out, err := how.command(ctx, "upgrade").CombinedOutput(); err != nil {
				return true, errors.Join(err, errors.New(string(out)))
			}
		}
	}
	if !alive {
		c.set(func() { c.fault = desk.NoFault })
		select {
		case c.kick <- struct{}{}:
		default:
		}
	}
	return true, nil
}

// Command is how to run shikigami.
type Command struct {
	Args []string
	Dir  string
	Env  []string
}

func (how Command) command(ctx context.Context, more ...string) *exec.Cmd {
	args := append(append([]string{}, how.Args...), more...)
	cmd := exec.CommandContext(ctx, args[0], args[1:]...)
	cmd.Dir, cmd.Env = how.Dir, how.Env
	quietly(cmd)
	cmd.WaitDelay = 3 * time.Second
	return cmd
}
