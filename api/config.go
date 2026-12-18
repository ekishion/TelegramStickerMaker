// Package handler contains Vercel file-based Go functions. Each file exports one
// http.HandlerFunc; shared logic lives outside api/ under internal/.
package handler

import (
	"net/http"

	"github.com/ekishion/TelegramStickerMaker/internal/handlers"
)

func Config(w http.ResponseWriter, r *http.Request) {
	handlers.Config(w, r)
}
