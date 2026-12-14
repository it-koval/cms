COMPOSE_PROJECT_NAME ?= itkcms
ifndef HOST_UID
HOST_UID := $(shell id -u)
endif
ifndef HOST_GID
HOST_GID := $(shell id -g)
endif
ITK_CI_UID ?= $(HOST_UID)
ITK_CI_GID ?= $(HOST_GID)
HTTP_PORT ?= 18020
DB_PORT ?= 18021
MAILPIT_PORT ?= 18022
ADMIN_PORT ?= 18023
SEEDS ?= 30301 30302
DEPENDENCIES ?= stable
SITE ?= .ci-site
export COMPOSE_PROJECT_NAME HOST_UID HOST_GID ITK_CI_UID ITK_CI_GID HTTP_PORT DB_PORT MAILPIT_PORT ADMIN_PORT

PHP = docker compose --project-directory packages/cms -f packages/cms/docker/compose.yaml -f packages/cms/tests/docker/compose.ci.yaml
# Use the admin project's existing node_modules volume even when COMPOSE_PROJECT_NAME is set.
NODE = docker compose -f admin/compose.yaml -p itk-cms-admin

.DEFAULT_GOAL := help
.PHONY: help up down build build-php install admin-install sh logs
.PHONY: test test-php test-random test-admin schema validate lint lint-php lint-admin
.PHONY: admin-build admin-build-check admin-size admin-npm-add admin-dev admin-mock audit audit-prod audit-report
.PHONY: ci-deps test-max smoke-dev no-node site-clean smoke-prod

help: ## Show this list of targets
	@grep -E '^[a-z][a-z-]*:.*## ' Makefile | awk -F ':.*## ' '{printf "  %-14s %s\n", $$1, $$2}'

up: ## Start PostgreSQL and Mailpit and wait until they are ready
	$(PHP) up -d --wait database mailer

down: ## Stop the stack and the admin panel, keeping the volumes
	$(PHP) down --remove-orphans
	$(NODE) down --remove-orphans

build: build-php ## Build the PHP image and pull the Node image
	$(NODE) pull node

build-php: ## Build the PHP image, pulling fresh base images
	$(PHP) build --pull php

install: ## Install Composer and npm dependencies
	$(PHP) run --rm --no-deps php composer install
	$(MAKE) admin-install

admin-install: ## Install the admin panel dependencies from the npm lock file
	$(NODE) run --rm --no-deps node npm ci

sh: ## Open a shell in the PHP container
	$(PHP) run --rm --no-deps php sh

logs: ## Show the last 200 log lines and follow new ones
	$(PHP) logs -f --tail=200

test: test-php test-admin test-node ## Run the PHP, admin panel and Node tests

test-php: up ## Run the PHP tests
	$(PHP) run --rm --no-deps php composer test

test-random: up ## Run the PHP tests in random order with the given SEEDS
	set -e; for seed in $(SEEDS); do \
		$(PHP) run --rm --no-deps php composer test:prepare; \
		$(PHP) run --rm --no-deps php composer test:run -- --order-by=random --random-order-seed="$$seed"; \
	done

test-admin: ## Run the admin panel tests
	$(NODE) run --rm --no-deps node npm test

.PHONY: test-node
test-node: ## Run the Node tests of the Docker kit, critical CSS and the analytics loader
	$(NODE) run --rm --no-deps -w /workspace node node --test "packages/cms/tests/docker/*.test.mjs" "packages/cms/tests/node/*.test.mjs" "packages/cms/tests/Frontend/*.test.mjs"

schema: ## Compare the schema of the prepared test database with the Doctrine mapping
	$(PHP) run --rm --no-deps php php tests/bin/console doctrine:schema:validate --env=test

validate: ## Validate Composer metadata and SQL
	$(PHP) run --rm --no-deps php composer validate --strict
	$(PHP) run --rm --no-deps php composer lint:sql

lint: validate lint-php lint-admin ## Check Composer, SQL, PHP code and admin panel code

lint-php: ## Run PHPStan and check the PHP code style
	$(PHP) run --rm --no-deps php composer stan
	$(PHP) run --rm --no-deps php composer cs

lint-admin: ## Check the admin panel code and translation catalogs
	$(NODE) run --rm --no-deps node npm run lint
	$(NODE) run --rm --no-deps node npm run check:i18n

admin-build: ## Build the admin panel into packages/cms/public/admin
	$(NODE) run --rm node npm run build

admin-build-check: admin-build ## Check that the admin panel build matches the files in Git
	git add --intent-to-add packages/cms/public/admin
	git diff --exit-code packages/cms/public/admin

admin-size: ## Compare the size of the built admin panel with the baseline admin/build/bundle-baseline.json
	$(NODE) run --rm --no-deps node node scripts/bundle-size.mjs

admin-npm-add: ## Add admin panel dependencies with exact versions: make admin-npm-add PKGS="name@version ..."
	@test -n "$(PKGS)" || (echo "PKGS is not set" && exit 1)
	$(NODE) run --rm --no-deps node npm install --save-exact $(PKGS)

admin-dev: ## Start Vite for admin panel development
	$(NODE) up node

admin-mock: ## Run the admin panel on mock data without PHP
	$(NODE) run --rm --service-ports node npm run dev:mock -- --host 0.0.0.0

audit: audit-prod ## Check npm dependencies for known vulnerabilities
	-$(NODE) run --rm --no-deps node npm audit --include=dev

audit-prod: ## Check production npm dependencies for vulnerabilities of level high and above
	$(NODE) run --rm --no-deps node npm audit --omit=dev --audit-level=high

audit-report: ## Save the full npm audit report to admin/npm-audit.json
	$(NODE) run -T --rm --no-deps node npm audit --include=dev --json > admin/npm-audit.json

ci-deps: ## Install compatible Composer dependencies for the CI matrix
	@if [ -z "$$CI" ]; then \
		printf '%s\n' 'This target is for CI only: it changes composer.json and vendor. Run it in a separate copy of the repository with CI=1.' >&2; \
		exit 1; \
	fi
	$(PHP) run --rm --no-deps php sh tests/docker/ci-deps.sh "$(DEPENDENCIES)"

test-max: ## Test the optional MAX bundle in CI
	@if [ -z "$$CI" ]; then \
		printf '%s\n' 'This target is for CI only: it changes composer.json and vendor. Run it in a separate copy of the repository with CI=1.' >&2; \
		exit 1; \
	fi
	$(PHP) run --rm --no-deps php composer require --dev --no-progress --no-interaction yuri-kovalev/max-bot-symfony-bundle
	$(PHP) run --rm --no-deps php composer test:prepare
	$(PHP) run --rm --no-deps -e ITK_TEST_MAX_BUNDLE=1 php php vendor/bin/phpunit --fail-on-skipped --filter MaxOptionalBundleTest

smoke-dev: ## Build and check the development image with Node and Chromium
	$(PHP) build php
	$(PHP) run --rm --no-deps php bash tests/docker/smoke.sh
	$(PHP) run --rm --no-deps -e SKIP_ENTRYPOINT=1 php php-fpm -t

no-node: ## Build the development image and check that it has no Node
	$(PHP) build php
	$(PHP) run --rm --no-deps php sh -ec '! command -v node'

site-clean: ## Prepare a clean Symfony site from a snapshot of the package in Git
	@if [ -d "$(SITE)" ] && { ! contents=$$(ls -Ab "$(SITE)/.") || [ -n "$$contents" ]; }; then \
		printf 'Directory %s already exists. Remove it and run again.\n' "$(SITE)" >&2; \
		exit 1; \
	fi
	$(PHP) run --rm --no-deps php composer create-project 'symfony/skeleton:7.4.*' "/workspace/$(SITE)" --no-interaction --no-progress
	git archive --prefix=source/ HEAD:packages/cms | tar -xf - -C "$(SITE)"
	$(PHP) run --rm --no-deps -e DEPLOY_PORT="$(DEPLOY_PORT)" -w "/workspace/$(SITE)" php bash /workspace/packages/cms/tests/docker/prepare-site.sh

smoke-prod: ## Build and check the production kit on the prepared site
	bash packages/cms/tests/docker/prod-smoke.sh "$(SITE)"
