// Lee el archivo .env de la raíz del proyecto y pone sus variables en process.env.
//
// Es opcional (si no existe no pasa nada) y nunca pisa lo que ya viene del entorno: una variable puesta en la
// terminal o en el servidor de despliegue gana sobre el archivo. Solo lo usan `npm start`, `npm run dev` y los scripts;
// las pruebas y la función de Vercel no lo leen (Vercel entrega sus variables por su cuenta).
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ENV_FILE = join(dirname(fileURLToPath(import.meta.url)), '..', '.env');

// Formato: `NOMBRE=valor` por línea. Se aceptan `export NOMBRE=valor`, comillas simples o dobles (las dobles entienden
// \n), líneas en blanco y comentarios con #. En un valor sin comillas, ` #` empieza un comentario.
export function parseEnv(text) {
  const out = {};
  for (const raw of String(text ?? '').replace(/^\uFEFF/u, '').split(/\r?\n/u)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const match = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_.-]*)\s*=\s*(.*)$/u.exec(line);
    if (!match) continue;
    const [, key, rest] = match;
    const quote = rest[0];
    let value;
    if ((quote === '"' || quote === "'") && rest.indexOf(quote, 1) > 0) {
      const end = rest.indexOf(quote, 1);
      value = rest.slice(1, end);
      if (quote === '"') value = value.replace(/\\n/gu, '\n').replace(/\\r/gu, '\r').replace(/\\t/gu, '\t').replace(/\\(["\\])/gu, '$1');
    } else {
      value = rest.replace(/\s+#.*$/u, '').trim();
    }
    out[key] = value;
  }
  return out;
}

// Devuelve los nombres de las variables que cargó (las que ya existían en el entorno o venían en blanco no cuentan).
export function loadEnv({ file = ENV_FILE, env = process.env } = {}) {
  if (!existsSync(file)) return [];
  let values;
  try {
    values = parseEnv(readFileSync(file, 'utf8'));
  } catch (err) {
    console.warn(`[chocoweb] No pude leer ${file}: ${err.message}`);
    return [];
  }
  const loaded = [];
  for (const [key, value] of Object.entries(values)) {
    if (value === '' || env[key] !== undefined) continue; // `NOMBRE=` en blanco es «sin definir»
    env[key] = value;
    loaded.push(key);
  }
  return loaded;
}
