// Micro animaciones: números que cuentan, confeti y avisos con la abuela. Todo se apaga con "reducir movimiento".
import { mascota } from './mascota.js';
import { esc } from './util.js';

export const sinMovimiento = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const capa = () => document.getElementById('layers') || document.body;

// Cuenta desde 0 hasta el número que ya está escrito (ej. "$1,234.50" o "12.5 kg"), sin cambiar el formato.
export function contar(el, ms = 750) {
  const txt = el.textContent;
  const m = txt.match(/-?[\d,]*\d(\.\d+)?/);
  if (!m || sinMovimiento()) return;
  const fin = parseFloat(m[0].replace(/,/g, ''));
  if (!Number.isFinite(fin) || Math.abs(fin) < 1) return;
  const dec = m[1] ? m[1].length - 1 : 0;
  const fmt = v => v.toLocaleString('es-MX', { minimumFractionDigits: dec, maximumFractionDigits: dec });
  const [antes, despues] = [txt.slice(0, m.index), txt.slice(m.index + m[0].length)];
  const t0 = performance.now();
  el.classList.add('contando');
  const paso = t => {
    const k = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - k, 3);
    el.textContent = antes + fmt(fin * e) + despues;
    if (k < 1) requestAnimationFrame(paso); else { el.textContent = txt; el.classList.remove('contando'); }
  };
  requestAnimationFrame(paso);
}
export const contarTodo = (root, sel = '.hero-num, .big-num, [data-contar]') => root.querySelectorAll(sel).forEach(el => contar(el));

const COLORES = ['#833089', '#A24FAA', '#EE86AE', '#D59A5B', '#FBF1E3'];
export function confeti({ n = 36, dentro = null } = {}) {
  if (sinMovimiento()) return;
  const c = document.createElement('div');
  c.className = 'confeti';
  c.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < n; i++) {
    const s = document.createElement('i');
    const x = Math.random() * 100, dx = (Math.random() - 0.5) * 160, r = Math.random() * 720 - 360;
    s.style.cssText = `left:${x}%;background:${COLORES[i % COLORES.length]};--dx:${dx}px;--r:${r}deg;animation-delay:${Math.random() * 0.25}s;animation-duration:${1.4 + Math.random() * 0.9}s;${i % 3 ? '' : 'border-radius:50%;'}`;
    c.appendChild(s);
  }
  (dentro || capa()).appendChild(c);
  setTimeout(() => c.remove(), 2800);
}

// Aviso con la abuela (o un nieto) que brinca: para ventas guardadas, horneadas, cobros.
let aviso = null, avisoT = null;
export function celebrar(msg, { quien = 'abuela', expr = 'sonrisa', sub = '', fiesta = false, accion = '', href = '', ms = 4200 } = {}) {
  aviso?.remove();
  clearTimeout(avisoT);
  document.querySelector('.toast')?.remove();
  const t = document.createElement('div');
  t.className = 'toast toast-masc';
  t.setAttribute('role', 'status');
  t.innerHTML = `${mascota(quien, { pose: 'cabeza', expr, cls: 'pop' })}<span class="toast-txt"><b>${esc(msg)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span>`
    + (accion ? `<a class="toast-act" href="${esc(href)}" target="_blank" rel="noopener">${esc(accion)}</a>` : '');
  capa().appendChild(t);
  aviso = t;
  requestAnimationFrame(() => t.classList.add('show'));
  if (fiesta) confeti();
  const hide = () => { t.classList.remove('show'); setTimeout(() => t.remove(), 250); if (aviso === t) aviso = null; };
  t.querySelector('.toast-act')?.addEventListener('click', hide);
  avisoT = setTimeout(hide, ms);
}
