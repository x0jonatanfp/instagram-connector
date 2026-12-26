-include local.mk
NAME := instagram-connector
DEST ?= /opt/$(NAME)

.PHONY: install build test coverage typecheck deploy restart

install:
	pnpm install --frozen-lockfile

build:
	pnpm build

test:
	pnpm test

coverage:
	pnpm test:coverage

typecheck:
	pnpm typecheck

deploy: check-clean
	pnpm build && \
	  install -d $(DEST)/logs && \
	  rsync -a --delete dist/ $(DEST)/dist/ && \
	  cp package.json pnpm-lock.yaml $(DEST)/
	cd $(DEST) && CI=true pnpm install --prod --no-frozen-lockfile
	sudo systemctl restart $(NAME).service

restart:
	sudo systemctl restart $(NAME).service

.PHONY: check-clean

check-clean:
	@test -z "$$(git status --porcelain)" || { echo "ERROR: hay cambios sin commitear; commitea antes de desplegar"; exit 1; }
