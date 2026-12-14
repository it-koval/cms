English | [Русский](DEPLOY.ru.md)

# Deploy and roll back a site

Run the commands from the site root. Rehearse the update and restore on a staging copy before changing production.

## Prepare

1. Keep the site’s Composer lock file and Docker kit with the release. Copy the kit into `docker/` and copy `vendor/itk/cms/docker/compose.prod.yaml` to `compose.prod.yaml` in the site root. Review changes to the kit when upgrading the bundle.
2. Set `COMPOSE_PROJECT_NAME` once for this site. Keep it on updates and rollbacks so Compose uses the same PostgreSQL and upload volumes. Set `DEPLOY_PORT` for the loopback nginx listener and `DEPLOY_IMAGE_TAG` to the release commit or another unique identifier. `DEPLOY_DB_NAME` defaults to `app`.
3. Load `DEPLOY_DB_PASSWORD` from the deployment secret store. Pass `APP_SECRET`, `DATABASE_URL`, and `MAILER_DSN` through the environment or Symfony vault. For a vault, supply `SYMFONY_DECRYPTION_SECRET`. Use `database` as the database host and the name from `DEPLOY_DB_NAME`. URL-encode the password in `DATABASE_URL`. Keep `APP_SECRET` stable across releases. Set `DEFAULT_URI` to the public HTTPS URL. Configure the trusted hosts in Symfony. The kit sets `SYMFONY_TRUSTED_PROXIES=private_ranges` for `php`, `worker` and `scheduler`, so PHP trusts `X-Forwarded-For` and `X-Forwarded-Proto` from the nginx container and every visitor keeps their own address for the form and login limits. This is safe only while nginx listens on `127.0.0.1` and your HTTPS proxy replaces `X-Forwarded-For` (see [Reverse proxy](#reverse-proxy)). If the kit's nginx faces the internet without a proxy, set `SYMFONY_TRUSTED_PROXIES=` (empty) in the environment of `docker compose`. A `framework.trusted_proxies` value in `config/packages/framework.yaml` of the site replaces this default. If the site uses other bundles with public assets, add `php bin/console assets:install public --no-interaction` to the site build stage: the image copies only the ITK CMS assets. See [Runtime settings](../packages/cms/README.md#security-securityyaml).
4. Point the HTTPS reverse proxy at `127.0.0.1:$DEPLOY_PORT`. Examples for nginx and Caddy are in [Reverse proxy](#reverse-proxy). Preserve the original host and forward the scheme. PostgreSQL and PHP-FPM stay on the Compose network. Set `BACKUP_DIR` to a new protected directory outside the build context for each update.

## First deployment

```sh
docker compose -f compose.prod.yaml config --quiet
docker compose -f compose.prod.yaml build --pull php nginx
docker compose -f compose.prod.yaml up -d --wait database
docker compose -f compose.prod.yaml run --rm --no-deps php php bin/console doctrine:migrations:migrate --no-interaction
docker compose -f compose.prod.yaml run --rm --no-deps php php bin/console itk:install --email=you@example.com --domain=example.com
docker compose -f compose.prod.yaml up -d --wait --no-build php nginx worker scheduler
```

Enter the administrator password when prompted. Sign in and publish the home page. Run the checks below before opening traffic.

## Update

If you are switching an existing 0.2.2 site to this kit, back up the old environment and transfer its uploads before starting nginx. Follow [First adoption of the production kit](../UPGRADE.md#first-adoption-of-the-production-kit).

1. Keep the previous image tag, the Compose file and the runtime settings. Set the new `DEPLOY_IMAGE_TAG`. Build both images with `docker compose -f compose.prod.yaml build --pull php nginx`.
2. Put the site in maintenance at the HTTPS proxy and block form intake. Keep the currently running workers (0.2.2 when upgrading to 0.3.0) processing the queue until it drains, including delayed retries. Use `docker compose -f compose.prod.yaml exec -T php php bin/console messenger:stats` (or the same command in your existing setup) to check the queue and confirm **0** with a check that includes delayed and in-flight messages. For Doctrine, count all rows in `messenger_messages` (or the configured table), grouped by `queue_name`. Resolve any failed messages before proceeding. Then stop `nginx`, `php`, `worker`, `scheduler` and any other database/upload writers before backup.
3. Back up both volumes. Check that the archives are readable before proceeding.

   ```sh
   docker compose -f compose.prod.yaml exec -T database sh -c 'pg_dump -U postgres -Fc "$POSTGRES_DB"' > "$BACKUP_DIR/before-deploy.dump"
   docker compose -f compose.prod.yaml run --rm -T --no-deps --entrypoint tar php -C /app/public/uploads -cf - . > "$BACKUP_DIR/before-deploy-uploads.tar"
   docker compose -f compose.prod.yaml exec -T database pg_restore --list < "$BACKUP_DIR/before-deploy.dump" > /dev/null
   tar -tf "$BACKUP_DIR/before-deploy-uploads.tar" > /dev/null
   ```

4. Run the migration command from the first deployment. Run `itk:install --no-interaction` in the same way to refresh CMS defaults. Start `php`, `nginx`, `worker` and `scheduler` with `up -d --wait --no-build`.
5. Verify the new release before lifting maintenance.

## Verify

```sh
curl --fail --show-error https://example.com/healthz
docker compose -f compose.prod.yaml exec -T php php bin/console itk:doctor --ci
docker compose -f compose.prod.yaml ps php nginx worker scheduler
docker compose -f compose.prod.yaml logs --tail=50 worker
docker compose -f compose.prod.yaml logs --tail=20 scheduler
```

Expect a healthy endpoint and a running worker. Open the public home page and sign in at the admin URL. Confirm an uploaded image loads and a test message leaves the queue. Use a restricted proxy path during maintenance if needed.

## Roll back

The 0.3.0 migrations are incompatible with the 0.2.2 code, and some are irreversible. A rollback from 0.3.0 to 0.2.2 requires restoring the pre-upgrade database and uploads and switching to the matching code and configuration. If this was the first adoption of the kit, follow [UPGRADE → Rollback to 0.2.2](../UPGRADE.md#rollback-to-022) to restore the original deployment. The steps below apply to a site that already used this production kit before the update.

1. Put the site in maintenance and stop `nginx`, `php`, `worker` and `scheduler`. Set `DEPLOY_IMAGE_TAG` to the previous value. Use the Compose file and runtime settings that match that release.
2. For an incompatible release pair such as 0.3.0 → 0.2.2, take a separate backup of the current database and uploads first. For release pairs with compatible schema and data, proceed to step 3.

   ```sh
   docker compose -f compose.prod.yaml exec -T database sh -c 'pg_dump -U postgres -Fc "$POSTGRES_DB"' > "$BACKUP_DIR/before-rollback.dump"
   docker compose -f compose.prod.yaml run --rm -T --no-deps --entrypoint tar php -C /app/public/uploads -cf - . > "$BACKUP_DIR/before-rollback-uploads.tar"
   ```

   Write this copy to the `before-rollback` files. Do not overwrite `before-deploy.dump` and `before-deploy-uploads.tar`: the restore below reads them. Then restore the pre-update database and uploads together. This replaces data changed after the backup.

   ```sh
   docker compose -f compose.prod.yaml exec -T database pg_restore --clean --if-exists --create --exit-on-error -U postgres -d postgres < "$BACKUP_DIR/before-deploy.dump"
   docker compose -f compose.prod.yaml run --rm -T --no-deps --entrypoint sh php -ec 'cd /app/public/uploads && find . -mindepth 1 -delete && tar -xf -' < "$BACKUP_DIR/before-deploy-uploads.tar"
   ```

3. For 0.3.0 → 0.2.2, validate the restored queue before starting any 0.2.2 worker, including delayed retries and failed messages (`messenger_messages` for Doctrine, or the site's external transport). Match each envelope to the delivery outcomes in the 0.3.0 backup `before-rollback.dump` using the request ID, channel, any job ID and, for mail, the recipient. For a resend without a job ID, verify delivery of that attempt in the provider records. Delete individual envelopes only after confirming that 0.3.0 delivered them. Keep uncertain envelopes out of consumption until their delivery is reconciled, using provider evidence where necessary. Restoring old queue data can otherwise repeat deliveries made after the backup.
4. Run `docker compose -f compose.prod.yaml up -d --wait --no-build php nginx worker scheduler`. Verify the site again before lifting maintenance.

## Reverse proxy

The kit's nginx listens on `127.0.0.1:$DEPLOY_PORT`. Terminate HTTPS in a proxy on the host. The proxy must keep the original `Host`, send the visitor address in `X-Forwarded-For` **replacing** any value that came from the visitor, and send `X-Forwarded-Proto`. The kit sends no HSTS header: the proxy owns it.

nginx (replace `18020` with your `DEPLOY_PORT`):

```nginx
server {
    listen 443 ssl;
    server_name example.com;
    # ssl_certificate and ssl_certificate_key go here

    client_max_body_size 256m;   # media uploads; the kit's nginx limits each route itself
    add_header Strict-Transport-Security "max-age=31536000" always;

    location / {
        proxy_pass http://127.0.0.1:18020;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

Caddy sends `X-Forwarded-For` (replacing a value from an untrusted client) and `X-Forwarded-Proto` by default:

```caddyfile
example.com {
    reverse_proxy 127.0.0.1:18020
}
```

Check: open the “Site status” screen of the admin through the public address. The line “Trusted proxies” must be green. A warning there means every visitor shares one address for the form and login limits.

Limit image variants in the proxy, not in the kit's nginx (it sees only the proxy address). The first request for a size is drawn by PHP, so a flood of different sizes loads PHP-FPM:

```nginx
# http context, once
limit_req_zone $binary_remote_addr zone=itk_variants:10m rate=10r/s;
limit_req_status 429;

# in the server block, before location /
location ^~ /uploads/media/_v/ {
    limit_req zone=itk_variants burst=60 nodelay;
    proxy_pass http://127.0.0.1:18020;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

## Operations

### Scheduled jobs

The `scheduler` service runs `itk:history:prune`, `itk:notifications:prune` and `cache:pool:prune` at start and then once a day. Without them the history, the notifications and the page cache grow without a limit. Check it with `docker compose -f compose.prod.yaml logs --tail=20 scheduler`. The service has no health check; `restart: unless-stopped` restarts it if it stops. Site requests are never deleted automatically. After you choose a retention period (see docs/PRIVACY.md), uncomment the `itk:requests:prune` line in the `scheduler` service of `compose.prod.yaml` and set `--days`.

Without Docker, run the same housekeeping commands daily from cron instead of the `scheduler` service (replace `/srv/site` with the site root):

```cron
0 2 * * * cd /srv/site && php bin/console itk:history:prune --no-interaction
5 2 * * * cd /srv/site && php bin/console itk:notifications:prune --no-interaction
10 2 * * * cd /srv/site && php bin/console cache:pool:prune --no-interaction
```

After choosing a request retention period, add `php bin/console itk:requests:prune --days=N` to cron as well. Run all jobs with the site's production environment and permissions.

### Backups

Back up the database and the uploads every night, keep 14 days, copy them off the server and rehearse the restore. Use a directory of its own, not the `BACKUP_DIR` of an update: the script deletes `*.dump` and `*-uploads.tar` files older than 14 days. Save as `backup.sh` in the site root and run it with the deploy variables from steps 2 and 3 in the environment:

```sh
#!/usr/bin/env bash
set -euo pipefail
: "${NIGHTLY_BACKUP_DIR:?set NIGHTLY_BACKUP_DIR to a protected directory outside the site}"
compose() { docker compose -f compose.prod.yaml "$@"; }
stamp=$(date +%Y%m%d-%H%M%S)
mkdir -p "$NIGHTLY_BACKUP_DIR"
compose exec -T database sh -c 'pg_dump -U postgres -Fc "$POSTGRES_DB"' > "$NIGHTLY_BACKUP_DIR/$stamp.dump"
compose run --rm -T --no-deps --entrypoint tar php -C /app/public/uploads -cf - . > "$NIGHTLY_BACKUP_DIR/$stamp-uploads.tar"
compose exec -T database pg_restore --list < "$NIGHTLY_BACKUP_DIR/$stamp.dump" > /dev/null
tar -tf "$NIGHTLY_BACKUP_DIR/$stamp-uploads.tar" > /dev/null
find "$NIGHTLY_BACKUP_DIR" -maxdepth 1 -type f \( -name '*.dump' -o -name '*-uploads.tar' \) -mtime +14 -delete
```

Cron: `17 3 * * * cd /srv/site && ./backup.sh >> /var/log/itk-backup.log 2>&1`. A backup on the same disk does not survive the loss of the server: copy `$NIGHTLY_BACKUP_DIR` to another machine or to object storage after every run, for example `rclone copy "$NIGHTLY_BACKUP_DIR" remote:site-backups`. Once a quarter restore the latest backup on a staging copy with the restore commands of [Roll back](#roll-back), step 2 (use the nightly file names instead of `before-deploy`), and open the site.

Keep `APP_SECRET` (and `SYMFONY_DECRYPTION_SECRET` if you use a vault) in a password manager or a secret store, not only in the server backups. A database dump without it restores the pages and the requests, but the bot tokens, the SMTP password, the Webmaster token and the two-step sign-in secrets cannot be read.

### Monitoring

- Ping `https://example.com/healthz` every minute from an outside service and alert on anything but `200`. It checks the database and that the uploads folder is writable, not the worker.
- Run `docker compose -f compose.prod.yaml exec -T php php bin/console itk:doctor --ci` after every deploy (see Verify). Its lines “Queue and worker” and “Tasks in progress” warn when messages wait for a worker or a worker took them and did not finish.
- Watch the free disk on the “Site status” screen of the admin.

### Queue and worker

One worker consumes `async`, `critical_css` and `knowledge_base`. The `async` queue is shared: site request notifications, letters, IndexNow pings and image variants. After a bulk upload of images the request notifications wait in the same queue, so upload big batches outside peak hours and watch the line “Queue and worker”. The worker restarts every hour or at 256 MB (`--time-limit=3600`, `--memory-limit=256M`); `stop_grace_period: 2m` lets a job finish. The worker checks its memory limit between jobs; a single job can reach PHP’s `memory_limit = 512M` and be killed before that check. A job taken by a worker that was killed (out of memory, server restart) comes back after 15 minutes (`redeliver_timeout=900` of the default `async` transport). Letters, IndexNow pings and image variants that fail are retried 5 times, after 1, 3, 9, 27 and 81 minutes, and then go to the failed queue. A site that declares its own `async` transport keeps its own retry settings.

### Updates

Rebuild with `build --pull` at least once a month, even when the code did not change: it brings the security fixes of the base images. `docker compose -f compose.prod.yaml pull database` fetches the newest `pgvector/pgvector:pg17`; take a backup first and restart the database in a maintenance window.

### Symptom and action

| Symptom | Check | Action |
|---|---|---|
| The proxy answers 502 or the site does not open | `docker compose -f compose.prod.yaml ps` | Start what stopped: `up -d --wait --no-build php nginx worker scheduler`. Read `logs --tail=100 php`. |
| `/healthz` answers 503 | `ps database`, `logs --tail=50 php`, free disk | Start the database, free disk space. 503 means the database does not answer or the uploads folder is not writable. |
| Forms are accepted but no letters or messages arrive | `ps worker`, `logs --tail=100 worker`, line “Queue and worker” | Start the worker. Resend failed requests from the “Site status” screen. |
| Everyone gets “too many requests” on a form or on sign-in | Line “Trusted proxies” | Fix the proxy headers as in [Reverse proxy](#reverse-proxy). |
| A photo upload fails with a 413 page or the admin says the file exceeds the server limit | Line “Upload size limit” | Raise `client_max_body_size` in your proxy and `upload_max_filesize` and `post_max_size` in PHP, or lower `itk_cms.max_upload_mb`. |
| After an update pages answer 500 or data looks empty | Line “Migrations” | Run `doctrine:migrations:migrate --no-interaction` as in step 4 of Update. If that does not help, roll back. |
| “Tasks in progress” warns | `ps worker`, `logs --tail=100 worker` | Restart with `up -d worker`. The tasks return to the queue by themselves after 15 minutes. |
| The disk is full | “Site status” screen, `docker system df` | Delete old backups, `docker image prune` for old images. |
