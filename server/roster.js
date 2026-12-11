// Lista inicial de participantes: lo que el operador pega en /control (Datos > Participantes).
//
// Cada línea trae un correo UNITRU y un nombre, en cualquier orden y separados por coma, punto y coma,
// tabulador o barra. El correo es el ancla: lo que queda en la línea es el nombre, así que
// «Quezada Rodríguez, Roberto Enrique, correo@unitru.edu.pe» conserva su coma interna.
import { normalizeEmail, unitruEmail } from './bets.js';

export const NAME_MAX = 80;
const EMAIL = /[^\s,;|<>"'()]+@[^\s,;|<>"'()]+/gu;
const HEADER = /^(?:nombres?|apellidos?|correo|email|e-mail)\b/iu;

function cleanName(raw) {
  return raw
    .replace(/\t+/gu, ' ')
    .replace(/^[\s,;|"'«»]+|[\s,;|"'«»]+$/gu, '')
    .replace(/\s+/gu, ' ')
    .normalize('NFC');
}

// Devuelve las personas válidas (sin repetir correo: la última línea manda) y los problemas por línea.
export function parseRoster(text) {
  const people = new Map();
  const errors = [];
  const lines = String(text ?? '').split(/\r?\n/u);
  lines.forEach((line, index) => {
    if (!line.trim()) return;
    const at = `Línea ${index + 1}`;
    const found = line.match(EMAIL) ?? [];
    if (!found.length) {
      if (people.size === 0 && errors.length === 0 && HEADER.test(line.trim())) return; // encabezado de una hoja de cálculo
      errors.push(`${at}: falta el correo.`);
      return;
    }
    if (found.length > 1) {
      errors.push(`${at}: hay más de un correo.`);
      return;
    }
    const email = normalizeEmail(found[0]);
    if (!unitruEmail(email)) {
      errors.push(`${at}: ${email} no es un correo @unitru.edu.pe.`);
      return;
    }
    const name = cleanName(line.replace(found[0], ' '));
    if (!/\p{L}/u.test(name)) {
      errors.push(`${at}: falta el nombre de ${email}.`);
      return;
    }
    if (name.length > NAME_MAX) {
      errors.push(`${at}: el nombre pasa de ${NAME_MAX} caracteres.`);
      return;
    }
    people.set(email, { name, email });
  });
  return { people: [...people.values()], errors };
}
