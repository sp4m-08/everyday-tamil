# syntax=docker/dockerfile:1

FROM golang:1.26-alpine AS builder
WORKDIR /app

COPY go.mod go.sum ./
RUN go mod download

COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -ldflags="-s -w" -o /out/api ./cmd/api \
    && CGO_ENABLED=0 GOOS=linux go build -ldflags="-s -w" -o /out/seed ./cmd/seed

FROM alpine:3.21
RUN apk add --no-cache ca-certificates wget
WORKDIR /app

COPY --from=builder /out/api /app/api
COPY --from=builder /out/seed /app/seed
COPY static/audio /app/static/audio

ENV PORT=8080 \
    AUDIO_DIR=/app/static/audio

EXPOSE 8080
CMD ["/app/api"]
