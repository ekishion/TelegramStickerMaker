package handler

import (
	"net/http"

	"github.com/ekishion/TelegramStickerMaker/pkg/handlers"
)

func Upload(w http.ResponseWriter, r *http.Request) {
	handlers.Upload(w, r)
}
