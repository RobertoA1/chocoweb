import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadEnv, parseEnv } from '../server/env.js';

test('parseEnv lee NOMBRE=valor, comillas, export y comentarios', () => {
  const text = [
    '# Variables del evento',
    'CONTROL_PASSWORD=cacao 2026',
    'export PORT=3100',
    'PUBLIC_URL="https://chocoweb.example # no es un comentario"',
    "NOTA='con \\n literal'",
    'FRASE="una\\nlínea nueva"',
    'CON_COMENTARIO=valor # esto sí es un comentario',
    'VACIA=',
    '',
    'esto no es una variable',
    '1MALA=x',
  ].join('\r\n');
  assert.deepEqual(parseEnv(text), {
    CONTROL_PASSWORD: 'cacao 2026',
    PORT: '3100',
    PUBLIC_URL: 'https://chocoweb.example # no es un comentario',
    NOTA: 'con \\n literal',
    FRASE: 'una\nlínea nueva',
    CON_COMENTARIO: 'valor',
    VACIA: '',
  });
  assert.deepEqual(parseEnv('﻿A=1'), { A: '1' }, 'tolera la marca de orden de bytes');
  assert.deepEqual(parseEnv(undefined), {});
});

test('loadEnv no pisa el entorno ni las variables en blanco, y no falla si no hay archivo', () => {
  const dir = mkdtempSync(join(tmpdir(), 'chocoweb-env-'));
  const file = join(dir, '.env');
  writeFileSync(file, 'UNO=archivo\nDOS=archivo\nTRES=\nCUATRO=4\n');
  const env = { DOS: 'terminal' };
  assert.deepEqual(loadEnv({ file, env }), ['UNO', 'CUATRO']);
  assert.deepEqual(env, { DOS: 'terminal', UNO: 'archivo', CUATRO: '4' });
  const none = {};
  assert.deepEqual(loadEnv({ file: join(dir, 'no-existe'), env: none }), []);
  assert.deepEqual(none, {});
});

test('googleRedirect: GOOGLE_REDIRECT_URI manda, luego PUBLIC_URL, luego localhost con el puerto', async () => {
  const { googleRedirect } = await import('../server/player-auth.js');
  assert.deepEqual(googleRedirect({ GOOGLE_REDIRECT_URI: 'http://localhost:4000/jugador/google/retorno', PUBLIC_URL: 'https://x.app' }, 3000),
    { uri: 'http://localhost:4000/jugador/google/retorno', source: 'GOOGLE_REDIRECT_URI' });
  assert.deepEqual(googleRedirect({ PUBLIC_URL: 'https://x.app/' }, 3000),
    { uri: 'https://x.app/jugador/google/retorno', source: 'PUBLIC_URL' });
  assert.deepEqual(googleRedirect({}, 3100),
    { uri: 'http://localhost:3100/jugador/google/retorno', source: 'localhost' });
});
