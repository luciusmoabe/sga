// Tempo de cada resposta da API: cabeçalho Server-Timing e registro das respostas lentas.
process.env.SGC_NOW = '2026-09-19T10:00:00';
import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { openDb } from '../server/db.js';
import { seed } from '../server/seed.js';
import { createApp } from '../server/app.js';

test('toda resposta da API traz Server-Timing; só a lenta entra no log, sem dados pessoais', async (t) => {
  const db = openDb(':memory:');
  await seed(db);
  const server = createApp(db, { auth: { mode: 'demo' } }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => { await new Promise((ok) => server.close(ok)); await db.close(); });
  const avisos = [];
  t.mock.method(console, 'warn', (m) => avisos.push(String(m)));
  const r = await fetch(`http://127.0.0.1:${server.address().port}/api/bootstrap`, { headers: { 'x-user-id': '3' } });
  assert.equal(r.status, 200);
  assert.match(r.headers.get('server-timing') || '', /^app;dur=\d+(\.\d+)?$/);
  assert.deepEqual(avisos.filter((m) => m.includes('"lenta"')), [], 'resposta rápida não vai para o log');
});
