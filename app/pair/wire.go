// Package pair connects the user's phone with the app on their Mac. The two talk
// over tailcat: encrypted from end to end, direct where the networks allow it,
// and without an account. The Mac's app hands on what a paired phone asks for
// to `shikigami lark oncall app`, as it does for its own window.
//
// A phone is known by its key alone. It gets on the list only while a link is
// open, and after the user compared a code: on the Mac's screen or in their own
// Lark, with the one on the phone.
package pair

import (
	"encoding/json"
	"errors"
	"time"
)

const (
	version = 1
	port    = 80
	// scheme starts the link in the QR code. What follows is the address of
	// the Mac with the secret that the tunnel needs.
	scheme = "shikigami-pair:"
	// page opens the app from a mail or a chat, where a link of its own scheme
	// cannot be tapped. The address is behind the #, which is never sent.
	page = "https://leeguooooo.github.io/shikigami/pair/#"

	// openFor is how long a new phone may ask, and be answered.
	openFor = 30 * time.Minute
	// beat is how often a phone says that it is still there, and patience how
	// long either side waits for a word.
	beat     = 5 * time.Second
	patience = 16 * time.Second

	lineMax   = 256 << 10
	phonesMax = 8
	// asksMost is how often an hour a Mac can ask to do everything.
	asksMost = 3
)

var (
	ErrUnpaired = errors.New("this phone is not paired")
	ErrRefused  = errors.New("the Mac turned this phone away")
	ErrLink     = errors.New("not a pairing link")
	ErrVersion  = errors.New("the two apps do not fit together")
	ErrSelf     = errors.New("the link of this very Mac")
)

// greeting is the first line of a phone.
type greeting struct {
	Phone int    `json:"phone"` // version
	Name  string `json:"name"`
	// Mac: it is no phone but another Mac, which can be looked at in turn.
	Mac bool `json:"mac,omitempty"`
	// Scope is the widest that this app knows what to do with.
	Scope int `json:"scope,omitempty"`
	// Pack: it can read what comes after the verdict as one zstd stream.
	Pack bool `json:"pack,omitempty"`
}

// Everything is the scope of a Mac that the user let see and do all that can be
// done on this one, whom to trust included. Whoever has none does what a phone
// may. It is written down with the yes: should a later app let a Mac do more
// than the user read then, that gets a higher number, and is asked for anew.
const Everything = 1

// verdict is what the Mac says to it, before anything else. With a code the
// user has to agree first, and another verdict follows.
type verdict struct {
	Mac  int    `json:"mac"` // version
	Name string `json:"name,omitempty"`
	Code string `json:"code,omitempty"`
	// Beats: say every now and then that you still wait, and get this again.
	Beats  bool `json:"beats,omitempty"`
	Paired bool `json:"paired,omitempty"`
	// Scope is what the user let this one do, and Most what they could: nothing
	// with an app from before this.
	Scope int `json:"scope,omitempty"`
	Most  int `json:"most,omitempty"`
	// Pack: everything after this line is one zstd stream.
	Pack bool `json:"pack,omitempty"`
}

// verbs are the actions a phone may ask for. Left out is what shows something
// on the Mac alone, and what is set up once: whom to trust, and reading the
// chats.
// kinds are of desk.Allowed.
var kinds = map[string]bool{"same": true, "site": true, "mandate": true, "reads": true, "note": true, "inbound": true}

var verbs = map[string]bool{
	"pause": true, "resume": true, "all": true, "unall": true, "trial": true, "live": true,
	"cover": true, "hold": true, "off": true, "admit": true, "leave": true, "review": true, "direct": true, "limit": true, "level": true, "ch-voice": true, "ch-wish": true, "ch-learn": true,
	"agree": true, "refuse": true, "later": true, "reopen": true, "retry": true, "reply": true,
	"dd-done": true, "dd-open": true, "leave-end": true, "wt-drop": true, "wt-write": true, "wt-send": true, "wt-undo": true, "gr-write": true, "gr-send": true, "gr-stop": true,
	"mv-host": true, "mv-thing": true, "mv-now": true, "mv-no": true, // which session answers where
	"de-pick": true, "de-say": true, "de-drop": true,
	"tk-say": true, "tk-hear": true, "tk-pick": true, "tk-yes": true, "tk-no": true, "tk-undo": true, "tk-again": true, "tk-work": true,
	"aw-say": true, "aw-seen": true, // what a session stopped with, but for permission checks
}

// MayAct tells whether an action can be asked for from another device. What the
// user allowed can be taken back from anywhere. A yes to a kind of work is given
// in the window of the Mac alone.
func MayAct(do, tag string) bool {
	return verbs[do] || do == "pp-mark" && tag == "chats" || do == "pm-end" && kinds[tag]
}

// shift is a step of moving on-call between Macs of the user, written anew, or
// nil if the line is something else. It is only for a Mac.
func shift(line []byte) []byte {
	var m struct {
		ID    json.RawMessage `json:"id"`
		Do    string          `json:"do"`
		App   string          `json:"app"`
		Who   string          `json:"who"`
		Step  string          `json:"step"`
		Shift string          `json:"shift"`
		To    *struct {
			ID   string `json:"id"`
			Name string `json:"name"`
		} `json:"to,omitempty"`
		Cover json.RawMessage `json:"cover,omitempty"`
	}
	if json.Unmarshal(line, &m) != nil || m.Do != "shift" || len(m.ID) == 0 {
		return nil
	}
	b, err := json.Marshal(m)
	if err != nil {
		return nil
	}
	return b
}

// reads are what a Mac that may do everything asks of the service beside the
// actions. What is not here is refused, so a new one has to be thought about:
// see TestEveryRequest.
var reads = map[string]bool{
	"find": true, "folk": true, "said": true, "steps": true, "sessions": true, "daily": true, "year": true, "free": true,
	"agenda": true, "draft": true, "taken": true, "memory": true, "front": true, "confirm": true,
}

// looks are the actions that change nothing: a page asks for what it shows.
var looks = map[string]bool{"tl-list": true, "tl-look": true, "me-look": true, "rc-look": true, "mw-look": true}

// acts are what a Mac that may do everything asks for beyond a phone, as if the
// user sat here. Each goes into the record; see Host.note. What is in none of
// these lists is refused, and TestEveryAction wants a reason for it. The answer
// to "chat" is an address, which the Mac in front of the user opens, and that to
// "session" and "open" is a tab, which its Rex shows.
var acts = map[string]bool{
	"chat": true, "session": true, "open": true, "pin": true, "unpin": true, "close": true, "unhold": true, "unexcept": true, "agree-once": true,
	"trust": true, "distrust": true, "trustall": true, "distrustall": true, "free": true, "unfree": true, "pm-end": true, "pl-drop": true,
	"delegate": true, "nodelegate": true, "undelegate": true, "grave": true, "ungrave": true, "tag": true, "rule": true, "right": true, "wrong": true,
	"learn": true, "stoplearn": true, "readnow": true, "forget": true, "all-learn": true, "all-stop": true, "all-forget": true, "all-again": true, "all-more": true, "all-go": true,
	"ch-back": true, "ch-keep": true, "ch-plain": true, "vo-set": true, "vo-off": true,
	"leave-set": true, "leave-mind": true, "leave-seen": true, "lv-note": true, "lv-off": true, "lv-mark": true, "lv-now": true,
	"ho-make": true, "ho-to": true, "ho-edit": true, "ho-send": true,
	"unwatch": true, "mailstart": true, "ml-round": true, "ml-stop": true, "ml-calm": true, "ml-cut": true, "ml-dismiss": true, "ml-work": true, "ml-open": true, "ml-shut": true, "ml-note": true,
	"dt-on": true, "dt-off": true, "dt-yes": true, "dt-no": true, "dt-undo": true, "dt-wrote": true, "dt-place": true, "dt-noted": true, "dt-new": true, "fu-move": true, "fu-skip": true, "fu-cancel": true,
	"td-level": true, "td-keep": true, "td-done": true, "td-undone": true, "td-drop": true, "td-open": true, "td-shut": true, "td-allow": true,
	"dy-look": true, "dy-on": true, "dy-off": true, "dy-remove": true, "dy-send": true, "dy-dismiss": true,
	"wc-on": true, "wc-off": true, "wc-look": true, "wc-cover": true, "wc-uncover": true, "wc-again": true, "wc-done": true,
	"fd-cover": true, "fd-uncover": true, "fd-level": true, "fd-unfile": true, "fd-repo": true, "fd-issue": true, "fd-noissue": true, "fd-direct": true, "fd-fixer": true, "fd-again": true, "fd-done": true, "fd-send": true, "fd-back": true,
	"pp-kin": true, "pp-set": true, "pp-link": true, "pp-part": true, "pp-unlink": true, "pp-move": true, "pp-undo": true, "pp-say": true, "pp-hand": true, "pp-learn": true, "pp-rewrite": true, "pp-settle": true, "pp-nick": true, "pp-mark": true, "pp-heir": true, "pp-drop": true, "pp-hide": true, "cn-aside": true, "pp-heard": true, "pp-skip": true, "pp-again": true,
	"in-auto": true, "in-hook": true, "in-x": true, "mm-name": true, "mm-cut": true, "mm-forget": true, "mm-same": true, "mm-two": true, "mm-split": true, "mm-word": true, "mm-drop": true, "mm-keep": true,
	"nt-set": true, "ai-look": true, "ai-set": true, "ai-spare": true, "ch-spare": true, "ai-small": true, "ai-tidy": true, "ai-sort": true, "rc-install": true, "rc-no": true, "bk-back": true, "pa-on": true, "pa-off": true,
	"wk-on": true, "wk-off": true,
	"wx-seen": true, "up-seen": true, "tr-one": true, "tr-next": true, "bd-done": true, "wt-need": true, "bg-again": true,
	"tl-install": true, "tl-upgrade": true, "tl-remove": true, "tl-fix": true, "tl-copy": true, "tl-guard": true, "tl-try": true, "tl-end": true, "tl-calm": true,
	"me-update": true, "me-sync": true, "me-stop": true, "me-calm": true, "me-in-look": true, "me-in-shut": true, "me-in-back": true, "me-in-from": true, "me-in-paste": true, "me-in-read": true, "me-in-open": true, "me-in-all": true, "me-in-group": true, "me-in-one": true, "me-in-pick": true, "me-in-take": true, "me-in-undo": true,
	"me-rec-look": true, "me-rec-show": true, "me-rec-shut": true, "me-rec-one": true, "me-rec-all": true, "me-rec-open": true, "me-rec-read": true, "me-rec-stop": true, "me-rec-calm": true, "me-rec-drop": true, "me-rec-mine": true, "me-rec-skip": true, "me-rec-unskip": true, "me-rec-auto": true, "me-rec-local": true,
}

// MayDo tells whether a Mac that may do everything can ask for an action.
func MayDo(do string) bool { return acts[do] || looks[do] || verbs[do] }

// wide is a line of a Mac that may do everything, written anew, or nil if it is
// not for the service in that way. The service is told that nobody sits in
// front of this Mac, and what is for the one in front of it alone is left out:
// the pairing of phones, the notifications and the yes to a kind of work.
func wide(line []byte) []byte {
	var m map[string]json.RawMessage
	var do string
	if json.Unmarshal(line, &m) != nil || json.Unmarshal(m["do"], &do) != nil || len(m["id"]) == 0 {
		return nil
	}
	switch {
	case do == "hello":
		delete(m, "phones")
		delete(m, "notifies")
		delete(m, "shares")
		delete(m, "sites")
		m["people"], m["far"] = json.RawMessage("true"), json.RawMessage("true")
	case do == "act":
		var a struct {
			Do     string `json:"do"`
			ID     string `json:"id,omitempty"`
			App    string `json:"app,omitempty"`
			Tag    string `json:"tag,omitempty"`
			Rule   string `json:"rule,omitempty"`
			Person string `json:"person,omitempty"`
			Text   string `json:"text,omitempty"`
		}
		if json.Unmarshal(m["act"], &a) != nil || !MayDo(a.Do) {
			return nil
		}
		act, _ := json.Marshal(a)
		m = map[string]json.RawMessage{"id": m["id"], "do": m["do"], "act": act}
	case !reads[do]:
		return nil
	}
	b, err := json.Marshal(m)
	if err != nil {
		return nil
	}
	return b
}

// sift reads one line of a phone. It returns what goes on to the service,
// written anew so that both read the same in it, or else the answer.
func sift(line []byte) (on, answer []byte) {
	var m struct {
		ID       json.RawMessage `json:"id"`
		Do       string          `json:"do"`
		Protocol json.RawMessage `json:"protocol"`
		Locale   string          `json:"locale"`
		Apps     []string        `json:"apps"`
		Cards    []string        `json:"cards"`
		App      string          `json:"app"`
		Scope    string          `json:"scope"`
		Query    string          `json:"query"`
		Day      string          `json:"day"`
		Kind     string          `json:"kind"`
		Key      string          `json:"key"`
		Details  bool            `json:"details"`
		By       string          `json:"by"`
		Span     string          `json:"span"`
		Year     int             `json:"year"`
		Circle   string          `json:"circle"`
		From     int             `json:"from"`
		Question string          `json:"question"`
		Act      struct {
			Do     string `json:"do"`
			Person string `json:"person"`
			ID     string `json:"id"`
			App    string `json:"app"`
			Tag    string `json:"tag"`
			Text   string `json:"text"`
		} `json:"act"`
	}
	refuse := func(why string) (on, answer []byte) {
		id := m.ID
		if len(id) == 0 {
			id = json.RawMessage("null")
		}
		answer, _ = json.Marshal(map[string]any{"id": id, "error": why})
		return nil, answer
	}
	if json.Unmarshal(line, &m) != nil {
		m.ID = nil
		return refuse("unknown")
	}
	out := map[string]any{"id": m.ID, "do": m.Do}
	switch m.Do {
	case "ping":
		return nil, []byte(`{"event":"pong"}`)
	case "hello":
		out["protocol"], out["locale"] = m.Protocol, m.Locale
		out["folks"] = true // this Mac passes on what a phone asks about people
		if m.Apps != nil {
			out["apps"] = m.Apps // those the phone can show
		}
		if m.Cards != nil {
			out["cards"] = m.Cards // and what the assistant may answer with
		}
	case "find":
		out["app"], out["scope"], out["query"] = m.App, m.Scope, m.Query
	case "daily":
		out["day"], out["kind"], out["key"], out["by"], out["span"] = m.Day, m.Kind, m.Key, m.By, m.Span
	case "year":
		out["year"] = m.Year
	case "phone-edit":
		a := m.Act
		if a.Do == "pp-set" || a.Do == "mm-name" {
			var fields struct{ Act struct{ Text *string } }
			if json.Unmarshal(line, &fields) != nil || fields.Act.Text == nil {
				return refuse("unknown")
			}
		}
		if a.ID == "" {
			return refuse("unknown")
		}
		// This goes to the dedicated phone handler. Desktop actions stay blocked.
		act := map[string]string{"do": a.Do, "id": a.ID}
		switch a.Do {
		case "pp-kin":
			if a.Text != "yes" && a.Text != "no" && a.Text != "reset" {
				return refuse("unknown")
			}
			act["text"] = a.Text
		case "pp-set":
			if a.Tag == "" {
				return refuse("unknown")
			}
			act["tag"], act["text"] = a.Tag, a.Text
			if a.Tag == "boss" && a.Person != "" {
				act["person"] = a.Person
			}
		case "pp-link", "pp-part":
			if a.Person == "" || a.Person == a.ID {
				return refuse("unknown")
			}
			act["person"] = a.Person
		case "mm-name", "mm-split":
			act["text"] = a.Text
		case "mm-forget", "mm-same", "mm-two":
		default:
			return refuse("readonly")
		}
		out["act"] = act
	case "phone-library":
		// Never pass arbitrary desktop memory fields through the phone link.
		switch m.By {
		case "list":
			if m.From < 0 {
				return refuse("unknown")
			}
			out["key"], out["query"], out["from"] = m.Key, m.Query, m.From
			if m.Kind != "" {
				if _, err := time.Parse("2006-01", m.Kind); err != nil {
					return refuse("unknown")
				}
				out["kind"] = m.Kind
			}
		case "detail":
			if m.Key == "" {
				return refuse("unknown")
			}
			out["key"] = m.Key
		case "map":
			if (m.Kind == "") != (m.Key == "") {
				return refuse("unknown")
			}
			out["kind"], out["key"] = m.Kind, m.Key
		case "look", "answer":
			if m.Query == "" {
				return refuse("unknown")
			}
			out["query"] = m.Query
		default:
			return refuse("unknown")
		}
		out["by"] = m.By
	case "phone-memory":
		out["key"], out["query"], out["from"] = m.Key, m.Query, m.From
	case "folks":
		out["query"], out["circle"], out["from"] = m.Query, m.Circle, m.From
	case "person":
		out["key"] = m.Key
		if m.Details {
			out["details"] = true
		}
	case "confirm":
		// It can only be to a question that this phone's own service asked.
		out["question"] = m.Question
	case "act":
		// The mark of one chat, not that of everybody.
		mark := m.Act.Do == "pp-mark" && m.Act.Tag == "chats"
		if !MayAct(m.Act.Do, m.Act.Tag) {
			return refuse("readonly")
		}
		act := map[string]string{"do": m.Act.Do, "id": m.Act.ID, "app": m.Act.App}
		if mark {
			act["tag"], act["text"] = "chats", m.Act.Text
		}
		if m.Act.Do == "mv-now" || m.Act.Do == "mv-no" || m.Act.Do == "pm-end" || m.Act.Do == "aw-say" {
			act["tag"] = m.Act.Tag // when it asked, a chat, or a matter in one, or the kind of what is allowed
		}
		switch m.Act.Do { // the only others with words of the user
		case "limit", "level", "ch-voice", "ch-wish", "ch-learn", "reply", "de-pick", "de-say", "wt-send", "gr-write", "gr-send", "tk-say", "tk-hear", "tk-pick", "mv-host", "mv-thing", "aw-say":
			act["text"] = m.Act.Text
		}
		out["act"] = act
	default:
		return refuse("unknown")
	}
	on, err := json.Marshal(out)
	if err != nil {
		return refuse("unknown")
	}
	return on, nil
}
