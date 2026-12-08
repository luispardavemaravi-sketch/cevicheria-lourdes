/*
 * Tema antes de pintar (sin parpadeo). Script clasico y bloqueante en <head>, servido desde el mismo origen
 * (CSP script-src 'self', sin JS en linea). Debe coincidir con core/tema/tema.service.ts:
 * cocina siempre oscuro; si no, la eleccion guardada en este dispositivo; si no hay, la del sistema.
 */
(function () {
  var raiz = document.documentElement;
  var oscuro = null;
  if (/^\/cocina(?:[/?#]|$)/.test(location.pathname)) {
    oscuro = true;
    raiz.classList.add('tema-cocina');
  } else {
    try {
      var guardado = localStorage.getItem('cl.tema');
      if (guardado === 'oscuro' || guardado === 'claro') {
        oscuro = guardado === 'oscuro';
      }
    } catch (e) {
      // Almacenamiento bloqueado (modo privado, politica del navegador): se sigue al sistema.
    }
  }
  if (oscuro === null) {
    oscuro = !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  }
  if (oscuro) {
    raiz.classList.add('tema-oscuro');
  }
})();
