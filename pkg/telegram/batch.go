package telegram

import (
	"context"
	"errors"
	"fmt"
	"strings"
)

type BatchSticker struct {
	Name   string
	Data   []byte
	Format string // "static" | "video"
	Emojis []string
}

type BatchSuccess struct {
	FileName string `json:"fileName"`
	Index    int    `json:"index"`
}

type BatchFailure struct {
	FileName string `json:"fileName"`
	Index    int    `json:"index"`
	Error    string `json:"error"`
}

type BatchResult struct {
	Success    []BatchSuccess `json:"success"`
	Failed     []BatchFailure `json:"failed"`
	PackURL    *string        `json:"packUrl"`
	PackName   *string        `json:"packName"`
	TotalCount int            `json:"totalCount"`
}

type BatchParams struct {
	BotToken     string
	UserID       int64
	PackName     string
	PackTitle    string
	DefaultEmoji string
	Stickers     []BatchSticker
}

func isTooMuch(err error) bool {
	return strings.Contains(strings.ToLower(err.Error()), "too_much")
}

func uploadOne(ctx context.Context, client *Client, params BatchParams, fullPackName string, packExists *bool, sticker BatchSticker) error {
	uploaded, err := client.UploadStickerFile(ctx, params.BotToken, params.UserID, sticker.Name, sticker.Data, sticker.Format)
	if err != nil {
		return err
	}
	if uploaded == nil || uploaded.FileID == "" {
		return errors.New("uploadStickerFile returned no file_id")
	}

	emojis := sticker.Emojis
	if len(emojis) == 0 {
		emojis = []string{params.DefaultEmoji}
	}

	input := InputSticker{
		Sticker:   uploaded.FileID,
		EmojiList: emojis,
		Format:    sticker.Format,
	}

	if !*packExists {
		if _, err := client.CreateNewStickerSet(ctx, params.BotToken, params.UserID, fullPackName, params.PackTitle, []InputSticker{input}); err != nil {
			return err
		}
		*packExists = true
		return nil
	}

	_, err = client.AddStickerToSet(ctx, params.BotToken, params.UserID, fullPackName, input)
	return err
}

// BatchUpload uploads every sticker, creating the pack on the first success and
// appending the rest. Errors fail one sticker at a time; a failure to create the
// pack aborts the batch because retrying it for each sticker repeats the same
// failure.
func BatchUpload(ctx context.Context, client *Client, params BatchParams) (*BatchResult, error) {
	result := &BatchResult{
		Success:    []BatchSuccess{},
		Failed:     []BatchFailure{},
		TotalCount: len(params.Stickers),
	}

	bot, err := client.GetMe(ctx, params.BotToken)
	if err != nil {
		return nil, err
	}

	fullPackName := fmt.Sprintf("%s_by_%s", params.PackName, bot.Username)
	packExists := false
	if existing, err := client.GetStickerSet(ctx, params.BotToken, fullPackName); err == nil && existing != nil {
		packExists = true
	}

	for i, sticker := range params.Stickers {
		err := uploadOne(ctx, client, params, fullPackName, &packExists, sticker)
		if err != nil {
			result.Failed = append(result.Failed, BatchFailure{
				FileName: sticker.Name,
				Index:    i,
				Error:    err.Error(),
			})
			if !packExists {
				result.Failed = append(result.Failed, BatchFailure{
					FileName: "(pack)",
					Index:    -1,
					Error:    err.Error(),
				})
				break
			}
			if isTooMuch(err) {
				break
			}
			continue
		}
		result.Success = append(result.Success, BatchSuccess{FileName: sticker.Name, Index: i})
	}

	if len(result.Success) > 0 {
		packURL := fmt.Sprintf("https://t.me/addstickers/%s", fullPackName)
		packName := fullPackName
		result.PackURL = &packURL
		result.PackName = &packName
	}

	return result, nil
}
