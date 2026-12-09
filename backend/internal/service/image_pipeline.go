package service

import (
	"bytes"
	"fmt"
	"image"
	"os"
	"path/filepath"

	"github.com/disintegration/imaging"
	"github.com/gabriel-vasile/mimetype"
	"github.com/google/uuid"
	"github.com/myankoi/ktemu/backend/internal/domain"
	_ "golang.org/x/image/webp"
)

type ImagePipeline struct {
	privateDir string
	publicDir  string
	maxBytes   int64
}

type ProcessedImage struct {
	FileName    string
	PrivatePath string
	PublicPath  string
	CleanJPEG   []byte
}

func NewImagePipeline(privateDir, publicDir string, maxUploadMB int64) (*ImagePipeline, error) {
	if err := os.MkdirAll(privateDir, 0o750); err != nil {
		return nil, err
	}
	if err := os.MkdirAll(publicDir, 0o755); err != nil {
		return nil, err
	}
	return &ImagePipeline{
		privateDir: privateDir,
		publicDir:  publicDir,
		maxBytes:   maxUploadMB * 1024 * 1024,
	}, nil
}

func (p *ImagePipeline) ProcessAndSave(raw []byte, shouldBlur bool) (*ProcessedImage, error) {
	if int64(len(raw)) == 0 {
		return nil, domain.ErrValidation("Foto barang tidak boleh kosong", map[string]string{
			"image": "wajib diunggah",
		})
	}
	if int64(len(raw)) > p.maxBytes {
		return nil, &domain.AppError{
			HTTPStatus: 413,
			Code:       "FILE_TOO_LARGE",
			Message:    fmt.Sprintf("Ukuran foto maksimal %d MB", p.maxBytes/(1024*1024)),
		}
	}

	detected := mimetype.Detect(raw)
	switch detected.String() {
	case "image/jpeg", "image/png", "image/webp":
	default:
		return nil, domain.ErrValidation("Format foto harus JPG, PNG, atau WebP", map[string]string{
			"image": "format berkas tidak didukung",
		})
	}

	// AutoOrientation memperbaiki rotasi kamera HP sebelum EXIF dibuang saat re-encode.
	img, err := imaging.Decode(bytes.NewReader(raw), imaging.AutoOrientation(true))
	if err != nil {
		return nil, domain.ErrValidation("Foto tidak dapat dibaca, coba pilih foto lain", map[string]string{
			"image": "berkas gambar rusak",
		})
	}

	img = resizeLongestEdge(img, 1400)

	var cleanBuf bytes.Buffer
	if err := imaging.Encode(&cleanBuf, img, imaging.JPEG, imaging.JPEGQuality(86)); err != nil {
		return nil, domain.ErrInternal("Gagal memproses foto barang")
	}
	cleanJPEG := cleanBuf.Bytes()

	publicJPEG := cleanJPEG
	if shouldBlur {
		blurred := imaging.Blur(img, 24.0)
		var blurBuf bytes.Buffer
		if err := imaging.Encode(&blurBuf, blurred, imaging.JPEG, imaging.JPEGQuality(82)); err != nil {
			return nil, domain.ErrInternal("Gagal menyamarkan foto barang")
		}
		publicJPEG = blurBuf.Bytes()
	}

	fileName := uuid.NewString() + ".jpg"
	privateFullPath := filepath.Join(p.privateDir, fileName)
	publicFullPath := filepath.Join(p.publicDir, fileName)

	if err := os.WriteFile(privateFullPath, cleanJPEG, 0o640); err != nil {
		return nil, domain.ErrInternal("Gagal menyimpan foto privat")
	}
	if err := os.WriteFile(publicFullPath, publicJPEG, 0o644); err != nil {
		_ = os.Remove(privateFullPath)
		return nil, domain.ErrInternal("Gagal menyimpan foto publik")
	}

	return &ProcessedImage{
		FileName:    fileName,
		PrivatePath: fileName,
		PublicPath:  fileName,
		CleanJPEG:   cleanJPEG,
	}, nil
}

func (p *ImagePipeline) Cleanup(fileName string) {
	if fileName == "" {
		return
	}
	clean := filepath.Base(fileName)
	_ = os.Remove(filepath.Join(p.privateDir, clean))
	_ = os.Remove(filepath.Join(p.publicDir, clean))
}

func (p *ImagePipeline) ResolvePrivateFile(fileName string) string {
	return filepath.Join(p.privateDir, filepath.Base(fileName))
}

func (p *ImagePipeline) PrepareSearchJPEG(raw []byte) ([]byte, error) {
	if int64(len(raw)) == 0 {
		return nil, domain.ErrValidation("Foto pencarian kosong", map[string]string{"image": "berkas kosong"})
	}
	if int64(len(raw)) > p.maxBytes {
		return nil, &domain.AppError{
			HTTPStatus: 413,
			Code:       "FILE_TOO_LARGE",
			Message:    fmt.Sprintf("Ukuran foto maksimal %d MB", p.maxBytes/(1024*1024)),
		}
	}

	detected := mimetype.Detect(raw)
	switch detected.String() {
	case "image/jpeg", "image/png", "image/webp":
	default:
		return nil, domain.ErrValidation("Format foto harus JPG, PNG, atau WebP", map[string]string{
			"image": "format berkas tidak didukung",
		})
	}

	img, err := imaging.Decode(bytes.NewReader(raw), imaging.AutoOrientation(true))
	if err != nil {
		return nil, domain.ErrValidation("Foto tidak dapat dibaca", map[string]string{"image": "gambar rusak"})
	}

	img = resizeLongestEdge(img, 800)
	var buf bytes.Buffer
	if err := imaging.Encode(&buf, img, imaging.JPEG, imaging.JPEGQuality(84)); err != nil {
		return nil, domain.ErrInternal("Gagal memproses foto pencarian")
	}
	return buf.Bytes(), nil
}

func resizeLongestEdge(img image.Image, maxPx int) image.Image {
	b := img.Bounds()
	w, h := b.Dx(), b.Dy()
	if w <= maxPx && h <= maxPx {
		return img
	}
	if w >= h {
		return imaging.Resize(img, maxPx, 0, imaging.Lanczos)
	}
	return imaging.Resize(img, 0, maxPx, imaging.Lanczos)
}
