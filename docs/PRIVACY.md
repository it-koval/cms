English | [Русский](PRIVACY.ru.md)

# Personal data in ITK CMS

What the core stores about people, where, for how long, how to delete it, and what leaves the server. This is a technical description, not legal advice: the retention period and the legal basis for storing requests are yours to decide.

## What the core stores

| Data | Where | Whose | Kept until |
|---|---|---|---|
| Name, phone, city and every other field of a form: `itk_request.name`, `phone`, `city` and `data` (JSON with all validated fields) | PostgreSQL | visitors | you delete the request |
| Private note of the staff: `itk_request.comment` | PostgreSQL | staff text about a visitor | with the request |
| Page the visitor was on: `itk_request.source_url` (the `Referer` header as it came, it can carry a query string) | PostgreSQL | visitors | with the request |
| Delivery state per messenger and, while a long delivery is in progress, the text being sent: `itk_request.channels` | PostgreSQL | visitors | with the request |
| Visitor IP address: **not stored**. Only `itk_request.ip_hash`, an HMAC-SHA256 of the address keyed with `APP_SECRET`. Nothing in the core reads it | PostgreSQL | visitors | with the request |
| Duplicate-submission hash: `itk_request.submit_hash`, an HMAC of the form, retry key, IP hash and request data, used to recognise a repeated submission within 24 hours. The value is irreversible: the original data cannot be recovered from it | PostgreSQL | visitors | with the request |
| Copy of a request in the bell of the admin (`itk_notification`: form, name, phone, city) | PostgreSQL | visitors | 90 days by default (`itk:notifications:prune`), or with the request |
| Messages waiting to be sent (`itk_request_queue`) | PostgreSQL | visitors | until sent, or with the request |
| Counter of form submissions per IP (rate limit, 10 per 15 minutes) | application cache | visitors | 15 minutes |
| Staff accounts: e-mail, name, password hash, two-factor secret, API token hashes, last sign-in time (`itk_user`, `itk_user_2fa`, `itk_api_token`) | PostgreSQL | staff | until you delete the user |
| Who changed what in the history (`itk_revision.user_id`, `user_name`) | PostgreSQL | staff | `itk:history:prune` |

The IP address is also written to the log when a sign-in with an MCP key is refused (`ApiTokenAuthenticator`). The web server in front of the site keeps its own access logs: the core does not control them.

About `ip_hash`: it cannot be turned back into an address, but anyone who has `APP_SECRET` can check a guessed address against it. Keep `APP_SECRET` secret; changing it makes the old hashes meaningless.

Forms accept no file uploads: a request holds text only.

## Delete one request

Admin, **Requests**, open the request, **Delete request**, confirm. It needs the **Delete** right in the **Requests** area. The built-in Administrator role has it; give it to other roles in **Settings, Users and roles**. The same API call is `DELETE /admin/api/requests/{id}`.

The deletion erases the request, its queued messages and its notifications in the bell. It cannot be undone.

To find the right request, search by phone (digits), name, city or form name. The search does not look inside other fields, such as an e-mail typed in a form. Narrow by date and form, then open the cards.

Copies the core cannot erase for you:

- messages already sent to Telegram or MAX chats: delete them in the messenger;
- e-mails already sent: the mailboxes of the recipients and the mail server;
- an e-mail still waiting in the Messenger transport, or lying in its failure transport (`messenger:failed:remove`): it keeps the text and will still be sent;
- database backups, until they are rotated out;
- web server and proxy logs.

## Delete old requests

```
php bin/console itk:requests:prune --days=365 --dry-run
php bin/console itk:requests:prune --days=365
```

`--days` is required: the core does not choose a retention period for you. The command deletes requests older than that, together with their bell notifications. It keeps requests whose delivery to a messenger failed and requests whose delivery is unfinished (still queued or in progress), so that nothing is lost unseen: resend or resolve them first. `--dry-run` only counts.

The core does not delete old requests on its own. In the Docker kit, uncomment the `itk:requests:prune` line in the `scheduler` service of `compose.prod.yaml` and set `--days`. Without Docker, run the same command from cron once a day. Details of cron and the other prune commands: [README, Console commands](../packages/cms/README.md#console-commands).

## What leaves the server

- **Telegram and MAX.** The text of every request (form, name, phone, city, message) is sent to the chats you set up, through the bots. Their privacy rules apply there.
- **E-mail.** If you set addresses for a form, the same text goes to them through your SMTP server.
- **Analytics.** Yandex Metrika (and its optional Webvisor, which records visits) and Google Analytics load on public pages only when you enter their IDs in the settings. The core adds no banner for consent: that is up to the site (see `itk_cms.analytics.start`).
- **AI assistants through MCP.** A key with the `requests` scope lets the assistant read requests. Give that scope only where you accept that.
- **Search engines.** IndexNow receives page addresses. Yandex Webmaster receives the site and sitemap addresses. Neither receives visitor data.
- **Knowledge base.** If you enable it, the text of pages goes to the embedding service you configured. Requests are not indexed.
