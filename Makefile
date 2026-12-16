-include .env
export

GOOSE_BIN := $(shell go env GOPATH)/bin/goose
MIGRATIONS_DIR := backend/migrations

.PHONY: up dev-up down logs migrate migrate-rollback migrate-status migrate-create api web seed seed-docker

up:
	docker compose up -d --build

dev-up:
	docker compose up -d db embed-service

down:
	docker compose down

logs:
	docker compose logs -f

migrate-create:
	@test -n "$(name)" || (echo "Usage: make migrate-create name=your_migration_name" && exit 1)
	$(GOOSE_BIN) -dir $(MIGRATIONS_DIR) create $(name) sql

migrate:
	$(GOOSE_BIN) -dir $(MIGRATIONS_DIR) postgres "$(DATABASE_URL)" up

migrate-rollback:
	$(GOOSE_BIN) -dir $(MIGRATIONS_DIR) postgres "$(DATABASE_URL)" down

migrate-status:
	$(GOOSE_BIN) -dir $(MIGRATIONS_DIR) postgres "$(DATABASE_URL)" status

api:
	STORAGE_PRIVATE_DIR="$(CURDIR)/storage/private" STORAGE_PUBLIC_DIR="$(CURDIR)/storage/public_blur" sh -c 'cd backend && go run ./cmd/api'

web:
	cd frontend && npm run dev

seed:
	STORAGE_PRIVATE_DIR="$(CURDIR)/storage/private" STORAGE_PUBLIC_DIR="$(CURDIR)/storage/public_blur" sh -c 'cd backend && go run ./cmd/seed'

seed-docker:
	docker compose run --rm seeder
