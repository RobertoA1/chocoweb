import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { audioDuration } from '../server/audio-duration.js';
import { listTracks } from '../server/music.js';

// Archivos armados a mano, byte a byte: lo justo de cada formato para que su cabecera diga cuánto dura.

function wav(seconds, rate = 8000) {
  const bytes = Math.round(seconds * rate * 2);
  const head = Buffer.alloc(44);
  head.write('RIFF', 0, 'latin1');
  head.writeUInt32LE(36 + bytes, 4);
  head.write('WAVEfmt ', 8, 'latin1');
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20); // PCM
  head.writeUInt16LE(1, 22); // mono
  head.writeUInt32LE(rate, 24);
  head.writeUInt32LE(rate * 2, 28); // bytes por segundo
  head.writeUInt16LE(2, 32);
  head.writeUInt16LE(16, 34);
  head.write('data', 36, 'latin1');
  head.writeUInt32LE(bytes, 40);
  return Buffer.concat([head, Buffer.alloc(bytes)]);
}

// MPEG1 capa III, 128 kbit/s, 44,1 kHz, estéreo: cuadros de 417 bytes y 1152 muestras.
function mp3Frame() {
  const frame = Buffer.alloc(417);
  frame.set([0xff, 0xfb, 0x90, 0x00]);
  return frame;
}

function mp3({ frames, id3 = false, info = false, tag = false }) {
  const parts = [];
  if (id3) {
    const head = Buffer.alloc(10 + 300);
    head.write('ID3', 0, 'latin1');
    head[3] = 3;
    head[8] = 0x02; // tamaño sincroseguro: 0x02 << 7 = 256
    head[9] = 0x2c; // + 44 = 300 bytes de etiqueta
    parts.push(head);
  }
  if (info) {
    const frame = mp3Frame();
    frame.write('Info', 36, 'latin1');
    parts.push(frame);
  }
  for (let i = 0; i < frames; i++) parts.push(mp3Frame());
  if (tag) {
    const end = Buffer.alloc(128);
    end.write('TAG', 0, 'latin1');
    parts.push(end);
  }
  return Buffer.concat(parts);
}

function oggPage({ type, granule, data = Buffer.alloc(0) }) {
  const page = Buffer.alloc(27 + (data.length ? 1 : 0));
  page.write('OggS', 0, 'latin1');
  page[5] = type;
  page.writeBigUInt64LE(BigInt(granule), 6);
  page[26] = data.length ? 1 : 0;
  if (data.length) page[27] = data.length;
  return Buffer.concat([page, data]);
}

function vorbis(seconds, rate = 44100) {
  const id = Buffer.alloc(30);
  id[0] = 1;
  id.write('vorbis', 1, 'latin1');
  id.writeUInt32LE(rate, 12);
  return Buffer.concat([oggPage({ type: 2, granule: 0, data: id }), oggPage({ type: 0, granule: 1000 }), oggPage({ type: 4, granule: Math.round(seconds * rate) })]);
}

function opus(seconds, preSkip = 312) {
  const id = Buffer.alloc(19);
  id.write('OpusHead', 0, 'latin1');
  id[8] = 1;
  id.writeUInt16LE(preSkip, 10);
  id.writeUInt32LE(44100, 12);
  return Buffer.concat([oggPage({ type: 2, granule: 0, data: id }), oggPage({ type: 4, granule: Math.round(seconds * 48000) + preSkip })]);
}

function flac(seconds, rate = 44100) {
  const body = Buffer.alloc(4 + 4 + 34);
  body.write('fLaC', 0, 'latin1');
  body[4] = 0x80; // último bloque de metadatos, tipo 0 (STREAMINFO)
  body.writeUIntBE(34, 5, 3);
  const o = 8;
  body[o + 10] = (rate >> 12) & 0xff;
  body[o + 11] = (rate >> 4) & 0xff;
  body[o + 12] = ((rate & 0x0f) << 4) | (1 << 1); // 2 canales
  const total = Math.round(seconds * rate);
  body[o + 13] = Math.floor(total / 2 ** 32) & 0x0f;
  body.writeUInt32BE(total >>> 0, o + 14);
  return body;
}

function atom(type, ...children) {
  const body = Buffer.concat(children);
  const head = Buffer.alloc(8);
  head.writeUInt32BE(8 + body.length, 0);
  head.write(type, 4, 'latin1');
  return Buffer.concat([head, body]);
}

function m4a(seconds, scale = 1000) {
  const mvhd = Buffer.alloc(100);
  mvhd.writeUInt32BE(scale, 12);
  mvhd.writeUInt32BE(Math.round(seconds * scale), 16);
  return Buffer.concat([atom('ftyp', Buffer.from('M4A \0\0\0\0M4A ', 'latin1')), atom('moov', atom('mvhd', mvhd))]);
}

test('wav: los datos entre los bytes por segundo', () => {
  assert.equal(audioDuration(wav(2), 'a.wav'), 2);
  assert.equal(audioDuration(wav(3.25, 22050), 'a.wav'), 3.25);
});

test('mp3: suma los cuadros, ignora la etiqueta ID3, el cuadro Info y la etiqueta final', () => {
  const expected = Math.round((100 * 1152 / 44100) * 1000) / 1000;
  assert.equal(audioDuration(mp3({ frames: 100 }), 'a.mp3'), expected);
  assert.equal(audioDuration(mp3({ frames: 100, id3: true, info: true, tag: true }), 'a.mp3'), expected);
});

test('ogg: la posición de la última página entre la frecuencia, en vorbis y en opus', () => {
  assert.equal(audioDuration(vorbis(2), 'a.ogg'), 2);
  assert.equal(audioDuration(vorbis(5.5, 22050), 'a.oga'), 5.5);
  assert.equal(audioDuration(opus(8.2), 'a.opus'), 8.2, 'opus descuenta el pre-skip');
});

test('flac y m4a: dicen su duración en la cabecera', () => {
  assert.equal(audioDuration(flac(2), 'a.flac'), 2);
  assert.equal(audioDuration(m4a(6.4), 'a.m4a'), 6.4);
  assert.equal(audioDuration(m4a(125, 44100), 'a.m4a'), 125);
});

test('lo que no se entiende da null, sin lanzar', () => {
  assert.equal(audioDuration(Buffer.alloc(0), 'a.mp3'), null);
  assert.equal(audioDuration(Buffer.from('esto no es audio'.repeat(400)), 'a.mp3'), null);
  assert.equal(audioDuration(Buffer.from([0x1a, 0x45, 0xdf, 0xa3, ...Buffer.alloc(300)]), 'a.webm'), null, 'webm: no se lee');
  assert.equal(audioDuration(vorbis(2).subarray(0, 40), 'a.ogg'), null, 'un archivo cortado');
  assert.equal(audioDuration(m4a(3).subarray(0, 30), 'a.m4a'), null);
  assert.equal(audioDuration(mp3({ frames: 2 }), 'a.mp3'), null, 'dos cuadros sueltos no son una canción');
});

test('la lista de la carpeta trae la duración y la vuelve a leer solo si el archivo cambió', () => {
  const dir = mkdtempSync(join(tmpdir(), 'chocoweb-duracion-'));
  try {
    writeFileSync(join(dir, 'a.wav'), wav(2));
    writeFileSync(join(dir, 'roto.mp3'), 'datos');
    const tracks = listTracks(dir);
    assert.deepEqual(tracks.map((t) => [t.name, t.duration]), [['a.wav', 2], ['roto.mp3', null]]);
    assert.equal(listTracks(dir, { hash: true })[0].duration, 2, 'también en el modo del despliegue');
    writeFileSync(join(dir, 'a.wav'), wav(4));
    assert.equal(listTracks(dir)[0].duration, 4, 'cambió el tamaño: se lee de nuevo');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
