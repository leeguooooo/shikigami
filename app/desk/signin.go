package desk

import (
	"context"
	"errors"
	"slices"
	"time"
)

// Login is where a session wants to sign in, and with which login of the user's
// password manager. Name is the login's, masked; nothing secret is in it.
type Login struct {
	Host    string `json:"host"`
	Frame   string `json:"frame,omitempty"` // the form is on a page of this host
	Manager string `json:"manager"`
	Item    string `json:"item"`
	Name    string `json:"name"`
}

// LoginAsk is the request for it.
type LoginAsk struct {
	Login
	Project string
	Why     string // in the session's words
	// Guarded: money or passwords. A yes holds for one time.
	Guarded bool
	// Here: it can be agreed to in this window, that of the Mac itself.
	Here bool
}

// Grant is the user's yes to signing in, for every session in one project: at
// one site, or without one at all but those with money or passwords. Like a Pass
// it is given in the window of the app alone, and the app keeps it.
type Grant struct {
	ID      string    `json:"id"`
	Project string    `json:"project"`
	Site    *Login    `json:"site,omitempty"`
	At      time.Time `json:"at"`
	Until   time.Time `json:"until,omitzero"`
	Last    time.Time `json:"last,omitzero"`
	// Phone is the one that it was agreed to on, if not on the Mac.
	Phone string `json:"phone,omitempty"`
	// Pair is the key that phone is paired with.
	Pair string `json:"pair,omitempty"`
}

// grantIdle is how long one without an end holds when nobody uses it.
const grantIdle = 90 * 24 * time.Hour

func (g Grant) Key() string { return g.ID }

func (g Grant) Holds(now time.Time) bool {
	if !g.Until.IsZero() {
		return g.Until.After(now)
	}
	from := g.At
	if g.Last.After(from) {
		from = g.Last
	}
	return now.Sub(from) < grantIdle
}

// For how long, or how much, a yes to signing in holds.
const (
	SiteOnce    = "once"
	SiteToday   = "today"
	SiteAlways  = "always"
	SiteProject = "project"
)

// AgreeSite gives a Grant; see Service.Enter.
const AgreeSite Verb = "st-give"

var (
	// ErrSealGone: the phone's faces or fingers changed, and its key ended.
	ErrSealGone = errors.New("seal gone")
	// ErrNoFace: the phone knows no face or finger, or has no safe place for a key.
	ErrNoFace = errors.New("no face")
	// ErrMacOld: the app on the Mac knows nothing of a phone that agrees.
	ErrMacOld = errors.New("the Mac's app is too old")
)

// Slip is what the user reads on their phone, and what the phone signs. The Mac
// writes it, and knows it again by the nonce.
type Slip struct {
	Nonce string `json:"nonce"`
	Mac   string `json:"mac"`
	// Phone is the key it is written for.
	Phone string `json:"phone"`
	Ask   string `json:"ask"`
	From  string `json:"from"`
	// Text is the whole request of a session, or empty for a sign-in.
	Text    string `json:"text,omitempty"`
	Project string `json:"project,omitempty"`
	Site    *Login `json:"site,omitempty"`
	Guarded bool   `json:"guarded,omitempty"`
	Why     string `json:"why,omitempty"`
	// Same is the kind of work that can be agreed to as well.
	Same *Routine `json:"same,omitempty"`
	// Back is the chat app to sign in to again, with the account from before.
	Back App `json:"back,omitempty"`
	// Raw is all of that as it was written.
	Raw string `json:"-"`
}

// Asks is the slip as a request to show.
func (x Slip) Asks() Ask {
	a := Ask{ID: x.Ask, From: x.From, Text: x.Text, Back: x.Back}
	if x.Site != nil {
		a.Site = LoginAsk{Login: *x.Site, Project: x.Project, Why: x.Why, Guarded: x.Guarded}
	}
	if x.Same != nil {
		a.Same = *x.Same
	}
	return a
}

// Seals is how a phone agrees for the user, with a key that only their face or
// finger opens; see pair.Host.
type Seals interface {
	// CanSeal: this is such a phone.
	CanSeal() bool
	// Sealed tells whether the Mac takes this phone's word. It asks nobody.
	Sealed(ctx context.Context) (bool, error)
	// Seal shows this phone to the user at the Mac, the first time that it is
	// called. State is on, wait or no, and code what both screens show meanwhile.
	Seal(ctx context.Context, first bool) (state, code string, err error)
	Slip(ctx context.Context, ask string) (Slip, error)
	// Sign has the phone look for its owner, saying why, and agrees.
	Sign(ctx context.Context, x Slip, choice, why string) error
	// Back tells how far a sign-in is that was signed for; stop ends it.
	Back(ctx context.Context, app App, stop bool) (Joined, error)
}

// Backs are the chat apps that a phone can sign in to again once their sign-in
// ran out. The others need the Mac.
var Backs = []App{Lark, DingTalk, WhatsApp}

// BackAsk is what a phone asks to sign for then.
func BackAsk(app App) string { return "back:" + string(app) }

// SignedOut finds the app that such a question is about, if it is signed out.
func (x Snapshot) SignedOut(ask string) (App, bool) {
	for _, c := range x.Apps {
		if c.Connected && c.State == "signin" && slices.Contains(Backs, c.App) && BackAsk(c.App) == ask {
			return c.App, true
		}
	}
	return "", false
}

// PhoneProject is how long a yes for a whole project holds from a phone.
const PhoneProject = 7 * 24 * time.Hour

// AgreeSealed is a yes that a phone signed, from the app that checked it.
const AgreeSealed Verb = "sealed"
