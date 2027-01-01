package desk

import "time"

// Notes are those that the user's AI keeps with memory-use.
type Notes struct {
	// State is looking, none, local or synced; old when memory-use is too old
	// to say, and failed when it is there and gave no answer. Said is what it
	// said then.
	State, Said string
	// Doing is what goes on: apple, install, update, start, gh, login, repos,
	// create, connect or sync. Code is what the user types in on GitHub's page.
	Doing, Code string
	Trouble     *NotesTrouble
	// Picking: the user chooses one of Repos.
	Picking bool
	Repos   []NotesRepo
	Dir     string
	// Repo is where they are synced to, Problem why that does not work, and
	// Waiting how many are not there yet.
	Repo, Problem  string
	Count, Waiting int
	Last           time.Time
	// Batches are the imports that can be taken back, the latest first.
	Batches []NotesBatch
	Ended   *NotesEnded
	Import  *NotesImport
	// Recordings is nil where nobody records.
	Recordings *Recordings
}

// NotesBatch is one import. ID is when it was, as 20261231-180405.
type NotesBatch struct {
	ID    string
	Count int
}

// NotesEnded is how the last import, or taking one back, went.
type NotesEnded struct {
	Added, Removed, Left int
	Kept                 []string // the titles of those that the user edited
}

// NotesImport is what other AIs know and may be brought in. Read says that what
// was ticked is there to look through.
type NotesImport struct {
	Sources []NotesSource
	Read    bool
	Ticked  int
	// Merged were there twice, Already are among the notes, and Long are too long.
	Merged, Already, Long int
	Secrets, Personal     []NotesLost
	Groups                []NotesGroup
	Open                  string // the group whose Entries are here
	Entries               []NotesEntry
	Conflicts             []NotesConflict
}

// NotesSource is a place to read. Kind is claude, claude-md, codex, agents,
// folder, web or paste.
type NotesSource struct {
	ID, Kind, Name string
	Count          int
	On             bool
}

type NotesLost struct {
	From  string
	Count int
}

type NotesGroup struct {
	ID, Kind, Name string
	Count, On      int
}

// NotesEntry is one note to be. Why it is not ticked: project, temp, rule or
// session.
type NotesEntry struct {
	ID, Title, Why string
	On             bool
}

// NotesConflict has the name of a note that is there. Pick is old, new or both.
type NotesConflict struct{ ID, Title, Path, Old, New, Pick string }

// NotesTrouble is what did not work, as in Doing. Why is public, secret, login,
// offline, download, or empty; then Said may have what the program said.
type NotesTrouble struct{ What, Why, Said string }

type NotesRepo struct {
	Name  string
	Empty bool
}

const (
	NotesLook    Verb = "me-look"
	NotesStart   Verb = "me-start"
	NotesUpdate  Verb = "me-update"
	NotesOpen    Verb = "me-open"
	NotesSync    Verb = "me-sync"
	NotesRepos   Verb = "me-hub"
	NotesNew     Verb = "me-new"
	NotesConnect Verb = "me-connect" // Text is the repository
	NotesStop    Verb = "me-stop"
	NotesCalm    Verb = "me-calm" // puts the trouble and the choice away

	// For bringing in; Text is what it is about.
	BringLook   Verb = "me-in-look"
	BringShut   Verb = "me-in-shut"
	BringBack   Verb = "me-in-back"
	BringFrom   Verb = "me-in-from"
	BringFolder Verb = "me-in-folder"
	BringWeb    Verb = "me-in-web"
	BringPaste  Verb = "me-in-paste"
	BringRead   Verb = "me-in-read"
	BringOpen   Verb = "me-in-open"
	BringAll    Verb = "me-in-all"
	BringGroup  Verb = "me-in-group"
	BringOne    Verb = "me-in-one"
	BringPick   Verb = "me-in-pick" // the ID, a colon and the pick
	BringTake   Verb = "me-in-take"
	BringUndo   Verb = "me-in-undo"
)
