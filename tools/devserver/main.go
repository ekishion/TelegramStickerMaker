package main

import (
	"log"
	"net/http"
	"os"

	"github.com/ekishion/TelegramStickerMaker/internal/handlers"
)

// Local development server that mirrors the Vercel file-based routes.
// Kept under tools/ so Vercel does not treat it as the Go framework entrypoint.
func main() {
	mux := http.NewServeMux()
	mux.HandleFunc("/api/config", handlers.Config)
	mux.HandleFunc("/api/validate", handlers.Validate)
	mux.HandleFunc("/api/upload", handlers.Upload)

	port := os.Getenv("PORT")
	if port == "" {
		port = "8787"
	}

	log.Printf("sticker API listening on :%s", port)
	log.Fatal(http.ListenAndServe(":"+port, mux))
}
