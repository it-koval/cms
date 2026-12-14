English | [Русский](CHANGELOG.ru.md)

# Changelog

All notable changes to ITK CMS are recorded in this file. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses [Semantic Versioning](https://semver.org/spec/v2.0.0.html). The [public API reference](packages/cms/API.md) defines the supported integration points.

## [0.7.0] - 2026-12-14

This release makes form intake safer and easier to run, lets a site delete personal data, hardens the page cache, critical CSS and the Docker kit, and sets `en` as the default content language. It adds two database migrations. See [UPGRADE.md](UPGRADE.md#070).

### Breaking changes

- `itk_cms.main_locale` defaults to `en` (it was `ru`). A site that never set it must set `main_locale: ru` before the update, or its pages are not found. `new SchemaBuilder()` defaults to `en` too.

### Added

- `FormDef::closed()` closes a form: `POST /request/{form}` answers HTTP 410, while the form stays in the schema, the request list, the export and MCP.
- A form submission can carry a repeat key in the `Idempotency-Key` header or the `itk_key` field. A repeat of the same form, key, address and fields within 24 hours is not saved again and gets the same answer. Migration `Version20261214100000` adds `itk_request.submit_hash`.
- The `RequestSubmitting` event runs before a request is saved, and a listener can refuse the request with `reject()` (HTTP 422), for example for a captcha. The `RequestSubmitted` event runs after the request is saved, for a CRM.
- `itk:schema:lint` warns about a form field named `itk_hp` or `itk_key`. Both names are reserved.
- A request can be deleted for good: **Delete request** in the request card and `DELETE /admin/api/requests/{id}`. It needs the new **Delete** right in the **Requests** area, which only the Administrator role has by default.
- `itk:requests:prune --days=N [--dry-run]` deletes requests older than N days with their bell notifications. It keeps requests whose delivery failed or is unfinished.
- [docs/PRIVACY.md](docs/PRIVACY.md): which personal data the core stores, where, how to delete it, and what leaves the server.
- `itk:knowledge-base:install` creates the knowledge base tables and the PostgreSQL extension `vector` (pgvector 0.8 or newer).
- `itk:doctor` and `itk:schema:lint` warn when the schema has no section types, with the command that creates one.
- `itk_cms.analytics.enabled` (default `true`, accepts `%env(bool:...)%`) turns off counters, verification tags, IndexNow pings and Yandex Webmaster calls, for example on a stand with a copy of the production database. `itk_cms.analytics.exclude_routes` lists route name prefixes whose pages get no counters. **Site status** and the field hints say that counters start without the visitor's consent in the default `auto` mode.
- `itk:doctor` and **Site status** check the proxy setup, the PHP upload limits against `itk_cms.max_upload_mb`, that the routes of the bundle are imported, pending migrations and tasks that a worker took and did not finish.
- The production Docker kit has a `scheduler` service that runs `itk:history:prune`, `itk:notifications:prune` and `cache:pool:prune` once a day.
- [docs/DEPLOY.md](docs/DEPLOY.md): sections "Reverse proxy" (nginx and Caddy examples, HSTS, request limit for image variants) and "Operations" (backup script, monitoring, queue, updates, a symptom and action table).
- The admin shows the file size limit in the media upload area and refuses a larger file before sending it. A failed load of an admin screen, or a failure while the admin starts, shows a message with a **Reload the page** button. The page is never reloaded by itself.
- The fallback layout `@ItkCms/layout.html.twig` prints `og:title`, `og:description`, `og:url`, `og:type`, a skip link and the page inside `<main id="main">`.

### Changed

- pgvector is needed only for the knowledge base. A site on PostgreSQL 16 or newer without pgvector passes all migrations. The knowledge base tables are now created by `Version20261214120000`, and only where pgvector 0.8 or newer is available. A site that already has the tables keeps them.
- The page cache serves and fills a request whose query string has only advertising tags (`utm_*`, `yclid`, `ysclid`, `_openstat`, `gclid`, `gbraid`, `wbraid`, `dclid`, `fbclid`, `msclkid`). The tags are not part of the cache key or of the ETag. The ETag of every public page changes once after the update.
- Images in article and description text get `width` and `height` on output, so the site CSS needs `max-width: 100%; height: auto`.
- A copy of an image is made under a lock. A visitor's request waits for it at most 1.5 seconds and then gets a redirect to the original with a 30-second cache.
- Docker kit nginx: the request body limit is 8 MB for every address, `POST /mcp` accepts up to 64 MB and the media upload route up to 256 MB (forms keep 256 KB). `server_tokens` is off, dotfiles answer 404 (except under `/.well-known/` and `/uploads/media/_v/`), and header and body timeouts are set. Frame variants of images are cached for one day, not a year.
- Docker kit: `SYMFONY_TRUSTED_PROXIES=private_ranges` is the default for `php`, `worker` and `scheduler`, so visitors keep their own address behind the HTTPS proxy of the host. The `php` service of the development kit allows 300 seconds for the first start before its health check fails (it was 60).
- Letters, IndexNow pings and image variants are retried 5 times (after 1, 3, 9, 27 and 81 minutes) instead of 3 times within seconds. A job taken by a worker that died returns to the queue after 15 minutes, not an hour (default `async` transport).
- `itk:make:section` writes the default group as `Text and images`. Descriptions of `make` targets and of `admin/package.json` are in English.
- CI runs the Node tests (`make test-node`) and the admin size budget (`make admin-size`). For pull requests from forks it checks that the admin builds and no longer compares the build with Git. A pull request may change the English documents only and does not carry the admin build.
- `SECURITY.md` names a fallback way to ask for a private channel when the **Report a vulnerability** button is not available, and describes the security log.
- Admin: a site whose schema has no section types now says so on the Pages screen, in the page editor and in the section library, with the `itk:make:section` command and a pointer to the Quick start.
- Admin: the settings group “Analytics and webmaster tools” shows a notice when `itk_cms.analytics.enabled` is `false`. Saved values are kept but have no effect. The shell passes the flag in `window.ITK_ADMIN.analytics.enabled`.
- Admin: before the server answers, the admin starts in the main language of the site (`window.ITK_ADMIN.mainLocale`, `en` when there is none) instead of Russian.

### Fixed

- Critical CSS. `keep_selectors` and `remove_selectors` are written as in the CSS (`[hidden]`, `.btn:not(.on)`). Entries escaped by hand keep working. An entry that crittr cannot read stops the generation with a reason instead of leaving a page ready with no styles.
- Critical CSS. A result with no style rules (only `@charset`, `@font-face`, `:root`) is a failure with the reason `no style rules: …`, not a ready page.
- Critical CSS. `:where(a, b)` is unfolded into one selector per alternative. Rules with a comma inside `:is()`, `:not()`, `:has()` or quotes are left out of the critical CSS with a warning, because crittr loses them together with the neighbouring rules.
- Critical CSS. The `@keyframes` named in `animation` and `animation-name` of the kept rules are appended to the critical CSS. A root `@import` such as `@import "/css/base.css"` is expanded. `!important` is still lost in crittr: the core does not restore it.
- A failure of the page cache pool (for example an unreachable Redis) is a cache miss and no longer an error 500 on every public page. The failure goes to the log as a warning.
- Three migrations (`Version20261124110000`, `Version20261124110100`, `Version20261124090100`) did nothing when `doctrine.dbal.schema_filter` hid the `itk_` tables. `doctrine:schema:validate` and `doctrine:migrations:diff` no longer ask for the knowledge base tables on a database that does not have them.
- A file larger than PHP `upload_max_filesize`, or an upload larger than `post_max_size`, answers 413 with the limit in the text instead of "No file was chosen or it failed to upload".

### Security

- A setting marked `raw()` can be added or changed only by a person who may manage users, both when it is saved and when it is restored from the history. Everybody else may keep, clear or move what is already there.
- A redirect target is accepted only as a path of the site (`/new-page`) or a full `http://` or `https://` address with a host and no login. `javascript:`, `//host`, `/\host`, relative addresses and addresses with spaces are refused with 422 when the redirect is saved. Redirects already saved keep working.
- Logs no longer show the `DETAIL:` block of PostgreSQL errors (the values of the row, such as e-mail addresses and hashes). The message of the error and its code stay.
- New security log: the `itk_security` Monolog channel gets sign-ins, failed sign-ins, password changes and resets, two-step sign-in events, user and role changes, and AI assistant keys created and revoked. A line holds the event, the ids of the person who acted and of the person concerned, and the request address as an HMAC. Passwords, keys, e-mail addresses and names are never written.

## [0.6.0] - 2026-11-30

ITK CMS 0.6.0 adds a social image field to page settings, merges page SEO on save instead of replacing it, and makes the 70/160 search lengths a recommendation everywhere. It requires no database migrations.

### Added

- The page settings window (in the page editor and in the list of pages) has an **Image for social networks** field with a choice from the media library, separate for each language version. `itk_seo().ogImage` takes it unless an address rule sets its own image.
- `page_create` and `page_update` of MCP accept `seo.ogImage` (an empty value removes it).

### Changed

- Page SEO is merged on save. `update($id, $locale, ['seo' => ['title' => '...']])` and `saveDraft()` change only the keys that were sent. Sending only the title preserves the description. A key is removed by sending `''` or `null` for `robots`, `canonical` or `ogImage`. See [UPGRADE.md](UPGRADE.md#060).
- 70 characters for the title and 160 for the description in search are a recommendation everywhere. The page settings window in the list shows a warning and saves longer text. MCP saves longer text and returns a `warning`.
- A translation made by copying a language version omits `canonical`. That address points to the source language version.

### Fixed

- Saving the page settings and editing sections preserve `seo.ogImage`, `seo.canonical` and `seo.robots` written through the API, MCP or site code.
- A change to the social image alone can be published. It appears in the list row, the counter on the home screen and the history summary, and enables the **Publish** button.
- A double press of **Save** in the page settings window of the list sends one request.

## [0.5.0] - 2026-11-29

ITK CMS 0.5.0 adds built-in windows for admin plugins in the backward-compatible `window.ITK` 2.1.0 contract and requires no database migrations.

### Added

- `ITK.openDialog` opens a modal for a plugin component and returns the result or cancellation reason.
- Editor actions receive `ctx.trigger` for focus restoration.

### Fixed

- Ctrl/Cmd+Z leaves the page editor draft unchanged while a blocking window is open.
- The media library, SEO and user drawers, and the folder list on phones, keep the page scroll locked when a window above them closes.

## [0.4.0] - 2026-11-29

The admin is drawn with PrimeVue, the plugin contract `window.ITK` is 2.0.0, and sites get a public API for redirects, media and the previous page address. This release has no database migrations.

### Breaking changes

- `ITK.version` is `2.0.0`. `ITK.ui.Modal` is replaced by `ITK.ui.Dialog` of PrimeVue. The own `Drawer` and `Popover` are replaced by the PrimeVue ones with the same names and other props. `ITK.ui.ConfirmDialog` is removed. Call `ITK.confirm()` instead. `ITK.toast` and `ITK.confirm` are unchanged. The table old to new is in [UPGRADE.md](UPGRADE.md#admin-plugin-contract-20).
- `ITK.ui` is frozen. A plugin keeps its own components in its own variables and does not add keys to `ITK.ui`.
- `ITK.ui` is loaded only when the page has plugins (and for late code with `await ITK.loadUi()`).
- The CSS of the classes `.btn`, `.alert`, `.chip` and `.sheet` is removed. Use `ITK.ui.Button`, `Message`, `Tag` or `Chip`, and `Card`. `.page`, `.page-h`, `.muted`, `.sr` and the theme variables stay.
- A site that sets its own `style-src` for the admin must allow `'unsafe-inline'`, because PrimeVue inserts `<style>` elements and inline styles at run time. See [the admin appearance section](packages/cms/README.md#admin-appearance).
- The skeletons of `itk:make:plugin` and `itk:make:field` use `Card` and `InputText`.

### Added

- PrimeVue 4.5.5 in the admin, CSS layers `itk-reset, primevue, itk-admin, itk-plugins`, PrimeIcons.
- `ITK.ui` gives plugins the PrimeVue components the admin uses, `ITK.ui.useLayer` (overlays of a plugin in the Escape and focus stack), `fieldAria`, `fieldPt`, `domId`, and `ITK.loadUi()`.
- Media folders are moved by dragging them in the media library. Photos, repeater items, the collection order grid and sections are reordered with a drag handle that also works from the keyboard, instead of the up and down buttons.
- The two-factor code is typed into six cells and accepts a paste with spaces and hyphens. Password fields have a show button, and a new API key is copied right away. Required fields have a star and `aria-required`.
- `ITK.ui.Tooltip`, the PrimeVue directive, is available to plugins.
- `ContentReader::redirect(string $path, ?string $query = null)` returns the redirect of the admin list for a request address as `{from, to, code}`, or `null`.
- `Itk\Cms\Media\MediaLibrary` is a public service with `import()` (a local file into the media library, the source file stays in place) and `list()`.
- The publish events of a page (`RecordPublishing`, `RecordPublished`) carry `previousUrl`: the address of the version's last saved publication before this one.

- `make admin-size` checks the first screen of the admin against a stored baseline. `make admin-npm-add` adds admin dependencies with exact versions.

### Fixed

- Text buttons and links of the admin that sit directly on the page background keep a readable contrast on every accent colour.
- Long file names are cut to 255 characters on upload instead of failing.

### Removed

- `ITK.ui.Modal`, `ITK.ui.ConfirmDialog`, the own `Drawer` and `Popover` of `ITK.ui`, and the admin classes `.btn`, `.alert`, `.chip`, `.sheet`.

## [0.3.0] - 2026-11-25

### Breaking changes

- The bundle requires the dependency versions it is tested with: Symfony 7.4.23 or newer in the 7.4 line, or Symfony 8.1.11 and newer, Doctrine ORM 3.8 and DBAL 4.6 or newer, Twig 3.31.1 or newer. Symfony 8.0 reached its end of life and is no longer supported. Older versions broke request delivery and Site Health. Follow [the upgrade steps](UPGRADE.md#upgrade-a-site): they update the dependencies together with the bundle.
- Twig functions `menu`, `settings`, `listing`, `media_url`, `media_srcset`, `media_width`, `media_ratio`, `page_url` and `render_sections` now use the `itk_` prefix. See [the migration command](UPGRADE.md#twig-functions).
- Admin requests and media lists take `page` and `perPage` and return a paginated object. Admin and MCP lists use creation-time and ID cursors for adjacent pages. See [UPGRADE.md](UPGRADE.md#030).
- Forms use a 1,000-character limit for fields without `max()`. Schema lint and Site status report those fields. MCP `request_get` reads up to 6,000 characters of each form value.
- Page templates grant Author access via `forAuthors()`. Media usage calls require a `Viewer`. Custom fields may opt into knowledge-base extraction via `PublicFieldInterface`.
- Singleton reads return initial values until the first explicit save. Collection fields with reserved metadata keys fail schema lint.
- `GET /admin/api/collections/{col}` always returns the paginated object `{ items, total, page, perPage, facets, metrics }`. Search, filters, status and translation selection apply before counting and pagination. Published versions with unpublished changes are included in the `draft` filter. Clients must read `items` and request further pages. See [UPGRADE.md](UPGRADE.md#030).
- `Mcp\AbstractMcpTool::locale()` is now non-static. Both `self::locale($args)` and `$this->locale($args)` work inside instance methods. Calls from a static context are no longer supported. See [UPGRADE.md](UPGRADE.md#030).
- Site settings groups cannot use the core keys `menus`, `redirects`, `seo`, `notifications`, `mail`, `bots`, `theme`, `languages`, `users`, `mcp` or `seo-files`. Rename the groups and update `set:<group>` permissions and field visibility references while retaining field keys. See [UPGRADE](UPGRADE.md#reserved-settings-groups).
- Public form JSON must be a flat object of up to 1000 scalar or null values. Arrays and nested objects return HTTP 422. The acceptance switch is controlled by the system notifications setting `itk:forms`. A site field named `forms` keeps its own value.
- The Photos editor adds `{src, alt}` objects. Existing URL strings remain valid. Site templates must support both shapes before editors add photos. See [UPGRADE](UPGRADE.md#other-changes).
- Removed the AI suggestions editor panel and the schema option `feature('ai')`. Update the site schema as described in [UPGRADE.md](UPGRADE.md#ai-suggestions).
- Row import in `itk:make:collection` was removed along with `--import` and `--publish`. The command ignores the JSON field `rows` and still generates a class from a table or a description. Move old site records with your own script when migrating the database dump. See [UPGRADE](UPGRADE.md#collection-row-import).
- The 0.3.0 database migrations are incompatible with 0.2.2 and include irreversible changes. A rollback requires the pre-upgrade database and uploads with the original matching deployment. See [UPGRADE](UPGRADE.md#rollback-to-022).
- Outstanding account links expire. Sites must configure `itk_cms.public_url`, clear legacy account mail jobs and request fresh links. Integrations starting a new request resend use `RequestQueue::enqueue(..., resend: true)` instead of dispatching a legacy `SendRequestNotification` directly. See [UPGRADE](UPGRADE.md#other-changes).

### Added

- Use `make` to start the development stack and run CI checks locally (`make help`). On `127.0.0.1`, `make up` uses 18021 for PostgreSQL and 18022 for Mailpit. `make admin-dev` and `make admin-mock` use 18023. Port 18020 is reserved for site HTTP. `make smoke-prod` uses 18028. See [CONTRIBUTING](CONTRIBUTING.md).
- `itk:requests:recover` triggers recovery of request delivery jobs and events. After checking a Telegram/MAX chat, `itk:requests:resolve <request> <telegram|max> <recipient> <sent|rejected>` records the result. `itk:requests:resend <request> --channel=<telegram|max>` continues delivery. For SMTP, use `itk:requests:mail:resolve <request> <recipient> <sent|rejected>` and, after a confirmed refusal, `itk:requests:resend <request> --channel=mail --recipient=<address>`. These mail recovery commands work without a failure transport. Mail resolution also prints the retry command when it finds a matching failed envelope.
- Added the code of conduct, issue and pull request templates, and a deployment and rollback guide with a production Compose file. See [DEPLOY.md](docs/DEPLOY.md).
- Site Health and `itk:doctor` report unreadable two-step sign-in keys and use the same GD/WebP check.
- `itk_cms.analytics.start` selects `auto` (default) or `manual` in site configuration. The browser API `window.itkAnalytics.start()` starts all configured counters, and `start(['ga'])` selects GA. Counter keys are `metrika` and `ga`. New starts dispatch the bubbling `itk-analytics:started` event on `document` with `detail.counters`. Repeated calls without new counters emit no event.
- Page and collection lists show translation status and open the selected version. Content editors, translated settings and menus have a language picker. The dashboard and collection counters cover all configured languages.
- Page and record history can show one language or all languages. `GET /admin/api/history/{kind}/{id}?scope=all` paginates across languages, and restoring a revision targets its own draft.
- `itk_cms.requests.max_body` sets the byte limit for public form submissions. `itk:install --password-file` reads the first administrator password from a mounted secret.
- Section types can declare the first screen with `firstScreen()`. Site-defined fields can implement `ValueValidatingFieldInterface`.
- Multilingual SEO emits reciprocal `hreflang` links, including `x-default` for an indexable main version. Published pages use their own canonical URL when none is set. The sitemap covers every indexable language version, and `llms.txt` groups pages by language. Both generated files refresh after committed page changes and revalidate with content ETags.
- `itk:doctor` checks language prefixes, home pages, missing translations in settings and menus, and overrides of generated crawler files.
- Public routes serve published language versions at addresses such as `/kk/about`.
- Twig pages expose `html_lang`, `og_locale` and `translations`. The last field lists published versions for a language switcher.
- `RecordTranslationAdded` and `RecordTranslationRemoved` extend `RecordEvent`, carry the operation locale and are dispatched after commit. Translation operations do not call object create/delete events or lifecycle hooks; removing a live translation still emits the unpublish events and hooks.
- Page and collection record translations can be created and deleted through the admin JSON API and the public `PageService` and `CollectionService` methods. A new translation is a draft copied from another language or filled with schema defaults. Deleting it preserves the other languages. The main and last versions cannot be deleted.
- `itk_cms.locales` configures content languages and their display names and metadata.
- The public `Itk\Cms\I18n\ContentLocales` service exposes the ordered language list, display names, prefixes and metadata.

### Changed

- The [public API reference](packages/cms/API.md) lists the supported PHP types. Internal types and `PageService` implementation methods carry `@internal` annotations.

- Record after-events expose the committed snapshot in `data.fields`, `data.meta` and `data.status`. Publishing reports the live version. Deleting reports the snapshot captured before removal.
- CI runs the PHP and Symfony matrix in Docker, covers PostgreSQL 16 and 17 and lowest dependencies, tests two random orders, and checks a clean Symfony install and the production Compose stack. The package split requires a successful CI run for the same commit.
- The Composer archive no longer includes development scripts.
- Today reads snapshots in batches and displays the latest eight new requests with a link to the whole list. Public listings read the relevant subtree and live collection records. The media warm command reads bounded batches and reuses variant generation.

- Analytics initialization uses one versioned external `defer` loader with `data-*` attributes. In `manual`, the bundle makes no provider requests or preliminary connections before `start()` and omits Metrika's `<noscript>` pixel. `auto` keeps that pixel. Verification meta tags remain available in both modes. Sites manage consent, persistence and reload after revocation, and must remove their direct analytics inserts before switching to `manual`. See [UPGRADE.md](UPGRADE.md#030).
- The default async transport retries request delivery after 60, 120 and 240 seconds. A manual resend of more than 20 parts per channel is queued and the admin panel confirms it.
- Admin and preview URLs use the Symfony Asset base path and CDN without the site's version or manifest. Standard Twig bundle overrides take priority.
- Admin integrations can manage delivery settings through `settings?scope=notifications`. Those settings are stored separately from site fields with the same name.
- Console and worker translations use the application's locale. CMS screens and recipient-specific emails retain their own locale.
- Domain settings are validated on save.
- IndexNow submits the affected paths for all configured languages. Critical CSS is generated for the published versions of those languages.
- Publishing or removing a translation refreshes the cached HTML and ETag of the other versions of the same page.
- On configured sites, live and preview templates translate text in the page's language. JSON-LD uses its HTML language tag.
- Public forms record the locale from `?locale=`, the same-origin referrer or the main language on configured sites. Form messages, including `429`, use the submission language when the bundle provides a translation. A stale or unsupported `?locale=` preserves a valid submission in the main language and logs a warning.
- On sites without `itk_cms.locales`, form messages now use the site's main language when the bundle provides a translation. Previously, `admin_locales` determined the message language.
- MCP load hooks run once per resource and language in each request.
- The admin API uses a shared language check and returns `422` for a code outside an explicitly configured list.
- On sites with several configured languages, page versions use their language's address prefix. The main language's addresses cannot start with another configured language's path segment.
- PHP and the admin editor use a shared Russian and Kazakh transliteration table when generating slugs.
- Republishing a page at the same address queues one IndexNow notification.

### Fixed

- The preview opens the field clicked inside a disclosure, including marked collection records and settings in the preview language. Each photo has its own editable alt text.
- Draft input survives a failed delete or a cancelled navigation. Escape closes the top dialog, destructive confirmations focus Cancel, and profile edits prompt before closing.
- Collection lists show load errors with Retry and disable tree moves when a parent is missing. Field errors are associated with their inputs. Media names and request form names wrap on narrow screens.
- Saving a page draft preserves the sitemap cache.

- Language links, crawler files, IndexNow and critical CSS include only versions whose addresses route to their language. Moving a multilingual version preserves any live page at its old address.
- An invalid public URL leaves public HTML and crawler routes usable. The doctor reports the invalid configuration.
- Generated canonical and `hreflang` URLs, the SEO address check, sitemap, crawler files, JSON-LD and IndexNow use the normalized `itk_cms.public_url` when valid and fall back to the configured `domain`. This is independent of the request host, scheme and port. Without site configuration, generated absolute SEO URLs are omitted.
- Single-language HTML cache validators also change when the configured SEO origin changes. Domain-only sitemaps normalize IDNs, host case and default ports in every language mode.
- The settings migration copies the effective values read by 0.2.2 into `itk:` without deleting or renaming the originals. Existing internal values take precedence. Flags retain their effective boolean meaning and routes retain numeric form keys, including `"0"`. The notifications API returns routes as JSON objects. SMTP settings are isolated from site fields named `mail`.
- SEO rule paths normalize percent-encoded text while preserving escaped separators such as `%2F`, `%3F` and `%23`. Migration `20261124120100` normalizes existing rules and preserves colliding rules with their IDs for operator review before traffic resumes.
- Canonical slash redirects preserve the original query string, including repeated parameters. The SEO address check applies the same routing and shows the canonical and rules for the URL's language.
- Site status lists form fields that lack an explicit limit. Long request retries retain per-channel outcomes across reloads and release failed channels for another retry.
- Malformed JSON in public forms returns a validation error. Oversized submissions return HTTP 413 before decoding.
- An existing SMTP setting with a password and disabled encryption reports how to restore mail delivery.
- Republish hooks receive the published snapshot. Page edits share title and URL validation, normalize SEO fields and detect cycles at any depth. Bulk deletion handles children first.
- Telegram and MAX retain accepted parts per recipient and keep the saved text through retries of an unfinished operation, including after a channel is disabled and re-enabled. A part left in `sending` waits for operator resolution. Retries skip accepted parts and can retry confirmed refusals. A manual retry after a complete refusal starts a new operation with fresh text.
- Telegram classifies delivery using the original POST. A 2xx response confirms acceptance only with `ok: true` and `result.message_id`. HTTP 4xx other than 408 and proven failures before sending are definite refusals. A 2xx with no valid confirmation, 408, 5xx and a lost response after sending remain uncertain. A later listener error cannot change the outcome of the original POST. An incompatible HTTP client decorator is refused before sending as a definite failure.
- SMTP request mail keeps per-recipient acceptance checkpoints. An uncertain recipient stays blocked until operator resolution. Old aggregate mail warnings remain open because 0.2.2 did not persist the complete historical recipient list. After verifying every historical destination, an operator can explicitly close an old aggregate warning with `itk:requests:mail:resolve <request> --legacy-checked`. Use historical delivery records to verify that list.
- For request email, compound SMTP transports try another server only after a confirmed refusal. A lost acknowledgement stops the compound send and records an uncertain outcome.
- Short retries and queue-failure updates for committed requests use one serialized connection for reservation and outcome, avoiding a lock against their own reservation in a caller transaction. Standard `messenger:failed:retry` reopens the current failed job while completed and superseded jobs stay closed. Live workers retain their delivery lock beyond lease expiry.
- Request notifications commit their queue intents in PostgreSQL with the request. A running Messenger worker recovers unpublished intents with their original job IDs.
- Delivery outcomes retain a pending event until its listeners succeed. Worker recovery and `itk:requests:recover` replay pending events without resending provider messages. Custom listeners must be idempotent.
- Delivery status is committed before dispatching its event. Parallel attempts for the same request and channel are serialized. The database deduplicates notifications, and history retention runs in the same flush as the new revision.
- Custom request dates and redirect lengths return validation errors. Redirects can match a query string. CSS strings and escapes survive critical stylesheet preparation.
- MCP stdio and workers reset request state. MCP logs a failed tool constructor, while other tools remain available. Messenger handlers work with named buses.
- The install, health and generator commands agree on upload checks, dotted transport names, field names and built-in types. Page creation dates have a stable database column.
- Knowledge indexing retries temporary database failures, follows changes to `noindex` and labels fragments with their actual field keys.

### Security

- `itk:schema:lint` warns about `canSee()` and `readonly()` on nested fields and identifies which fields need top-level placement.
- Settings history filters nested fields before describing changes and preserves current protected values during restore. New revisions record whether their values belong to site settings or internal notifications. Legacy notification revisions without that provenance are read-only and available only to a full administrator. Removed settings groups are read-only for a full administrator.
- Account links use a configured origin and can be consumed only once under a database lock. The Docker kit applies the `256k` body limit only to `/request/{form}` at nginx. Media uploads keep the `256m` nginx limit. Production PHP and worker services attach the Chromium seccomp profile derived from Docker Engine 27.5.1, including builds with critical CSS disabled.
- Collection actions require sign-in and permission. Blocking a user revokes their next admin request, and sign-in failures use the same public message. Two-step sign-in serializes verification and limits attempts per person.
- Queue jobs no longer carry rendered password links. The worker revokes each failed attempt's link.
- Saved SMTP passwords require TLS. Site status and `itk:doctor` warn when `MAILER_DSN` uses a password with optional TLS. Sensitive parameters and transport errors use credential redaction. The installer checks passwords of 10 to 200 characters, including passwords read from a mounted file.
- PHP and the admin editor reject control characters in HTML URLs. Critical CSS runs Chrome in its sandbox and restricts connections to the local render server. The search embedding cache is bounded.
- Token services reject unknown scopes.
- The editor and server agree on which rich-text URLs to keep. Stylesheets apply without an inline event handler when a CSP nonce is supplied.

## [0.2.2] - 2026-11-22

### Fixed

- A form value no longer loses the text after a `<`. Before, `<500`, `<XS` or `2<3` cut the value up to the next `>` or to its end, so an order could lose the rest of its list and the total. HTML tags are still removed: a lowercase element name with `name="value"` attributes. Any other `<` stays as text with a space after it (`<500` is saved as `< 500`). The space counts towards `max()`, and `pattern()` now sees the text that used to be dropped.

## [0.2.1] - 2026-11-22

### Fixed

- A form field with `max()` above 1000 no longer loses the text after 1001 characters. A value within `max()` is saved whole (as before, after trimming and removing tags), and `pattern()` checks all of it. A longer one gets the usual "field is too long" error, and no request is created. A field without `max()` still keeps the first 1001 characters without an error.
- A request too long for one Telegram or MAX message is sent as several messages in order, a second or more apart because of the rate limits of the messengers. Before, Telegram refused it and MAX cut it at 4000 characters. A request counts as delivered when every message has gone out. A retry starts from the first message, so a chat may show some messages twice.
- The request card shows a name, city or phone whole when it is longer than its database column (120, 120 and 32 characters). The list keeps the short values.

Restart the queue workers after the update: a running worker keeps the old code.

## [0.2.0] - 2026-11-15

### Added

- **Send to a messenger** for a request that never went there. A request that arrived before MAX or Telegram was connected now has a **Send to MAX** (or **Send to Telegram**) button in the request drawer. The request JSON has a new `sendable` field with the messengers that can take it now (not yet tried, connected, switched on and with a chat for the form). A failed messenger keeps **Send again**.

### Changed

- **Site status** shows a module that is not connected or switched off (Yandex Webmaster, Telegram, MAX, mail, IndexNow, analytics, critical CSS, knowledge base, MCP firewall) as a yellow **Not connected** instead of a green **Working**. The new `HealthResult::off()` status does not change the overall status or the exit code of `itk:doctor --ci`. The status `off` can now appear in `checks[].status` of the admin `health` API and in the lines of `itk:doctor`.
- The permission matrix of a role shows **Publish** as the first column.

### Fixed

- **Settings → Notifications** no longer refuses to save when the chat for the other forms is empty while Telegram or MAX is connected. The table now shows a yellow note that requests from forms without a chat will not reach the messenger. `SettingsService::save()` accepts such routes too.

### Removed

- `Content\SettingsService::routesError()`, which checked that a connected messenger had a chat for the other forms. The constructor of `SettingsService` no longer takes the `max` and `telegram` arguments. See the 0.2.0 notes in [UPGRADE.md](UPGRADE.md).

## [0.1.2] - 2026-11-22

### Fixed

- A form value no longer loses the text after a `<`. Before, `<500`, `<XS` or `2<3` cut the value up to the next `>` or to its end, so an order could lose the rest of its list and the total. HTML tags are still removed: a lowercase element name with `name="value"` attributes. Any other `<` stays as text with a space after it (`<500` is saved as `< 500`). The space counts towards `max()`, and `pattern()` now sees the text that used to be dropped.

## [0.1.1] - 2026-11-22

### Fixed

- A form field with `max()` above 1000 no longer loses the text after 1001 characters. A value within `max()` is saved whole (as before, after trimming and removing tags), and `pattern()` checks all of it. A longer one gets the usual "field is too long" error, and no request is created. A field without `max()` still keeps the first 1001 characters without an error.
- A request too long for one Telegram or MAX message is sent as several messages in order, a second or more apart because of the rate limits of the messengers. Before, Telegram refused it and MAX cut it at 4000 characters. A request counts as delivered when every message has gone out. A retry starts from the first message, so a chat may show some messages twice.
- The request card shows a name, city or phone whole when it is longer than its database column (120, 120 and 32 characters). The list keeps the short values.

Restart the queue workers after the update: a running worker keeps the old code.

## [0.1.0] - 2026-11-15

The first public release.

### Requirements

- PHP 8.3 or newer and Symfony 7.4, or PHP 8.4 or newer and Symfony 8.
- PostgreSQL 16 or newer with the pgvector extension 0.8 or newer. MySQL is not supported.
- Node only to build the admin panel from source or to generate critical CSS.

### Pages and sections

- Pages built from sections, with page templates, placement rules for the page tree, and a single H1 rule.
- Drafts with autosave, preview in the site templates, publishing, and unpublishing.
- Optimistic locking of drafts: if someone else saved the draft first, the server returns 409 and the admin panel lets the editor choose a version.
- ETag and 304 responses for published pages, and security headers on public routes.

### Collections

- Collections described in the schema or in resource classes, with fields, filters, sorting, search, and metrics.
- List views: table, cards, calendar, kanban board, and a drag-and-drop tree.
- Actions on rows, selections, the list, and the record form, with confirmation and input dialogs.
- Repeater fields with item titles, summaries, and duplication. Half-width fields and form sections.
- `itk_pages`, `itk_page`, and `itk_collection` Twig functions and `Content\ContentReader` for reading content in templates.

### Menus and settings

- Menus with areas and nesting depth defined in the schema.
- Settings groups from the schema, built-in site and analytics groups, and settings defined in code.
- Admin panel appearance: brand and accent colors and corner radius.

### Media

- A media library with folders, crops, and focus points.
- WebP and AVIF copies made on upload, and resized copies served on request.

### SEO

- SEO rules for any URL, redirects, and `sitemap.xml`.
- `/robots.txt` and `/llms.txt` served by the bundle and edited in **Settings → SEO**. A file in `public/` takes precedence.
- schema.org JSON-LD on live pages: `WebSite`, `Organization` or `LocalBusiness`, `BreadcrumbList`, and `BlogPosting`. Company fields in the site settings. The `Event\SchemaOrgGraph` event adds custom types.
- An AI search line on the site status screen and in `itk:doctor`. It warns when `robots.txt` blocks AI crawlers.

### Analytics and webmaster tools

- Yandex Metrika (with Webvisor), Google Analytics 4, and Yandex and Google verification meta tags, inserted into live pages from the settings. A counter already present in the layout is not added twice.
- Yandex Webmaster: connect once with an OAuth token. The bundle adds and verifies the site, submits `sitemap.xml`, and shows indexing data in the admin panel.
- IndexNow: when enabled, the queue worker reports published, moved, and removed pages to Yandex and Bing.

### Requests

- Form requests with a honeypot field and rate limiting, statuses, a board view, and resending.
- Notifications by e-mail, Telegram, and MAX. Telegram and MAX are optional, and each has its own delivery status.
- Telegram and MAX bot tokens can be set in **Settings → Bots**. They are stored encrypted and take effect without a restart.

### Users and access

- Users and roles with permissions per section, per action, and per page template.
- Two-step sign-in, password recovery by e-mail, and sign-in throttling.
- `itk:user:password` and `itk:user:reset-2fa` commands.

### History and trash

- Change history for pages, records, settings, and menus, with a diff and restore.
- A trash for deleted pages and records.
- In-app notifications.

### Performance

- A page cache for live pages. Publishing and other content changes show up immediately. The `itk_cache()` Twig function, the `X-ITK-Cache` header, and the `itk:cache:clear` command control it.
- Optional critical CSS: after publishing, the worker extracts the above-the-fold rules with `crittr`, and `{{ itk_stylesheets() }}` inlines them. Requires Node 22 or newer.

### AI

- A knowledge base on pgvector: a semantic search index of the published site text, kept up to date by the queue worker. Embeddings come from OpenAI. Off by default.
- An MCP server for AI assistants over HTTP (`/mcp`) and stdio (`itk:mcp`), with API tokens, scopes, and tool annotations. Sites can add their own tools.

### Operations

- A site status screen in the admin panel and the `itk:doctor` command. They check PHP, the database and pgvector, `APP_SECRET`, uploads, the queue, Telegram and MAX, analytics, IndexNow, Yandex Webmaster, AI search, critical CSS, and the knowledge base.
- `GET /healthz` for uptime checks.
- `itk:install` creates roles, default settings, the queue tables, the home page, and the first administrator. It is safe to run again.

### Admin panel

- A Vue 3 admin panel shipped prebuilt with the bundle.
- The interface in English, Russian, and Kazakh. Each user picks a language in **My profile**. The default comes from `itk_cms.admin_locale`.
- A configurable admin URL (`itk_cms.admin_path`).
- A plugin contract (`window.ITK`) for custom fields, screens, actions, widgets, and editor buttons, with TypeScript declarations.

### Developer tools

- `itk:make:*` generators for templates, sections, collections (also from a description or a database table), fields, settings, and admin plugins.
- `itk:schema:lint` and a strict template mode (`itk_cms.strict`).
- A Docker kit in `docker/`: PHP-FPM, nginx, a queue worker, PostgreSQL 17 with pgvector, and Mailpit, with development and production stages.
- Rules for an AI agent that builds a site on the bundle (`SITE-AGENTS.md`).

[0.7.0]: https://github.com/it-koval/cms/releases/tag/v0.7.0
[0.6.0]: https://github.com/it-koval/cms/releases/tag/v0.6.0
[0.5.0]: https://github.com/it-koval/cms/releases/tag/v0.5.0
[0.4.0]: https://github.com/it-koval/cms/releases/tag/v0.4.0
[0.3.0]: https://github.com/it-koval/cms/releases/tag/v0.3.0
[0.2.2]: https://github.com/it-koval/cms/releases/tag/v0.2.2
[0.2.1]: https://github.com/it-koval/cms/releases/tag/v0.2.1
[0.2.0]: https://github.com/it-koval/cms/releases/tag/v0.2.0
[0.1.2]: https://github.com/it-koval/cms/releases/tag/v0.1.2
[0.1.1]: https://github.com/it-koval/cms/releases/tag/v0.1.1
[0.1.0]: https://github.com/it-koval/cms/releases/tag/v0.1.0
