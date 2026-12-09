package service

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"time"
)

type EmbedClient struct {
	baseURL     string
	expectedDim int
	httpClient  *http.Client
}

type embedResponse struct {
	Vector []float32 `json:"vector"`
	Dim    int       `json:"dim"`
}

func NewEmbedClient(baseURL string, expectedDim int) *EmbedClient {
	return &EmbedClient{
		baseURL:     baseURL,
		expectedDim: expectedDim,
		httpClient:  &http.Client{Timeout: 25 * time.Second},
	}
}

func (c *EmbedClient) EmbedText(ctx context.Context, text string) ([]float32, error) {
	bodyBytes, err := json.Marshal(map[string]string{"text": text})
	if err != nil {
		return nil, err
	}

	req, err := http.NewRequestWithContext(
		ctx,
		http.MethodPost,
		c.baseURL+"/embed/text",
		bytes.NewReader(bodyBytes),
	)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")

	return c.doEmbed(req)
}

func (c *EmbedClient) EmbedImage(ctx context.Context, jpegBytes []byte) ([]float32, error) {
	var buf bytes.Buffer
	mw := multipart.NewWriter(&buf)
	part, err := mw.CreateFormFile("file", "item.jpg")
	if err != nil {
		return nil, err
	}
	if _, err := part.Write(jpegBytes); err != nil {
		return nil, err
	}
	if err := mw.Close(); err != nil {
		return nil, err
	}

	req, err := http.NewRequestWithContext(
		ctx,
		http.MethodPost,
		c.baseURL+"/embed/image",
		&buf,
	)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", mw.FormDataContentType())

	return c.doEmbed(req)
}

func (c *EmbedClient) doEmbed(req *http.Request) ([]float32, error) {
	resp, err := c.httpClient.Do(req)
	if err != nil {
		return nil, fmt.Errorf("embed sidecar unreachable: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		msg, _ := io.ReadAll(io.LimitReader(resp.Body, 512))
		return nil, fmt.Errorf("embed sidecar status %d: %s", resp.StatusCode, string(msg))
	}

	var parsed embedResponse
	if err := json.NewDecoder(resp.Body).Decode(&parsed); err != nil {
		return nil, fmt.Errorf("invalid embed response: %w", err)
	}
	if len(parsed.Vector) != c.expectedDim {
		return nil, fmt.Errorf("unexpected embed dim: got %d, want %d", len(parsed.Vector), c.expectedDim)
	}
	return parsed.Vector, nil
}
