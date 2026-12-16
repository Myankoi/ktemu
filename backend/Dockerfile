FROM golang:1.26-alpine AS builder

WORKDIR /src

RUN apk add --no-cache ca-certificates tzdata

COPY go.mod go.sum ./
RUN go mod download

COPY . .

RUN CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /out/ktemu-api ./cmd/api
RUN CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /out/ktemu-seed ./cmd/seed

FROM alpine:3.21

RUN apk add --no-cache ca-certificates tzdata wget \
    && adduser -D -u 10001 appuser \
    && mkdir -p /data/storage/private /data/storage/public_blur \
    && chown -R appuser:appuser /data

WORKDIR /app

COPY --from=builder /out/ktemu-api /usr/local/bin/ktemu-api
COPY --from=builder /out/ktemu-seed /usr/local/bin/ktemu-seed

ENV APP_ENV=development \
    API_PORT=8080 \
    STORAGE_PRIVATE_DIR=/data/storage/private \
    STORAGE_PUBLIC_DIR=/data/storage/public_blur \
    TZ=Asia/Jakarta

USER appuser

EXPOSE 8080

HEALTHCHECK --interval=10s --timeout=3s --start-period=15s --retries=6 \
    CMD wget -qO- http://127.0.0.1:8080/api/health || exit 1

CMD ["ktemu-api"]
