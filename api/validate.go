package handler

import (
	"net/http"

	"github.com/ekishion/TelegramStickerMaker/internal/handlers"
)

func Validate(w http.ResponseWriter, r *http.Request) {
	handlers.Validate(w, r)
}
