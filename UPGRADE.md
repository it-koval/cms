English | [Русский](UPGRADE.ru.md)

# Upgrading ITK CMS

## Upgrade a site

Do these steps in order, on a copy of the site first:

1. Read [CHANGELOG.md](CHANGELOG.md) for every version between yours and the target, and the version notes at the end of this file.
2. Put the site in maintenance and block form intake in the environment currently serving it. Queue messages stay compatible with 0.4.x, 0.5.x and 0.6.x, so a site on those versions can stop its workers with messages still queued. A site on 0.3.x first follows the [0.4.0 notes](#040). A site on 0.2.x first moves to [0.3.0](#030). Stop the workers and every other database/upload writer before backing up the database and uploads. If you plan to switch from your existing setup to the production kit, follow [First adoption of the production kit](#first-adoption-of-the-production-kit).
3. Set the package constraint in the site's `composer.json` to the target minor version. For 0.6.x → 0.7.0, replace `"itk/cms": "~0.6.0"` with `"itk/cms": "~0.7.0"`. The minimum versions are unchanged from 0.6.0. They are PHP 8.3, Symfony 7.4.23 or newer in the 7.4 line (or 8.1.11 or newer in the 8.x line), Doctrine ORM 3.8, DBAL 4.6 and Twig 3.31.1. Update the dependencies together with the bundle. In the development kit, run `docker compose exec php composer update itk/cms --with-all-dependencies` and verify the version with `docker compose exec php composer show itk/cms`. For production, update the site's `composer.lock` in the release checkout. If you use the production kit, build both the application and nginx images from that release. The nginx image contains the admin assets. Verify the installed version in the new application image and follow the update sequence in [DEPLOY](docs/DEPLOY.md#update). From 0.4.x or 0.5.x to 0.6.0 the queue drain in step 2 of that sequence is optional.
4. Version 0.7.0 adds two bundle migrations. Run `bin/console doctrine:migrations:migrate`. Doctrine runs bundle and site migrations together in the order of the dates in their class names.
5. In a development checkout, publish the built admin panel with `bin/console assets:install` and clear the cache with `bin/console cache:clear`. Symfony Flex publishes the assets during `composer install` and `composer update`. In the production kit, use the assets packaged in the new nginx image.
6. Start the queue worker service with the new release. `bin/console messenger:stop-workers` asks running workers to exit; it does not start the workers stopped before backup.
7. Check the site: run `bin/console itk:doctor` and `bin/console itk:schema:lint`, then open the admin panel and a few pages. Lift maintenance and unblock form intake only after these checks pass.

If the version notes ask you to change a site configuration file (for example, `security.yaml`), do it before step 7.

## Versions

ITK CMS follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html):

- A patch release (0.1.1) contains only fixes.
- A minor release (0.2.0) adds features. From 1.0.0 on, it does not break the public API.
- A major release (2.0.0) may break the public API.

Before 1.0.0 a minor release may break the public API. Each such change is listed in [CHANGELOG.md](CHANGELOG.md) and in the version notes below. A patch release never breaks it. To get fixes without surprises, pin the minor version in the site with `"itk/cms": "~0.6.0"`.

Database changes come as bundle migrations. The bundle does not change the site's own tables.

## Public API

See the [ITK CMS public API](packages/cms/API.md) for the supported types, methods and integration points covered by the versioning policy above.

## Version notes

This section lists the manual steps a release needs, newest first.

### 0.7.0

This version adds two database migrations and changes several defaults. A rollback to 0.6.x means installing the previous release again. The column `itk_request.submit_hash` and the knowledge base tables stay in the database and do no harm.

#### Language of the site content: set `main_locale` explicitly

The default of `itk_cms.main_locale` changed from `ru` to `en`. A site that never set it was Russian, and its pages are stored in the `ru` language version. Without the option, the home page and every address return 404 and the admin shows an empty site. Before you update, add to `config/packages/itk_cms.yaml`:

```yaml
itk_cms:
    main_locale: ru
```

A site that lists `itk_cms.locales` must already name the main language there. A list without `en` and without `main_locale` is rejected after the update: add `main_locale` there too. After the update run `bin/console cache:clear` and check `/` and `bin/console itk:doctor`. The language of the admin interface (`admin_locale`) did not change. `new Itk\Cms\Schema\SchemaBuilder()` without an argument now means `en` as well. The core passes the configured value, so only code that builds the builder by hand notices.

Section classes made by `itk:make:section` before 0.7.0 keep their `->group('Тексты и картинки')`. It is the same default group and needs no change.

#### Database migrations and pgvector

- Run `bin/console doctrine:migrations:migrate`. `Version20261214100000` adds the nullable column `itk_request.submit_hash` and an index.
- pgvector is needed only for the knowledge base. `Version20261214120000` creates the tables `itk_kb_document` and `itk_kb_chunk` only when pgvector 0.8 or newer is available. A site that already has the tables keeps them and its data. A site on PostgreSQL without pgvector (or where the database user may not enable the extension) now passes all migrations: the migration writes a warning and the site works without the knowledge base.
- To use the knowledge base later, install pgvector on the server and run `php bin/console itk:knowledge-base:install`. Run the same command on a new database where the tables are missing. With the knowledge base on and the tables missing, **Site status**, `itk:knowledge-base:sync`, the search and the worker name this command.
- Rolling `Version20261106100000` back still drops the knowledge base tables.

#### Images in article text

Images in `article` and `description` fields now have `width` and `height` attributes on output. Add this rule to the CSS of the site for the article text, otherwise a picture whose `width` is larger than the column is distorted on a narrow screen:

```css
.article img { max-width: 100%; height: auto; }
```

Use the class of your own article block. Stored HTML does not change.

A copy of an image is made under a Symfony Lock lock. The core enables `framework.lock`. A site with several servers that wants one lock for all of them sets `framework.lock` to a shared store (Redis, PostgreSQL). Otherwise nothing is required. The lock does not limit a flood of different copies: keep `limit_req` for `/uploads/media/_v/` in the HTTPS proxy of the host in front of the kit (see [DEPLOY](docs/DEPLOY.md#reverse-proxy)). The kit's own nginx does not set it.

`window.ITK_ADMIN` has a new key `upload` with `maxBytes`, after `theme`. An upload larger than the PHP limit now answers 413 with a clear text. Check `upload_max_filesize` and `post_max_size` in the PHP of the site: on shared hosting the default is often 2 MB, and phone photos do not pass.

#### Docker kit and nginx

- Copy the new `docker/nginx/default.conf`, `compose.prod.yaml` and (for development) `compose.yaml` into the site, then rebuild: `build --pull php nginx`, `up -d --wait --no-build php nginx worker scheduler`.
- A site with its own nginx copies the changes by hand. Frame variants of images (`w{W}-r{A}x{B}`) live for one day, other variants for a year. Add before `server`:

  ```nginx
  map $uri $itk_variant_expires {
      default 1y;
      ~^/uploads/media/_v/w[0-9]+-r[0-9]+x[0-9]+/ 1d;
  }
  ```

  and in the location `^~ /uploads/media/_v/` replace `expires 1y;` with `expires $itk_variant_expires;`.
- Set the body limit per route. `8m` on the server, and two routes with their own limit. Each keeps its own `rewrite ^ /index.php break;` and `fastcgi_pass`, because the limit is read again after the internal redirect to `/index.php`:

  ```nginx
  client_max_body_size 8m;

  location = /mcp {
      client_max_body_size 64m;
      rewrite ^ /index.php break;
      fastcgi_pass $php_upstream;
      include fastcgi_params;
      fastcgi_param SCRIPT_FILENAME $realpath_root$fastcgi_script_name;
      fastcgi_param DOCUMENT_ROOT $realpath_root;
  }

  location ~ ^(?:/[^/]+)*/api/media/?$ {
      client_max_body_size 256m;
      rewrite ^ /index.php break;
      fastcgi_pass $php_upstream;
      include fastcgi_params;
      fastcgi_param SCRIPT_FILENAME $realpath_root$fastcgi_script_name;
      fastcgi_param DOCUMENT_ROOT $realpath_root;
  }
  ```

  If you raised `itk_cms.mcp.max_body_mb` above 64 or serve uploads from another route, adjust the limits. The public form route keeps 256 KB.
- Add the dotfile rule, `server_tokens off;` and the timeouts:

  ```nginx
  server_tokens off;
  client_header_timeout 15s;
  client_body_timeout 30s;
  fastcgi_connect_timeout 5s;

  location ~ /\.(?!well-known(?:/|$)) {
      access_log off;
      log_not_found off;
      return 404;
  }
  ```

  The rule does not apply under `/uploads/media/_v/`: the location `^~` of the image variants is chosen first, and it holds only generated images.
- `SYMFONY_TRUSTED_PROXIES=private_ranges` is now set by the kit for `php`, `worker` and `scheduler`. It is safe only when nginx is reachable from the HTTPS proxy of the host alone and the proxy replaces `X-Forwarded-For` (see [DEPLOY](docs/DEPLOY.md#reverse-proxy)). If nginx faces the internet directly, set `SYMFONY_TRUSTED_PROXIES=` (empty). A `framework.trusted_proxies` value in your `config/packages/framework.yaml` replaces the default.
- The `php` service of the development kit gets a longer health check start. If you copied `compose.yaml` and `docker/Dockerfile` into the site, set `--start-period=300s` in the `HEALTHCHECK` line of the Dockerfile and add `start_period: 300s` to the `healthcheck` block of the `php` service of `compose.yaml` (the sample is in the kit). Rebuild with `docker compose build php`.
- New `scheduler` service in `compose.prod.yaml`. Without it `itk:history:prune`, `itk:notifications:prune` and `cache:pool:prune` must run from your own cron. Remove such a cron job after you start the service, or keep it: the commands are safe to run twice.

#### Queue

The default `async` transport now sets `redeliver_timeout=900` (15 minutes). It retries `SendMail`, `PingIndexNow` and `GenerateImageVariants` 5 times from one minute (x3). A site that declares its own `async` transport keeps its own settings and may copy `redeliver_timeout=900` into the DSN. Request notifications keep their retries (3, from one minute).

#### Requests: closed forms, repeat key, events

- Optional: `FormDef::closed()` closes a form. `POST /request/{form}` answers HTTP 410, and the form stays in the schema, the request list, the export and MCP.
- Optional: to protect against double submissions, make the page script create a random key of 16–64 characters (`A-Za-z0-9_-`) when the form opens. Send it in the `Idempotency-Key` header or the `itk_key` field and replace it after a successful answer. A repeat of the same form, key, address and fields within 24 hours is not saved again and gets the same answer. A repeat counts toward the rate limit. Never print the key on the server into HTML: a cached page would give it to every visitor. Without a key nothing changes.
- The names `itk_key` and `itk_hp` are reserved by the form handler. `itk:schema:lint` warns about a form field with such a name. Rename the field.
- Optional: the `RequestSubmitting` event lets the site check a captcha before a request is saved: `$event->reject('Captcha failed', ['token' => 'Check failed'])` gives HTTP 422. If a listener throws any exception other than a call to `reject()`, the request is still accepted and the error is logged. Call `reject()` in your own `catch` if the check must fail closed. `RequestSubmitted` hands a saved request to a CRM.
- A custom notification channel runs inside the transaction that saves the request. Do not call the network from `send()`: put the work on a Messenger queue or use `RequestSubmitted`.

#### Deleting requests and retention

- The **Requests** area of the permission matrix has a new action, **Delete**. The built-in Administrator role gets it automatically. The built-in Editor and Requests roles do not have it. Give it to custom roles in **Settings, Users and roles** if needed. `GET /admin/api/schema` lists `delete` among the actions of the `requests` area.
- `itk:requests:prune --days=N` is new. `--days` is required, `--dry-run` only counts. The command deletes requests older than N days with their bell notifications, and keeps requests whose delivery failed or is unfinished. The core never deletes requests by itself. If you need a retention period, run the command once a day. In the Docker kit uncomment the `itk:requests:prune` line in the `scheduler` service of `compose.prod.yaml` and set `--days` (see [DEPLOY](docs/DEPLOY.md#scheduled-jobs)). Without Docker use cron.
- Read [docs/PRIVACY.md](docs/PRIVACY.md): what the core stores about people, how to delete it and what leaves the server.

#### Security

- **`raw()` settings.** Saving or restoring a setting marked `raw()` fails with 403 («Only an administrator can change HTML code») for a person without the right to manage users, if the value is different from the stored one. Keeping, clearing or moving a stored value is allowed. If people with a custom role paste scripts into such settings, give that setting to an administrator or move the script to code. Writes from the console and the queue are not checked.
- **Redirects.** A redirect target must be a path starting with one `/` or a full `http://` or `https://` address with a host. The API refuses `javascript:`, `//host`, `/\host`, a relative address, an address with spaces and an address with a login: it answers 422 with `details.to`. Redirects saved earlier are not rewritten. You can change their status code without touching the target. If you change the target, it must follow the new rule. Review the list in Settings → Redirects: a target such as `new-page` (without `/`) still works but is refused when you edit it.
- **Security log.** Events go to the `itk_security` Monolog channel (see [SECURITY.md](SECURITY.md#security-log)). Nothing to do for the site to keep working. With the default production `fingers_crossed` handler the lines are dropped when the request has no error. To keep them, give the channel its own handler and set the retention in your log storage (we recommend at least 90 days). The bundle stores nothing in the database.

  ```yaml
  # config/packages/monolog.yaml
  when@prod:
      monolog:
          handlers:
              main:
                  type: fingers_crossed
                  action_level: error
                  handler: nested
                  channels: ["!itk_mcp", "!itk_security"]
              security_audit:
                  type: stream
                  path: php://stderr
                  level: info
                  channels: [itk_security]
                  formatter: monolog.formatter.json
  ```
- **Logs.** The `DETAIL:` block of PostgreSQL errors is cut from logs. If your tooling matched the text `DETAIL:  Key (…)=(…)`, it now sees `DETAIL:  ***`. Error messages and SQLSTATE codes are unchanged.
- The constructors of `SettingsService`, `UserManager`, `UserAdmin`, `TwoFactorService` and `ApiTokenService` gained arguments. Constructors are internal (see API.md): get these services from the container, do not build them by hand.

#### Advertising tags and the page cache

A request whose query string has only advertising tags is answered from the page cache and fills it, like the address without the tags. A tag is a name that starts with `utm_`, or one of `yclid`, `ysclid`, `_openstat`, `gclid`, `gbraid`, `wbraid`, `dclid`, `fbclid`, `msclkid`, in any letter case, also without a value. The tags are not part of the cache key or of the ETag. A request with any other parameter (`?page=2`, `?utm_source=a&page=2`, `?utm_source[]=a`) bypasses the cache as before. The list is in the code and has no option.

- A template that reads the tags on the server (`app.request.query`, a phone number or a banner chosen by `utm_*`) now gets a page from the cache, made for another visitor. Turn the page cache off for such a template with `{% do itk_cache(false) %}`, or read the tags in the browser.
- A SEO rule whose address has a parameter from this list does not tell the values of the tag apart on a cached answer.
- The ETag of every public page changes once after the update (the analytics switch is now part of the fingerprint). Browsers ask for the pages again once.
- A failing cache pool (an unreachable Redis) no longer gives error 500. The request is a miss and the log gets a warning.

#### Analytics: `enabled`, `exclude_routes`

The options are new in `config/packages/itk_cms.yaml`. A site that does not set them changes nothing: `enabled` is `true`, `exclude_routes` is empty.

- `analytics.enabled: false` turns off everything made by the settings group «Analytics and webmaster tools»: counters, `noscript`, verification meta tags (including the code of Yandex Webmaster), IndexNow pings and the `/{key}.txt` file, and calls to the Yandex Webmaster API. The values stay in the settings. For a stand with a copy of the production database set it from the environment. An empty or missing variable means `false`, so set `ITK_ANALYTICS=1` on the production site:

  ```yaml
  itk_cms:
      analytics:
          enabled: '%env(bool:default::ITK_ANALYTICS)%'
  ```
- `analytics.exclude_routes: ['app_account', 'app_checkout']` leaves counters off on the pages of routes whose names start with these prefixes. By default the counters (and Webvisor) are on every HTML page of the site, including pages of the site's own controllers.
- In the default `auto` mode the counters start without the visitor's consent. A site that needs consent sets `analytics.start: manual` (see the README).

#### Critical CSS

- The critical CSS of every page is regenerated once after the update. Nothing to do: the stored CSS stays in use until the worker replaces it.
- `keep_selectors` and `remove_selectors` can be written as plain selectors, for example `[hidden]` or `.btn:not(.on)`. Entries that you escaped by hand (`\[hidden\]`) keep working. Do not escape `. * > < + ~` with a backslash. `%` still means any text. A backslash in an entry counts as manual escaping, so give a selector with an escaped character (`.md\:flex`) through `%` (`.md%flex`).
- A page whose critical CSS has no style rules is now `failed` (the health check shows the reason `no style rules: …`) and is served with the plain link. Check `keep_selectors` and `remove_selectors` first.
- `:where(a, b)` is unfolded into one selector per alternative. A rule with a comma inside `:is()`, `:not()`, `:has()` or quotes does not reach the critical CSS: crittr loses such a rule together with the neighbouring rules. The worker writes a warning. Keep what the first screen needs in a permanent `<style>` or write the rule without a comma inside the brackets. You can remove your PostCSS step that unfolds `:where()` once the new critical CSS looks right.
- The core appends the `@keyframes` named in `animation` and `animation-name` of the kept rules. You can remove the `@keyframes` that you copied into a permanent `<style>` only for the critical CSS. A `@keyframes` inside `@media` or `@layer`, and a name set through a custom property, are not carried: keep those.
- crittr loses `!important` in every declaration. The core does not restore it, and `keep_selectors` cannot help. Keep such rules, for example `[hidden]{display:none!important}` and the `prefers-reduced-motion` block, in a permanent `<style>` of the layout.
- A root `@import` (`@import "/css/base.css"`) is now expanded into the critical CSS like a relative one. An import that cannot be read is dropped, and `//host/x.css` stays as it is.

#### Stock layout

`@ItkCms/layout.html.twig` now wraps `{% block content %}` in `<main id="main">`, adds a skip link and the `og:*` tags. If your own layout extends the stock one with `@!ItkCms/layout.html.twig` and already prints `<main>`, you will have two: print `<main>` in one of them only. A layout that does not extend the stock one is not affected.

#### Health check lines

`itk:doctor` has new lines (Routes, Trusted proxies, Upload size limit, Tasks in progress), and the pending migrations also show in **Site status** as a failed line. A pipeline that runs `itk:doctor --ci` may now fail when the routes of the bundle are not imported.

#### Contributors

`make test` now also runs `make test-node`. CI has a separate job for the Node tests and checks the admin size budget. A pull request from a fork is built without comparing the admin build with Git: send the sources only, see [CONTRIBUTING.md](CONTRIBUTING.md).

### 0.6.0

For 0.5.x → 0.6.0, replace `"itk/cms": "~0.5.0"` with `"itk/cms": "~0.6.0"` in the site's `composer.json`. The minimum dependency versions are unchanged from 0.5.0.

This version has no database migrations. It changes how the SEO of a page is saved. A rollback to 0.5.x means installing the previous release again, with no database restore. After a rollback, saving the page settings drops the stored `ogImage`, `canonical` and `robots` again.

#### SEO of a page is merged

`PageService::update()` and `saveDraft()` now merge the sent `seo` into the stored map of that language version:

- A sent `title` or `description` replaces the old one. A key you do not send stays.
- To remove `robots`, `canonical` or `ogImage`, send `''` or `null` for it. `title` and `description` are never removed.
- A missing, `null` or empty `seo` changes nothing.
- Arrays and objects are refused with 422. Scalar values are converted to strings.
- A new `ogImage` must be a path of the site that starts with `/` or an `http(s)://` address, at most 512 characters. A value already stored is not checked again when it is sent back unchanged.

Check the site code and the hooks:

```php
// This call previously cleared the description and every other key.
$pages->update($id, 'ru', ['seo' => ['title' => 'New title']]);
// The call now changes only the title. Clear the description explicitly.
$pages->update($id, 'ru', ['seo' => ['description' => '']]);
```

For API and site updates, `beforeUpdating` receives the submitted SEO keys. The service merges them after the hook. MCP `page_update` still supplies the full SEO map to hooks. A hook that removed an optional key by omitting it now returns that key with `''` or `null`. For example, set `$data['seo']['ogImage'] = '';` to remove the image.

Creating a translation by copying another version copies the image and `robots` and omits `canonical`.

Sites with a custom social image field can switch to the field in page settings. That field supplies the page's value for `itk_seo().ogImage`.

### 0.5.0

For 0.4.x → 0.5.0, replace `"itk/cms": "~0.4.0"` with `"itk/cms": "~0.5.0"` in the site's `composer.json`. The minimum dependency versions are unchanged from 0.4.0.

This version has no database migrations or incompatible changes.

#### Admin plugin contract 2.1

`ITK.version` is now **2.1.0**. Plugins built for 2.0.0 continue to work. `ITK.openDialog` opens a modal with plugin content, and editor actions receive `ctx.trigger` for focus restoration.

If your plugin reads `__vue_app__` to set the component's app context and mounts it by hand, pass the content component and its props to `ITK.openDialog` in the action. Use `typeof ITK.openDialog === 'function'` to check for support when running on multiple versions.

```js
if (typeof ITK.openDialog === 'function') {
  const result = await ITK.openDialog(TagForm, {
    title: ITK.i18n.t('tags.pick'),
    props: { pageId: ctx.pageId },
    trigger: ctx.trigger,
    submitLabel: ITK.i18n.t('tags.choose'),
  })
  if (result.status === 'resolved') await ctx.reload()
}
```

In this example, `TagForm` receives the `dialog` prop, uses `dialog.formId` for its form ID and calls `dialog.resolve(value)` after saving. See the complete example in the [admin plugin guide](admin/src/README.md#windows-of-a-plugin).

### 0.4.0

For 0.3.x → 0.4.0, replace `"itk/cms": "~0.3.0"` with `"itk/cms": "~0.4.0"` in the site's `composer.json`. The minimum dependency versions are unchanged from 0.3.0. Queue messages are unchanged, so a site on 0.3.x does not need to drain its queue.

This version has no database migrations. A rollback to 0.3.x means installing the previous release again, with no database restore. Revert the site code that uses the 0.4.0 public API together with the bundle, because 0.3.x has no `ContentReader::redirect()`, no `MediaLibrary` and no `previousUrl`.

A site that sets its own `style-src` for the admin must allow `'unsafe-inline'`. PrimeVue inserts `<style>` elements and inline styles at run time. See the CSP note in [the admin theme section](packages/cms/README.md#admin-appearance) of the bundle README.

#### Admin plugin contract 2.0

`window.ITK` goes from 1.1.0 to **2.0.0** (on the way from 0.3.x). The admin draws with PrimeVue, and `ITK.ui` hands the same PrimeVue components to plugins. A plugin that only registers `fields`, `panels`, `actions`, `previews`, `widgets` and `editorActions` and draws with plain `h('div')` keeps working. A plugin that used the removed parts needs the changes below.

| Was (contract 1.1.0) | Is (2.0.0) |
|---|---|
| `ITK.version` `1.1.0` | `2.0.0` |
| `ITK.ui.Modal` (`v-model:open`, `title`, `width`, `#footer`, `initialFocus`, `closeOnScrim`, `top`, `cls`) | `ITK.ui.Dialog` (`v-model:visible`, `header`, `style="{ width }"`, `#footer`, `modal`, `dismissableMask`, `closable`). Initial focus: `ITK.ui.useLayer({ initial })` or the attribute `autofocus` on an element |
| `ITK.ui.Drawer` (the admin's own, `v-model:open`, `title`, `width`, `closeDisabled`) | `ITK.ui.Drawer` of PrimeVue (`v-model:visible`, `header`, `position="right"`, `style`, `showCloseIcon`, `blockScroll`). Drawer has no `closable`, and `blockScroll` is `false` by default. Instead of `closeDisabled` set `:showCloseIcon="false"`, `:closeOnEscape="false"` and `:dismissable="false"`, or keep `visible` true until the action ends |
| `ITK.ui.Popover` (the admin's own, `anchor`, `align`, `width`, `role`, `label`, `cls`) | `ITK.ui.Popover` of PrimeVue (a ref and `toggle(event)`, `show(event, target)`, `hide()`; `style` instead of `width`, `class` instead of `cls`, `pt` for parts, `aria-label` instead of `label`) or `ITK.ui.Menu` with `:popup="true"` for a list of actions |
| `ITK.ui.ConfirmDialog` | Removed. Call `ITK.confirm(...)` instead. The signature is the same |
| `ITK.ui` as a plain object a plugin may extend | `ITK.ui` is frozen with `Object.freeze`. A plugin keeps its own components in its own variables and does not add keys to `ITK.ui` |
| no tooltip in `ITK.ui` | `ITK.ui.Tooltip` is the PrimeVue directive: `withDirectives(h(...), [[ITK.ui.Tooltip, text]])` |
| `ITK.toast.show/error/dismiss` | unchanged |
| Escape in nested overlays of a plugin (the own `Modal` over the own `Drawer`) | a lone overlay works without setup; nested ones register with `ITK.ui.useLayer` and `closeOnEscape: false` (see the example in [admin/src/README.md](admin/src/README.md)) |
| `ITK.ui` on the first line of a plugin script, always | unchanged for the scripts of `#itk-plugins` and the queue `window.ITK.plugins`; `ITK.ui` is loaded only when plugins exist, late code does `await ITK.loadUi()` |
| `ITK.ui.SortableTree` | unchanged |
| `ITK.ui.fieldProps`, `fieldEmits` | unchanged; `fieldAria`, `fieldPt`, `domId` are added |
| `.btn`, `.btn.primary`, `.ghost`, `.danger`, `.sm`, `.icon` | `ITK.ui.Button` (`severity`, `variant="outlined"` or `"text"`, `size="small"`, `aria-label` and the slot `#icon` with `ITK.ui.Icon`) |
| `.alert.info-a`, `.warn-a`, `.err-a` | `ITK.ui.Message` with `severity="info"`, `"warn"` or `"error"` |
| `.chip` | `ITK.ui.Tag` (a status) or `ITK.ui.Chip` (a removable value) |
| `.sheet` (a Today widget draws its own `.sheet`) | `ITK.ui.Card` |
| a native `<input>` in `FieldShell` | `ITK.ui.InputText` (and the other PrimeVue controls) in `FieldShell` |
| `.page`, `.page-h`, `.sub`, `.actions`, `.muted`, `.sr`, the theme variables | unchanged |
| CSS of a plugin outside any layer | still stronger than the admin's; global element selectors now also hit PrimeVue components. Use your own classes or `@layer itk-plugins` |

Steps for a plugin author:

1. Check `ITK.version`: `parseInt(ITK.version) === 2`.
2. Replace `Modal`, `Drawer` and `Popover` as in the table and the buttons, alerts, chips and sheets with components. Take every component from `ITK.ui`; do not `import` from `primevue/...` in a plugin and do not create your own Vue app.
3. Replace a native `<input>` in a field with `ITK.ui.InputText`; write icons as `ITK.ui.Icon` or `pi pi-*` classes.
4. Copy the new `admin/types/itk.d.ts` into the plugin project and run the type check.
5. Open the plugin in the admin: every screen, dialog, field and action, with Escape pressed in nested overlays.

#### Moving from internal calls to the public API

Sites that still call the classes 0.3.0 made internal (`RedirectService`, `MediaService`, `PageService::find()`) replace the calls:

- `RedirectService::lookup()` → `ContentReader::redirect($path, $query)`. It returns `{from, to, code}` or `null` instead of a `Redirect` entity. Use `['to']`, `['code']`, `['from']` instead of the entity properties.
- `MediaService::upload(new UploadedFile(…))` → `MediaLibrary::import($path)`. No temporary `UploadedFile` is needed, and the source file stays in place.
- `MediaService::list()` → `MediaLibrary::list()`. It returns rows, not `MediaFile` entities. It takes no search, type or folder filter and returns every file. Filter the rows in site code (`mime`, `src`).
- `PageService::find()` → `PageService::get()`. It returns the flat page array described in the README instead of the `Page` entity. Read `['template']`, `['url']` and `['fields']` instead of entity properties. It throws `ContentException` (404) when the version does not exist.
- Reading `published['url']` before a publication → `previousUrl` in the `data` of `RecordPublishing` and `RecordPublished`.

### 0.3.0

A site coming from 0.2.x on Symfony 8.0 moves to 8.1 first. Replace `8.0.*` with `8.1.*` in `require` and in `extra.symfony.require` of the site's `composer.json`.

Before upgrading from 0.2.x, keep the old workers running until the queue drains, including delayed retries. Use `bin/console messenger:stats` to check the queue and confirm **0** with a check that includes delayed and in-flight messages. For Doctrine, count all rows in `messenger_messages` (or the configured table), grouped by `queue_name`. Resolve any failed messages before proceeding. Then stop the workers and every other database/upload writer before backing up the database and uploads.

`RedirectService`, `MediaService`, the `Redirect` and `MediaFile` entities and `PageService::find()` became internal in this version. See [0.4.0](#040) for the public replacements.

#### First adoption of the production kit

Version 0.3.0 introduces the optional `compose.prod.yaml` kit. You can keep the site's existing deployment setup. Rehearse this transfer and its restore on a copy first. Import the database and uploads manually.

1. Put the old site in maintenance and block form intake. Keep the 0.2.2 workers running until the queue drains, including delayed retries. Use `bin/console messenger:stats` to check the queue and confirm **0** with a check that includes delayed and in-flight messages. For Doctrine, count all rows in `messenger_messages` (or the configured table), grouped by `queue_name`. Resolve any failed messages before proceeding. Then stop the workers and every other database/upload writer before backup. Save the **original 0.2.2 deployment**: code or images, Composer lock file, Compose/service definitions, proxy configuration, runtime settings and the actual database/upload locations. Back up its database and actual upload directory or volume to a protected location outside the build context. Do not substitute the new kit's empty volumes for these sources. Archive the contents of the directory the old site serves as `public/uploads`, with that directory as the archive root (for example `tar -C <old-site>/public/uploads -cf before-deploy-uploads.tar .`), so that `media/` is a top-level entry. With a custom `upload_dir`, extract into the matching path under `/app/public/uploads`.
2. Check the database backup using `pg_restore --list` for a custom-format dump. For plain SQL, rehearse a restore with `psql -v ON_ERROR_STOP=1`. List the upload archive and compare its regular-file count with the source recursively. Restore both backups on a staging copy and verify representative records and media. A readable archive alone does not prove a usable restore.
3. Prepare the new kit using [DEPLOY → Prepare](docs/DEPLOY.md#prepare), build both images and start only `database`. If moving the database, restore into the kit's **empty target database** before migrations. Its name is `DEPLOY_DB_NAME` (default `app`), exposed as `POSTGRES_DB` inside `database`. The database name must match `DATABASE_URL`. For example, choose the command matching the backup format:

   ```sh
   # Custom-format backup; do not use --create (the old database name may differ).
   docker compose -f compose.prod.yaml exec -T database sh -c 'pg_restore --no-owner --no-privileges --exit-on-error -U postgres -d "$POSTGRES_DB"' < "$BACKUP_DIR/before-deploy.dump"
   # Alternative: plain SQL from pg_dump --no-owner --no-privileges, without --create.
   docker compose -f compose.prod.yaml exec -T database sh -c 'psql -v ON_ERROR_STOP=1 -U postgres -d "$POSTGRES_DB"' < "$BACKUP_DIR/before-deploy.sql"
   ```

   Check the exit status and query representative site records in that target database. If keeping an external database, keep its connection and backup/restore procedure instead of restoring into the kit's unused database.
4. Before starting nginx, restore uploads into the shared `uploads` volume, or mount the existing directory at `/app/public/uploads` for PHP and the worker and read-only for nginx. The supplied production build sets PHP/worker `www-data` to **UID/GID `10033:10033`**. nginx runs as `10101:10101`. After copying the archive into the new volume, set its owner and permissions:

   ```sh
   docker compose -f compose.prod.yaml run --rm -T --no-deps --user 0:0 --entrypoint sh php -ec 'tar -C /app/public/uploads -xf - && chown -R 10033:10033 /app/public/uploads && chmod -R u+rwX,go+rX /app/public/uploads' < "$BACKUP_DIR/before-deploy-uploads.tar"
   ```

   For a host bind mount, apply equivalent ownership or ACLs to that directory. Check that both PHP and the worker can create and remove a test file and that nginx can traverse directories and read existing files. Compare the restored regular-file count with the source. Adjust the numeric IDs if the site changes the kit's build arguments/users.
5. Run the migrations and refresh defaults as in [DEPLOY → Update](docs/DEPLOY.md#update), retaining their output. Start the application, nginx and worker under maintenance. If the migration reports SEO path collisions, find the listed IDs in **Settings → SEO → Address rules**. For each collision, move the needed SEO settings to the rule you keep and remove the duplicate, or give it a distinct address. Save the retained rules **before opening traffic**. The checks in [DEPLOY → Verify](docs/DEPLOY.md#verify) cover `/healthz` and a queued notification. Also open existing media over HTTP and upload a new image in the admin panel to verify its generated copy. Rehearse [rollback to the original 0.2.2 deployment](#rollback-to-022) before switching the proxy.

#### Reserved settings groups

Run `itk:schema:lint` with 0.3.0 on a copy of the site before migrating. Rename site groups that use `menus`, `redirects`, `seo`, `notifications`, `mail`, `bots`, `theme`, `languages`, `users`, `mcp` or `seo-files` in `SchemaBuilder::settings()` or `SettingsResource::key()`. Update saved role permissions and field visibility references to `set:<new-key>`. Keep the field keys to retain their saved values.

#### Rollback to 0.2.2

The 0.3.0 database migrations are incompatible with the 0.2.2 code, and some are irreversible. A code-only rollback cannot recover the site.

1. Keep maintenance enabled and stop all 0.3.0 writers. Use the 0.3.0 deployment configuration to locate and back up the current database and uploads. Keep this backup separate from the pre-upgrade copy.
2. Restore the pre-upgrade database **and** uploads into the locations used by the saved original 0.2.2 deployment. Restore its matching code or images, lock file, service and proxy configuration, and runtime settings. After a first kit adoption, use the original service definitions for this rollback.
3. Before starting any 0.2.2 worker, validate the restored queue, including delayed retries and failed messages (`messenger_messages` for Doctrine, or the site's external transport). Match each envelope to the delivery outcomes in the retained 0.3.0 backup using the request ID, channel, any job ID and, for mail, the recipient. For a resend without a job ID, verify delivery of that attempt in the provider records. Delete individual envelopes only after confirming that 0.3.0 delivered them. Keep uncertain envelopes out of consumption until their delivery is reconciled, using provider evidence where necessary. Restoring old queue data can otherwise repeat deliveries made after the backup.
4. Start the original services, verify its database contents, `/healthz`, existing media and a new media upload, then return traffic through its proxy. Do not point 0.2.2 at the migrated database. Requests saved by 0.3.0 after traffic opened are not in the pre-upgrade copy: export them from the retained 0.3.0 backup (`itk_request` table, by creation time) and re-enter or forward them manually.

For later updates of sites already running the kit, see [DEPLOY → Roll back](docs/DEPLOY.md#roll-back). Keep this first-adoption restore procedure with the old deployment's backup.

#### AI suggestions

Remove `->feature('ai')` from the site's schema builder chain, usually in `config/itk/schema.php`. The editor's AI suggestions panel and its configuration flag were removed.

#### Collection row import

Previously, `itk:make:collection --import` created collection records from source rows and `--publish` published them immediately. Version 0.3.0 removes both options and ignores the JSON field `rows`. Class generation from a table or a JSON description still works. Move old site records with your own script or SQL when migrating the database dump.

Previously imported records remain in the database and can be edited like any other collection record. The core no longer reads `meta.sourceId` and `meta.source` for these records.

#### Twig functions

Update the following Twig function calls in site templates and bundle overrides.

| Before | After |
| --- | --- |
| `menu` | `itk_menu` |
| `settings` | `itk_settings` |
| `listing` | `itk_listing` |
| `media_url` | `itk_media_url` |
| `media_srcset` | `itk_media_srcset` |
| `media_width` | `itk_media_width` |
| `media_ratio` | `itk_media_ratio` |
| `page_url` | `itk_page_url` |
| `render_sections` | `itk_render_sections` |

Run this command from the site root to update `templates/` in place. Review the diff, including any site-defined functions or imported macros with the old names. Check inline Twig in PHP separately.

```bash
find templates -type f -name '*.twig' -exec perl -0777 -pi -e '
  our ($source, $i);
  sub quoted {
    my ($quote) = @_;
    my $out = $quote;
    ++$i;
    while ($i < length $source) {
      my $char = substr($source, $i, 1);
      if ($char eq "\\") {
        $out .= substr($source, $i, 2);
        $i += 2;
      } elsif ($char eq $quote) {
        ++$i;
        return $out . $quote;
      } elsif ($quote eq "\"" && substr($source, $i, 2) eq "#{") {
        $i += 2;
        $out .= "#{" . expression("}");
      } else {
        $out .= $char;
        ++$i;
      }
    }
    return $out;
  }
  sub expression {
    my ($end) = @_;
    my $start = $i;
    my ($out, $closed) = scan_expression($end, 0);
    return $out if $closed;
    $i = $start;
    ($out) = scan_expression($end, 1);
    return $out;
  }
  sub scan_expression {
    my ($end, $inline_end) = @_;
    my ($out, $previous, @closing) = ("", "");
    while ($i < length $source) {
      if (!@closing && substr($source, $i, length $end) eq $end) {
        $i += length $end;
        return ($out . $end, 1);
      }
      return ($out, 0) if !@closing && substr($source, $i, 2) =~ /^\{[#%{]/;
      my $char = substr($source, $i, 1);
      if ($char eq "\"" || ord($char) == 39) {
        $out .= quoted($char);
        $previous = "string";
        next;
      }
      if ($char eq "#") {
        my $start = $i++;
        ++$i while $i < length($source)
          && substr($source, $i, 1) !~ /[\r\n]/
          && (!$inline_end || substr($source, $i, length $end) ne $end);
        $out .= substr($source, $start, $i - $start);
        next;
      }
      pos($source) = $i;
      if ($source =~ /\G\s+/gc) {
        $out .= $&;
      } elsif ($source =~ /\G[A-Za-z_\x80-\xff][\w\x80-\xff]*/gc) {
        my $name = $&;
        my $after = pos($source);
        my $direct = $previous !~ /^(?:\.|\||is|is not|macro|apply|filter)$/;
        $out .= ($direct
          && $name =~ /^(?:menu|settings|listing|media_url|media_srcset|media_width|media_ratio|page_url|render_sections)$/
          && substr($source, $after) =~ /^(?:\s|\#[^\r\n]*[\r\n])*\(/
          ? "itk_" : "") . $name;
        $previous = $previous eq "is" && $name eq "not" ? "is not" : $name;
      } elsif ($source =~ /\G(?:\.\.\.|\.\.)/gc) {
        $out .= $&;
        $previous = $&;
      } else {
        ++$i;
        $out .= $char;
        push @closing, $char eq "(" ? ")" : $char eq "[" ? "]" : "}" if $char =~ /[([{]/;
        pop @closing if @closing && $char eq $closing[-1];
        $previous = $char;
        next;
      }
      $i = pos($source);
    }
    return ($out, 0);
  }
  $source = $_;
  $i = 0;
  my $out = "";
  while ($i < length $source) {
    pos($source) = $i;
    last unless $source =~ /\{[#%{]/g;
    my ($start, $open) = ($-[0], $&);
    $out .= substr($source, $i, $start - $i);
    $i = pos($source);
    pos($source) = $start;
    if ($open eq "{#") {
      my $end = index($source, "#}", $i);
      $i = $end < 0 ? length($source) : $end + 2;
      $out .= substr($source, $start, $i - $start);
    } elsif ($source =~ /\G\{%[-~]?\s*verbatim\s*[-~]?%\}.*?\{%[-~]?\s*endverbatim\s*[-~]?%\}/gcs) {
      $out .= $&;
      $i = pos($source);
    } else {
      $out .= $open . expression($open eq "{{" ? "}}" : "%}");
    }
  }
  $_ = $out . substr($source, $i);
' {} +
```

Run `bin/console itk:doctor` or open **Site status** and look for **Legacy Twig functions**. The check scans `templates/`, shows up to ten `file:line` locations and counts any remaining matches. Run `bin/console lint:twig templates` to check syntax. Symfony's `render_*` wildcard can resolve an old `render_sections()` call during linting, so use the legacy call check as well.

For a quick text search, review the matches from this command. They can include comments and strings.

```bash
grep -rnE --include='*.twig' '(^|[^[:alnum:]_])(menu|settings|listing|media_url|media_srcset|media_width|media_ratio|page_url|render_sections)[[:space:]]*\(' templates/
```

#### Other changes

- The **Photos** field now adds `{src, alt}` objects in the admin panel, including when `alt` is empty. Existing URL strings stay unchanged, so one field can contain both strings and objects. Update site templates before editors add new photos; render each value with a fallback for the old format:

  ```twig
  {% for p in photos %}
      <img src="{{ p.src ?? p }}" alt="{{ p.alt ?? '' }}">
  {% endfor %}
  ```

- `GET /admin/api/requests` and `GET /admin/api/media` replace their flat arrays with `{ items, total, page, perPage, nextCursor, previousCursor }`. The default is page 1 with 50 rows, up to 100 rows per page. Pass the returned cursor in `cursor` with the same filters to visit an adjacent page when rows may have changed. MCP tools `requests_list` and `media_search` also accept cursors and still accept `offset` and `limit`.
- In `GET /admin/api/dashboard`, `newRequests` contains the latest eight new requests. Use `newRequestCount` for the total and the paginated requests endpoint with `status=new` for the complete list.

The analytics inline initialization is replaced by one versioned external `defer` loader with `data-*` attributes. Publish the new bundle assets with `bin/console assets:install` and allow the actual asset origin and enabled provider sources in the site's CSP. The [analytics guide](packages/cms/README.md#analytics-and-verification-codes) lists `script-src`, `connect-src`, `img-src` and conditional Webvisor `frame-src` requirements.

Even in `auto`, `ym`, `dataLayer` and `gtag` may be undefined while HTML is being parsed or when an earlier deferred site script runs. Move early calls into `DOMContentLoaded` handlers in `auto`, or wait for the required counter through `window.itkAnalytics?.started` and `itk-analytics:started`. The auto event can fire during the loader's deferred execution before later site scripts. Check whether the selected key (`metrika` or `ga`) has already started before listening, and filter later events by `detail.counters`. The guide includes an external JavaScript example. You can also define queue stubs in an external script that executes before both the loader and the early calls. The loader preserves existing `ym`, `dataLayer` and `gtag` queues.

For nonce-based CSP with `strict-dynamic`, the site must generate a fresh nonce per response, set the trusted Symfony request attribute `csp_nonce` before rendering and use the same nonce in its CSP header and site script tags. The CMS takes the nonce for the analytics loader from that server-set attribute. Requests with a nonce bypass the CMS page HTML cache and conditional ETag handling. Configure site-owned and upstream response caches accordingly. `connect-src`, `img-src` and applicable `frame-src` still need the provider sources. The guide shows the Twig integration, including the explicit `itk_stylesheets({nonce: ...})` argument.

`itk_cms.analytics.start` defaults to `auto`, which starts configured counters and preserves Metrika's `<noscript>` pixel. To let the site's consent banner control startup, set `analytics.start: manual` under `itk_cms` in the site's configuration. There is no admin control for the mode. Before switching, remove direct counter scripts, pixels, tag-manager triggers and analytics `preconnect` or `dns-prefetch` links from the site. In `manual`, the bundle outputs no pixel and makes no provider requests or preliminary connections before the API call. Verification meta tags are output in both modes, including without counters.

After the bundle loader runs, call `window.itkAnalytics.start()` for all configured counters or `window.itkAnalytics.start(['ga'])` for GA only. The allowed keys are `metrika` and `ga`. New starts dispatch `itk-analytics:started` on `document`, bubbling to `window`, with the newly started keys in `detail.counters`. A retry without a new counter emits no event. The guide includes an external consent script that waits for the loader. Include it with `defer`, or after `</head>` and the banner markup, so both the loader tag and the button exist in the DOM. The URL uses the site's base path and works in a subdirectory. The site stores consent and, after revocation, reloads without calling `start()`. The CMS does not stop already running counters.

- Add `->forAuthors()` to custom article templates that Authors should edit. The built-in `blog_article` already sets it.
- Set `itk_cms.public_url` to the full origin for password and invitation links. The upgrade expires outstanding links. Remove legacy password jobs and rendered letters from live and failed queues, then request fresh links.
- Set STARTTLS or SSL/TLS for saved SMTP credentials. Existing passwords on unencrypted SMTP stay saved while delivery is disabled until the settings are corrected. For password authentication in `MAILER_DSN`, use `smtps://` or `smtp://` with `require_tls=1`. Site status and `itk:doctor` warn when TLS is optional.
- Run the bundle migrations before using saved SMTP settings. SMTP uses `itk:mail` independently of the site's `mail` field. Migration `20261124110100` also copies unrelated values from `itk:mail` back to `mail` when an earlier migration moved them and `mail` is absent. Review conflicting values before using saved SMTP settings.
- Public forms default to a 256 KiB body limit and a 1,000-character limit on fields lacking `max()`. For JSON, submit one flat object of up to 1,000 scalar or null values. Nested objects and arrays return HTTP 422. Arrays in declared fields of conventional form posts also return HTTP 422. Set explicit field limits and coordinate `itk_cms.requests.max_body` with the reverse proxy and PHP. The form client must display field errors and handle HTTP 413. On multilingual sites, a stale or unsupported `?locale=` saves a valid submission in the main language and logs a warning.
- Run the new queue-intent migration `20261124120000` before restarting workers. New request notifications and their queue intents commit together. When a caller owns the transaction, publication waits for that commit. Keep a Messenger worker running. Its recovery hook checks for pending intents at most once every five seconds, in batches of 50. Run `php bin/console itk:requests:recover` to process up to 500 due intents manually. Repeat for a larger backlog. If the broker receiver fails before the worker loop starts, its recovery hook cannot run. Use the command from the site's existing scheduler for recovery independent of that worker. The bundle does not install a schedule. A publication failure leaves the intent for another attempt after 60 seconds. Recovery reuses the operation ID because a transport can accept an envelope before dispatch throws. This prevents a duplicate envelope from starting the same completed delivery again. Provider acceptance can still be uncertain.
- A request resend API client reads `outcomes` for the result of each selected channel. HTTP 202 indicates a selected channel has a pending job. `queuedChannels` shows pending jobs when the request is reopened. The default async transport retries request delivery at 60, 120 and 240 seconds. Site transport settings take precedence. Standard `messenger:failed:retry` reopens only the current failed operation. Completed and superseded operations stay closed.
- PHP integrations that dispatched `SendRequestNotification` with `resend: true` must inject `Itk\Cms\Request\RequestQueue` and call `enqueue($requestId, $channel, resend: true)` to start a new delivery. A 0.2.2 resend envelope without a job ID can still run for an undelivered channel with no newer operation. If the channel is already marked sent and has no recorded job, the envelope produces a warning and the channel waits for operator review without sending anything. Check the outcome of that resend across all its destinations. For this channel-wide case use `itk:requests:resolve <id> <telegram|max> '*' sent` if all destinations accepted it. Use `itk:requests:resolve <id> <telegram|max> '*' rejected` only if none accepted it. After `rejected`, use `itk:requests:resend <id> --channel=<telegram|max>` to start a new delivery.
- Pass an explicit `Viewer` to `MediaService::usage()` and to `present()` with usage enabled. Add `PublicFieldInterface` to custom fields that can be indexed and implement `isPublic()`.
- For automatic administrator setup in the Docker kit, mount the `itk_admin_password` secret in `php` or use the interactive installer. Retire the old `ADMIN_PASSWORD` environment variable. Copy `docker/chrome-seccomp.json` and the updated Compose files. Both dev and production attach the profile to `php` and `worker` regardless of the `CRITICAL_CSS` build argument. Copy the updated nginx configuration to enforce the `256k` body limit only on `/request/{form}` before PHP parses the body and to resolve PHP through Docker DNS. Other routes, including media uploads, retain the `256m` nginx limit; coordinate PHP upload limits separately.
- Use a password of 10 to 200 characters when the installer creates an administrator. The same limits apply to `--password-file`.
- Admin collection actions require sign-in and permission. Blocking a user ends access on their next request. Rich-text links and image URLs reject control characters. MCP `request_get` returns up to 6,000 characters per form value.
- For an existing knowledge index, run `itk:knowledge-base:sync --now` before reopening search. This refreshes documents whose titles were built from fields that lack public visibility.
- Run the bundle migrations before starting workers. They move internal settings to the `itk:` namespace, normalize the page creation column to `created_at`, and keep the oldest notification per deduplication key. Read marks on duplicate notifications move to the kept row. The core reads and writes the system settings only under the `itk:*` keys. The bare keys that remain after the migration are neither read nor written.
- The settings migration copies the values that 0.2.2 would read into `itk:`. It keeps all original rows, including objects, and gives existing `itk:` values precedence. Flags keep their effective boolean meaning and delivery routes follow the old array conversion. The notification settings API returns routes as JSON objects, preserving numeric form keys such as `"0"`. Admin integrations read and write these settings, including `forms`, through `/admin/api/settings?scope=notifications`.
- Settings history uses the current group and field permissions for reading and restoring. New revisions identify site settings separately from internal notifications. Legacy notification revisions without that provenance are read-only and available only to a full administrator. A removed settings group's history is read-only for a full administrator. Review a saved revision after renaming groups rather than assigning its former `set:<group>` permission to an unrelated group.
- Rename collection fields that use reserved metadata keys. Find the list in `Collection::RESERVED_KEYS`. If site code reads a singleton before its first save, it receives a draft with initial values. The first explicit save creates the row and its history.
- If a collection used `locales` or `position` as a business field, rename it in the schema and in stored draft and published values. Table generators accept an explicit `--map` for source columns that use a reserved key.
- Run `itk:schema:lint` to find missing `h1()` fields and invalid field keys. Use `firstScreen()` to mark the first screen with any group name. Use a separate business field such as `stage` for kanban.
- Field choices, limits, date formats and `regex()` are checked on writes through CMS services. This includes the admin panel, MCP and the save methods of the PHP services. `SettingsService::set()` is a low-level setter for installation code and writes without these checks and without history. `regex()` checks nonempty values. Fix stored values that fail the pattern before publishing. Site-defined fields can add validation through `ValueValidatingFieldInterface`.
- Direct database writes by your own script bypass these checks and the edit history. Verify those data yourself.
- Public forms reject nonempty values outside the available choices. An empty optional field is accepted.
- Public forms reject invalid date and time formats.
- A form value that exceeds its configured text limit returns a validation error.
- Date fields without an explicit initial value now start empty. Before publishing an existing collection draft, replace date placeholders such as `New item` with real dates. Use `YYYY-MM-DD` for dates and `YYYY-MM-DDTHH:mm` for local date and time.
- Page addresses must be local paths of at most 255 characters. Query strings, fragments, backslashes and control characters are invalid. Spaces, Unicode and double slashes inside the path are still accepted. Public links encode spaces and Unicode.
- Put Twig overrides under `templates/bundles/ItkCmsBundle/`. If an override extends the original template, use `@!ItkCms/…`.
- Review `framework.default_locale` for console commands and Messenger. Keep `itk_cms.admin_locale` for CMS screens. A message sent to a specific user uses that user's locale.
- Bundle files use the Symfony Asset base path and CDN URLs with their own filenames. The site's version strategy and JSON manifest apply to its own assets. Rebuild local admin assets if you compile them yourself. A supplied CSP nonce makes the full stylesheet load through a regular link.
- The `domain` setting accepts an HTTP(S) origin or host without a path, query or fragment. Set a valid `itk_cms.public_url` or `domain` for generated absolute SEO URLs. Canonical and `hreflang` links, the SEO address check, sitemap, `robots.txt` Sitemap line, `llms.txt`, JSON-LD and IndexNow use the normalized `public_url` when valid and fall back to the configured `domain`. Trusted request hosts and debug mode do not provide an SEO fallback. Without a configured origin, the sitemap returns 404, the Sitemap line, generated canonical/hreflang and JSON-LD are omitted, IndexNow has no address, and `llms.txt` keeps relative links. Relative canonical rules stay relative without an origin. Explicit absolute rules retain their value. Single-language domain-only sitemaps now normalize IDNs to ASCII, host case and default ports. Remove request-derived canonical fallbacks from site templates to use the same origin as `itk_seo()`.
- Migration `20261124120100` normalizes percent-encoded SEO rule paths, preserving escaped separators such as `%2F`, `%3F` and `%23`. If multiple rules would match the same address, match type and locale, the migration keeps them as stored and prints their IDs. Review those rules in **Settings → SEO → Address rules**. Merge or change their addresses, then save the rules you keep before reopening traffic.
- For redirects, the path-only rule wins. Query-specific rules compare normalized parameters and retain their case. Requests use `YYYY-MM-DD` for custom date filters.
- MCP token creation rejects an unknown scope.
- Telegram and MAX keep the rendered text and accepted parts for the current operation. A temporarily disabled channel retains that progress. A retry skips accepted parts and allows confirmed refusals to retry while an unknown part waits for review. A manual resend after a fully refused attempt renders fresh text. An interrupted `sending` part stays blocked until an operator checks the destination. After that check, record the outcome with `itk:requests:resolve <request> <telegram|max> <recipient> <sent|rejected>`, then run `itk:requests:resend <request> --channel=<telegram|max>` for the outstanding parts. This continuation retains the frozen text and skips accepted parts. For a negative chat ID, place `--` before it. A lease expiring does not let another worker replace a delivery that still holds its channel lock.
- Telegram acceptance requires `ok: true` and `result.message_id` in the original successful provider response. A later decoding or listener exception does not undo it. A custom HTTP client decorator that cannot be safely isolated is refused before sending with a definite failure. Fix the decorator before retrying.
- Migration `20261124110400` adds per-request/per-recipient SMTP checkpoints. Accepted request emails skip duplicate envelopes. An uncertain result remains blocked even on `messenger:failed:retry`. After checking the SMTP server, run `php bin/console itk:requests:mail:resolve <request> <recipient> <sent|rejected>`. Choose `sent` when the server accepted the email. A subsequent replay acknowledges the envelope without sending again. Choose `rejected` only after confirming rejection and retry that recipient with `itk:requests:resend <request> --channel=mail --recipient=<address>`. If a matching failed envelope is found, the command also prints a retry command with its transport name and envelope ID. These commands work without a configured failure transport. A verified `sent` also records acceptance for an old aggregate warning, even when the recipient has no checkpoint. The old aggregate warning does not close automatically: 0.2.2 did not persist its complete historical recipient list, and current or retained legacy routes cannot prove that list. After checking every original recipient independently, close an old aggregate warning explicitly with `itk:requests:mail:resolve <request> --legacy-checked`. The flag closes only the aggregate warning. A recipient’s `sent` outcome confirms SMTP acceptance. Inbox delivery is a separate step. The checkpoint migration is irreversible because dropping it could resend accepted mail.
- For request mail, `failover(...)` and `roundrobin(...)` can switch servers after a confirmed SMTP rejection. If the server might have accepted the email, the attempt stops and follows the same manual resolution procedure.
- During queued delivery and resend, `RequestDelivery` listeners run after the outcome is committed. To change the request, reload it by ID in the listener's entity manager and save it explicitly. Listener exceptions are logged. The pending event is retained for replay by the Messenger worker or `itk:requests:recover`, without repeating the provider send. Custom listeners must be idempotent because a crash after a listener succeeds can replay it.
- Delivery and synchronous retry of an already committed request record their outcome on an independent committed connection when the caller owns a transaction or disables autocommit. A new request and its queue intents remain in the caller transaction. Provider delivery starts only after commit.
- `GET /admin/api/collections/{col}` now always returns `{ items, total, page, perPage, facets, metrics }`. The old flat array response is removed, including for requests without query parameters. Read `response.items` and fetch all required pages using `page`, `perPage` and `total`. The default page size is 50 unless configured otherwise, with a maximum of 200. `envelope` is accepted for compatibility.
- `Mcp\AbstractMcpTool::locale()` is now non-static. Both `self::locale($args)` and `$this->locale($args)` work inside instance methods. Move calls from a static context into an instance method. If a site subclass overrides `locale()` as `static`, remove `static` from the override; otherwise PHP rejects the class.
- Opting into `itk_cms.locales` trims and lowercases `main_locale` and restricts it to a listed code of 2 or 3 lowercase letters. Without `locales`, the existing value is preserved. If an existing site has a nonstandard main code such as `RU`, ` ru ` or `pt-BR`, choose the intended supported code and manually migrate stored language values and JSON keys before enabling `locales`. Changing configuration alone does not migrate content. Region metadata belongs in `html_lang` / `og_locale`.

The PostgreSQL example below maps the exact old code `RU` to `ru`. Adapt both literals to the site's data; inspect a backup first and resolve collisions where the old and new codes already coexist (page translations, settings, menus, collection records and historical snapshots). The JSON updates deliberately skip a row that already has the new key. Keep shared settings (`locale = '*'`) and language-independent SEO rules (`locale IS NULL`). Review site-owned tables and integrations separately. This is a manual maintenance example, not a bundle migration.

```sql
BEGIN;
UPDATE itk_page_translation SET locale = 'ru' WHERE locale = 'RU';
UPDATE itk_setting SET locale = 'ru' WHERE locale = 'RU';
UPDATE itk_revision SET locale = 'ru' WHERE locale = 'RU';
UPDATE itk_seo_rule SET locale = 'ru' WHERE locale = 'RU';
UPDATE itk_menu_area
SET items = (items - 'RU') || jsonb_build_object('ru', items->'RU')
WHERE items ? 'RU' AND NOT (items ? 'ru');
UPDATE itk_collection_item
SET translations = (translations - 'RU') || jsonb_build_object('ru', translations->'RU')
WHERE translations ? 'RU' AND NOT (translations ? 'ru');

-- Historical snapshots of whole deleted pages and collection records.
UPDATE itk_revision
SET snapshot = jsonb_set(snapshot, '{versions}',
    ((snapshot->'versions') - 'RU') || jsonb_build_object('ru', snapshot->'versions'->'RU'))
WHERE snapshot->'versions' ? 'RU' AND NOT (snapshot->'versions' ? 'ru');
UPDATE itk_revision
SET snapshot = jsonb_set(snapshot, '{translations}',
    ((snapshot->'translations') - 'RU') || jsonb_build_object('ru', snapshot->'translations'->'RU'))
WHERE snapshot->'translations' ? 'RU' AND NOT (snapshot->'translations' ? 'ru');
COMMIT;
```

### 0.2.0

- `Content\SettingsService::routesError()` is removed. If the site calls it, delete the call. `SettingsService::save()` now accepts empty chats for the other forms while Telegram or MAX is connected. If the site relies on that being refused, check it in the site code.
- The constructor of `SettingsService` no longer takes `max` and `telegram`. The container wires it, so this matters only for code that creates the service by hand.
- A custom health screen or monitor that reads `checks[].status` of the admin `health` API must accept the new value `off`. It ranks like `ok`.

### 0.1.0

The first release. It has no manual steps.
