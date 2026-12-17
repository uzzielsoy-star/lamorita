// El logo real de lamorita (SVG trazado del PNG original). El dibujo vive una sola vez en index.html (#lm-logo).
export const LOGO = '<svg class="lg" viewBox="0 0 4802 1186" aria-hidden="true"><use href="#lm-logo"/></svg>';

// Logo en una sola tinta (negro) como imagen, para el ticket de la impresora.
export function logoNegroURL() {
  const sym = document.getElementById('lm-logo');
  if (!sym) return '';
  const cuerpo = sym.innerHTML.replace(/style="[^"]*"/g, '');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4802 1186" width="1200" height="296"><rect width="4802" height="1186" fill="#fff"/><g fill="#000">${cuerpo}</g></svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
