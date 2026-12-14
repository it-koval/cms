[English](DEPLOY.md) | Русский

# Выкладка и откат сайта

Выполняйте команды из корня сайта. Перед изменениями в продакшене проверьте обновление и восстановление на тестовой копии.

## Подготовка

1. Храните Composer lock-файл и комплект Docker вместе с релизом сайта. Скопируйте комплект в `docker/`, а `vendor/itk/cms/docker/compose.prod.yaml` в корень сайта как `compose.prod.yaml`. При обновлении бандла проверьте изменения комплекта.
2. Задайте `COMPOSE_PROJECT_NAME` для сайта. Сохраняйте его при обновлении и откате, чтобы Compose использовал те же тома базы и загрузок. В `DEPLOY_PORT` укажите локальный порт nginx. В `DEPLOY_IMAGE_TAG` укажите коммит релиза или другой уникальный идентификатор. По умолчанию `DEPLOY_DB_NAME` равен `app`.
3. Загрузите `DEPLOY_DB_PASSWORD` из хранилища секретов. Передайте `APP_SECRET`, `DATABASE_URL` и `MAILER_DSN` через окружение или Symfony Vault. Для Vault передайте `SYMFONY_DECRYPTION_SECRET`. Укажите хост базы `database` и имя из `DEPLOY_DB_NAME`. Закодируйте пароль в `DATABASE_URL` по правилам URL. Сохраняйте `APP_SECRET` между релизами. Укажите публичный HTTPS-адрес в `DEFAULT_URI`. Настройте доверенные хосты в Symfony. Комплект задаёт для `php`, `worker` и `scheduler` `SYMFONY_TRUSTED_PROXIES=private_ranges`, поэтому PHP доверяет `X-Forwarded-For` и `X-Forwarded-Proto` от контейнера nginx, и каждый посетитель сохраняет свой адрес для лимитов форм и входа. Это безопасно, только пока nginx слушает `127.0.0.1`, а ваш HTTPS-прокси заменяет `X-Forwarded-For` (см. [Прокси](#прокси)). Если nginx комплекта смотрит в интернет без прокси, задайте в окружении `docker compose` `SYMFONY_TRUSTED_PROXIES=` (пусто). Значение `framework.trusted_proxies` в `config/packages/framework.yaml` сайта заменяет это умолчание. Если сайт использует другие бандлы с публичными файлами, добавьте в сборку сайта `php bin/console assets:install public --no-interaction`: образ копирует только файлы ITK CMS. См. [настройки безопасности](../packages/cms/README.ru.md#безопасность-securityyaml).
4. Направьте HTTPS-прокси на `127.0.0.1:$DEPLOY_PORT`. Примеры для nginx и Caddy в разделе [Прокси](#прокси). Передавайте исходный хост и схему. PostgreSQL и PHP-FPM работают в сети Compose. Для каждого обновления укажите в `BACKUP_DIR` новый защищённый каталог вне контекста сборки.

## Первая выкладка

```sh
docker compose -f compose.prod.yaml config --quiet
docker compose -f compose.prod.yaml build --pull php nginx
docker compose -f compose.prod.yaml up -d --wait database
docker compose -f compose.prod.yaml run --rm --no-deps php php bin/console doctrine:migrations:migrate --no-interaction
docker compose -f compose.prod.yaml run --rm --no-deps php php bin/console itk:install --email=you@example.com --domain=example.com
docker compose -f compose.prod.yaml up -d --wait --no-build php nginx worker scheduler
```

Введите пароль администратора по запросу. Войдите в админку и опубликуйте главную страницу. Выполните проверки ниже до открытия сайта.

## Обновление

Если переводите существующий сайт с 0.2.2 на этот комплект, сделайте копию в старом окружении и перенесите загрузки до запуска nginx. Следуйте разделу [Первый переход на production-комплект](../UPGRADE.ru.md#первый-переход-на-production-комплект).

1. Сохраните прежний тег образов, файл Compose и настройки окружения. Задайте новый `DEPLOY_IMAGE_TAG`. Соберите оба образа командой `docker compose -f compose.prod.yaml build --pull php nginx`.
2. Включите режим обслуживания на HTTPS-прокси и заблокируйте приём форм. Оставьте текущие воркеры (0.2.2 при переходе на 0.3.0) работать до опустошения очереди, включая отложенные повторы. Проверьте очередь командой `docker compose -f compose.prod.yaml exec -T php php bin/console messenger:stats` (или той же командой в вашей прежней схеме) и подтвердите **0** проверкой, которая учитывает отложенные и обрабатываемые сообщения. Для Doctrine посчитайте все строки `messenger_messages` (или настроенной таблицы) по `queue_name`. Разберите сообщения в очереди ошибок до продолжения. Затем остановите `nginx`, `php`, `worker`, `scheduler` и остальные процессы записи в базу или загрузки до резервного копирования.
3. Сделайте резервную копию обоих томов. Проверьте, что архивы читаются.

   ```sh
   docker compose -f compose.prod.yaml exec -T database sh -c 'pg_dump -U postgres -Fc "$POSTGRES_DB"' > "$BACKUP_DIR/before-deploy.dump"
   docker compose -f compose.prod.yaml run --rm -T --no-deps --entrypoint tar php -C /app/public/uploads -cf - . > "$BACKUP_DIR/before-deploy-uploads.tar"
   docker compose -f compose.prod.yaml exec -T database pg_restore --list < "$BACKUP_DIR/before-deploy.dump" > /dev/null
   tar -tf "$BACKUP_DIR/before-deploy-uploads.tar" > /dev/null
   ```

4. Запустите команду миграции из первой выкладки. Тем же способом запустите `itk:install --no-interaction`, чтобы обновить базовые настройки CMS. Запустите `php`, `nginx`, `worker` и `scheduler` командой `up -d --wait --no-build`.
5. Проверьте релиз до отключения режима обслуживания.

## Проверка

```sh
curl --fail --show-error https://example.com/healthz
docker compose -f compose.prod.yaml exec -T php php bin/console itk:doctor --ci
docker compose -f compose.prod.yaml ps php nginx worker scheduler
docker compose -f compose.prod.yaml logs --tail=50 worker
docker compose -f compose.prod.yaml logs --tail=20 scheduler
```

Убедитесь, что `/healthz` отвечает успешно и воркер работает. Откройте главную страницу и войдите в админку. Проверьте, что загруженное изображение открывается, а тестовое сообщение уходит из очереди. При необходимости разрешите проверяющим доступ через прокси на время обслуживания.

## Откат

Миграции 0.3.0 несовместимы с кодом 0.2.2 и частично необратимы. Для отката с 0.3.0 на 0.2.2 восстановите базу и загрузки из резервной копии до обновления и верните соответствующие код и конфигурацию. Если это был первый переход на комплект, восстановите исходное развёртывание по разделу [UPGRADE → Откат на 0.2.2](../UPGRADE.ru.md#откат-на-022). Шаги ниже предназначены для сайта, который уже использовал production-комплект до обновления.

1. Включите режим обслуживания. Остановите `nginx`, `php`, `worker` и `scheduler`. Верните прежний `DEPLOY_IMAGE_TAG`. Используйте файл Compose и настройки окружения прежнего релиза.
2. Для несовместимых версий, в том числе 0.3.0 → 0.2.2, сперва отдельно сохраните текущую базу и загрузки. Если схема и данные совместимы с прежним релизом, перейдите к шагу 3.

   ```sh
   docker compose -f compose.prod.yaml exec -T database sh -c 'pg_dump -U postgres -Fc "$POSTGRES_DB"' > "$BACKUP_DIR/before-rollback.dump"
   docker compose -f compose.prod.yaml run --rm -T --no-deps --entrypoint tar php -C /app/public/uploads -cf - . > "$BACKUP_DIR/before-rollback-uploads.tar"
   ```

   Пишите эту копию в файлы `before-rollback`. Не перезаписывайте `before-deploy.dump` и `before-deploy-uploads.tar`: восстановление ниже читает их. Затем восстановите базу и загрузки из одной резервной копии. Это заменит данные, изменённые после копирования.

   ```sh
   docker compose -f compose.prod.yaml exec -T database pg_restore --clean --if-exists --create --exit-on-error -U postgres -d postgres < "$BACKUP_DIR/before-deploy.dump"
   docker compose -f compose.prod.yaml run --rm -T --no-deps --entrypoint sh php -ec 'cd /app/public/uploads && find . -mindepth 1 -delete && tar -xf -' < "$BACKUP_DIR/before-deploy-uploads.tar"
   ```

3. При откате 0.3.0 → 0.2.2 до запуска любого воркера 0.2.2 проверьте восстановленную очередь, включая отложенные повторы и очередь ошибок (`messenger_messages` для Doctrine или внешний транспорт сайта). Сопоставьте конверты с итогами доставки в копии 0.3.0 `before-rollback.dump` по ID заявки, каналу, ID задания при его наличии и адресу получателя для почты. Для повтора без ID задания проверьте по данным провайдера, дошла ли именно эта попытка. Удаляйте только отдельные конверты с подтверждённой доставкой в 0.3.0. Не допускайте обработку конвертов с неизвестным итогом до сверки доставки, при необходимости по данным провайдера. Иначе восстановленная старая очередь может повторить отправки, выполненные после резервного копирования.
4. Выполните `docker compose -f compose.prod.yaml up -d --wait --no-build php nginx worker scheduler`. Повторите проверки перед отключением режима обслуживания.

## Прокси

nginx комплекта слушает `127.0.0.1:$DEPLOY_PORT`. Завершайте HTTPS на прокси хоста. Передавайте исходный `Host`, отправляйте адрес посетителя в `X-Forwarded-For`, **ЗАМЕНЯЯ** значение от посетителя, и `X-Forwarded-Proto`. Комплект не отправляет HSTS: его задаёт прокси.

nginx (замените `18020` на ваш `DEPLOY_PORT`):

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

Caddy по умолчанию передаёт `X-Forwarded-For` (заменяя значение от недоверенного клиента) и `X-Forwarded-Proto`:

```caddyfile
example.com {
    reverse_proxy 127.0.0.1:18020
}
```

Проверка: откройте «Состояние сайта» в админке по публичному адресу. Строка «Доверенные прокси» должна быть зелёной. Предупреждение означает, что все посетители используют один адрес для лимитов форм и входа.

Лимит на варианты картинок ставьте в прокси, а не в nginx комплекта: он видит только адрес прокси. Первый запрос нового размера рисует PHP, поэтому поток разных размеров нагружает PHP-FPM:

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

## Эксплуатация

### Задания по расписанию

Сервис `scheduler` запускает `itk:history:prune`, `itk:notifications:prune` и `cache:pool:prune` при старте и затем раз в сутки. Без них история, уведомления и кеш страниц растут без предела. Проверяйте сервис командой `docker compose -f compose.prod.yaml logs --tail=20 scheduler`. У сервиса нет проверки здоровья; `restart: unless-stopped` перезапускает его при остановке. Заявки сайта никогда не удаляются автоматически. После выбора срока хранения (см. docs/PRIVACY.ru.md) раскомментируйте строку `itk:requests:prune` в сервисе `scheduler` файла `compose.prod.yaml` и задайте `--days`.

Без Docker запускайте те же команды очистки ежедневно через cron вместо сервиса `scheduler` (замените `/srv/site` на корень сайта):

```cron
0 2 * * * cd /srv/site && php bin/console itk:history:prune --no-interaction
5 2 * * * cd /srv/site && php bin/console itk:notifications:prune --no-interaction
10 2 * * * cd /srv/site && php bin/console cache:pool:prune --no-interaction
```

После выбора срока хранения заявок также добавьте `php bin/console itk:requests:prune --days=N` в cron. Запускайте все задания с окружением production и правами сайта.

### Резервные копии

Копируйте базу и загрузки каждую ночь, храните 14 дней, увозите с сервера и проверяйте восстановление. Используйте свой каталог, не `BACKUP_DIR` обновления: скрипт удаляет файлы `*.dump` и `*-uploads.tar` старше 14 дней. Сохраните его как `backup.sh` в корне сайта и запускайте с переменными выкладки из шагов 2 и 3 в окружении:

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

Cron: `17 3 * * * cd /srv/site && ./backup.sh >> /var/log/itk-backup.log 2>&1`. Копия на том же диске не переживёт потерю сервера: после каждого запуска копируйте `$NIGHTLY_BACKUP_DIR` на другую машину или в объектное хранилище, например `rclone copy "$NIGHTLY_BACKUP_DIR" remote:site-backups`. Раз в квартал восстановите последнюю копию на тестовом сайте по командам раздела [Откат](#откат), шаг 2, подставив имена ночных файлов вместо `before-deploy`, и откройте сайт.

Храните `APP_SECRET` (и `SYMFONY_DECRYPTION_SECRET`, если используете Vault) в менеджере паролей или хранилище секретов, не только в бэкапах сервера. Без него дамп восстановит страницы и заявки, но не позволит прочесть токены ботов, пароль SMTP, токен Вебмастера и секреты двухфакторного входа.

### Мониторинг

- Проверяйте `https://example.com/healthz` каждую минуту внешним сервисом и отправляйте оповещение при любом ответе, кроме `200`. Проверка охватывает базу и возможность записи в каталог загрузок, но не воркер.
- Запускайте `docker compose -f compose.prod.yaml exec -T php php bin/console itk:doctor --ci` после каждой выкладки (см. «Проверка»). Строки «Очередь и воркер» и «Задачи в работе» предупреждают, когда сообщения ждут воркера или воркер взял их и не завершил.
- Следите за свободным местом в «Состоянии сайта» в админке.

### Очередь и воркер

Один воркер обрабатывает `async`, `critical_css` и `knowledge_base`. Общая очередь `async`: уведомления о заявках, письма, пинги IndexNow и варианты картинок. После массовой загрузки картинок уведомления о заявках ждут в той же очереди: большие пачки загружайте вне пиковых часов и следите за строкой «Очередь и воркер». Воркер перезапускается раз в час или на 256 МБ (`--time-limit=3600`, `--memory-limit=256M`); `stop_grace_period: 2m` даёт заданию завершиться. Воркер проверяет свой лимит памяти между заданиями; одно задание может достичь `memory_limit = 512M` PHP и завершиться аварийно раньше этой проверки. Задание, которое взял убитый воркер (нехватка памяти, перезапуск сервера), вернётся через 15 минут (`redeliver_timeout=900` у транспорта `async` по умолчанию). Письма, пинги IndexNow и варианты картинок при сбое повторяются 5 раз, через 1, 3, 9, 27 и 81 минуту, затем попадают в очередь ошибок. Сайт со своим транспортом `async` сохраняет свои настройки повторов.

### Обновления

Пересобирайте образы с `build --pull` не реже раза в месяц, даже без изменений кода: это приносит исправления безопасности базовых образов. `docker compose -f compose.prod.yaml pull database` загружает свежий `pgvector/pgvector:pg17`; сначала сделайте резервную копию и перезапустите базу в окно обслуживания.

### Симптом и действие

| Симптом | Проверка | Действие |
|---|---|---|
| Прокси отвечает 502 или сайт не открывается | `docker compose -f compose.prod.yaml ps` | Запустите остановившиеся сервисы: `up -d --wait --no-build php nginx worker scheduler`. Прочтите `logs --tail=100 php`. |
| `/healthz` отвечает 503 | `ps database`, `logs --tail=50 php`, свободное место | Запустите базу, освободите место. 503 означает, что база не отвечает или каталог загрузок недоступен для записи. |
| Формы принимаются, но письма или сообщения не доходят | `ps worker`, `logs --tail=100 worker`, строка «Очередь и воркер» | Запустите воркер. Повторите отправку неудачных заявок из «Состояния сайта». |
| Все получают «слишком много запросов» в форме или при входе | Строка «Доверенные прокси» | Исправьте заголовки прокси по разделу [Прокси](#прокси). |
| Загрузка фото завершается страницей 413 или админка сообщает, что файл больше лимита сервера | Строка «Лимит размера загрузки» | Увеличьте `client_max_body_size` в прокси и `upload_max_filesize` и `post_max_size` в PHP либо уменьшите `itk_cms.max_upload_mb`. |
| После обновления страницы отвечают 500 или данные выглядят пустыми | Строка «Миграции» | Запустите `doctrine:migrations:migrate --no-interaction` как в шаге 4 раздела «Обновление». Если не помогло, выполните откат. |
| Предупреждение «Задачи в работе» | `ps worker`, `logs --tail=100 worker` | Перезапустите воркер командой `up -d worker`. Задания сами вернутся в очередь через 15 минут. |
| Диск заполнен | «Состояние сайта», `docker system df` | Удалите старые резервные копии; выполните `docker image prune` для старых образов. |
