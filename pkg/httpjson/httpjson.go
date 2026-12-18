package httpjson

import (
	"encoding/json"
	"net/http"
)

// Write sends a JSON response with no-store caching.
func Write(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(value)
}

// Error sends the error envelope the frontend expects.
func Error(w http.ResponseWriter, status int, message string) {
	Write(w, status, map[string]any{
		"error":      true,
		"statusCode": status,
		"message":    message,
	})
}
