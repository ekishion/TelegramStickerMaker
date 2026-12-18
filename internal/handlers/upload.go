package handlers

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"unicode/utf8"

	"github.com/ekishion/TelegramStickerMaker/internal/config"
	"github.com/ekishion/TelegramStickerMaker/internal/httpjson"
	"github.com/ekishion/TelegramStickerMaker/internal/telegram"
)

var (
	userIDPattern   = regexp.MustCompile(`^\d{5,12}$`)
	packNamePattern = regexp.MustCompile(`^[A-Za-z][A-Za-z0-9_]{0,63}$`)
)

func stickerFormat(fileName, contentType string) (string, bool) {
	ext := strings.ToLower(filepath.Ext(fileName))
	if ext == ".webm" || contentType == "video/webm" {
		return "video", true
	}
	if ext == ".webp" || contentType == "image/webp" {
		return "static", true
	}
	return "", false
}

type uploadResponse struct {
	Results struct {
		Success     int                     `json:"success"`
		Failed      int                     `json:"failed"`
		FailedFiles []telegram.BatchFailure `json:"failedFiles"`
	} `json:"results"`
	PackURL  *string `json:"packUrl"`
	PackName *string `json:"packName"`
}

func Upload(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		httpjson.Error(w, http.StatusMethodNotAllowed, "Method not allowed")
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, config.MaxUploadBodyBytes)
	if err := r.ParseMultipartForm(8 << 20); err != nil {
		var maxErr *http.MaxBytesError
		if errors.As(err, &maxErr) {
			httpjson.Error(w, http.StatusRequestEntityTooLarge, "Request body is too large")
			return
		}
		httpjson.Error(w, http.StatusBadRequest, "Invalid multipart form")
		return
	}
	if r.MultipartForm != nil {
		defer r.MultipartForm.RemoveAll()
	}

	botToken, err := telegram.AssertBotToken(r.FormValue("botToken"))
	if err != nil {
		httpjson.Error(w, http.StatusBadRequest, err.Error())
		return
	}

	userIDRaw := strings.TrimSpace(r.FormValue("userId"))
	if !userIDPattern.MatchString(userIDRaw) {
		httpjson.Error(w, http.StatusBadRequest, "Invalid user ID")
		return
	}
	userID, err := strconv.ParseInt(userIDRaw, 10, 64)
	if err != nil {
		httpjson.Error(w, http.StatusBadRequest, "Invalid user ID")
		return
	}

	packName := strings.TrimSpace(r.FormValue("packName"))
	if !packNamePattern.MatchString(packName) {
		httpjson.Error(w, http.StatusBadRequest, "Invalid pack name")
		return
	}

	packTitle := strings.TrimSpace(r.FormValue("packTitle"))
	if packTitle == "" {
		packTitle = "My Sticker Pack"
	}
	if utf8.RuneCountInString(packTitle) > 64 {
		httpjson.Error(w, http.StatusBadRequest, "Pack title is too long")
		return
	}

	emoji := strings.TrimSpace(r.FormValue("emoji"))
	if emoji == "" {
		emoji = "\U0001F642"
	}
	if utf8.RuneCountInString(emoji) > 40 {
		httpjson.Error(w, http.StatusBadRequest, "Emoji is too long")
		return
	}

	fileHeaders := r.MultipartForm.File["stickers"]
	if len(fileHeaders) == 0 {
		httpjson.Error(w, http.StatusBadRequest, "At least one sticker file is required")
		return
	}
	if len(fileHeaders) > config.MaxStickersPerReq {
		httpjson.Error(w, http.StatusRequestEntityTooLarge, fmt.Sprintf("Too many files. Maximum is %d", config.MaxStickersPerReq))
		return
	}

	// Optional parallel field: "emojis" carries a JSON array of per-sticker emoji
	// lists ([[...], [...]]); absent means the batch emoji for all.
	var perStickerEmojis [][]string
	if raw := r.FormValue("emojis"); raw != "" {
		var parsed [][]string
		if err := json.Unmarshal([]byte(raw), &parsed); err == nil && len(parsed) == len(fileHeaders) {
			perStickerEmojis = parsed
		}
	}

	stickers := make([]telegram.BatchSticker, 0, len(fileHeaders))
	for i, header := range fileHeaders {
		format, ok := stickerFormat(header.Filename, header.Header.Get("Content-Type"))
		if !ok {
			httpjson.Error(w, http.StatusUnsupportedMediaType, "Unsupported sticker file type")
			return
		}

		maxBytes := config.MaxStaticBytes
		if format == "video" {
			maxBytes = config.MaxVideoBytes
		}

		file, err := header.Open()
		if err != nil {
			httpjson.Error(w, http.StatusBadRequest, "Failed to read sticker file")
			return
		}
		data, readErr := io.ReadAll(io.LimitReader(file, int64(maxBytes)+1))
		file.Close()
		if readErr != nil {
			httpjson.Error(w, http.StatusBadRequest, "Failed to read sticker file")
			return
		}
		if len(data) > maxBytes {
			httpjson.Error(w, http.StatusRequestEntityTooLarge, "Sticker file is too large")
			return
		}

		emojis := []string{emoji}
		if i < len(perStickerEmojis) && len(perStickerEmojis[i]) > 0 {
			emojis = perStickerEmojis[i]
			if len(emojis) > 10 {
				emojis = emojis[:10]
			}
		}

		stickers = append(stickers, telegram.BatchSticker{
			Name:   filepath.Base(header.Filename),
			Data:   data,
			Format: format,
			Emojis: emojis,
		})
	}

	client := telegram.NewClient()
	result, err := telegram.BatchUpload(r.Context(), client, telegram.BatchParams{
		BotToken:     botToken,
		UserID:       userID,
		PackName:     packName,
		PackTitle:    packTitle,
		DefaultEmoji: emoji,
		Stickers:     stickers,
	})
	if err != nil {
		status := http.StatusBadRequest
		var apiErr *telegram.APIError
		if errors.As(err, &apiErr) && apiErr.StatusCode >= 500 {
			status = http.StatusBadGateway
		}
		httpjson.Error(w, status, err.Error())
		return
	}

	var response uploadResponse
	response.Results.Success = len(result.Success)
	response.Results.Failed = len(result.Failed)
	response.Results.FailedFiles = result.Failed
	response.PackURL = result.PackURL
	response.PackName = result.PackName
	httpjson.Write(w, http.StatusOK, response)
}
