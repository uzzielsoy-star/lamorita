// Utilidades: formato de dinero y fechas, semanas como en Sheets (WEEKNUM), distancias, ids.

export const $ = (sel, el = document) => el.querySelector(sel);
export const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];

const MXN = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });
const MXN0 = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0, minimumFractionDigits: 0 });

export const round2 = n => Math.round(((Number(n) || 0) + Number.EPSILON) * 100) / 100;
export const money = n => MXN.format(round2(n));
export const money0 = n => MXN0.format(Math.round(Number(n) || 0));
export const fmtNum = (n, d = 0) => (Number(n) || 0).toLocaleString('es-MX', { maximumFractionDigits: d, minimumFractionDigits: 0 });
export const pct = (n, d = 0) => `${fmtNum((Number(n) || 0) * 100, d)}%`;
export const clamp = (n, a, b) => Math.min(b, Math.max(a, n));

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ESC[c]);

// ---------- fechas (se guardan como texto local "2026-11-30T09:17:44", sin zona horaria)
const p2 = n => String(n).padStart(2, '0');
export function toLocalIso(d = new Date()) {
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`;
}
export const nowIso = () => toLocalIso(new Date());
export const todayIso = () => nowIso().slice(0, 10);
export function parseIso(iso) {
  if (!iso) return null;
  const [d, t = '00:00:00'] = String(iso).split('T');
  const [y, m, dd] = d.split('-').map(Number);
  const [hh = 0, mm = 0, ss = 0] = t.split(':').map(Number);
  return new Date(y, (m || 1) - 1, dd || 1, hh, mm, ss);
}
export const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
export const MESES_LARGO = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const DIAS_LARGO = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
export const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];

export function fmtHora(d) {
  let h = d.getHours();
  const ap = h < 12 ? 'a. m.' : 'p. m.';
  h = h % 12 || 12;
  return `${h}:${p2(d.getMinutes())} ${ap}`;
}
export function fmtFecha(iso, { year = false, dow = false, time = false } = {}) {
  const d = parseIso(iso);
  if (!d) return '';
  let s = `${d.getDate()} ${MESES[d.getMonth()]}`;
  if (dow) s = `${DIAS[d.getDay()]} ${s}`;
  if (year) s += ` ${d.getFullYear()}`;
  if (time) s += `, ${fmtHora(d)}`;
  return s;
}
// "hoy", "ayer", "hace 5 días", "hace 3 semanas"
export function hace(iso) {
  const n = diasDesde(iso);
  if (n === Infinity) return 'nunca';
  if (n <= 0) return 'hoy';
  if (n === 1) return 'ayer';
  if (n < 21) return `hace ${n} días`;
  if (n < 70) return `hace ${Math.round(n / 7)} semanas`;
  if (n < 365) return `hace ${Math.round(n / 30)} meses`;
  const a = Math.round(n / 365);
  return a === 1 ? 'hace un año' : `hace ${a} años`;
}
export function diasDesde(iso) {
  const d = parseIso(iso);
  if (!d) return Infinity;
  const t = new Date();
  return Math.round((Date.UTC(t.getFullYear(), t.getMonth(), t.getDate()) - Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5);
}
export function diasEntre(isoA, isoB) {
  const a = parseIso(isoA), b = parseIso(isoB);
  return Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 864e5);
}

// Semana igual que WEEKNUM() de Google Sheets: empieza en domingo y la semana 1 contiene el 1 de enero.
export function semanaDe(iso) {
  const y = +iso.slice(0, 4), m = +iso.slice(5, 7), d = +iso.slice(8, 10);
  const dow = new Date(y, 0, 1).getDay();
  const doy = Math.round((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 1)) / 864e5) + 1;
  const sem = Math.floor((doy - 1 + dow) / 7) + 1;
  return { anio: y, sem, key: y * 100 + sem };
}
export const semanaActual = () => semanaDe(nowIso());
export function rangoSemana(anio, sem) {
  const dow = new Date(anio, 0, 1).getDay();
  let ini = new Date(anio, 0, 1 - dow + (sem - 1) * 7);
  let fin = new Date(ini.getFullYear(), ini.getMonth(), ini.getDate() + 6);
  if (ini.getFullYear() < anio) ini = new Date(anio, 0, 1);
  if (fin.getFullYear() > anio) fin = new Date(anio, 11, 31);
  return [ini, fin];
}
export function fmtRango(anio, sem) {
  const [a, b] = rangoSemana(anio, sem);
  if (a.getMonth() === b.getMonth()) return `${a.getDate()}–${b.getDate()} ${MESES[b.getMonth()]}`;
  return `${a.getDate()} ${MESES[a.getMonth()]} – ${b.getDate()} ${MESES[b.getMonth()]}`;
}
export function semanasDelAnio(anio) { return semanaDe(`${anio}-12-31`).sem; }

// ---------- geo
export function distancia(a, b) {
  const R = 6371e3, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}
export const fmtDist = m => (m < 1000 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${fmtNum(m / 1000, 1)} km`);
export const tieneGeo = c => Number.isFinite(c?.lat) && Number.isFinite(c?.lng);
export function parseCoords(txt) {
  const m = String(txt || '').match(/(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)/);
  if (!m) return null;
  const lat = +m[1], lng = +m[2];
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
}
export function ubicacionActual({ timeout = 9000 } = {}) {
  return new Promise((res, rej) => {
    if (!('geolocation' in navigator)) return rej(new Error('Este teléfono no permite ubicación.'));
    try {
      navigator.geolocation.getCurrentPosition(
        p => res({ lat: p.coords.latitude, lng: p.coords.longitude, precision: p.coords.accuracy, ts: Date.now() }),
        e => rej(new Error(e.code === 1 ? 'No diste permiso de ubicación.' : 'No se pudo obtener tu ubicación.')),
        { enableHighAccuracy: true, timeout, maximumAge: 60000 },
      );
    } catch (e) { rej(new Error('La ubicación no está disponible aquí.')); }
  });
}
export const mapsLink = c => (tieneGeo(c)
  ? `https://www.google.com/maps/dir/?api=1&destination=${c.lat},${c.lng}`
  : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${c.nombre} ${c.direccion || ''}`)}`);

// ---------- misc
export function newId() {
  const a = new Uint8Array(5);
  crypto.getRandomValues(a);
  return [...a].map(b => b.toString(16).padStart(2, '0')).join('');
}
export const folio = id => String(id || '').slice(0, 4).toUpperCase();
export function waLink(tel, texto) {
  let d = String(tel || '').replace(/\D/g, '');
  if (d.length === 10) d = `52${d}`;
  return `https://wa.me/${d}?text=${encodeURIComponent(texto)}`;
}
export const telBonito = t => {
  const d = String(t || '').replace(/\D/g, '');
  return d.length === 10 ? `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}` : d;
};
export function debounce(fn, ms = 200) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}
export const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export const lsGet = (k, d = null) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } };
export const lsDel = k => { try { localStorage.removeItem(k); } catch { /* sin almacenamiento */ } };
export const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sin almacenamiento */ } };
