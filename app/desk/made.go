package desk

// Made is which of the programs in app/credits/works.json are on the computer
// with the service.
type Made struct {
	// Looked: it was looked since shikigami started.
	Looked bool
	// Here has the version of each that is there, by its ID, empty where the
	// program does not say.
	Here map[string]string
	// AI is the ID of the one that reads and writes, empty for none.
	AI string
}

// LookMade looks what is there and which version.
const LookMade Verb = "mw-look"
