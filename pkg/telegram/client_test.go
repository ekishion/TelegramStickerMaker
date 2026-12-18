package telegram

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func writeOK(w http.ResponseWriter, result any) {
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]any{"ok": true, "result": result})
}

func writeError(w http.ResponseWriter, status int, description string) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(map[string]any{
		"ok":          false,
		"error_code":  status,
		"description": description,
	})
}

func testToken() string {
	return "123456789:" + strings.Repeat("a", 35)
}

func TestAssertBotToken(t *testing.T) {
	valid := testToken()
	if got, err := AssertBotToken("  " + valid + "  "); err != nil || got != valid {
		t.Fatalf("expected valid token, got %q, %v", got, err)
	}
	for _, bad := range []string{"", "12345@127.0.0.1:8443", "123456789:short", "12345:token@evil.example.com", "12345:aa/bb"} {
		if _, err := AssertBotToken(bad); err == nil {
			t.Fatalf("expected %q to be rejected", bad)
		}
	}
}

func TestBatchUploadSendsUploadedFileIDAsSticker(t *testing.T) {
	var createdStickers []map[string]any
	created := false

	mux := http.NewServeMux()
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		idx := strings.LastIndex(r.URL.Path, "/")
		method := r.URL.Path[idx+1:]

		switch method {
		case "getMe":
			writeOK(w, map[string]any{"id": 1, "username": "test_bot", "is_bot": true})
		case "getStickerSet":
			writeError(w, http.StatusBadRequest, "Bad Request: STICKERSET_INVALID")
		case "uploadStickerFile":
			if err := r.ParseMultipartForm(1 << 20); err != nil {
				t.Errorf("parse multipart: %v", err)
				return
			}
			if got := r.FormValue("user_id"); got != "12345678" {
				t.Errorf("user_id = %q", got)
			}
			if got := r.FormValue("sticker_format"); got != "static" {
				t.Errorf("sticker_format = %q", got)
			}
			writeOK(w, map[string]any{"file_id": "FILE_ID_42", "file_unique_id": "u1"})
		case "createNewStickerSet":
			if created {
				t.Errorf("createNewStickerSet called twice")
			}
			created = true
			var body struct {
				UserID   int64            `json:"user_id"`
				Name     string           `json:"name"`
				Title    string           `json:"title"`
				Stickers []map[string]any `json:"stickers"`
			}
			if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
				t.Errorf("decode create payload: %v", err)
				return
			}
			if body.Name != "my_pack_by_test_bot" {
				t.Errorf("pack name = %q", body.Name)
			}
			if body.Title != "My Pack" {
				t.Errorf("pack title = %q", body.Title)
			}
			createdStickers = body.Stickers
			writeOK(w, true)
		case "addStickerToSet":
			t.Errorf("unexpected addStickerToSet on a brand new pack")
			writeOK(w, true)
		default:
			t.Errorf("unexpected telegram method %q", method)
			w.WriteHeader(http.StatusNotFound)
		}
	})

	server := httptest.NewServer(mux)
	defer server.Close()

	client := &Client{HTTP: server.Client(), BaseURL: server.URL}
	result, err := BatchUpload(context.Background(), client, BatchParams{
		BotToken:     testToken(),
		UserID:       12345678,
		PackName:     "my_pack",
		PackTitle:    "My Pack",
		DefaultEmoji: "\U0001F642",
		Stickers: []BatchSticker{{
			Name:   "sticker.webp",
			Data:   []byte{1, 2, 3},
			Format: "static",
		}},
	})
	if err != nil {
		t.Fatalf("BatchUpload error: %v", err)
	}
	if len(result.Success) != 1 || len(result.Failed) != 0 {
		t.Fatalf("unexpected result: %+v", result)
	}
	if len(createdStickers) != 1 || createdStickers[0]["sticker"] != "FILE_ID_42" {
		t.Fatalf("InputSticker sticker field = %+v, want FILE_ID_42", createdStickers)
	}
	if result.PackURL == nil || *result.PackURL != "https://t.me/addstickers/my_pack_by_test_bot" {
		t.Fatalf("pack url = %v", result.PackURL)
	}
}

func TestGetStickerSetInvalidReturnsNil(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		writeError(w, http.StatusBadRequest, "Bad Request: STICKERSET_INVALID")
	}))
	defer server.Close()

	client := &Client{HTTP: server.Client(), BaseURL: server.URL}
	set, err := client.GetStickerSet(context.Background(), testToken(), "nope")
	if err != nil || set != nil {
		t.Fatalf("expected nil set and nil error, got %v, %v", set, err)
	}
}
