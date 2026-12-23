// Package keep puts a small secret into the system's keychain.
package keep

import (
	"errors"
	"runtime"

	"github.com/egoist/mygo"
)

// Secret is the name of one.
type Secret string

func (s Secret) Load() ([]byte, error) {
	b, err := mygo.Secrets.Get(string(s))
	if errors.Is(err, mygo.ErrSecretNotFound) {
		return nil, nil
	}
	return b, err
}

func (s Secret) Save(b []byte) error {
	if len(b) == 0 {
		err := mygo.Secrets.Delete(string(s))
		if errors.Is(err, mygo.ErrSecretNotFound) {
			return nil
		}
		return err
	}
	// On a Mac that takes an entitlement with a provisioning profile; its login
	// keychain stays on the Mac anyway.
	return mygo.Secrets.Set(string(s), b, mygo.SecretOptions{ThisDeviceOnly: runtime.GOOS == "ios"})
}
