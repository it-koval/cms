import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const conf = readFileSync(new URL('../../docker/nginx/default.conf', import.meta.url), 'utf8');

function block(text, header) {
    const start = text.indexOf(header);
    assert.notEqual(start, -1, `Missing block: ${header}`);
    const open = text.indexOf('{', start + header.length);
    assert.notEqual(open, -1, `Missing opening brace: ${header}`);
    let depth = 1;
    for (let i = open + 1; i < text.length; ++i) {
        if (text[i] === '{') ++depth;
        if (text[i] === '}' && --depth === 0) return text.slice(open + 1, i);
    }
    assert.fail(`Missing closing brace: ${header}`);
}

test('the server limit is moderate and only media upload, /mcp and /request/{form} differ', () => {
    assert.match(conf, /^\s{4}client_max_body_size 8m;$/m);
    for (const [header, limit] of [
        ['location = /mcp', '64m'],
        ['location ~ ^(?:/[^/]+)*/api/media/?$', '256m'],
    ]) {
        const location = block(conf, header);
        assert.ok(location.includes(`client_max_body_size ${limit};`));
        assert.ok(location.includes('rewrite ^ /index.php break;'));
        assert.ok(location.includes('fastcgi_pass $php_upstream;'));
    }
    assert.ok(block(conf, 'location ~ ^/request/[A-Za-z0-9][A-Za-z0-9_-]*$').includes('client_max_body_size 256k;'));
    assert.equal((conf.match(/256m/g) ?? []).length, 1);
    assert.equal((conf.match(/64m/g) ?? []).length, 1);
});

test('the media route regex matches the upload route under any admin prefix only', () => {
    const header = conf.match(/^\s*location ~ (\S*\/api\/media\S*) \{$/m);
    assert.ok(header, 'Missing media upload location');
    const route = new RegExp(header[1]);
    for (const path of ['/api/media', '/admin/api/media', '/cp/admin/api/media', '/admin/api/media/']) {
        assert.ok(route.test(path), path);
    }
    for (const path of ['/admin/api/media/move', '/admin/api/media/abc', '/admin/api/mediax', '/api/medias', '/admin/api/settings']) {
        assert.ok(!route.test(path), path);
    }
});

test('server_tokens off and client timeouts are set on the server', () => {
    const server = block(conf, 'server');
    for (const directive of ['server_tokens off;', 'client_header_timeout 15s;', 'client_body_timeout 30s;', 'fastcgi_connect_timeout 5s;', 'fastcgi_read_timeout 300;']) {
        assert.ok(server.includes(`\n    ${directive}\n`), directive);
    }
});

test('dotfiles are refused except .well-known', () => {
    const header = conf.match(/^\s*location ~ (\/\\\.\(\?!well-known\S*) \{$/m);
    assert.ok(header, 'Missing dotfile location');
    const dotfile = new RegExp(header[1]);
    for (const path of ['/.env', '/.git/config', '/a/.htaccess']) assert.ok(dotfile.test(path), path);
    for (const path of ['/.well-known/acme-challenge/x', '/.well-known', '/a.b/c', '/uploads/media/_v/w640/a.webp']) {
        assert.ok(!dotfile.test(path), path);
    }
    assert.ok(block(conf, `location ~ ${header[1]}`).includes('return 404;'));
    const index = conf.indexOf(`location ~ ${header[1]}`);
    for (const later of ['location ~* "^/build/', 'location ~* \\.(?:ico']) {
        assert.ok(conf.indexOf(later) > index, later);
    }
});

test('frame variants expire in a day and plain widths in a year', () => {
    const map = block(conf, 'map $uri $itk_variant_expires');
    assert.match(map, /^\s*default 1y;$/m);
    const entry = map.match(/^\s*~(\S+) (\S+);$/m);
    assert.ok(entry, 'Missing frame variant expiry');
    assert.equal(entry[2], '1d');
    const frame = new RegExp(entry[1]);
    for (const path of ['/uploads/media/_v/w640-r16x9/2026/12/a.webp', '/uploads/media/_v/w1200-r4x3/a.avif']) {
        assert.ok(frame.test(path), path);
    }
    for (const path of ['/uploads/media/_v/w640/2026/12/a.webp', '/uploads/media/_v/w640/2026/12/a-r16x9.webp', '/uploads/media/_v/w640-r16x9']) {
        assert.ok(!frame.test(path), path);
    }
    const variants = block(conf, 'location ^~ /uploads/media/_v/');
    assert.ok(variants.includes('expires $itk_variant_expires;'));
    assert.ok(!variants.includes('expires 1y;'));
});
