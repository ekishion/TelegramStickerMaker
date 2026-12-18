package telegram

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"net/textproto"
	"net/url"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"time"
)

const (
	defaultBaseURL = "https://api.telegram.org"
	maxAttempts    = 3
	retryBaseDelay = 600 * time.Millisecond
	requestTimeout = 15 * time.Second
)

// Bot tokens are `<bot_id>:<35 url-safe chars>`. Validating the shape before it
// is interpolated into a URL keeps a hostile value (e.g. one containing
// `@evil.host`) from redirecting sticker bytes to another server.
var TokenPattern = regexp.MustCompile(`^\d{5,12}:[A-Za-z0-9_-]{30,50}$`)

func AssertBotToken(botToken string) (string, error) {
	token := strings.TrimSpace(botToken)
	if !TokenPattern.MatchString(token) {
		return "", errors.New("Bot token format is invalid")
	}
	return token, nil
}

type APIError struct {
	StatusCode  int
	Description string
	RetryAfter  int
}

func (e *APIError) Error() string { return e.Description }

type transportError struct{ err error }

func (e *transportError) Error() string { return e.err.Error() }
func (e *transportError) Unwrap() error { return e.err }

type User struct {
	ID        int64  `json:"id"`
	IsBot     bool   `json:"is_bot"`
	FirstName string `json:"first_name"`
	Username  string `json:"username"`
}

type File struct {
	FileID       string `json:"file_id"`
	FileUniqueID string `json:"file_unique_id"`
	FileSize     int64  `json:"file_size"`
}

type StickerSet struct {
	Name        string            `json:"name"`
	Title       string            `json:"title"`
	StickerType string            `json:"sticker_type"`
	Stickers    []json.RawMessage `json:"stickers"`
}

type InputSticker struct {
	Sticker   string   `json:"sticker"`
	EmojiList []string `json:"emoji_list"`
	Format    string   `json:"format"`
}

type Client struct {
	HTTP    *http.Client
	BaseURL string
}

func NewClient() *Client {
	return &Client{
		HTTP:    &http.Client{Timeout: requestTimeout},
		BaseURL: defaultBaseURL,
	}
}

func (c *Client) httpClient() *http.Client {
	if c.HTTP != nil {
		return c.HTTP
	}
	return &http.Client{Timeout: requestTimeout}
}

func (c *Client) baseURL() string {
	if c.BaseURL != "" {
		return c.BaseURL
	}
	return defaultBaseURL
}

func isRetryable(err error) bool {
	var apiErr *APIError
	if errors.As(err, &apiErr) {
		return apiErr.StatusCode == http.StatusTooManyRequests || apiErr.StatusCode >= 500
	}
	var transport *transportError
	return errors.As(err, &transport)
}

func retryDelay(err error, attempt int) time.Duration {
	var apiErr *APIError
	if errors.As(err, &apiErr) && apiErr.RetryAfter > 0 {
		return time.Duration(apiErr.RetryAfter) * time.Second
	}
	return retryBaseDelay * time.Duration(attempt)
}

func (c *Client) withRetry(ctx context.Context, run func() ([]byte, error)) ([]byte, error) {
	var lastErr error
	for attempt := 1; attempt <= maxAttempts; attempt++ {
		data, err := run()
		if err == nil {
			return data, nil
		}
		lastErr = err
		if attempt == maxAttempts || !isRetryable(err) || ctx.Err() != nil {
			return nil, err
		}
		select {
		case <-ctx.Done():
			return nil, ctx.Err()
		case <-time.After(retryDelay(err, attempt)):
		}
	}
	return nil, lastErr
}

type apiEnvelope struct {
	OK          bool            `json:"ok"`
	Result      json.RawMessage `json:"result"`
	Description string          `json:"description"`
	ErrorCode   int             `json:"error_code"`
	Parameters  *struct {
		RetryAfter int `json:"retry_after"`
	} `json:"parameters"`
}

func parseResponse(body []byte, httpStatus int, method string) (json.RawMessage, error) {
	if len(bytes.TrimSpace(body)) == 0 {
		return nil, &APIError{
			StatusCode:  httpStatus,
			Description: fmt.Sprintf("Empty response from Telegram (HTTP %d)", httpStatus),
		}
	}

	var envelope apiEnvelope
	if err := json.Unmarshal(body, &envelope); err != nil {
		return nil, &APIError{
			StatusCode:  httpStatus,
			Description: fmt.Sprintf("Invalid JSON response from Telegram for %s", method),
		}
	}

	if !envelope.OK {
		description := envelope.Description
		if description == "" {
			description = fmt.Sprintf("Telegram API %s failed", method)
		}
		status := envelope.ErrorCode
		if status == 0 {
			status = httpStatus
		}
		apiErr := &APIError{StatusCode: status, Description: description}
		if envelope.Parameters != nil {
			apiErr.RetryAfter = envelope.Parameters.RetryAfter
		}
		return nil, apiErr
	}

	return envelope.Result, nil
}

func (c *Client) call(ctx context.Context, botToken, method, contentType string, payload []byte) (json.RawMessage, error) {
	endpoint := fmt.Sprintf("%s/bot%s/%s", strings.TrimRight(c.baseURL(), "/"), url.PathEscape(botToken), method)

	data, err := c.withRetry(ctx, func() ([]byte, error) {
		req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(payload))
		if err != nil {
			return nil, &transportError{err: err}
		}
		req.Header.Set("Content-Type", contentType)

		resp, err := c.httpClient().Do(req)
		if err != nil {
			return nil, &transportError{err: err}
		}
		defer resp.Body.Close()

		body, readErr := io.ReadAll(io.LimitReader(resp.Body, 4<<20))
		if readErr != nil {
			return nil, &transportError{err: readErr}
		}

		result, apiErr := parseResponse(body, resp.StatusCode, method)
		if apiErr != nil {
			return nil, apiErr
		}
		return result, nil
	})
	if err != nil {
		return nil, err
	}
	return json.RawMessage(data), nil
}

func (c *Client) callJSON(ctx context.Context, botToken, method string, payload any) (json.RawMessage, error) {
	body := []byte("{}")
	if payload != nil {
		encoded, err := json.Marshal(payload)
		if err != nil {
			return nil, err
		}
		body = encoded
	}
	return c.call(ctx, botToken, method, "application/json", body)
}

func (c *Client) GetMe(ctx context.Context, botToken string) (*User, error) {
	raw, err := c.callJSON(ctx, botToken, "getMe", nil)
	if err != nil {
		return nil, err
	}
	var user User
	if err := json.Unmarshal(raw, &user); err != nil {
		return nil, &APIError{StatusCode: http.StatusBadGateway, Description: "Invalid getMe result"}
	}
	return &user, nil
}

func (c *Client) GetStickerSet(ctx context.Context, botToken, name string) (*StickerSet, error) {
	raw, err := c.callJSON(ctx, botToken, "getStickerSet", map[string]any{"name": name})
	if err != nil {
		var apiErr *APIError
		if errors.As(err, &apiErr) && strings.Contains(apiErr.Description, "STICKERSET_INVALID") {
			return nil, nil
		}
		return nil, err
	}
	var set StickerSet
	if err := json.Unmarshal(raw, &set); err != nil {
		return nil, &APIError{StatusCode: http.StatusBadGateway, Description: "Invalid getStickerSet result"}
	}
	return &set, nil
}

func stickerContentType(fileName string) string {
	switch strings.ToLower(filepath.Ext(fileName)) {
	case ".webp":
		return "image/webp"
	case ".webm":
		return "video/webm"
	case ".tgs":
		return "application/gzip"
	default:
		return "application/octet-stream"
	}
}

func sanitizeFileName(name string) string {
	normalized := strings.ReplaceAll(name, "\\", "/")
	base := strings.TrimSpace(filepath.Base(normalized))
	base = strings.NewReplacer(`"`, "", "\r", "", "\n", "").Replace(base)
	if base == "" || base == "." || base == "/" {
		return "sticker.webp"
	}
	return base
}

func (c *Client) UploadStickerFile(ctx context.Context, botToken string, userID int64, fileName string, fileData []byte, stickerFormat string) (*File, error) {
	var body bytes.Buffer
	writer := multipart.NewWriter(&body)

	if err := writer.WriteField("user_id", strconv.FormatInt(userID, 10)); err != nil {
		return nil, err
	}
	if err := writer.WriteField("sticker_format", stickerFormat); err != nil {
		return nil, err
	}

	safeName := sanitizeFileName(fileName)
	header := make(textproto.MIMEHeader)
	header.Set("Content-Disposition", fmt.Sprintf(`form-data; name="sticker"; filename="%s"`, safeName))
	header.Set("Content-Type", stickerContentType(safeName))
	part, err := writer.CreatePart(header)
	if err != nil {
		return nil, err
	}
	if _, err := part.Write(fileData); err != nil {
		return nil, err
	}
	if err := writer.Close(); err != nil {
		return nil, err
	}

	raw, err := c.call(ctx, botToken, "uploadStickerFile", writer.FormDataContentType(), body.Bytes())
	if err != nil {
		return nil, err
	}

	var file File
	if err := json.Unmarshal(raw, &file); err != nil {
		return nil, &APIError{StatusCode: http.StatusBadGateway, Description: "Invalid uploadStickerFile result"}
	}
	return &file, nil
}

func decodeBool(raw json.RawMessage) bool {
	var ok bool
	if err := json.Unmarshal(raw, &ok); err != nil {
		return true
	}
	return ok
}

func (c *Client) CreateNewStickerSet(ctx context.Context, botToken string, userID int64, name, title string, stickers []InputSticker) (bool, error) {
	raw, err := c.callJSON(ctx, botToken, "createNewStickerSet", map[string]any{
		"user_id":  userID,
		"name":     name,
		"title":    title,
		"stickers": stickers,
	})
	if err != nil {
		return false, err
	}
	return decodeBool(raw), nil
}

func (c *Client) AddStickerToSet(ctx context.Context, botToken string, userID int64, name string, sticker InputSticker) (bool, error) {
	raw, err := c.callJSON(ctx, botToken, "addStickerToSet", map[string]any{
		"user_id": userID,
		"name":    name,
		"sticker": sticker,
	})
	if err != nil {
		return false, err
	}
	return decodeBool(raw), nil
}
