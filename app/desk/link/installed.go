package link

import (
	"encoding/json"
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
)

const plist = "Library/LaunchAgents/com.leeguooooo.shikigami.oncall.plist"

// Installed finds shikigami. An app started from the Finder has no PATH of the
// user's, so the login item of the service comes first: it names the program,
// the directory and the PATH that the service itself runs with.
func Installed() (Command, error) {
	home, err := os.UserHomeDir()
	if err != nil {
		return Command{}, err
	}
	places := []string{filepath.Join(home, ".local/bin"), "/opt/homebrew/bin", "/usr/local/bin"}
	path := strings.Join(append([]string{os.Getenv("PATH")}, places...), ":")
	// For working on shikigami itself.
	if own := os.Getenv("SHIKIGAMI_BIN"); own != "" {
		return Command{Args: []string{own}, Env: env("PATH", path)}, nil
	}
	if b, err := exec.Command("/usr/bin/plutil", "-convert", "json", "-o", "-", filepath.Join(home, plist)).Output(); err == nil {
		if how, ok := fromItem(b, path); ok {
			return how, nil
		}
	}
	for _, dir := range places {
		if f, err := exec.LookPath(filepath.Join(dir, "shikigami")); err == nil {
			return Command{Args: []string{f}, Dir: home, Env: env("PATH", path)}, nil
		}
	}
	return Command{}, errors.New("shikigami is not installed")
}

func fromItem(b []byte, path string) (Command, bool) {
	var item struct {
		ProgramArguments     []string
		WorkingDirectory     string
		EnvironmentVariables map[string]string
	}
	if json.Unmarshal(b, &item) != nil {
		return Command{}, false
	}
	var args []string
	for _, a := range item.ProgramArguments {
		if a == "lark" {
			break
		}
		args = append(args, a)
	}
	if len(args) == 0 {
		return Command{}, false
	}
	if _, err := os.Stat(args[0]); err != nil {
		return Command{}, false
	}
	set := []string{"PATH", path}
	if p := item.EnvironmentVariables["PATH"]; p != "" {
		set[1] = p + ":" + path
	}
	// Set by hand, as for trying things out, it wins.
	if h := item.EnvironmentVariables["SHIKIGAMI_HOME"]; h != "" && os.Getenv("SHIKIGAMI_HOME") == "" {
		set = append(set, "SHIKIGAMI_HOME", h)
	}
	dir := item.WorkingDirectory
	if s, err := os.Stat(dir); err != nil || !s.IsDir() {
		dir = ""
	}
	return Command{Args: args, Dir: dir, Env: env(set...)}, true
}

// env is this process's environment with some of it replaced.
func env(set ...string) []string {
	out := os.Environ()
	for i := 0; i < len(set); i += 2 {
		out = append(out, set[i]+"="+set[i+1]) // the last one counts
	}
	return out
}
