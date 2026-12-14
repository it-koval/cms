English | [Русский](SECURITY.ru.md)

# Security policy

## Supported versions

Security fixes go to the `main` branch and to the latest release. Before 1.0.0 only the latest minor line receives fixes.

## Report a vulnerability

Report vulnerabilities privately through GitHub Private Vulnerability Reporting. Open the **Security** tab of the [it-koval/cms](https://github.com/it-koval/cms) repository and select **Report a vulnerability**. Do not open a public issue or pull request for a security problem, and do not post it in discussions.

If the **Report a vulnerability** button is not available to you, open a public issue titled `Security: private contact requested` with no details of the problem: say only that you have a security report and want a private channel. A maintainer will reply in the issue and arrange a private way to continue. Never put details, a proof of concept or a secret into a public issue.

Include:

- what is affected (the admin panel, the JSON API, public pages, the MCP server, or the install commands) and the version or commit;
- how to reproduce the problem, ideally on the smallest site configuration that shows it;
- what an attacker gains.

We read every report, reply in the private advisory, and keep you informed about the fix. We do not promise response times before 1.0.0. When the fix is released, we credit you if you want.

## Scope

The bundle ships the admin panel, the JSON API under the admin URL, public routes (pages, form requests, `/healthz`, `/mcp`, `/sitemap.xml`, `/robots.txt`, `/llms.txt`, the IndexNow key file, and image copies), and console commands. Report problems in your site code, in Symfony, or in other dependencies to their maintainers. If the bundle configuration makes such a problem worse, tell us too.

## Security log

The bundle writes security events to the `itk_security` Monolog channel: sign-in (the password was accepted) and failed sign-in, password set and reset, two-step sign-in enabled, disabled, reset or failed, users invited, changed, blocked and removed, role changes, and AI assistant keys created and revoked. A line carries the event, the id of the person who acted (`actor`), the id of the person it concerns (`target`), the address of the request as an HMAC-SHA256 with the application secret (the same value as `ip_hash` of a request) and the source (`http` or `cli`). Passwords, keys, second-factor secrets and codes, e-mail addresses, names and raw addresses are never written. The bundle keeps nothing in the database: how long the lines live is set by the log storage of the site. We recommend at least 90 days. With the default production `fingers_crossed` handler these lines are dropped when the request has no error: give the channel its own handler (see the README, section «Security log»).
