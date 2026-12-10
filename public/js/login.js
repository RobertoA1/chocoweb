const messages = {
  clave: 'Contraseña incorrecta.',
  limite: 'Demasiados intentos. Espera unos minutos y vuelve a probar.',
};
const code = new URLSearchParams(location.search).get('e');
if (code && messages[code]) {
  const el = document.getElementById('error');
  el.textContent = messages[code];
  el.hidden = false;
  history.replaceState(null, '', '/control');
}
