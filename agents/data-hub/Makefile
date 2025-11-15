.PHONY: help install build start stop clean test lint

help:
	@echo "DataHub Makefile"
	@echo ""
	@echo "Available targets:"
	@echo "  install      Install dependencies"
	@echo "  build        Build TypeScript"
	@echo "  start        Start infrastructure and app"
	@echo "  stop         Stop all services"
	@echo "  clean        Remove build artifacts and volumes"
	@echo "  test         Run tests"
	@echo "  lint         Run linter"
	@echo "  logs         Tail logs"
	@echo "  setup        Complete setup (install + infra + topics + schemas)"

install:
	npm install

build:
	npm run build

start: build
	docker-compose up -d
	@echo "Waiting for services to be ready..."
	@sleep 10
	npm start

stop:
	docker-compose down

clean:
	rm -rf dist node_modules logs
	docker-compose down -v

test:
	npm test

lint:
	npm run lint

logs:
	docker-compose logs -f

setup: install
	docker-compose up -d
	@echo "Waiting for Kafka cluster..."
	@sleep 20
	npm run build
	node dist/scripts/create-topics.js
	npm run schema:register
	@echo "Setup complete! Run 'make start' to start the application"

kafka-ui:
	@echo "Opening Kafka UI at http://localhost:8080"
	@open http://localhost:8080 || xdg-open http://localhost:8080

minio-ui:
	@echo "Opening MinIO Console at http://localhost:9001"
	@open http://localhost:9001 || xdg-open http://localhost:9001

metrics:
	@curl -s http://localhost:9090/metrics

health:
	@curl -s http://localhost:3000/health | jq .
