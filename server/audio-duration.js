// Cuánto dura un archivo de audio, leído de sus propias cabeceras (sin decodificarlo ni depender de ffmpeg).
//
// Hace falta en el servidor porque la cola de la música de fondo (ver public/js/song.js) cuenta cuándo termina cada
// canción para empezar la siguiente 2 s antes: todas las pantallas deben usar el mismo número, y el que da cada
// navegador con un mp3 sin cabecera de tamaño puede diferir entre uno y otro.
//
// Formatos: mp3 (se recorren los cuadros), wav, ogg (vorbis y opus, también .oga y .opus), flac, m4a/mp4 y aac (ADTS).
// Lo que no entienda (webm, un mp3 dañado) devuelve null: esa canción da vueltas y no avanza sola.

const u16 = (b, o) => b.readUInt16LE(o);
const u32 = (b, o) => b.readUInt32LE(o);
const ascii = (b, o, n) => b.toString('latin1', o, o + n);
const round = (seconds) => (Number.isFinite(seconds) && seconds > 0 ? Math.round(seconds * 1000) / 1000 : null);

// ---- mp3 ----

const MP3_BITRATES = {
  // [versión MPEG1 | MPEG2 y 2.5][capa] en kbit/s, índice 0 = libre (no se soporta) y 15 = inválido
  v1: { 1: [0, 32, 64, 96, 128, 160, 192, 224, 256, 288, 320, 352, 384, 416, 448], 2: [0, 32, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384], 3: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320] },
  v2: { 1: [0, 32, 48, 56, 64, 80, 96, 112, 128, 144, 160, 176, 192, 224, 256], 2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160], 3: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160] },
};
const MP3_RATES = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };

// Cabecera de un cuadro mpeg en `o`, o null si ahí no hay una válida.
function mp3Header(b, o) {
  if (o + 4 > b.length || b[o] !== 0xff || (b[o + 1] & 0xe0) !== 0xe0) return null;
  const version = (b[o + 1] >> 3) & 3; // 3 = MPEG1, 2 = MPEG2, 0 = MPEG2.5, 1 = reservado
  const layer = 4 - ((b[o + 1] >> 1) & 3); // 1, 2 o 3 (0 = reservado)
  const bitrateIndex = b[o + 2] >> 4;
  const rateIndex = (b[o + 2] >> 2) & 3;
  if (version === 1 || layer === 4 || bitrateIndex === 0 || bitrateIndex === 15 || rateIndex === 3) return null;
  const bitrate = MP3_BITRATES[version === 3 ? 'v1' : 'v2'][layer][bitrateIndex] * 1000;
  const rate = MP3_RATES[version][rateIndex];
  const padding = (b[o + 2] >> 1) & 1;
  const samples = layer === 1 ? 384 : layer === 3 && version !== 3 ? 576 : 1152;
  const length = layer === 1
    ? (Math.floor((12 * bitrate) / rate) + padding) * 4
    : Math.floor(((layer === 3 && version !== 3 ? 72 : 144) * bitrate) / rate) + padding;
  const mono = (b[o + 3] >> 6) === 3;
  const crc = (b[o + 1] & 1) === 0;
  return { version, layer, rate, samples, length, mono, crc };
}

// ¿Es el cuadro de información (Xing, Info o VBRI) que algunos codificadores ponen al principio? No es audio.
function mp3IsInfoFrame(b, o, h) {
  const side = h.version === 3 ? (h.mono ? 17 : 32) : h.mono ? 9 : 17;
  const at = o + 4 + (h.crc ? 2 : 0) + side;
  const tag = at + 4 <= b.length ? ascii(b, at, 4) : '';
  return tag === 'Xing' || tag === 'Info' || (o + 36 + 4 <= b.length && ascii(b, o + 36, 4) === 'VBRI');
}

function mp3Duration(b) {
  let pos = 0;
  if (b.length >= 10 && ascii(b, 0, 3) === 'ID3') {
    const size = ((b[6] & 0x7f) << 21) | ((b[7] & 0x7f) << 14) | ((b[8] & 0x7f) << 7) | (b[9] & 0x7f);
    pos = 10 + size + (b[5] & 0x10 ? 10 : 0);
  }
  let seconds = 0;
  let frames = 0;
  let synced = false;
  while (pos + 4 <= b.length) {
    const h = mp3Header(b, pos);
    // Tras un hueco (o al principio) un cuadro solo cuenta si el siguiente también es válido: así no se toma por
    // cuadro una casualidad dentro de una etiqueta o de un trozo dañado.
    const fits = h && pos + h.length <= b.length && (synced || pos + h.length + 4 > b.length || mp3Header(b, pos + h.length));
    if (!fits) {
      if (ascii(b, pos, 3) === 'TAG' && b.length - pos === 128) break; // etiqueta ID3v1 del final
      synced = false;
      pos += 1;
      continue;
    }
    if (!(frames === 0 && mp3IsInfoFrame(b, pos, h))) {
      seconds += h.samples / h.rate;
      frames += 1;
    }
    synced = true;
    pos += h.length;
  }
  return frames >= 3 ? seconds : null; // un par de cuadros sueltos es una casualidad, no una canción
}

// ---- aac suelto (ADTS) ----

const ADTS_RATES = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350];

function adtsDuration(b) {
  let pos = 0;
  let seconds = 0;
  let frames = 0;
  while (pos + 7 <= b.length) {
    if (b[pos] !== 0xff || (b[pos + 1] & 0xf6) !== 0xf0) {
      if (frames === 0) { pos += 1; continue; }
      break;
    }
    const rate = ADTS_RATES[(b[pos + 2] >> 2) & 0xf];
    const length = ((b[pos + 3] & 3) << 11) | (b[pos + 4] << 3) | (b[pos + 5] >> 5);
    if (!rate || length < 7) break;
    seconds += 1024 / rate;
    frames += 1;
    pos += length;
  }
  return frames > 0 ? seconds : null;
}

// ---- wav ----

function wavDuration(b) {
  let pos = 12;
  let byteRate = 0;
  while (pos + 8 <= b.length) {
    const id = ascii(b, pos, 4);
    const size = u32(b, pos + 4);
    if (id === 'fmt ' && pos + 8 + 12 <= b.length) byteRate = u32(b, pos + 16);
    if (id === 'data') {
      const available = b.length - (pos + 8);
      const bytes = size === 0 || size === 0xffffffff || size > available ? available : size;
      return byteRate > 0 ? bytes / byteRate : null;
    }
    pos += 8 + size + (size % 2);
  }
  return null;
}

// ---- ogg (vorbis y opus) ----

function oggDuration(b) {
  if (b.length < 28 || ascii(b, 0, 4) !== 'OggS') return null;
  const segments = b[26];
  const first = 27 + segments;
  let rate = 0;
  let skip = 0;
  if (ascii(b, first, 8) === 'OpusHead') {
    rate = 48000;
    skip = u16(b, first + 10);
  } else if (b[first] === 1 && ascii(b, first + 1, 6) === 'vorbis') {
    rate = u32(b, first + 12);
  } else {
    return null;
  }
  // El final de la cuenta está en la «posición de granulo» de la última página que la trae.
  const from = Math.max(0, b.length - 70_000);
  for (let at = b.lastIndexOf('OggS', b.length - 14, 'latin1'); at >= from && at >= 0; at = at > 0 ? b.lastIndexOf('OggS', at - 1, 'latin1') : -1) {
    const low = u32(b, at + 6);
    const high = u32(b, at + 10);
    if (low === 0xffffffff && high === 0xffffffff) continue; // esta página no cierra ningún paquete
    const granule = high * 2 ** 32 + low;
    return rate ? Math.max(0, granule - skip) / rate : null;
  }
  return null;
}

// ---- flac ----

function flacDuration(b) {
  if (b.length < 42 || ascii(b, 0, 4) !== 'fLaC' || (b[4] & 0x7f) !== 0) return null;
  const o = 8; // STREAMINFO empieza tras la marca y la cabecera del primer bloque
  const rate = (b[o + 10] << 12) | (b[o + 11] << 4) | (b[o + 12] >> 4);
  const total = (b[o + 13] & 0x0f) * 2 ** 32 + b.readUInt32BE(o + 14);
  return rate > 0 && total > 0 ? total / rate : null;
}

// ---- mp4 / m4a ----

function mp4Atoms(b, start, end) {
  const out = [];
  let pos = start;
  while (pos + 8 <= end) {
    let size = b.readUInt32BE(pos);
    const type = ascii(b, pos + 4, 4);
    let header = 8;
    if (size === 1 && pos + 16 <= end) {
      size = Number(b.readBigUInt64BE(pos + 8));
      header = 16;
    } else if (size === 0) {
      size = end - pos;
    }
    if (size < header || pos + size > end) break;
    out.push({ type, start: pos + header, end: pos + size });
    pos += size;
  }
  return out;
}

function mp4Duration(b) {
  const moov = mp4Atoms(b, 0, b.length).find((atom) => atom.type === 'moov');
  const mvhd = moov && mp4Atoms(b, moov.start, moov.end).find((atom) => atom.type === 'mvhd');
  if (!mvhd) return null;
  const o = mvhd.start;
  const version = b[o];
  const scale = version === 1 ? b.readUInt32BE(o + 20) : b.readUInt32BE(o + 12);
  const ticks = version === 1 ? Number(b.readBigUInt64BE(o + 24)) : b.readUInt32BE(o + 16);
  return scale > 0 ? ticks / scale : null;
}

// ---- entrada ----

// Segundos que dura el audio de `buffer` (sin redondear a nada raro: milésimas), o null si no se puede saber.
// `name` solo ayuda a desempatar un aac suelto de un mp3.
export function audioDuration(buffer, name = '') {
  const b = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  try {
    let seconds = null;
    if (b.length >= 12 && ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WAVE') seconds = wavDuration(b);
    else if (ascii(b, 0, 4) === 'OggS') seconds = oggDuration(b);
    else if (ascii(b, 0, 4) === 'fLaC') seconds = flacDuration(b);
    else if (b.length >= 12 && ascii(b, 4, 4) === 'ftyp') seconds = mp4Duration(b);
    else if (b.length >= 4 && b.readUInt32BE(0) === 0x1a45dfa3) seconds = null; // webm/matroska: su duración está en un formato que no se lee aquí
    else if (/\.aac$/iu.test(name)) seconds = adtsDuration(b) ?? mp3Duration(b);
    else seconds = mp3Duration(b) ?? adtsDuration(b);
    return round(seconds);
  } catch {
    return null; // un archivo cortado a la mitad no debe tumbar la lista
  }
}
