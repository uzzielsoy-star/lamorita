// Tickets para impresora térmica (ESC/POS, 58 u 80 mm).
// Tres formas de imprimir: Bluetooth directo (Chrome en Android o computadora), la app RawBT (Android, para
// impresoras Bluetooth "clásicas" que no aparecen en el navegador) y la impresión normal del sistema.
import { S, prodMap, nombreCliente, nombreMiembro, ESTATUS, PAGOS } from './store.js';
import { money, folio, fmtFecha, lsGet, lsSet, nowIso } from './util.js';

const KEY = 'lm-impresora';
export const ajustesImpresora = () => ({ modo: 'bluetooth', ancho: 58, copias: 1, logo: true, ...(lsGet(KEY) || {}) });
export const guardarAjustesImpresora = a => lsSet(KEY, { ...ajustesImpresora(), ...a });
export const hayBluetooth = () => typeof navigator !== 'undefined' && !!navigator.bluetooth;
export const columnas = ancho => (+ancho === 80 ? 48 : 32);

// ---------------------------------------------------------------- texto del ticket
const sinAcento = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '');
function partir(txt, w) {
  const out = [];
  let linea = '';
  for (const pal of String(txt).split(/\s+/).filter(Boolean)) {
    let p = pal;
    while (p.length > w) { if (linea) { out.push(linea); linea = ''; } out.push(p.slice(0, w)); p = p.slice(w); }
    if (!linea) linea = p;
    else if (linea.length + 1 + p.length <= w) linea += ` ${p}`;
    else { out.push(linea); linea = p; }
  }
  if (linea) out.push(linea);
  return out.length ? out : [''];
}
const lr = (izq, der, w) => {
  const esp = w - izq.length - der.length;
  return esp >= 1 ? izq + ' '.repeat(esp) + der : null;
};

// Renglones del ticket: { t: texto, b: negrita, c: centrado, g: grande, sep: raya }
export function renglonesTicket(p, ancho = ajustesImpresora().ancho, { conLogo = false } = {}) {
  const w = columnas(ancho);
  const pm = prodMap();
  const R = [];
  if (!conLogo) R.push({ t: S.config.negocio || 'La Morita', c: true, b: true, g: true });
  if (S.config.lema) R.push({ t: S.config.lema, c: true });
  if (S.config.telefono) R.push({ t: `Tel. ${S.config.telefono}`, c: true });
  R.push({ sep: true });
  R.push({ t: lr(`Nota ${folio(p.id)}`, fmtFecha(p.fecha, { year: true }), w) || `Nota ${folio(p.id)}` });
  for (const l of partir(`Cliente: ${p.id === 'prueba00' ? 'Ticket de prueba' : nombreCliente(p.clienteId)}`, w)) R.push({ t: l });
  const vend = p.vendedorId ? nombreMiembro(p.vendedorId) : '';
  if (vend && vend !== '—') for (const l of partir(`Atendio: ${vend}`, w)) R.push({ t: l });
  R.push({ sep: true });
  for (const i of p.items.filter(x => x.cant > 0)) {
    const nombre = pm.get(i.productoId)?.nombre || 'Producto';
    const imp = money(i.cant * i.precio);
    const izq = `${i.cant} ${nombre}`;
    const una = lr(izq, imp, w);
    if (una) R.push({ t: una });
    else {
      const ls = partir(izq, w);
      ls.slice(0, -1).forEach(l => R.push({ t: l }));
      const ult = ls[ls.length - 1];
      R.push({ t: lr(ult, imp, w) || ult });
      if (!lr(ult, imp, w)) R.push({ t: imp.padStart(w) });
    }
    if (i.cant > 1) R.push({ t: `   ${money(i.precio)} c/u${i.tipo === 'MAYOREO' ? ', mayoreo' : ''}` });
  }
  R.push({ sep: true });
  R.push({ t: lr('TOTAL', money(p.total), Math.floor(w / 2)) || `TOTAL ${money(p.total)}`, b: true, g: true });
  const est = ESTATUS[p.estatus]?.label || p.estatus;
  R.push({ t: `${PAGOS[p.pago] || p.pago || ''}, ${String(est).toLowerCase()}` });
  R.push({ t: '' });
  const pie = p.estatus === 'CONSIGNACIÓN' ? 'Producto a consignacion: se cobra lo vendido en la proxima visita.'
    : p.estatus === 'POR ENTREGAR' ? 'Pedido por entregar.' : 'Gracias por tu compra!';
  for (const l of partir(pie, w)) R.push({ t: l, c: true });
  if (S.config.pieTicket) for (const l of partir(S.config.pieTicket, w)) R.push({ t: l, c: true });
  return R.map(r => (r.t != null ? { ...r, t: sinAcento(r.t) } : r));
}

// Texto plano tal como saldría en papel (para la vista previa).
export function textoTicket(renglones, ancho) {
  const w = columnas(ancho);
  return renglones.map(r => {
    if (r.sep) return '-'.repeat(w);
    const ww = r.g ? Math.floor(w / 2) : w;
    const t = r.t.slice(0, ww);
    return r.c ? ' '.repeat(Math.max(0, Math.floor((ww - t.length) / 2))) + t : t;
  }).join('\n');
}

// ---------------------------------------------------------------- logo
// El logo se imprime en blanco y negro (sin grises). Si no hay logo subido, se dibuja "lamorita" con la letra de la app.
export const PUNTOS = { 58: 384, 80: 576 };
const cargarImagen = src => new Promise((ok, mal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => mal(new Error('No se pudo leer la imagen.')); i.src = src; });

async function lienzoDefault() {
  try { await document.fonts?.load('900 160px Nunito'); } catch { /* sin fuente */ }
  const c = document.createElement('canvas');
  c.width = 900; c.height = 260;
  const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
  x.fillStyle = '#000'; x.textBaseline = 'middle'; x.textAlign = 'center';
  x.font = "900 170px Nunito, 'Arial Rounded MT Bold', Arial, sans-serif";
  x.fillText('lamorita', c.width / 2, c.height / 2);
  return c;
}

// Pasa cualquier imagen a puntos negros: quita el fondo transparente, recorta el margen y escala al ancho pedido.
function aBits(fuente, anchoMax, altoMax = 200) {
  const sw = fuente.width, sh = fuente.height;
  const t = document.createElement('canvas');
  t.width = sw; t.height = sh;
  const tx = t.getContext('2d');
  tx.fillStyle = '#fff'; tx.fillRect(0, 0, sw, sh);
  tx.drawImage(fuente, 0, 0);
  const px = tx.getImageData(0, 0, sw, sh).data;
  let x0 = sw, y0 = sh, x1 = -1, y1 = -1;
  for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
    const k = (y * sw + x) * 4;
    if (0.299 * px[k] + 0.587 * px[k + 1] + 0.114 * px[k + 2] < 170) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  if (x1 < 0) return null;
  const cw = x1 - x0 + 1, ch = y1 - y0 + 1;
  let w = Math.min(anchoMax, cw * 4), h = Math.round((ch * w) / cw);
  if (h > altoMax) { h = altoMax; w = Math.round((cw * h) / ch); }
  w = Math.max(8, Math.floor(w / 8) * 8);
  const o = document.createElement('canvas');
  o.width = w; o.height = h;
  const ox = o.getContext('2d');
  ox.fillStyle = '#fff'; ox.fillRect(0, 0, w, h);
  ox.imageSmoothingQuality = 'high';
  ox.drawImage(t, x0, y0, cw, ch, 0, 0, w, h);
  const d = ox.getImageData(0, 0, w, h);
  const bw = w / 8, bytes = new Uint8Array(bw * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = (y * w + x) * 4;
    const negro = 0.299 * d.data[k] + 0.587 * d.data[k + 1] + 0.114 * d.data[k + 2] < 170;
    if (negro) bytes[y * bw + (x >> 3)] |= 0x80 >> (x & 7);
    d.data[k] = d.data[k + 1] = d.data[k + 2] = negro ? 0 : 255; d.data[k + 3] = 255;
  }
  ox.putImageData(d, 0, 0);
  return { w, h, bytes, url: o.toDataURL('image/png') };
}

// Convierte un archivo subido en el logo guardable (PNG blanco y negro, pequeño).
export async function prepararLogo(file) {
  const url = await new Promise((ok, mal) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => mal(new Error('No se pudo leer el archivo.')); r.readAsDataURL(file); });
  const b = aBits(await cargarImagen(url), PUNTOS[80], 240);
  if (!b) throw new Error('La imagen está en blanco: usa un logo oscuro sobre fondo claro.');
  return b.url;
}

const cacheLogo = new Map();
export async function logoBits(ancho) {
  const src = S.config.logoTicket || '';
  const key = `${ancho}|${src.length}|${src.slice(-40)}`;
  if (cacheLogo.has(key)) return cacheLogo.get(key);
  const fuente = src ? await cargarImagen(src) : await lienzoDefault();
  const b = aBits(fuente, Math.round(PUNTOS[+ancho === 80 ? 80 : 58] * 0.7), +ancho === 80 ? 200 : 150);
  cacheLogo.set(key, b);
  return b;
}

// ---------------------------------------------------------------- bytes ESC/POS
export function bytesTicket(renglones, ancho, copias = 1, logo = null) {
  const w = columnas(ancho);
  const out = [];
  const push = (...b) => out.push(...b);
  const txt = s => { for (const ch of s) { const c = ch.charCodeAt(0); push(c < 128 ? c : 63); } };
  const una = () => {
    push(0x1b, 0x40); // reiniciar
    push(0x1b, 0x74, 0x00); // tabla PC437
    if (logo) {
      push(0x1b, 0x61, 1);
      const bw = logo.w / 8;
      for (let y = 0; y < logo.h; y += 48) {
        const filas = Math.min(48, logo.h - y);
        push(0x1d, 0x76, 0x30, 0x00, bw & 0xff, bw >> 8, filas & 0xff, filas >> 8);
        for (let i = y * bw; i < (y + filas) * bw; i++) out.push(logo.bytes[i]);
      }
      push(0x0a);
    }
    for (const r of renglones) {
      if (r.sep) { push(0x1b, 0x61, 0); txt('-'.repeat(w)); push(0x0a); continue; }
      push(0x1b, 0x61, r.c ? 1 : 0);
      push(0x1b, 0x45, r.b ? 1 : 0);
      push(0x1d, 0x21, r.g ? 0x11 : 0x00);
      txt(r.t);
      push(0x0a);
    }
    push(0x1d, 0x21, 0, 0x1b, 0x45, 0, 0x1b, 0x61, 0);
    push(0x0a, 0x0a, 0x0a, 0x0a);
    push(0x1d, 0x56, 0x42, 0x00); // cortar (si la impresora tiene cortador)
  };
  for (let k = 0; k < Math.max(1, Math.min(3, +copias || 1)); k++) una();
  return new Uint8Array(out);
}

// ---------------------------------------------------------------- Bluetooth
const SERVICIOS = [
  '000018f0-0000-1000-8000-00805f9b34fb',
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455',
  '0000ff00-0000-1000-8000-00805f9b34fb',
  '0000ffe0-0000-1000-8000-00805f9b34fb',
  '0000fee7-0000-1000-8000-00805f9b34fb',
  '0000ae30-0000-1000-8000-00805f9b34fb',
];
let bt = { device: null, ch: null };

async function caracteristica(device) {
  const server = device.gatt.connected ? device.gatt : await device.gatt.connect();
  const servicios = await server.getPrimaryServices();
  for (const s of servicios) {
    for (const c of await s.getCharacteristics()) if (c.properties.writeWithoutResponse || c.properties.write) return c;
  }
  throw new Error('La impresora no tiene por dónde recibir datos.');
}

export async function conectarImpresora({ nueva = false } = {}) {
  if (!hayBluetooth()) throw new Error('Este navegador no tiene Bluetooth. Usa Chrome en Android, o la app RawBT.');
  if (!nueva && bt.device && bt.ch && bt.device.gatt.connected) return bt.device;
  let device = !nueva ? bt.device : null;
  if (!device && !nueva && navigator.bluetooth.getDevices) {
    try {
      const nombre = ajustesImpresora().nombre;
      device = (await navigator.bluetooth.getDevices()).find(d => d.name === nombre) || null;
    } catch { device = null; }
  }
  if (!device) device = await navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: SERVICIOS });
  const ch = await caracteristica(device);
  bt = { device, ch };
  device.addEventListener?.('gattserverdisconnected', () => { bt.ch = null; });
  guardarAjustesImpresora({ nombre: device.name || 'Impresora' });
  return device;
}

async function enviarBluetooth(bytes) {
  await conectarImpresora();
  const ch = bt.ch;
  const tam = 100;
  for (let i = 0; i < bytes.length; i += tam) {
    const parte = bytes.slice(i, i + tam);
    if (ch.properties.writeWithoutResponse && ch.writeValueWithoutResponse) await ch.writeValueWithoutResponse(parte);
    else await ch.writeValue(parte);
    await new Promise(r => setTimeout(r, 20));
  }
}

function enviarRawBT(bytes) {
  let bin = '';
  bytes.forEach(b => { bin += String.fromCharCode(b); });
  window.location.href = `intent:base64,${btoa(bin)}#Intent;scheme=rawbt;package=ru.a402d.rawbtprinter;end;`;
}

async function imprimirSistema(renglones, ancho, logo) {
  let area = document.getElementById('print-area');
  if (!area) { area = document.createElement('div'); area.id = 'print-area'; document.body.appendChild(area); }
  const pre = document.createElement('pre');
  pre.className = `ticket-papel w${+ancho === 80 ? 80 : 58}`;
  pre.textContent = textoTicket(renglones, ancho);
  area.replaceChildren(pre);
  if (logo) { const img = new Image(); img.src = logo.url; img.className = `ticket-logo-papel w${+ancho === 80 ? 80 : 58}`; area.prepend(img); try { await img.decode(); } catch { /* sin logo */ } }
  document.documentElement.dataset.papel = +ancho === 80 ? '80' : '58';
  window.print();
}

// Imprime una venta con la forma elegida. Devuelve una promesa; los errores traen un mensaje claro.
export async function imprimirTicket(p) {
  const a = ajustesImpresora();
  let logo = null;
  if (a.logo !== false) { try { logo = await logoBits(a.ancho); } catch { logo = null; } }
  const ren = renglonesTicket(p, a.ancho, { conLogo: !!logo });
  if (a.modo === 'sistema') return imprimirSistema(ren, a.ancho, logo);
  const bytes = bytesTicket(ren, a.ancho, a.copias, logo);
  if (a.modo === 'rawbt') return enviarRawBT(bytes);
  try {
    await enviarBluetooth(bytes);
  } catch (e) {
    bt.ch = null;
    if (e?.name === 'NotFoundError') throw new Error('No elegiste impresora.');
    if (e?.name === 'SecurityError') throw new Error('El navegador no dejó usar Bluetooth aquí.');
    throw new Error(`No se pudo imprimir: ${e?.message || e}. Revisa que la impresora esté prendida y cerca.`);
  }
}

// Ticket de prueba para revisar el ancho y los acentos.
export function pedidoDePrueba() {
  const prods = S.productos.filter(x => x.activo !== false).slice(0, 2);
  const items = prods.map((x, k) => ({ productoId: x.id, cant: k + 1, precio: +x.precios?.MENUDEO || 20, tipo: 'MENUDEO' }));
  return { id: 'prueba00', fecha: nowIso(), clienteId: '', vendedorId: S.me?.miembroId || '', items, total: items.reduce((a, i) => a + i.cant * i.precio, 0), pago: 'EFECTIVO', estatus: 'VENDIDO' };
}
