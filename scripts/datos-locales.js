import { copyFileSync, constants, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnv } from '../server/env.js';

loadEnv();

const defaultDir = fileURLToPath(new URL('../data/', import.meta.url));
const dir = resolve(process.env.DATA_DIR || defaultDir);
const live = join(dir, 'state.json');
const backups = join(dir, 'respaldos');
const [command, name] = process.argv.slice(2);

function backup() {
  mkdirSync(backups, { recursive: true });
  const saved = join(backups, 'estado-' + new Date().toISOString().replaceAll(':', '-') + '.json');
  copyFileSync(live, saved, constants.COPYFILE_EXCL);
  return saved;
}

function swap(json) {
  mkdirSync(dir, { recursive: true });
  const path = join(dir, 'state-' + process.pid + '.tmp');
  writeFileSync(path, json, { flag: 'wx' });
  renameSync(path, live);
}

if (command === 'limpiar') {
  const original = JSON.parse(readFileSync(live, 'utf8'));
  const next = {
    ...original,
    rev: (original.rev ?? 0) + 1,
    controlRev: (original.controlRev ?? original.rev ?? 0) + 1,
    meta: { ...original.meta, sample: false },
    event: { ...original.event, startsAt: null },
    scene: 'contador',
    participants: [],
    itinerary: { current: -1, items: [] },
    games: original.games.map((game) => ({ ...game, played: false })),
    prizes: original.prizes.map(({ revealedAt, ...prize }) => ({ ...prize, revealed: false })),
    selectedPrizeId: null,
    selectedPrizeWinnerSide: null,
    draft: null,
    draw: null,
    log: [],
    markets: [],
    leaderboard: { ...original.leaderboard, fromResult: false },
  };
  delete next.prizeRevealAt;
  const saved = backup();
  swap(JSON.stringify(next));
  console.log('Respaldo guardado en ' + saved);
  console.log(`Participantes: 0. Actividades conservadas: ${next.games.length}. Premios conservados: ${next.prizes.length}.`);
} else if (command === 'restaurar' && /^estado-[\dTZ.-]+\.json$/.test(name ?? '')) {
  const document = readFileSync(join(backups, name), 'utf8');
  const restored = JSON.parse(document);
  if (!Array.isArray(restored.participants) || !Array.isArray(restored.games) || !Array.isArray(restored.prizes)) {
    throw new Error('El respaldo no contiene un estado de Chocoweb.');
  }
  if (existsSync(live)) console.log('Respaldo del estado reemplazado en ' + backup());
  swap(document);
  console.log('Estado restaurado desde ' + name);
} else {
  console.error('Uso: node scripts/datos-locales.js limpiar | restaurar estado-….json');
  process.exitCode = 1;
}

