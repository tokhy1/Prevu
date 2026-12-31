package documents

import (
	"encoding/json"
	"errors"
)

// Code is a stable error code shared with the frontend.
type Code string

const (
	CodeNotFound Code = "NOT_FOUND"
	CodeDenied   Code = "DENIED"
	CodeNotUTF8  Code = "NOT_UTF8"
	CodeTooLarge Code = "TOO_LARGE"
	CodeIO       Code = "IO"
)

// Error is an error with a stable code the frontend can rely on.
type Error struct {
	Code    Code   `json:"code"`
	Message string `json:"message"`
	Err     error  `json:"-"`
}

func (e *Error) Error() string {
	if e == nil {
		return ""
	}
	if e.Message != "" {
		return e.Message
	}
	if e.Err != nil {
		return e.Err.Error()
	}
	return string(e.Code)
}

func (e *Error) Unwrap() error {
	if e == nil {
		return nil
	}
	return e.Err
}

// ErrorInfo is the plain error shape sent to the frontend.
type ErrorInfo struct {
	Code    Code   `json:"code"`
	Message string `json:"message"`
}

func newError(code Code, message string) *Error {
	return &Error{Code: code, Message: message}
}

func wrapError(code Code, message string, err error) *Error {
	return &Error{Code: code, Message: message, Err: err}
}

// CodeOf returns the stable code for err. Unknown errors are treated as IO.
func CodeOf(err error) Code {
	var docErr *Error
	if errors.As(err, &docErr) && docErr.Code != "" {
		return docErr.Code
	}
	return CodeIO
}

// ErrorInfoFrom converts err into the shape the frontend understands.
func ErrorInfoFrom(err error) *ErrorInfo {
	if err == nil {
		return nil
	}
	message := err.Error()
	var docErr *Error
	if errors.As(err, &docErr) {
		message = docErr.Error()
	}
	return &ErrorInfo{Code: CodeOf(err), Message: message}
}

// MarshalError encodes an error as JSON for Wails error marshaling. The
// frontend receives it in the rejected call's cause.
func MarshalError(err error) []byte {
	info := ErrorInfoFrom(err)
	if info == nil {
		info = &ErrorInfo{Code: CodeIO}
	}
	data, marshalErr := json.Marshal(info)
	if marshalErr != nil {
		return []byte(`{"code":"IO","message":"Something went wrong."}`)
	}
	return data
}
