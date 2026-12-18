package handlers

import (
	"encoding/json"
	"errors"
	"net/http"

	"github.com/ekishion/TelegramStickerMaker/internal/httpjson"
	"github.com/ekishion/TelegramStickerMaker/internal/telegram"
)

type validateRequest struct {
	BotToken string `json:"botToken"`
}

func Validate(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		httpjson.Error(w, http.StatusMethodNotAllowed, "Method not allowed")
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, 16*1024)
	var body validateRequest
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		httpjson.Error(w, http.StatusBadRequest, "Invalid request body")
		return
	}

	token, err := telegram.AssertBotToken(body.BotToken)
	if err != nil {
		httpjson.Error(w, http.StatusBadRequest, err.Error())
		return
	}

	client := telegram.NewClient()
	bot, err := client.GetMe(r.Context(), token)
	if err != nil {
		status := http.StatusBadRequest
		var apiErr *telegram.APIError
		if errors.As(err, &apiErr) && apiErr.StatusCode >= 500 {
			status = http.StatusBadGateway
		}
		httpjson.Error(w, status, err.Error())
		return
	}

	httpjson.Write(w, http.StatusOK, map[string]any{
		"valid": true,
		"bot": map[string]any{
			"id":        bot.ID,
			"username":  bot.Username,
			"firstName": bot.FirstName,
		},
	})
}
