.PHONY: up down logs

# Build lại ảnh backend/frontend rồi chạy toàn bộ stack (tương đương npm run docker:up)
up:
	docker compose up -d --build

down:
	docker compose down

logs:
	docker compose logs -f api cms website
