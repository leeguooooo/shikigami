package desk

// Delegate is people who decide for the user, in one group, for one project or
// everywhere. One that a session only suggested has From.
type Delegate struct {
	ID     string
	Scope  string // group, project or all
	Name   string // of the group or project
	People []Decider
	// Grave: also what cannot be undone, production, money and access.
	Grave bool
	From  string // the session that suggests it
}

// Decider is one of them; the first is asked first.
type Decider struct{ ID, Name string }
