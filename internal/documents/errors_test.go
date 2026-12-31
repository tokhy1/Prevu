package documents

import (
	"encoding/json"
	"errors"
	"fmt"
	"testing"
)

func TestCodeOfAndErrorInfo(t *testing.T) {
	base := &Error{Code: CodeDenied, Message: "Not allowed.", Err: errors.New("permission denied")}
	wrapped := fmt.Errorf("read failed: %w", base)

	if got := CodeOf(base); got != CodeDenied {
		t.Fatalf("CodeOf(base) = %s, want %s", got, CodeDenied)
	}
	if got := CodeOf(wrapped); got != CodeDenied {
		t.Fatalf("CodeOf(wrapped) = %s, want %s", got, CodeDenied)
	}
	if !errors.Is(wrapped, base) {
		t.Fatal("wrapped error does not unwrap to the coded error")
	}
	if got := CodeOf(errors.New("plain")); got != CodeIO {
		t.Fatalf("CodeOf(plain) = %s, want %s", got, CodeIO)
	}
	if got := CodeOf(nil); got != CodeIO {
		t.Fatalf("CodeOf(nil) = %s, want %s", got, CodeIO)
	}

	info := ErrorInfoFrom(wrapped)
	if info.Code != CodeDenied || info.Message != "Not allowed." {
		t.Fatalf("ErrorInfoFrom = %+v", info)
	}
	if ErrorInfoFrom(nil) != nil {
		t.Fatal("ErrorInfoFrom(nil) should be nil")
	}

	plain := ErrorInfoFrom(errors.New("boom"))
	if plain.Code != CodeIO || plain.Message != "boom" {
		t.Fatalf("ErrorInfoFrom(plain) = %+v", plain)
	}
}

func TestMarshalError(t *testing.T) {
	cases := []struct {
		name    string
		err     error
		code    Code
		message string
	}{
		{name: "coded", err: &Error{Code: CodeNotUTF8, Message: "Not UTF-8."}, code: CodeNotUTF8, message: "Not UTF-8."},
		{name: "wrapped", err: fmt.Errorf("wrap: %w", &Error{Code: CodeTooLarge, Message: "Too big."}), code: CodeTooLarge, message: "Too big."},
		{name: "plain", err: errors.New("boom"), code: CodeIO, message: "boom"},
		{name: "nil", err: nil, code: CodeIO, message: ""},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			data := MarshalError(tc.err)
			var info ErrorInfo
			if err := json.Unmarshal(data, &info); err != nil {
				t.Fatalf("MarshalError produced invalid JSON %q: %v", data, err)
			}
			if info.Code != tc.code || info.Message != tc.message {
				t.Fatalf("MarshalError = %+v, want code %s message %q", info, tc.code, tc.message)
			}
		})
	}
}

func TestErrorMessageFallsBackToWrappedError(t *testing.T) {
	err := &Error{Code: CodeIO, Err: errors.New("disk full")}
	if err.Error() != "disk full" {
		t.Fatalf("Error() = %q, want wrapped message", err.Error())
	}
	var nilErr *Error
	if nilErr.Error() != "" {
		t.Fatalf("nil *Error.Error() = %q", nilErr.Error())
	}
}
