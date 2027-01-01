package pair

import (
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/sha256"
	"encoding/binary"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"time"

	"github.com/leeguooooo/shikigami/app/desk"
)

// A paired phone is not proof of the user: a session can say yes to a pairing in
// their own chat. A seal is. It is a key in the phone's secure chip that signs
// only after the phone knew its owner's face or finger, and it is taken down
// here once, with Touch ID on this Mac. Every yes from the phone is signed anew,
// over all that the user read.

const (
	// slipFor is how long a phone has to sign, and sealFor how long a new seal
	// waits for the user at the Mac.
	slipFor  = 30 * time.Minute
	sealFor  = 10 * time.Minute
	slipsMax = 20
	// sealsMost is how often an hour a phone can ask for its seal to be taken.
	sealsMost = 6
	// backFor is how long a phone can go on with a sign-in that it signed for.
	backFor = 15 * time.Minute
)

// goingBack is a sign-in to a chat app that ran out, done from a phone. It is
// for that phone and that app alone, and every new try is signed for anew.
type goingBack struct {
	phone string
	app   desk.App
	till  time.Time
}

// Sealing is a phone whose seal waits for the user.
type Sealing struct {
	Key, Name string
	// Code is of the seal itself, so another one cannot be put in its place.
	Code string
	seal string
	till time.Time
}

type slip struct {
	phone string
	ask   desk.Ask
	text  string
	till  time.Time
}

// SealCode is what both screens show for a seal.
func SealCode(seal []byte) string {
	h := sha256.Sum256(append([]byte("shikigami seal 1\n"), seal...))
	n := binary.BigEndian.Uint64(h[:8]) % 1_000_000_000_000
	return fmt.Sprintf("%04d %04d %04d", n/100_000_000, n/10_000%10_000, n%10_000)
}

// Sealed is the text that a phone signs for one choice.
func Sealed(slip, choice string) []byte {
	return []byte("shikigami sign-in 1\n" + slip + "\n" + choice)
}

func sealOf(b []byte) (*ecdsa.PublicKey, error) {
	return ecdsa.ParseUncompressedPublicKey(elliptic.P256(), b)
}

// seals answers what a phone asks about its seal, and what it signs with it.
// Another Mac has none: there the user sits at a Mac anyway.
func (h *Host) seals(key string, line []byte) (answer []byte, ours bool) {
	var m struct {
		ID                     json.RawMessage
		Do, Ask, Nonce, Choice string
		Key, Sig               []byte
		First, Stop            bool
		App                    desk.App
	}
	if json.Unmarshal(line, &m) != nil || len(m.ID) == 0 || m.Do != "seal" && m.Do != "slip" && m.Do != "sign" && m.Do != "renew" {
		return nil, false
	}
	say := func(ok any, err error) ([]byte, bool) {
		x := map[string]any{"id": m.ID}
		if err != nil {
			x["error"] = err.Error()
		} else {
			x["ok"] = ok
		}
		b, _ := json.Marshal(x)
		return b, true
	}
	if !h.sealable(key) {
		return say(nil, errors.New("readonly"))
	}
	switch m.Do {
	case "seal":
		state, err := h.sealing(key, m.Key, m.First)
		return say(map[string]string{"state": state}, err)
	case "slip":
		text, err := h.slip(key, m.Ask)
		return say(map[string]string{"slip": text}, err)
	case "renew":
		x, err := h.goBack(key, m.App, m.Stop)
		return say(x, err)
	}
	return say(map[string]any{}, h.sign(key, m.Nonce, m.Choice, m.Sig))
}

// goBack says how far a phone's sign-in is, or ends it.
func (h *Host) goBack(key string, app desk.App, stop bool) (desk.Joined, error) {
	h.mu.Lock()
	x := h.back
	ok := x != nil && x.phone == key && x.app == app && h.now().Before(x.till) && h.Renew != nil
	if ok && stop {
		h.back = nil
	}
	h.mu.Unlock()
	if !ok {
		return desk.Joined{}, errors.New("gone")
	}
	step := "wait"
	if stop {
		step = "stop"
	}
	got, err := h.Renew(app, step)
	if err != nil {
		return desk.Joined{}, errors.New("failed")
	}
	return got, nil
}

// sealable tells whether the user can let this one agree for them.
func (h *Host) sealable(key string) bool {
	h.mu.Lock()
	defer h.mu.Unlock()
	return h.Give != nil && h.ProveSeal != nil && h.at(key) >= 0
}

// greets adds to a phone's greeting that this app takes what it signs: true once
// a phone was registered, and then the service leaves a yes of weight to that.
// Before, it is "soon": a tap does as it always did, and the phone offers to
// register. Taking it back does not go back to that.
func (h *Host) greets(key string, line []byte) []byte {
	var m map[string]json.RawMessage
	if json.Unmarshal(line, &m) != nil || string(m["do"]) != `"hello"` || !h.sealable(key) {
		return line
	}
	m["seal"] = json.RawMessage(`"soon"`)
	h.mu.Lock()
	if h.strict || h.kept != nil && h.kept.Strict {
		m["seal"] = json.RawMessage("true")
	}
	h.mu.Unlock()
	b, err := json.Marshal(m)
	if err != nil {
		return line
	}
	return b
}

// sealing says how it stands with a phone's seal: on, wait, or no. Only the
// first word of a phone puts it to the user, so that a no stays one.
func (h *Host) sealing(key string, seal []byte, first bool) (string, error) {
	if _, err := sealOf(seal); err != nil {
		return "", errors.New("unknown")
	}
	is, now := hex.EncodeToString(seal), h.now()
	h.mu.Lock()
	defer h.mu.Unlock()
	i := h.at(key)
	if i < 0 {
		return "", errors.New("readonly")
	}
	if h.kept.Phones[i].Seal == is {
		return "on", nil
	}
	if x := h.sealed; x != nil && now.Before(x.till) {
		if x.seal == is && x.Key == key {
			return "wait", nil
		}
		if first && x.Key != key {
			return "", errors.New("busy")
		}
	}
	if !first {
		return "no", nil
	}
	lately := slices.DeleteFunc(h.sealAsks[key], func(t time.Time) bool { return now.Sub(t) > time.Hour })
	if len(lately) >= sealsMost {
		return "", errors.New("busy")
	}
	if h.sealAsks == nil {
		h.sealAsks = map[string][]time.Time{}
	}
	h.sealAsks[key] = append(lately, now)
	h.sealed = &Sealing{Key: key, Name: h.kept.Phones[i].Name, Code: SealCode(seal), seal: is, till: now.Add(sealFor)}
	go h.Changed()
	return "wait", nil
}

// at is where a phone stands on the list, and -1 for a Mac. It is called with mu
// held.
func (h *Host) at(key string) int {
	if h.kept == nil {
		return -1
	}
	return slices.IndexFunc(h.kept.Phones, func(p Phone) bool { return p.Key == key && !p.Mac })
}

// Seal is the user's word on the seal whose code they compared. A yes needs
// their finger or the password of this Mac.
func (h *Host) Seal(code string, yes bool) error {
	h.mu.Lock()
	x := h.sealed
	h.mu.Unlock()
	if x == nil || x.Code != code || !h.now().Before(x.till) {
		return desk.ErrGone
	}
	if yes {
		if h.ProveSeal == nil {
			return desk.ErrNotOwner
		}
		if err := h.ProveSeal(x.Name); err != nil {
			return err
		}
	}
	h.mu.Lock()
	defer func() { h.mu.Unlock(); h.Changed() }()
	if h.sealed != x { // another one came while they looked
		return desk.ErrGone
	}
	h.sealed = nil
	if !yes {
		return nil
	}
	i := h.at(x.Key)
	if i < 0 {
		return desk.ErrGone
	}
	k := *h.kept
	k.Phones = slices.Clone(k.Phones)
	k.Phones[i].Seal, k.Phones[i].Sealed, k.Strict = x.seal, h.now(), true
	first := !h.strict && !h.kept.Strict
	if err := h.save(k); err != nil {
		return err
	}
	if first {
		h.harden()
	}
	return nil
}

// harden ends the connections of the phones. They come back at once, and a tap
// is no yes of weight then. It is called with mu held.
func (h *Host) harden() {
	h.strict = true
	for key, c := range h.conns {
		if h.at(key) >= 0 {
			_ = c.Close()
		}
	}
}

// Unseal takes it back from one phone, or with an empty key from all, and with
// it whatever they agreed to. They stay paired. It holds at once, also when it
// cannot be written down: then the error says to try again.
func (h *Host) Unseal(key string) error {
	unread := h.load()
	h.mu.Lock()
	defer func() {
		h.mu.Unlock()
		if h.Took != nil {
			h.Took(key)
		}
		h.Changed()
	}()
	h.forgetSeal(key)
	if key == "" && !h.strict { // a lost phone agrees to nothing, registered or not
		h.harden()
	}
	if unread != nil {
		return unread
	}
	k := *h.kept
	k.Phones = slices.Clone(k.Phones)
	for i, p := range k.Phones {
		if key == "" || p.Key == key {
			k.Phones[i].Seal, k.Phones[i].Sealed = "", time.Time{}
		}
	}
	k.Strict = k.Strict || h.strict
	h.kept = &k
	return h.save(k)
}

// forgetSeal ends what is under way with a phone. It is called with mu held.
func (h *Host) forgetSeal(key string) {
	if h.sealed != nil && (key == "" || h.sealed.Key == key) {
		h.sealed = nil
	}
	for n, x := range h.slips {
		if key == "" || x.phone == key {
			delete(h.slips, n)
		}
	}
	if x := h.back; x != nil && (key == "" || x.phone == key) {
		h.back = nil
		if h.Renew != nil {
			go func() { _, _ = h.Renew(x.app, "stop") }()
		}
	}
}

// slip writes down what the user is asked, as this Mac knows it. The phone says
// only which question it means.
func (h *Host) slip(key, ask string) (string, error) {
	a, ok := h.Asked(ask)
	if !ok {
		return "", errors.New("gone")
	}
	b := make([]byte, 16)
	if _, err := rand.Read(b); err != nil {
		return "", errors.New("failed")
	}
	h.mu.Lock()
	defer h.mu.Unlock()
	if i := h.at(key); i < 0 || h.kept.Phones[i].Seal == "" {
		return "", errors.New("readonly")
	}
	x := desk.Slip{Nonce: hex.EncodeToString(b), Mac: h.called(), Phone: key, Ask: a.ID, From: a.From, Text: a.Text, Back: a.Back}
	if a.Site.Host != "" {
		x.Text, x.Site, x.Project, x.Guarded, x.Why = "", &a.Site.Login, a.Site.Project, a.Site.Guarded, a.Site.Why
	}
	if a.Same.Text != "" {
		x.Same = &a.Same
	}
	text, err := json.Marshal(x)
	if err != nil {
		return "", errors.New("failed")
	}
	now := h.now()
	for n, old := range h.slips {
		if !now.Before(old.till) || old.phone == key && old.ask.ID == a.ID {
			delete(h.slips, n)
		}
	}
	if len(h.slips) >= slipsMax {
		return "", errors.New("busy")
	}
	if h.slips == nil {
		h.slips = map[string]slip{}
	}
	h.slips[x.Nonce] = slip{key, a, string(text), now.Add(slipFor)}
	return string(text), nil
}

// sign takes a yes. The slip is used up by the first try, whatever comes of it.
func (h *Host) sign(key, nonce, choice string, sig []byte) error {
	h.mu.Lock()
	x, ok := h.slips[nonce]
	ok = ok && x.phone == key
	if ok {
		delete(h.slips, nonce)
	}
	var p Phone
	if i := h.at(key); i >= 0 {
		p = h.kept.Phones[i]
	}
	now := h.now()
	h.mu.Unlock()
	if !ok || !now.Before(x.till) {
		return errors.New("expired")
	}
	raw, err := hex.DecodeString(p.Seal)
	if err != nil {
		return errors.New("readonly")
	}
	pub, err := sealOf(raw)
	if err != nil {
		return errors.New("readonly")
	}
	sum := sha256.Sum256(Sealed(x.text, choice))
	if !ecdsa.VerifyASN1(pub, sum[:], sig) {
		return errors.New("notowner")
	}
	switch err := h.Give(x.ask, choice, p); {
	case errors.Is(err, desk.ErrNever):
		return errors.New("never")
	case errors.Is(err, desk.ErrGone):
		return errors.New("gone")
	case err != nil:
		return errors.New("failed")
	}
	if x.ask.Back != "" {
		h.mu.Lock()
		h.back = &goingBack{key, x.ask.Back, now.Add(backFor)}
		h.mu.Unlock()
	}
	return nil
}
