import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { CmdError, Store } from '../server/store.js';
import { createSupabase, PHOTO_KEY, PHOTO_LIMIT, PHOTO_TYPES } from '../server/supabase.js';
import { loadEnv } from '../server/env.js';

loadEnv();

const [command, path = join(process.env.DATA_DIR || 'data', 'state.json')] = process.argv.slice(2);

try {
  if (command !== 'importar') throw new CmdError('Uso: node scripts/supabase.js importar [ruta a state.json]');
  const supabase = createSupabase({
    url: process.env.SUPABASE_URL, key: process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY,
  });
  if (await supabase.read()) throw new CmdError('Supabase ya tiene un evento. La importación solo se hace sobre una base vacía.');
  const source = resolve(path);
  const data = JSON.parse(readFileSync(source, 'utf8'));
  if (!Number.isInteger(data.v) || !Array.isArray(data.prizes) || !Array.isArray(data.participants) || !Array.isArray(data.games)) {
    throw new CmdError('El archivo no contiene un estado de Chocoweb.');
  }
  const store = new Store({ initialState: data, timers: false });
  const photos = new Set(store.state.prizes.flatMap((prize) => [prize.winnerImage, prize.runnerUpImage]).filter(Boolean));
  const images = Object.fromEntries(Object.entries(PHOTO_TYPES).map(([mime, ext]) => [ext, mime]));
  for (const photo of photos) {
    if (!PHOTO_KEY.test(photo)) throw new CmdError('El estado contiene una ruta de foto no válida.');
    const bytes = readFileSync(join(dirname(source), 'premios-img', photo));
    if (bytes.length > PHOTO_LIMIT) throw new CmdError('Una foto supera 8 MB.');
    const present = await supabase.download(photo, 'bytes=0-0');
    if (present) await present.body?.cancel();
    else await supabase.upload(photo, bytes, images[photo.split('.').at(-1)]);
  }
  if (!await supabase.insert(store.state)) throw new CmdError('Otro proceso creó el evento. Se conservó el estado de Supabase.');
  console.log(`Importado: ${store.state.participants.length} participantes, ${store.state.games.length} actividades, ${store.state.prizes.length} premios y ${photos.size} fotos.`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
