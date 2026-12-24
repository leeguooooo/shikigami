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

	lineMax   = 64 << 10
	phonesMax = 8
)

var (
	ErrUnpaired = errors.New("this phone is not paired")
	ErrRefused  = errors.New("the Mac turned this phone away")
	ErrLink     = errors.New("not a pairing link")
	ErrVersion  = errors.New("the two apps do not fit together")
)

// greeting is the first line of a phone.
type greeting struct {
	Phone int    `json:"phone"` // version
	Name  string `json:"name"`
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
	"cover": true, "hold": true, "off": true, "leave": true, "review": true, "direct": true,
	"agree": true, "refuse": true, "later": true, "reopen": true, "retry": true,
}

// sift reads one line of a phone. It returns what goes on to the service,
// written anew so that both read the same in it, or else the answer.
func sift(line []byte) (on, answer []byte) {
	var m struct {
		ID       json.RawMessage `json:"id"`
		Do       string          `json:"do"`
		Protocol json.RawMessage `json:"protocol"`
		Locale   string          `json:"locale"`
		App      string          `json:"app"`
		Scope    string          `json:"scope"`
		Query    string          `json:"query"`
		Question string          `json:"question"`
		Act      struct {
			Do  string `json:"do"`
			ID  string `json:"id"`
			App string `json:"app"`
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
	case "find":
		out["app"], out["scope"], out["query"] = m.App, m.Scope, m.Query
	case "confirm":
		// It can only be to a question that this phone's own service asked.
		out["question"] = m.Question
	case "act":
		if !verbs[m.Act.Do] {
			return refuse("readonly")
		}
		out["act"] = map[string]string{"do": m.Act.Do, "id": m.Act.ID, "app": m.Act.App}
	default:
		return refuse("unknown")
	}
	on, err := json.Marshal(out)
	if err != nil {
		return refuse("unknown")
	}
	return on, nil
}
