package handler

import (
	"net/http"

	"github.com/ekishion/TelegramStickerMaker/internal/handlers"
)

func Upload(w http.ResponseWriter, r *http.Request) {
	handlers.Upload(w, r)
}
