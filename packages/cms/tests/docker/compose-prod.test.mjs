import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const prod = readFileSync(new URL('../../docker/compose.prod.yaml', import.meta.url), 'utf8');
const dev = readFileSync(new URL('../../docker/compose.yaml', import.meta.url), 'utf8');

test('both compose files trust private ranges by default and let an empty value switch it off', () => {
    for (const conf of [prod, dev]) {
        assert.match(conf, /^\s+SYMFONY_TRUSTED_PROXIES: \$\{SYMFONY_TRUSTED_PROXIES-private_ranges\}$/m);
    }
});

test('the scheduler runs the three prune jobs daily and has no health check', () => {
    const scheduler = prod.match(/^  scheduler:\n([\s\S]*?)^  database:/m);
    assert.ok(scheduler, 'Missing scheduler service before database');
    for (const setting of ['itk:history:prune', 'itk:notifications:prune', 'cache:pool:prune', 'sleep 86400', 'disable: true']) {
        assert.ok(scheduler[1].includes(setting), setting);
    }
    assert.ok(!scheduler[1].includes('messenger:consume'));
    for (const line of scheduler[1].split('\n').filter(line => line.includes('itk:requests:prune'))) {
        assert.match(line, /^\s*#/);
    }
});

test('the worker still consumes every transport', () => {
    const worker = prod.match(/^  worker:\n([\s\S]*?)(?=^  [a-z]+:)/m);
    assert.ok(worker, 'Missing worker service');
    for (const transport of ['async', 'critical_css', 'knowledge_base']) assert.ok(worker[1].includes(`"${transport}"`), transport);
});
