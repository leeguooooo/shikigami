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
}

// verdict is what the Mac says to it, before anything else. With a code the
// user has to agree first, and another verdict follows.
type verdict struct {
	Mac  int    `json:"mac"` // version
	Name string `json:"name,omitempty"`
	Code string `json:"code,omitempty"`
	// Beats: say every now and then that you still wait, and get this again.
	Beats  bool `json:"beats,omitempty"`
	Paired bool `json:"paired,omitempty"`
}

// verbs are the actions a phone may ask for. Left out is what shows something
// on the Mac alone, and what is set up once: whom to trust, and reading the
// chats.
var verbs = map[string]bool{
	"pause": true, "resume": true, "all": true, "unall": true, "trial": true, "live": true,
	"cover": true, "hold": true, "off": true, "admit": true, "leave": true, "review": true, "direct": true, "limit": true, "level": true,
	"agree": true, "refuse": true, "later": true, "reopen": true, "retry": true, "reply": true,
	"dd-done": true, "dd-open": true, "leave-end": true, "wt-drop": true, "wt-write": true, "wt-send": true, "wt-undo": true,
	"de-pick": true, "de-say": true, "de-drop": true,
	"tk-say": true, "tk-pick": true, "tk-yes": true, "tk-no": true, "tk-undo": true,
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
		By       string          `json:"by"`
		Span     string          `json:"span"`
		Year     int             `json:"year"`
		Question string          `json:"question"`
		Act      struct {
			Do   string `json:"do"`
			ID   string `json:"id"`
			App  string `json:"app"`
			Tag  string `json:"tag"`
			Text string `json:"text"`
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
	case "confirm":
		// It can only be to a question that this phone's own service asked.
		out["question"] = m.Question
	case "act":
		// The mark of one chat, not that of everybody.
		mark := m.Act.Do == "pp-mark" && m.Act.Tag == "chats"
		if !verbs[m.Act.Do] && !mark {
			return refuse("readonly")
		}
		act := map[string]string{"do": m.Act.Do, "id": m.Act.ID, "app": m.Act.App}
		if mark {
			act["tag"], act["text"] = "chats", m.Act.Text
		}
		switch m.Act.Do { // the only others with words of the user
		case "limit", "level", "reply", "de-pick", "de-say", "wt-send", "tk-say", "tk-pick":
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
