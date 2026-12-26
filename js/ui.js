// Piezas de interfaz: hojas que suben desde abajo, diálogos, avisos y helpers de formularios.
import { mascota } from './mascota.js';
import { esc } from './util.js';
import { ic } from './icons.js';

const layers = () => document.getElementById('layers');
const stack = [];
let ignorePops = 0;

export function openSheet({ title = '', body = '', foot = '', cls = '', onClose, onMount, label } = {}) {
  const el = document.createElement('div');
  el.className = `sheet-wrap ${cls}`;
  el.innerHTML = `<div class="sheet-scrim" data-close></div>
    <section class="sheet" role="dialog" aria-modal="true" aria-label="${esc(label || title)}">
      <header class="sheet-head"><h2>${esc(title)}</h2>
        <button class="icon-btn" data-close aria-label="Cerrar">${ic('x')}</button></header>
      <div class="sheet-body">${body}</div>
      <footer class="sheet-foot"${foot ? '' : ' hidden'}>${foot}</footer>
    </section>`;
  layers().appendChild(el);
  const api = {
    el,
    body: el.querySelector('.sheet-body'),
    foot: el.querySelector('.sheet-foot'),
    onClose,
    close: () => closeSheet(api),
    setTitle: t => { el.querySelector('.sheet-head h2').textContent = t; },
    setFoot: html => { api.foot.innerHTML = html; api.foot.hidden = !html; },
  };
  el.addEventListener('click', e => { if (e.target.closest('[data-close]')) api.close(); });
  stack.push(api);
  try { history.pushState({ lmSheet: stack.length }, ''); } catch { /* el marco no deja */ }
  document.body.classList.add('has-sheet');
  requestAnimationFrame(() => el.classList.add('open'));
  onMount?.(api);
  setTimeout(() => {
    const f = el.querySelector('[autofocus]');
    if (f && matchMedia('(pointer:fine)').matches) f.focus();
  }, 60);
  return api;
}

export function closeSheet(api, fromPop = false) {
  const i = stack.indexOf(api);
  if (i < 0) return;
  stack.splice(i, 1);
  api.el.classList.remove('open');
  api.el.classList.add('closing');
  setTimeout(() => api.el.remove(), 230);
  if (!stack.length) document.body.classList.remove('has-sheet');
  const cb = api.onClose;
  api.onClose = null;
  cb?.();
  if (!fromPop) {
    ignorePops++;
    try { history.back(); } catch { ignorePops--; }
  }
}

export function closeAllSheets({ history: conHistorial = true } = {}) {
  const n = stack.length;
  if (!n) return;
  [...stack].reverse().forEach(s => closeSheet(s, true));
  if (!conHistorial) return;
  ignorePops++;
  try { window.history.go(-n); } catch { ignorePops--; }
}

window.addEventListener('popstate', () => {
  if (ignorePops > 0) { ignorePops--; return; }
  const top = stack[stack.length - 1];
  if (!top) return;
  // Una hoja con pasos regresa un paso en lugar de cerrarse.
  if (top.onBack?.()) { try { history.pushState({ lmSheet: stack.length }, ''); } catch { /* el marco no deja */ } return; }
  closeSheet(top, true);
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && stack.length) stack[stack.length - 1].close();
});
export const sheetsOpen = () => stack.length;

export function confirmar({ titulo, texto = '', ok = 'Aceptar', cancelar = 'Cancelar', peligro = false }) {
  return new Promise(res => {
    let done = false;
    const s = openSheet({
      title: titulo, cls: 'dialog',
      body: texto ? `<p class="dialog-text">${esc(texto)}</p>` : '',
      foot: `<button class="btn ghost" data-no>${esc(cancelar)}</button><button class="btn ${peligro ? 'danger' : 'primary'}" data-yes>${esc(ok)}</button>`,
      onClose: () => { if (!done) res(false); },
    });
    s.el.querySelector('[data-yes]').onclick = () => { done = true; res(true); s.close(); };
    s.el.querySelector('[data-no]').onclick = () => s.close();
  });
}

let toastEl = null, toastT = null;
export function toast(msg, { accion, href, onAccion, ms = 4200, tono = '' } = {}) {
  toastEl?.remove();
  clearTimeout(toastT);
  const t = document.createElement('div');
  t.className = `toast ${tono}`;
  t.setAttribute('role', 'status');
  const act = accion
    ? (href ? `<a class="toast-act" href="${esc(href)}" target="_blank" rel="noopener">${esc(accion)}</a>` : `<button class="toast-act" type="button">${esc(accion)}</button>`)
    : '';
  t.innerHTML = `<span>${esc(msg)}</span>${act}`;
  layers().appendChild(t);
  toastEl = t;
  requestAnimationFrame(() => t.classList.add('show'));
  const btn = t.querySelector('button.toast-act, a.toast-act');
  if (btn) btn.addEventListener('click', () => { onAccion?.(); hide(); });
  function hide() { t.classList.remove('show'); setTimeout(() => t.remove(), 250); if (toastEl === t) toastEl = null; }
  toastT = setTimeout(hide, ms);
}

// Delegación de clics: <button data-act="guardar" data-id="…">
export function onAct(root, handlers) {
  root.addEventListener('click', e => {
    const b = e.target.closest('[data-act]');
    if (!b || !root.contains(b) || b.disabled) return;
    const fn = typeof handlers === 'function' ? handlers()?.[b.dataset.act] : handlers[b.dataset.act];
    if (fn) { e.preventDefault(); fn(b.dataset, b, e); }
  });
}

// ---------- formularios
export const field = (label, control, { hint = '', id = '', cls = '' } = {}) =>
  `<label class="field ${cls}"${id ? ` for="${id}"` : ''}><span class="field-label">${esc(label)}</span>${control}${hint ? `<span class="field-hint">${hint}</span>` : ''}</label>`;
export const input = (name, value = '', attrs = '') => `<input name="${name}" value="${esc(value)}" ${attrs}>`;
export const select = (name, opts, value, attrs = '') =>
  `<select name="${name}" ${attrs}>${opts.map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(value) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
export const seg = (name, opts, value, cls = '') =>
  `<div class="seg ${cls}" role="radiogroup" data-seg="${name}">${opts.map(([v, l, extra = '']) =>
    `<button type="button" role="radio" aria-checked="${String(v) === String(value)}" data-val="${esc(v)}" ${extra}>${l}</button>`).join('')}</div>`;
export const check = (name, label, on, hint = '') =>
  `<label class="check"><input type="checkbox" name="${name}"${on ? ' checked' : ''}><span class="check-box">${ic('check')}</span><span><b>${esc(label)}</b>${hint ? `<small>${esc(hint)}</small>` : ''}</span></label>`;

// Segmentados: al tocar cambia aria-checked y avisa.
export function bindSeg(root, onChange) {
  root.addEventListener('click', e => {
    const b = e.target.closest('[data-seg] [data-val]');
    if (!b || !root.contains(b)) return;
    const g = b.closest('[data-seg]');
    g.querySelectorAll('[data-val]').forEach(x => x.setAttribute('aria-checked', String(x === b)));
    onChange?.(g.dataset.seg, b.dataset.val, b);
  });
}
export const segVal = (root, name) => root.querySelector(`[data-seg="${name}"] [aria-checked="true"]`)?.dataset.val;

export function formData(form) {
  const o = {};
  form.querySelectorAll('input[name], select[name], textarea[name]').forEach(el => {
    if (el.type === 'checkbox') o[el.name] = el.checked;
    else if (el.type === 'number') o[el.name] = el.value === '' ? null : Number(el.value);
    else o[el.name] = el.value.trim();
  });
  return o;
}

export const pill = (tono, texto) => `<span class="pill ${tono}"><i></i>${esc(texto)}</span>`;
export const empty = (titulo, texto = '', accion = '') =>
  `<div class="empty">${mascota('abuela', { pose: 'cabeza', expr: 'consejo', cls: 'empty-masc' })}<p class="empty-t">${esc(titulo)}</p>${texto ? `<p>${esc(texto)}</p>` : ''}${accion}</div>`;
