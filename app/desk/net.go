package desk

import (
	"encoding/json"
	"time"
)

// Net is the people the user knows, with what is noted about them.
type Net struct {
	Me     []Part
	Mine   []Duty // what the user does, and how they write
	People []Known
	Hidden int // more than are sent
	// HiddenIn is how many of them are in each circle. Nil with a service that
	// does not tell.
	HiddenIn map[Circle]int
	// Counted tells how far the counting is: done, counting, or off while the
	// learning is. Empty with a service that does not count. So many days as
	// Often in the last 30 make the inner ring.
	Counted struct {
		State string
		Often int
	}
	Asks []Alike
	// Back is how far the history was read, and Whole that all of it was.
	Back  time.Time
	Whole bool
	Web   Web
	// Readings is how far the reading of the chats is, one for each app that is
	// connected.
	Readings []Reading
	// Doubts are the few guesses worth a question.
	Doubts []Doubt
	// Faces are the files with people's pictures, by the key of an account,
	// "me", or "chat:" and the ID of a group.
	Faces map[string]string
	// Pictures is where these files are on this Mac.
	Pictures string
	Org      Org
	Nicks    []Nick
	// Gone is who left the company, by the key of the account, and the day that
	// was found out: not the day they left.
	Gone map[string]string
	// Heard are those the user only hears about; HeardOff: nobody of that kind
	// is noted any more.
	Heard    []Heard
	HeardOff bool
	// Declined is what the user said no to, so that it is not asked or noted
	// again.
	Declined Declined
}

// Declined has the latest first. Old are so many from before the names were
// kept: nothing can be shown of them.
type Declined struct {
	List []NoMore
	Old  int
}

// NoMore is one of them. Kind is two (accounts of two people), gone (somebody
// from a group), heard (somebody the user only heard about, from Other), boss
// (Name reports to Other) or nick (whom the nickname Name means).
type NoMore struct{ ID, Kind, Name, Other string }

// Org is what follows from the little that is known of who reports to whom.
type Org struct {
	Top  string // the key of who is above the leaders of the teams
	Asks []Settle
	// Likely is whom to offer as the boss of somebody, the likeliest first,
	// by the key of the account.
	Likely map[string][]Likely
	// Orphans are those whose boss left.
	Orphans []Orphans
}

// Orphans is a question about all who reported to somebody who left: whom now?
// To are the likeliest.
type Orphans struct {
	Boss     string
	Keys, To []string
}

// Settle is a question about several at once. Without a team they lead one.
type Settle struct {
	Boss, Team string
	Keys       []string
}

// Likely is somebody who may be the boss. Why is rule, team, leads, many,
// title, mate or lately; N counts who reports there.
type Likely struct {
	To, Why string
	N       int
}

// Web is which session is at which chat.
type Web struct {
	Sessions []Worker
	Matters  []Matter
	Pass     []struct{ From, To string } // who handed a chat to whom
}

type Worker struct {
	ID, Name, Project   string
	Open, Busy, CanOpen bool
	// Code is what it is called by where it has no title, empty when Name is
	// that already.
	Code string
	// Doing is what it does now, in a sentence or two. Since is set when that
	// was written long before Last, when something was last said.
	Doing       string
	Since, Last time.Time
}

// Matter is a chat that a session follows, waits in, or was woken for (topic).
type Matter struct {
	Chat, Name    string
	Group         bool
	Session, Kind string
	Who           string // the key of the other person
	Last          time.Time
}

// Circle is a side of life. What is noted on one is not used on another.
type Circle string

const (
	Work Circle = "work"
	Life Circle = "life"
	Fans Circle = "fans"
	// Unsorted is who is known from an app for private life, while nothing tells
	// that they are family or a friend. No session at work gets to know them.
	Unsorted Circle = "none"
)

// Known is a person, with one side for every account.
type Known struct {
	KinPair     *KinPair
	CircleHints []CircleHint
	ID, Name    string
	// Talk is how much the user talks to them. Nil: not counted.
	Talk     *Talk
	Groups   int // how many have both of them
	Sides    []Side
	Accounts []Handle
	// Lead is higher for who leads more: 3 above the teams, 2 a team.
	Lead int
	// Left is the day it was found out that they left the company.
	Left string
	// Loose is what they had in hand and nobody has now.
	Loose *Loose
	// Rooms are the groups in which they talk with the user, in Lark those that
	// were read. Drop: they are known only from one beside Lark, and can be left
	// out.
	Rooms []Room
	Drop  bool
	// Gist is who it is, in a sentence or two, and Moments what brings them back
	// to mind, the best first.
	Gist    Gist
	Moments []Impression
	// Contacts are phone numbers and mail addresses, the newest first.
	Contacts []Number
	// Own is what they said about themselves: a birthday, a company, and habits,
	// how they want to be written to.
	Own []Number
	// Zone is the time zone of the city they live in, as "Europe/London". Empty:
	// not known. ZoneGuess: the city was read in a chat.
	Zone      string
	ZoneGuess bool
	// Seldom: never talked with alone, and only now and then in a group. They
	// are in the list, and not in the graph.
	Seldom bool
	// Could: the two have talked with each other, nothing says it is for work
	// or a trade, and they are not in private life. The user can put them there.
	Could bool
}

// Gist belongs to the account with the Key. By is said for the user's own words.
type Gist struct{ Key, Text, By string }

// Impression is one thing to remember somebody by, and the lines it rests on.
type Impression struct {
	Day      string // A phone receives the day only, never the time or source.
	ID, Text string
	At       time.Time
	By       string // said (by the user) or read
	Sure     bool
	App      string
	Where    string // the chat, Group: which is a group
	Group    bool
	Quote    []Quoted
	First    bool // the user put it before the others
}

// Quoted is a line of a chat. Mine: the user wrote it.
type Quoted struct {
	Mine bool
	Text string
}

// Number is a phone number or a mail address. Old: they gave another one since.
type Number struct {
	ID, What, Text string // What is phone or email; in Own birthday (MM-DD, or a lunar day in words), company or habit
	Sure           bool
	By             string // own, maybe or said (by the user)
	App            string
	At             time.Time
	Where          string
	Group          bool
	Quote          []Quoted
	Old            bool
}

// Room is a group that was handed over.
type Room struct{ Chat, Name string }

// Loose are duties without anybody, and who may have them.
type Loose struct{ IDs, To []string }

// Talk counts what the user wrote to somebody.
type Talk struct {
	Ring int // 1 often, 2 at times, 3 never
	Days int // with a direct message, in the last 30
	Long int // and in the last 90
	// Last is the day of the last direct one, Group of the last answer or
	// mention in a group, both like 2026-12-28.
	Last, Group string
}

type Side struct {
	Circle    Circle
	App       string
	Key, Name string
	// Placed: the user put them with work on this page only. The chats with them
	// stay private.
	Placed bool
	Parts  []Part
	Duties []Duty
	Tags   []Tag
	// Learn tells whether the chat there is read; nil where it cannot be.
	Learn *Study
	// Mark is on or off where they have their own setting for Marks.
	Mark string
}

// UnmarshalJSON reads Unsorted from beside the circle, which an older app takes
// as it is.
func (x *Side) UnmarshalJSON(b []byte) error {
	type plain Side
	var y struct {
		plain
		Unsorted bool
	}
	if err := json.Unmarshal(b, &y); err != nil {
		return err
	}
	if *x = Side(y.plain); y.Unsorted {
		x.Circle = Unsorted
	}
	return nil
}

type Study struct {
	On   bool
	Last time.Time
}

// Reading is how far the reading of the chats of one app is.
type Reading struct {
	App App
	On  bool
	// Named is how many were picked one by one. They are read also while it is off.
	Named int
	// State is read, wait, done or off.
	State string
	// Why it waits: busy, records, unread, today, spare or used. Why it is off: never, closed
	// by the user, paused, account, hidden, or a key of Net.Troubles.
	Why  string
	Next time.Time // when it goes on, if that is known
	// Done of Total: Of chats, or of people. Total 0: not known yet.
	Done, Total int
	Of          string
	Minutes     int // about so long still; 0 is not known
	Known       int // about so many people something is known
	Shown       int // while the chats are counted: so many people are here already
	// Now is whose chat the AI reads, or which group.
	Now string
	// Since is the day of the oldest message there is, like 2026-09-06.
	Since string
	More  int // so many more could be read about, once the user agrees
	Asks  int // so many questions can be added today: a day's are used up, or the first pass would be over at once
	Lost  int // so many could not be read, though tried again and again
	// First is how many questions the first pass takes, when all of it is wanted
	// at once. Spare percent of the AI allowance are left, until then it counts;
	// no Until: the AI does not say.
	First, Spare int
	Until        time.Time
	// Left questions are still to go while it stands still for want of the AI:
	// another one can go on. Goes: the one there is can too, if the user wants.
	Left int
	Goes bool
	Last time.Time
}

// Doubt asks whether the one with the Key reports to the Boss. Split: it was
// also read another way.
type Doubt struct {
	Key, Name, Boss, BossName string
	Split                     bool
}

// Part is one thing noted: title, team, boss, city, office, near, tone, care,
// call and mention (what the user calls them, to them and to others; "-" is
// no nickname), and outside work relation, met or about.
type Part struct {
	What, Text string
	Sure       bool
	By         string   // said, book, mac, read or once (used only when it comes up again); a guess by rules: chart or title
	To         string   // the key of the boss
	Also       []string // other values that were found
	// Kind is what sort of relation it is, and Why what shows it: the days, and
	// the sorts of talk. A relation that was looked for in vain has no Text and
	// is By unclear.
	Kind string
	Why  Why
}

type Why struct{ Days, Signs []string }

// Nick is a nickname that could mean several people.
type Nick struct {
	Text string
	Who  []string
}

// Which is a name without its scene: to their face, or to others?
type Which struct{ Key, Name, Text string }

// Duty is something they take care of. An old shikigami gives no ID: then it can
// only be read here.
type Duty struct {
	ID, Text string
	Sure     bool
}

// Handle is an account. By is said or own where it was linked, main for the
// first.
type Handle struct{ Key, App, Name, By string }

// Alike are two accounts of the same name, maybe of one person.
type Alike struct{ A, B, Name, Other string }

const (
	// ID: keys, with commas, or of a duty, contact or moment its own; Tag: what;
	// Person: the boss. Without a Text it goes. By a key, Tag recall adds a moment
	// and phone or email a contact; moment-first takes no Text.
	NoteKin    Verb = "pp-kin"
	NoteSet    Verb = "pp-set"
	NoteLink   Verb = "pp-link"
	NotePart   Verb = "pp-part"
	NoteUnlink Verb = "pp-unlink"
	NoteMove   Verb = "pp-move" // ID: keys, with commas; Tag: the circle
	NoteDrop   Verb = "pp-drop"
	// NoteHide leaves out the people of a whole app, the Tag: Text is on or off.
	NoteHide Verb = "pp-hide"
	NoteUndo Verb = "pp-undo"
	NoteSay  Verb = "pp-say"
	// HandOver gives a chat to another session, the Person. It is asked first.
	HandOver Verb = "pp-hand"
	// NoteLearn has the WeChat chat with somebody read, or not: Text is on or off.
	NoteLearn Verb = "pp-learn"
	// NoteRewrite sends a message that waits for a yes back to its session, to
	// be written anew by what is noted now.
	NoteRewrite Verb = "pp-rewrite"
	// NoteSettle answers a Settle: ID are the keys of those who report to the
	// Person, Text of those who do not.
	NoteSettle Verb = "pp-settle"
	// NoteNick tells whom a Nick, the Text, means: the ID, or none of them.
	NoteNick Verb = "pp-nick"
	// NoteMark sets Marks: Tag is all, people (ID: an account) or chats (ID: the
	// chat), Text on, off or, for as set for all, empty.
	NoteMark Verb = "pp-mark"
	// NoteSkip answers a Doubt with not knowing either: ID and Person, the boss.
	NoteSkip Verb = "pp-skip"
	// NoteAgain lets what was declined be asked or noted again: ID is a NoMore's.
	NoteAgain Verb = "pp-again"
	// NoteHeir tells who has now what somebody had who left: ID are the duties,
	// Person who has them. Without one nobody needs to.
	NoteHeir Verb = "pp-heir"
)

// Noted is what became of a change to the people.
type Noted struct {
	Undo  string // takes it back
	Noted []struct{ Name, What, Text string }
	// Unclear are the sentences that were not understood.
	Unclear []string
	Which   *Which
}

// Side returns the one of an account.
func (k Known) Side(key string) Side {
	for _, x := range k.Sides {
		if x.Key == key {
			return x
		}
	}
	return Side{}
}

// Of is what is noted of a kind; empty when nothing is.
func (x Side) Of(what string) Part {
	for _, p := range x.Parts {
		if p.What == what {
			return p
		}
	}
	return Part{}
}

// In tells whether somebody has a side there; every one with none asked for.
// Unsorted is who is nowhere else.
func (k Known) In(c Circle) bool {
	if c == Unsorted {
		for _, x := range k.Sides {
			if x.Circle != Unsorted {
				return false
			}
		}
		return len(k.Sides) > 0
	}
	for _, x := range k.Sides {
		if c == "" || x.Circle == c {
			return true
		}
	}
	return false
}

// KinPair is a separate relationship between two people, not an account merge.
type KinPair struct{ Ref, ID, Name, Role, Other, State string }
type CircleHint struct {
	Kind  string
	Count int
}
