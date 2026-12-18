package handler

import (
	"net/http"

	"github.com/ekishion/TelegramStickerMaker/pkg/handlers"
)

func Validate(w http.ResponseWriter, r *http.Request) {
	handlers.Validate(w, r)
}
