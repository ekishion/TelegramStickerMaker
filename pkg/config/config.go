package config

// Telegram sticker, upload, and request limits shared by the Go handlers.
const (
	MaxFileSize        = 50 * 1024 * 1024
	MaxImageFiles      = 200
	MaxVideoFiles      = 100
	MaxStaticBytes     = 512 * 1024
	MaxVideoBytes      = 256 * 1024
	MaxSide            = 512
	MaxVideoDuration   = 3
	MaxStickersPerReq  = 50
	MaxUploadBodyBytes = 4 * 1024 * 1024 // stays under Vercel's 4.5 MB request body cap
)
