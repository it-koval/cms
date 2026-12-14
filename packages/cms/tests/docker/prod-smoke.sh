#!/usr/bin/env bash
# Check the production kit with the fixture populated by prepare-site.sh on a CI runner.
set -euo pipefail

cd "${1:?Pass the directory of the clean Symfony site}"
export COMPOSE_PROJECT_NAME="itk-ci-prod"
export DEPLOY_IMAGE_TAG=smoke
export DEPLOY_PORT="${DEPLOY_PORT:-18028}"
export DEPLOY_DB_PASSWORD=itk-ci-db
export DATABASE_URL='postgresql://postgres:itk-ci-db@database:5432/app?serverVersion=17&charset=utf8'
export APP_SECRET=itk-ci-secret-for-temporary-site
export MAILER_DSN=null://null

compose() {
    docker compose --env-file /dev/null -f compose.prod.yaml "$@"
}

cleanup() {
    local result=$?
    if [ "$result" -ne 0 ]; then
        compose ps
        compose logs --no-color
    fi
    # The GitHub-hosted runner is ephemeral, including the named test volumes.
    compose down --remove-orphans
}

trap cleanup EXIT

compose config --quiet
compose build php nginx
compose up -d --wait --wait-timeout 120 database
compose run --rm --no-deps php php bin/console doctrine:migrations:migrate --no-interaction
compose run --rm --no-deps php php bin/console itk:install --no-interaction
compose run --rm --no-deps php php bin/console lint:container
worker_marker="worker-probe-$$-$(date +%s)"
compose run --rm --no-deps php php bin/console app:verify-install "$worker_marker"
compose run --rm --no-deps php php bin/console itk:doctor --ci
compose up -d --no-build --wait --wait-timeout 120 php nginx worker scheduler
[[ -n "$(compose ps --status running --services | grep -x scheduler)" ]]
compose exec -T nginx nginx -t
compose exec -T nginx sh -eu -c '
    config=$(nginx -T 2>&1)
    case "$config" in *"PHP_VALUE"*"post_max_size"*) exit 1 ;; esac
'

url="http://127.0.0.1:$DEPLOY_PORT"
[[ "$(curl --fail --silent --show-error --max-time 10 "$url/healthz")" == '{"status":"ok"}' ]]
[[ "$(curl --fail --silent --show-error --max-time 10 "$url/")" == *'ITK CMS install smoke'* ]]
curl --fail --silent --show-error --max-time 10 "$url/bundles/itkcms/admin/index.html" > /dev/null

# A chunked form body must hit the route limit before PHP parses it.
[[ "$(head -c 262145 /dev/zero | curl --silent --show-error --max-time 10 --output /dev/null --write-out '%{http_code}' \
    -H 'Transfer-Encoding: chunked' --data-binary @- "$url/request/smoke")" == 413 ]]
nested_status=$(head -c 262145 /dev/zero | curl --silent --show-error --max-time 10 --output /dev/null --write-out '%{http_code}' \
    -H 'Transfer-Encoding: chunked' --data-binary @- "$url/request/panel/upload")
[[ "$nested_status" == 4?? && "$nested_status" != 413 ]]

# Hardening of the kit's nginx: no version, dotfiles refused by nginx itself, limits per route.
[[ "$(curl --silent --head --max-time 10 "$url/healthz" | tr -d '\r' | awk -F': ' 'tolower($1) == "server" { print $2 }')" == nginx ]]
curl --silent --max-time 10 "$url/.env" | grep -q '<center>nginx</center>'
[[ "$(curl --silent --max-time 10 --output /dev/null --write-out '%{http_code}' "$url/.well-known/probe")" != 000 ]]
big() { head -c "$1" /dev/zero | curl --silent --show-error --max-time 20 --output /dev/null --write-out '%{http_code}' -H 'Content-Type: application/octet-stream' --data-binary @- "$2"; }
[[ "$(big 8388609 "$url/not-a-route")" == 413 ]]
[[ "$(big 3145728 "$url/not-a-route")" != 413 ]]
[[ "$(big 3145728 "$url/mcp")" != 413 ]]
[[ "$(big 3145728 "$url/admin/api/media")" != 413 ]]
# Frame variants live for a day, plain widths for a year (static files from the uploads volume).
compose exec -T php sh -c 'mkdir -p public/uploads/media/_v/w640 public/uploads/media/_v/w640-r16x9 && : > public/uploads/media/_v/w640/probe.webp && : > public/uploads/media/_v/w640-r16x9/probe.webp'
curl --silent --head --max-time 10 "$url/uploads/media/_v/w640/probe.webp" | tr -d '\r' | grep -qi '^cache-control: max-age=31536000$'
curl --silent --head --max-time 10 "$url/uploads/media/_v/w640-r16x9/probe.webp" | tr -d '\r' | grep -qi '^cache-control: max-age=86400$'
compose exec -T php sh -c 'rm -rf public/uploads/media/_v'

for attempt in {1..20}; do
    if [[ "$(curl --fail --silent --max-time 3 "$url/uploads/worker-probe.txt")" == "$worker_marker" ]]; then
        exit 0
    fi
    sleep 1
done

printf 'The worker did not consume the probe message.\n' >&2
exit 1
