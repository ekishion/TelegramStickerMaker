package handlers

import (
	"net/http"

	"github.com/ekishion/TelegramStickerMaker/internal/config"
	"github.com/ekishion/TelegramStickerMaker/internal/httpjson"
)

func Config(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		httpjson.Error(w, http.StatusMethodNotAllowed, "Method not allowed")
		return
	}

	httpjson.Write(w, http.StatusOK, map[string]any{
		"upload": map[string]any{
			"maxFileSize":   config.MaxFileSize,
			"maxImageFiles": config.MaxImageFiles,
			"maxVideoFiles": config.MaxVideoFiles,
		},
		"sticker": map[string]any{
			"maxStaticFileSize": config.MaxStaticBytes,
			"maxVideoFileSize":  config.MaxVideoBytes,
			"maxVideoDuration":  config.MaxVideoDuration,
		},
	})
}
