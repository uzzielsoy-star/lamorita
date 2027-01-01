// Estado de la app, sincronización con la base de datos, cálculos (comisiones, reparto) y acciones.
import { semanaDe, semanaActual, semanasDelAnio, rangoSemana, toLocalIso, round2, nowIso, todayIso, newId, diasDesde, diasEntre, clamp, norm, folio, fmtFecha, money } from './util.js';

export const ESTATUS = {
  'VENDIDO': { label: 'Vendido', tono: 'ok' },
  'POR ENTREGAR': { label: 'Por entregar', tono: 'warn' },
  'CONSIGNACIÓN': { label: 'Consignación', tono: 'info' },
  'CANCELADO': { label: 'Cancelado', tono: 'mute' },
};
export const PAGOS = { 'EFECTIVO': 'Efectivo', 'TRANSFERENCIA': 'Transferencia', 'CRÉDITO': 'Crédito' };
export const TIPOS = { 'MENUDEO': 'Menudeo', 'MAYOREO': 'Mayoreo', 'VENDEDOR': 'Precio vendedor' };
// Los que puede tener una tienda; el de vendedor es solo para quien compra para revender.
export const TIPOS_TIENDA = ['MENUDEO', 'MAYOREO'].map(k => [k, TIPOS[k]]);
export const SABORES = { canela: 'Canela', nuez: 'Nuez', otro: 'Otro' };
export const DEFAULT_CONFIG = {
  negocio: 'La Morita', pctSueldos: 0.7, pctVendedores: 0.4,
  diasResurtir: 7, diasCredito: 15, pagosDesde: 2026,
};

export const S = {
  mode: 'demo', me: null, config: { ...DEFAULT_CONFIG },
  equipo: [], productos: [], clientes: [], pedidos: [], compras: [], insumos: [], pagos: [], produccion: [], recetas: [],
  archivo: {}, pend: {}, fresco: {}, loaded: new Set(), errores: [], miUbicacion: null, v: 0,
};

let backend = null;
export const getBackend = () => backend;
export function setBackend(b) { backend = b; S.mode = b.mode; }

const subs = new Set();
export function subscribe(fn) { subs.add(fn); return () => subs.delete(fn); }
const memo = new Map();
const memoize = (k, fn) => { if (!memo.has(k)) memo.set(k, fn()); return memo.get(k); };
let scheduled = false;
export function changed() {
  S.v++;
  memo.clear();
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(() => { scheduled = false; subs.forEach(f => { try { f(); } catch (e) { console.error(e); } }); });
}

let errorHandler = () => {};
export const onError = fn => { errorHandler = fn; };
const fallo = accion => e => { console.error(accion, e); errorHandler(accion, e); };

// ---------------------------------------------------------------- sincronización
let unsubs = [];
let alDia = false;
export function stopSync() { unsubs.forEach(u => { try { u(); } catch { /* ya cerrado */ } }); unsubs = []; }
export function startSync() {
  stopSync();
  const me = S.me;
  Object.assign(S, { equipo: [], productos: [], clientes: [], pedidos: [], compras: [], insumos: [], pagos: [], produccion: [], recetas: [], archivo: {}, pend: {}, fresco: {}, loaded: new Set() });
  alDia = false;
  const L = (col, opts, set) => unsubs.push(backend.listen(col, opts, (docs, meta) => {
    set(docs);
    S.pend[col] = meta?.pending || 0;
    S.fresco[col] = !meta?.fromCache; // ya vino del servidor, no solo de la copia del teléfono
    S.loaded.add(col);
    changed();
  }, err => { S.loaded.add(col); fallo(`leer ${col}`)(err); changed(); }));

  L('config', {}, d => { S.config = { ...DEFAULT_CONFIG, ...(d.find(x => x.id === 'app') || {}) }; });
  L('equipo', {}, d => { S.equipo = d.sort((a, b) => a.nombre.localeCompare(b.nombre)); });
  L('productos', {}, d => { S.productos = d.sort((a, b) => (a.orden ?? 99) - (b.orden ?? 99) || a.nombre.localeCompare(b.nombre)); });
  L('clientes', {}, d => { S.clientes = d.sort((a, b) => a.nombre.localeCompare(b.nombre)); });
  L('pagos', {}, d => { S.pagos = d; });
  L('recetas', {}, d => { S.recetas = d.sort((a, b) => a.nombre.localeCompare(b.nombre)); });
  if (me.admin || me.cocina) L('pedidos', {}, d => { S.pedidos = d; });
  else if (me.vende && me.miembroId) L('pedidos', { where: ['vendedorId', '==', me.miembroId] }, d => { S.pedidos = d; });
  else S.loaded.add('pedidos');
  if (me.admin || me.cocina) {
    L('produccion', {}, d => { S.produccion = d; });
    L('insumos', {}, d => { S.insumos = d.sort((a, b) => a.nombre.localeCompare(b.nombre)); });
    L('compras', {}, d => { S.compras = d; });
  }
  if (me.admin) {
    L('archivo', {}, d => {
      S.archivo = {};
      d.forEach(a => { try { S.archivo[a.anio || +a.id] = JSON.parse(a.datos || '[]'); } catch { /* archivo dañado */ } });
    });
  }
}
export const listo = () => ['config', 'productos', 'clientes', 'pedidos'].every(c => S.loaded.has(c));
export const pendientes = () => Object.values(S.pend).reduce((a, b) => a + b, 0);

// ---------------------------------------------------------------- mapas y listas derivadas
export const prodMap = () => memoize('prodMap', () => new Map(S.productos.map(p => [p.id, p])));
export const cliMap = () => memoize('cliMap', () => new Map(S.clientes.map(c => [c.id, c])));
export const eqMap = () => memoize('eqMap', () => new Map(S.equipo.map(m => [m.id, m])));
// Las ventas sin nombre se guardan en dos clientes (menudeo y mayoreo), como en la hoja; en pantalla es uno solo: General.
export const nombreCliente = id => { const c = cliMap().get(id); return c?.generico ? 'General' : c?.nombre || 'Cliente sin nombre'; };
export const nombreMiembro = id => eqMap().get(id)?.nombre || '—';
export const primerNombre = id => nombreMiembro(id).split(' ')[0];
export const productosActivos = () => S.productos.filter(p => p.activo !== false);
export const vendedores = () => S.equipo.filter(m => m.vende && m.activo !== false && !compraParaVender(m));
// Vendedor "a precio vendedor": compra las galletas más baratas y se queda con lo que gane al revenderlas. No cobra comisión
// ni entra a la app: aquí solo se anota lo que se lleva, como venta a un cliente ligado a él.
export const compraParaVender = m => !!m?.vende && condicionEn(m).esquema === 'precio';
export const idClienteDe = miembroId => `vend-${miembroId}`;
// Precio de vendedor de un producto. Si no se ha escrito uno: mayoreo menos la parte de la ganancia que tocaría de comisión,
// redondeado (a pesos hasta $20, de 5 en 5 de ahí en adelante).
export function precioVendedor(p) {
  const puesto = +p?.precios?.VENDEDOR;
  if (puesto > 0) return puesto;
  const may = +(p?.precios?.MAYOREO || p?.precios?.MENUDEO) || 0, costo = +p?.costo || 0;
  const x = may - Math.max(0, may - costo) * pctComisionGeneral(), paso = x > 20 ? 5 : 1;
  return Math.min(may, Math.round(x / paso) * paso);
}

export const todosPedidos = () => memoize('todos', () => {
  const liveIds = new Set(S.pedidos.map(p => p.id));
  const arch = Object.values(S.archivo).flat().filter(p => !liveIds.has(p.id)).map(p => ({ ...p, archivado: true }));
  // dos ventas del mismo minuto: la que se anotó al último va primero
  return [...S.pedidos, ...arch].filter(p => p.fecha).sort((a, b) => b.fecha.localeCompare(a.fecha) || String(b.registrado || '').localeCompare(String(a.registrado || '')));
});
export const aniosConVentas = () => memoize('anios', () => {
  const s = new Set(todosPedidos().map(p => +p.fecha.slice(0, 4)));
  s.add(new Date().getFullYear());
  return [...s].sort((a, b) => b - a);
});
export const porCobrar = p => p.estatus === 'CONSIGNACIÓN' || (p.estatus === 'VENDIDO' && p.pago === 'CRÉDITO' && !p.cobrado);
// Le falta algo (entregarla, liquidarla o cobrarla): nunca se guarda en un año cerrado.
export const abierta = p => p.estatus === 'POR ENTREGAR' || porCobrar(p);
// El año en curso y el anterior siempre quedan abiertos: de ahí salen Resurtir, el plan de cocina y los sueldos de todo el equipo.
export const sePuedeCerrar = anio => +anio < new Date().getFullYear() - 1;

export function totalesItems(items) {
  let total = 0, costoTotal = 0;
  for (const i of items) { total += (+i.cant || 0) * (+i.precio || 0); costoTotal += (+i.cant || 0) * (+i.costo || 0); }
  return { total: round2(total), costoTotal: round2(costoTotal) };
}
export const kilosDe = p => p.items.reduce((s, i) => s + ((+i.cant || 0) * (prodMap().get(i.productoId)?.gramos || 0)) / 1000, 0);
export const resumenItems = (items, max = 3) => {
  const pm = prodMap();
  const t = items.filter(i => i.cant > 0).map(i => `${i.cant} × ${pm.get(i.productoId)?.nombre || 'producto'}`);
  return t.length > max ? `${t.slice(0, max).join(', ')} y ${t.length - max} más` : t.join(', ');
};

// Fecha en que una venta cuenta para la semana: las de crédito cuentan hasta que se cobran (en la semana del cobro).
export const fechaCuenta = p => (p.pago === 'CRÉDITO' ? (p.cobrado ? (p.cobradoEl || p.fecha) : null) : p.fecha);

// ---------- semanas y reparto (como tu hoja CALCULAR, con sueldos fijos de vendedores)
export function semanas(anio) {
  return memoize(`sem${anio}`, () => {
    const m = new Map();
    for (const p of todosPedidos()) {
      const f = p.estatus === 'VENDIDO' ? fechaCuenta(p) : null;
      if (!f || !f.startsWith(String(anio))) continue;
      const { sem } = semanaDe(f);
      let w = m.get(sem);
      if (!w) m.set(sem, w = { anio, sem, venta: 0, costo: 0, pedidos: 0, kilos: 0, ganPV: 0, porVendedor: {} });
      const t = +p.total || 0, c = +p.costoTotal || 0;
      // Ganancia de lo vendido a precio de vendedor: él ya se llevó su parte, así que de ahí no sale comisión.
      const pv = totalesItems((p.items || []).filter(i => i.tipo === 'VENDEDOR')), gpv = pv.total - pv.costoTotal;
      w.ganPV += gpv;
      w.venta += t;
      w.costo += c;
      w.pedidos++;
      w.kilos += kilosDe(p);
      const v = (w.porVendedor[p.vendedorId] ||= { venta: 0, costo: 0, pedidos: 0, ganPV: 0 });
      v.ganPV += gpv;
      v.venta += t;
      v.costo += c;
      v.pedidos++;
    }
    return m;
  });
}

export const ESQUEMAS = { comision: 'Solo comisión', sueldo: 'Sueldo + comisión', precio: 'Precio vendedor' };
export const COCINA = 'cocina';
// Condiciones de pago de cada vendedor, con fecha: un cambio (de comisión o de sueldo) cuenta desde su fecha, no hacia atrás.
export function condiciones(m) {
  const c = Array.isArray(m?.condiciones) && m.condiciones.length ? m.condiciones
    : [{ desde: '0000-01-01', esquema: m?.esquema || 'comision', comision: m?.comision ?? null, sueldoSemanal: +m?.sueldoSemanal || 0 }];
  return [...c].sort((a, b) => String(a.desde).localeCompare(String(b.desde)));
}
export function condicionEn(m, dia = todayIso()) {
  let t = null;
  for (const x of condiciones(m)) if (String(x.desde) <= dia) t = x;
  return t || { desde: '0000-01-01', esquema: 'comision', comision: null, sueldoSemanal: 0 };
}
// Como en tu hoja: de la ganancia, 70% es para sueldos; de eso, 40% vendedores y 60% cocina; el 30% queda al negocio.
// A cada vendedor le toca su parte sobre la ganancia de lo que él vendió (40% del 70% = 28%); sumado da tu columna "Vendedores".
export const pctComisionGeneral = (cfg = S.config) => (+cfg.pctSueldos || 0) * (+cfg.pctVendedores || 0);
export const pctCocina = (cfg = S.config) => (+cfg.pctSueldos || 0) * (1 - (+cfg.pctVendedores || 0));
// De lo vendido a precio de vendedor no sale comisión: cocina y negocio se lo reparten en la misma proporción de siempre (42 y 30).
export const pctCocinaPV = (cfg = S.config) => { const c = pctCocina(cfg), resto = 1 - pctComisionGeneral(cfg); return resto > 0 ? Math.min(1, c / resto) : 0; };
// Los porcentajes de Ajustes también llevan fecha: un cambio cuenta desde la semana en que se hace y no mueve las ya pagadas.
export function porcentajesEn(dia = todayIso()) {
  const { pctSueldos, pctVendedores, historialPct } = S.config;
  let t = null;
  for (const x of [...(historialPct || [])].sort((a, b) => String(a.desde).localeCompare(String(b.desde)))) if (String(x.desde) <= dia) t = x;
  return t || { pctSueldos, pctVendedores };
}
export function historialCon({ pctSueldos, pctVendedores }) {
  const c = S.config;
  if (pctSueldos === c.pctSueldos && pctVendedores === c.pctVendedores) return c.historialPct || null;
  const antes = c.historialPct?.length ? c.historialPct : [{ desde: '0000-01-01', pctSueldos: c.pctSueldos, pctVendedores: c.pctVendedores }];
  const { anio, sem } = semanaActual();
  const desde = toLocalIso(rangoSemana(anio, sem)[0]).slice(0, 10);
  return [...antes.filter(x => x.desde !== desde), { desde, pctSueldos, pctVendedores }];
}
export const pctDeCondicion = (c, cfg = S.config) => (c && c.comision != null && c.comision !== '' ? +c.comision : pctComisionGeneral(cfg));
export const pctComisionDe = (m, dia = todayIso()) => pctDeCondicion(condicionEn(m, dia), porcentajesEn(dia));
const finSemana = (anio, sem) => toLocalIso(rangoSemana(anio, sem)[1]).slice(0, 10);
// Sueldo fijo de un vendedor en una semana: cuenta completa la semana en que empieza, y hasta la semana en que se da de baja.
export function sueldoFijo(m, anio, sem) {
  if (!m || (m.activo === false && !m.bajaEl)) return 0;
  const [ini] = rangoSemana(anio, sem);
  if (m.bajaEl && toLocalIso(ini).slice(0, 10) > m.bajaEl) return 0;
  const c = condicionEn(m, finSemana(anio, sem));
  return c.esquema === 'sueldo' && +c.sueldoSemanal > 0 ? +c.sueldoSemanal : 0;
}
// Reparto de una semana: costo de producto, parte de cocina, comisiones y sueldos fijos; lo que queda es del negocio.
export function reparto(anio, sem) {
  return memoize(`rep${anio}-${sem}`, () => {
    const w = semanas(anio).get(sem);
    const fin = finSemana(anio, sem);
    const cfg = porcentajesEn(fin);
    const venta = w?.venta || 0, costo = w?.costo || 0, ganancia = venta - costo;
    const ganPV = w?.ganPV || 0;
    const cocina = Math.max(0, ganancia - ganPV) * pctCocina(cfg) + Math.max(0, ganPV) * pctCocinaPV(cfg);
    const personas = {};
    for (const [id, v] of Object.entries(w?.porVendedor || {})) {
      const pct = pctComisionDe(eqMap().get(id), fin);
      const gan = v.venta - v.costo;
      personas[id] = { id, venta: v.venta, costo: v.costo, ganancia: gan, pedidos: v.pedidos, pct, ganPV: v.ganPV, comision: Math.max(0, gan - v.ganPV) * pct, sueldo: 0, cocina: (gan - v.ganPV) * pctCocina(cfg) + v.ganPV * pctCocinaPV(cfg) };
    }
    for (const m of S.equipo) {
      const sf = sueldoFijo(m, anio, sem);
      if (sf) (personas[m.id] ||= { id: m.id, venta: 0, costo: 0, ganancia: 0, pedidos: 0, ganPV: 0, pct: pctComisionDe(m, fin), comision: 0, sueldo: 0, cocina: 0 }).sueldo = sf;
    }
    let comisiones = 0, sueldosFijos = 0;
    for (const p of Object.values(personas)) { p.total = p.comision + p.sueldo; comisiones += p.comision; sueldosFijos += p.sueldo; }
    return {
      anio, sem, cfg, venta, costo, ganancia, ganPV, cocina, comisiones, sueldosFijos, vendedores: comisiones + sueldosFijos,
      negocio: ganancia - cocina - comisiones - sueldosFijos, personas, margen: venta ? ganancia / venta : 0, pedidos: w?.pedidos || 0, kilos: w?.kilos || 0,
    };
  });
}
export function sumaReparto(lista) {
  const t = { venta: 0, costo: 0, ganancia: 0, ganPV: 0, cocina: 0, comisiones: 0, sueldosFijos: 0, vendedores: 0, negocio: 0, pedidos: 0, kilos: 0, personas: {} };
  for (const r of lista) {
    for (const k of ['venta', 'costo', 'ganancia', 'ganPV', 'cocina', 'comisiones', 'sueldosFijos', 'vendedores', 'negocio', 'pedidos', 'kilos']) t[k] += r[k] || 0;
    for (const p of Object.values(r.personas || {})) {
      const x = (t.personas[p.id] ||= { id: p.id, venta: 0, costo: 0, ganancia: 0, ganPV: 0, pedidos: 0, comision: 0, sueldo: 0, cocina: 0, total: 0 });
      for (const k of ['venta', 'costo', 'ganancia', 'ganPV', 'pedidos', 'comision', 'sueldo', 'cocina', 'total']) x[k] += p[k] || 0;
    }
  }
  t.margen = t.venta ? t.ganancia / t.venta : 0;
  return t;
}
export function nombreCocina() {
  const c = S.equipo.filter(m => m.cocina && m.activo !== false);
  return c.length === 1 ? `Cocina (${c[0].nombre.split(' ')[0]})` : 'Cocina';
}
export const nombrePersona = id => (id === COCINA ? nombreCocina() : nombreMiembro(id));
// ---------- pagos de sueldos: lo que toca contra lo que ya se pagó
// Un pago cubre semanas de una persona, o de todos. Guarda cuánto se le dio a cada quien por semana; si después se anota,
// se corrige o se borra una venta de esa semana, la diferencia sale como ajuste (a favor o en contra).
const cubre = (pago, persona) => !pago.para || pago.para === 'todos' || pago.para === persona;
const semanasDe = pago => (pago.semanas || []).map(Number);
const pagosDe = (anio, sem) => memoize(`pgs${anio}-${sem}`, () => S.pagos.filter(p => +p.anio === +anio && semanasDe(p).includes(+sem)));
function leToca(persona, anio, sem) {
  const r = reparto(+anio, +sem);
  return round2(persona === COCINA ? r.cocina : r.personas[persona]?.total || 0);
}
function parteDelPago(pago, persona, sem) {
  const detalle = pago.porSemana?.[sem];
  if (detalle) return +detalle[persona] || 0;
  if (!pago.montos) return leToca(persona, pago.anio, sem); // los que venían de tus notas "cobrado": se dan por completos
  const sems = semanasDe(pago), total = +pago.montos[persona] || 0;
  if (sems.length === 1) return total;
  // Pago de varias semanas sin desglose: si no cuadra, la diferencia se le carga a la última.
  const ultima = Math.max(...sems);
  if (sem !== ultima) return leToca(persona, pago.anio, sem);
  return round2(total - sems.filter(s => s !== ultima).reduce((a, s) => a + leToca(persona, pago.anio, s), 0));
}
// La cuenta de una persona en una semana. "falta" es lo que se le debe; negativo si se le pagó de más.
export function cuentaSemana(persona, anio, sem) {
  return memoize(`cta${persona}-${anio}-${sem}`, () => {
    const toca = leToca(persona, anio, sem);
    const pagos = pagosDe(anio, sem).filter(p => cubre(p, persona));
    const pagado = round2(pagos.reduce((a, p) => a + parteDelPago(p, persona, +sem), 0));
    const dif = round2(toca - pagado);
    return { persona, anio, sem, toca, pagado, falta: Math.abs(dif) < 0.05 ? 0 : dif, pagos };
  });
}
export function deudasSemana(anio, sem) {
  const r = reparto(anio, sem);
  const ids = new Set(Object.values(r.personas).filter(p => p.total > 0.004).map(p => p.id));
  if (r.cocina > 0.004) ids.add(COCINA);
  // También quien ya cobró aunque hoy no le toque nada (se borró o se corrigió una venta).
  for (const p of pagosDe(anio, sem)) Object.keys(p.porSemana?.[sem] || (semanasDe(p).length === 1 && p.montos) || {}).forEach(id => ids.add(id));
  const me = S.me || {};
  return [...ids].filter(id => me.admin || id === me.miembroId || (id === COCINA && me.cocina))
    .map(id => cuentaSemana(id, anio, sem)).filter(c => c.toca || c.pagado).map(c => ({ ...c, monto: c.toca, pago: c.pagos.length && !c.falta ? c.pagos[0] : null }));
}
export function estadoPagoSemana(anio, sem) {
  const d = deudasSemana(anio, sem);
  if (!d.length) return '';
  if (d.every(x => !x.falta)) return 'pagada';
  if (d.every(x => x.pagos.length)) return 'ajuste';
  return d.some(x => x.pagos.length) ? 'parcial' : 'pendiente';
}
// Lo que se debe por persona de semanas ya cerradas (desde Ajustes, "controlar pagos desde").
export function porPagar() {
  return memoize('porPagar', () => {
    const hoy = semanaActual();
    const cerrados = S.me?.admin ? [] : (S.config.aniosCerrados || []).map(Number); // esas ventas solo las ve administración
    const out = {};
    for (let y = +S.config.pagosDesde || hoy.anio; y <= hoy.anio; y++) {
      if (cerrados.includes(y)) continue;
      const ultima = y === hoy.anio ? hoy.sem - 1 : semanasDelAnio(y);
      for (let sem = 1; sem <= ultima; sem++) {
        for (const x of deudasSemana(y, sem)) {
          if (!x.falta) continue;
          const o = (out[x.persona] ||= { persona: x.persona, monto: 0, semanas: [] });
          o.monto = round2(o.monto + x.falta);
          o.semanas.push({ anio: y, sem, monto: x.falta, ajuste: x.pagos.length > 0 });
        }
      }
    }
    return out;
  });
}
// ¿La venta ya había entrado en un pago a su vendedor? Las que se anotan después de pagar todavía se pueden corregir.
const cuandoSePago = x => x.registrado || (x.fecha ? `${x.fecha}T23:59:59` : '');
export function semanaPagadaDe(p) {
  const f = p?.estatus === 'VENDIDO' ? fechaCuenta(p) : null;
  if (!f) return false;
  const w = semanaDe(f);
  return pagosDe(w.anio, w.sem).some(x => cubre(x, p.vendedorId) && (!p.registrado || !cuandoSePago(x) || p.registrado <= cuandoSePago(x)));
}
// ¿Cae en una semana que ya se le pagó a alguien? Entonces lo que cambie sale como ajuste.
export function caeEnPagada(p) {
  const f = p?.estatus === 'VENDIDO' ? fechaCuenta(p) : null;
  if (!f) return false;
  const w = semanaDe(f);
  return pagosDe(w.anio, w.sem).some(x => cubre(x, p.vendedorId) || cubre(x, COCINA));
}

// ---------- insumos, recetas y costo de cada producto
export const insMap = () => memoize('insMap', () => new Map(S.insumos.map(i => [i.id, i])));
export const recetaMap = () => memoize('recMap', () => new Map(S.recetas.map(r => [r.id, r])));
export const costoTanda = r => (r?.ingredientes || []).reduce((a, g) => a + (+g.cantidad || 0) * (+insMap().get(g.insumoId)?.costoUnitario || 0), 0) + (+r?.otrosPorTanda || 0);
export function costoCalculado(prod) {
  const r = recetaMap().get(prod?.recetaId);
  if (!r || !(+prod.gramos > 0) || !(+r.rindeGramos > 0)) return null;
  const ingredientes = costoTanda(r) * (+prod.gramos / +r.rindeGramos);
  return { ingredientes, empaque: +prod.empaque || 0, total: round2(ingredientes + (+prod.empaque || 0)), receta: r };
}
// Cuánto se usa de cada insumo en N tandas de una receta (la cocina hornea por receta y luego empaca lo que piden los pedidos).
export function consumoTandas(recetaId, tandas) {
  const receta = recetaMap().get(recetaId) || null;
  const insumos = new Map();
  if (!receta || !(+tandas > 0)) return { insumos, receta };
  for (const g of receta.ingredientes || []) if (g.insumoId && +g.cantidad > 0) insumos.set(g.insumoId, (insumos.get(g.insumoId) || 0) + +g.cantidad * +tandas);
  return { insumos, receta };
}
// Lo que se empacó en una horneada (las de antes guardaban un solo producto).
export const empacadoDe = h => (Array.isArray(h?.empaque) ? h.empaque : h?.productoId ? [{ productoId: h.productoId, cant: +h.cant || 0 }] : []);
export const gramosEmpacados = h => empacadoDe(h).reduce((a, e) => a + (+e.cant || 0) * (+prodMap().get(e.productoId)?.gramos || 0), 0);
// Tandas enteras para cubrir unos gramos; la receta rinde "aproximadamente", así que se da un 5% de holgura (1.03 tandas = 1).
export const tandasPara = (gramos, receta) => Math.max(1, Math.ceil(gramos / (+receta?.rindeGramos || 1) - 0.05));
// Kilos que piden los pedidos por entregar (aún no preparados), por receta.
// Plan de la semana para cocina: lo que piden los pedidos por entregar + lo que suelen llevar las tiendas que
// tocan resurtir en los próximos días (promedio de sus últimas 3 compras) + el menudeo de siempre.
export function planSemana(dias = 7) {
  return memoize(`plan${dias}`, () => {
    const pm = prodMap();
    const st = statsClientes();
    const cm = cliMap();
    const out = new Map();
    const fila = rid => {
      if (!out.has(rid)) out.set(rid, { recetaId: rid, gramos: 0, pedidos: 0, tiendas: 0, menudeo: 0, promedio: 0, porProducto: new Map(), listaTiendas: [] });
      return out.get(rid);
    };
    const sumar = (items, factor, campo) => {
      const vistos = new Set();
      for (const i of items) {
        const prod = pm.get(i.productoId);
        if (!prod?.recetaId || !(+prod.gramos > 0)) continue;
        const f = fila(prod.recetaId);
        const g = i.cant * +prod.gramos * factor;
        f.gramos += g; f[campo] += g;
        f.porProducto.set(i.productoId, (f.porProducto.get(i.productoId) || 0) + i.cant * factor);
        vistos.add(prod.recetaId);
      }
      return vistos;
    };
    const pendientes = new Set();
    const recientes = new Map();
    const desde = toLocalIso(new Date(Date.now() - 28 * 864e5)).slice(0, 10);
    const genericos = [];
    for (const p of todosPedidos()) {
      if (p.estatus === 'POR ENTREGAR' && !p.preparado) { sumar(p.items, 1, 'pedidos'); pendientes.add(p.clienteId); continue; }
      if (p.estatus !== 'VENDIDO' && p.estatus !== 'CONSIGNACIÓN') continue;
      const c = cm.get(p.clienteId);
      if (c?.generico) { if (p.fecha.slice(0, 10) >= desde) genericos.push(p); continue; }
      const l = recientes.get(p.clienteId) || [];
      if (l.length < 3) { l.push(p); recientes.set(p.clienteId, l); }
    }
    for (const c of S.clientes) {
      if (c.activo === false || c.generico || pendientes.has(c.id)) continue;
      const s = st.get(c.id);
      const ult = recientes.get(c.id);
      if (!s?.ultimo || !ult?.length) continue;
      const intervalo = s.intervalo || +S.config.diasResurtir || 7;
      if (s.diasDesde > Math.max(60, intervalo * 4)) continue;
      const primera = Math.max(0, intervalo - s.diasDesde);
      if (primera >= dias) continue;
      // si ya pasó el doble de su frecuencia sin comprar, cuenta a medias: quizá ya no compre
      const visitas = Math.min(4, 1 + Math.floor((dias - 1 - primera) / intervalo)) * (s.diasDesde > intervalo * 2 ? 0.5 : 1);
      const items = ult.flatMap(p => p.items);
      for (const rid of sumar(items, visitas / ult.length, 'tiendas')) fila(rid).listaTiendas.push(c.nombre);
    }
    for (const p of genericos) sumar(p.items, dias / 28, 'menudeo');
    // referencia: lo que salió por semana en las últimas 4 semanas (sin contar pedidos por entregar)
    for (const p of todosPedidos()) {
      if ((p.estatus !== 'VENDIDO' && p.estatus !== 'CONSIGNACIÓN') || p.fecha.slice(0, 10) < desde) continue;
      for (const i of p.items) {
        const prod = pm.get(i.productoId);
        if (prod?.recetaId && +prod.gramos > 0) fila(prod.recetaId).promedio += (i.cant * +prod.gramos) / 4;
      }
    }
    return [...out.values()].filter(f => f.gramos > 0 || f.promedio > 0);
  });
}
export function necesidadPorReceta() {
  const pm = prodMap();
  const out = new Map();
  for (const p of todosPedidos()) {
    if (p.estatus !== 'POR ENTREGAR' || p.preparado) continue;
    for (const i of p.items) {
      const prod = pm.get(i.productoId);
      if (!prod?.recetaId || !(+prod.gramos > 0)) continue;
      const x = out.get(prod.recetaId) || { gramos: 0, porProducto: new Map() };
      x.gramos += i.cant * +prod.gramos;
      x.porProducto.set(i.productoId, (x.porProducto.get(i.productoId) || 0) + i.cant);
      out.set(prod.recetaId, x);
    }
  }
  return out;
}
// Para cuántas tandas de cada receta alcanza lo que hay de un insumo.
export function alcanza(insumo) {
  const out = [];
  for (const r of S.recetas) {
    const g = (r.ingredientes || []).find(x => x.insumoId === insumo.id);
    if (g && +g.cantidad > 0) out.push({ receta: r, tandas: Math.max(0, Math.floor(((+insumo.cantidad || 0) + 1e-9) / +g.cantidad)) });
  }
  return out;
}
export const bajoMinimo = i => +i.minimo > 0 && (+i.cantidad || 0) <= +i.minimo;
export const CATEGORIAS = { ingredientes: 'Ingredientes', empaque: 'Empaque y etiquetas', gas: 'Gas y luz', transporte: 'Transporte', equipo: 'Equipo y utensilios', otro: 'Otros gastos' };
// Las compras de AppSheet no tenían renglones: se ven como un gasto.
export const lineasDe = c => (Array.isArray(c?.lineas) && c.lineas.length ? c.lineas : [{ concepto: c?.concepto || 'Compra', categoria: 'sin', total: +c?.total || 0 }]);
export const categoriaDe = l => (l.insumoId ? 'ingredientes' : l.categoria || 'otro');

// ---------- clientes: frecuencia de compra para "resurtir"
// Cada tienda guarda un resumen (qué días compró y qué llevó la última vez). Así quien vende sabe a cuáles les toca aunque
// las haya surtido otra persona, sin ver ventas ajenas ni montos.
const MAX_DIAS = 9;
const diaDe = p => p.fecha.slice(0, 10);
function resumenDe(lista) {
  const xs = [...lista].sort((a, b) => a.fecha.localeCompare(b.fecha));
  const ult = xs[xs.length - 1];
  return {
    dias: [...new Set(xs.map(diaDe))].slice(-MAX_DIAS),
    items: ult ? ult.items.filter(i => +i.cant > 0).map(i => ({ productoId: i.productoId, cant: +i.cant })) : [],
  };
}
const firmaResumen = r => JSON.stringify([r?.dias || [], (r?.items || []).map(i => [i.productoId, +i.cant])]);
export function statsClientes() {
  return memoize('statsCli', () => {
    const m = new Map();
    const asc = [...todosPedidos()].reverse();
    const anio = String(new Date().getFullYear());
    for (const p of asc) {
      if (p.estatus === 'CANCELADO') continue;
      let s = m.get(p.clienteId);
      if (!s) m.set(p.clienteId, s = { dias: [], total: 0, totalAnio: 0, pedidos: 0, ultimo: null, consignas: [], creditos: [], merma: 0 });
      const dia = p.fecha.slice(0, 10);
      if (s.dias[s.dias.length - 1] !== dia) s.dias.push(dia);
      s.ultimo = p;
      if (p.estatus === 'CONSIGNACIÓN') s.consignas.push(p);
      if (p.estatus === 'VENDIDO') {
        s.total += +p.total || 0;
        s.pedidos++;
        if (p.fecha.startsWith(anio)) s.totalAnio += +p.total || 0;
        if (p.pago === 'CRÉDITO' && !p.cobrado) s.creditos.push(p);
      }
    }
    if (!S.me?.admin) {
      for (const c of S.clientes) {
        const dias = c.resumen?.dias || [];
        if (c.generico || !dias.length) continue;
        let s = m.get(c.id);
        if (!s) m.set(c.id, s = { dias: [], total: 0, totalAnio: 0, pedidos: 0, ultimo: null, consignas: [], creditos: [], merma: 0 });
        s.dias = [...new Set([...s.dias, ...dias])].sort();
        const ult = dias[dias.length - 1];
        if (!s.ultimo || diaDe(s.ultimo) < ult) s.ultimo = { fecha: `${ult}T12:00:00`, clienteId: c.id, items: c.resumen.items || [], total: null, ajeno: true };
      }
    }
    for (const s of m.values()) {
      const gaps = [];
      for (let i = 1; i < s.dias.length; i++) gaps.push(diasEntre(s.dias[i - 1], s.dias[i]));
      const rec = gaps.slice(-8).sort((a, b) => a - b);
      s.intervalo = rec.length ? clamp(rec[Math.floor(rec.length / 2)], 3, 60) : null;
      s.diasDesde = s.ultimo ? diasDesde(s.ultimo.fecha) : null;
    }
    return m;
  });
}
export function listaResurtir() {
  return memoize('resurtir', () => {
    const st = statsClientes();
    const out = [];
    for (const c of S.clientes) {
      if (c.activo === false || c.generico || c.miembroId) continue; // a un vendedor no se le visita
      const s = st.get(c.id);
      if (!s?.ultimo) { out.push({ c, s: null, estado: 'nueva', ratio: -1 }); continue; }
      const intervalo = s.intervalo || +S.config.diasResurtir || 7;
      const ratio = s.diasDesde / intervalo;
      const perdida = s.diasDesde > Math.max(60, intervalo * 4);
      const estado = perdida ? 'perdida' : ratio >= 1 ? 'toca' : ratio >= 0.7 ? 'pronto' : 'aldia';
      out.push({ c, s, intervalo, ratio, estado });
    }
    return out.sort((a, b) => b.ratio - a.ratio);
  });
}

export function buscarPedidos(lista, q) {
  const t = norm(q).trim();
  if (!t) return lista;
  const cm = cliMap();
  return lista.filter(p => norm(`${cm.get(p.clienteId)?.nombre} ${p.comentario} ${folio(p.id)} ${nombreMiembro(p.vendedorId)}`).includes(t));
}

// ---------------------------------------------------------------- acciones
export function clean(o) {
  if (Array.isArray(o)) return o.map(clean);
  if (o && typeof o === 'object' && Object.getPrototypeOf(o) === Object.prototype) {
    const r = {};
    for (const [k, v] of Object.entries(o)) {
      if (v === undefined || k === 'archivado' || k === 'id' || k === 'actualizado') continue;
      r[k] = clean(v);
    }
    return r;
  }
  return o;
}
const quien = () => S.me?.email || '';

// Escrituras que acompañan a una venta (el resumen de la tienda, el año cerrado). Van aparte: si alguna falla, la venta no se pierde.
const acompanar = ops => { if (ops.length) backend.batchWrite(ops).catch(e => console.warn('datos que acompañan a la venta', e)); };
// Si la venta estaba en un año cerrado, se quita de ahí al volver a guardarla: no deben quedar dos copias.
function opsSacarDeArchivo(id) {
  for (const [y, arr] of Object.entries(S.archivo)) {
    if (arr.some(p => p.id === id)) return [{ type: 'set', col: 'archivo', id: String(y), data: { anio: +y, datos: JSON.stringify(arr.filter(p => p.id !== id)) } }];
  }
  return [];
}
// Deja al día el resumen de la tienda (o de las dos, si a la venta se le cambió el cliente).
function opsResumen(nuevo, antes = null) {
  const ops = [];
  for (const id of new Set([nuevo?.clienteId, antes?.clienteId].filter(Boolean))) {
    const c = cliMap().get(id);
    if (!c || c.generico) continue;
    const lista = todosPedidos().filter(p => p.clienteId === id && p.estatus !== 'CANCELADO' && p.id !== nuevo?.id && p.id !== antes?.id);
    if (nuevo?.clienteId === id && nuevo.estatus !== 'CANCELADO') lista.push(nuevo);
    let r = resumenDe(lista);
    if (!S.me?.admin) {
      // Quien vende solo ve lo suyo: se parte de lo que ya dice la tienda y se cambia nada más lo de esta venta.
      const base = c.resumen || { dias: [], items: [] };
      const quita = antes?.clienteId === id ? diaDe(antes) : null;
      const dias = [...new Set([...(base.dias || []).filter(d => d !== quita || lista.some(p => diaDe(p) === d)), ...r.dias])].sort().slice(-MAX_DIAS);
      const mia = r.dias[r.dias.length - 1];
      r = { dias, items: mia && mia >= dias[dias.length - 1] ? r.items : base.items || [] };
    }
    if (firmaResumen(r) !== firmaResumen(c.resumen)) ops.push({ type: 'merge', col: 'clientes', id, data: { resumen: r } });
  }
  return ops;
}

export function guardarPedido(p) {
  const items = (p.items || []).filter(i => +i.cant > 0).map(i => ({ ...i, cant: +i.cant, precio: round2(+i.precio || 0), costo: +i.costo || 0 }));
  const data = clean({ ...p, items, ...totalesItems(items), editadoPor: quien() });
  if (!data.registrado) data.registrado = nowIso();
  if (data.estatus !== 'POR ENTREGAR') delete data.entrega;
  if (data.cobrado === undefined) data.cobrado = data.pago !== 'CRÉDITO';
  const id = p.id || newId();
  const antes = p.id ? todosPedidos().find(x => x.id === p.id) || null : null;
  backend.set('pedidos', id, data).catch(fallo('guardar la venta'));
  acompanar([...opsSacarDeArchivo(id), ...opsResumen({ ...data, id }, antes)]);
  return id;
}
function cambiarPedido(p, patch) {
  // Una venta pendiente que quedó en un año cerrado vuelve completa a las ventas abiertas.
  if (p.archivado) {
    backend.set('pedidos', p.id, clean({ ...p, ...patch })).catch(fallo('actualizar la venta'));
    acompanar(opsSacarDeArchivo(p.id));
  } else backend.update('pedidos', p.id, clean(patch)).catch(fallo('actualizar la venta'));
}
export function borrarPedido(id) {
  const p = todosPedidos().find(x => x.id === id);
  backend.remove('pedidos', id).catch(fallo('borrar la venta'));
  acompanar([...opsSacarDeArchivo(id), ...(p ? opsResumen(null, p) : [])]);
}
export function marcarEntregado(p) {
  const patch = { estatus: 'VENDIDO', fecha: nowIso(), pedidoEl: p.fecha, editadoPor: quien() };
  cambiarPedido(p, patch);
  acompanar(opsResumen({ ...p, ...patch }, p));
}
export const marcarCobrado = p => cambiarPedido(p, { cobrado: true, cobradoEl: nowIso(), editadoPor: quien() });
export const togglePreparado = p => cambiarPedido(p, { preparado: !p.preparado });

// Liquidar consignación: filas = [{quedan, merma}] en el mismo orden que p.items; nueva = cantidades a dejar otra vez.
export function liquidar(p, filas, nueva) {
  const ahora = nowIso();
  const vendidos = p.items.map((it, i) => ({ ...it, cant: Math.max(0, it.cant - (filas[i]?.quedan || 0)) })).filter(it => it.cant > 0);
  const tot = totalesItems(vendidos);
  const consignacion = {
    dejadoEl: p.fecha, liquidadoEl: ahora,
    original: p.items.map(i => ({ productoId: i.productoId, cant: i.cant })),
    quedaron: filas.map(f => f.quedan || 0), merma: filas.map(f => f.merma || 0),
    mermaCosto: round2(p.items.reduce((s, it, i) => s + (filas[i]?.merma || 0) * (+it.costo || 0), 0)),
  };
  const data = clean({ ...p, items: vendidos, ...tot, estatus: tot.total > 0 ? 'VENDIDO' : 'CANCELADO', fecha: ahora, consignacion, editadoPor: quien() });
  backend.set('pedidos', p.id, data).catch(fallo('liquidar la consignación'));
  acompanar(opsSacarDeArchivo(p.id));
  let nuevaId = null;
  if (nueva && nueva.some(n => n > 0)) {
    nuevaId = guardarPedido({
      clienteId: p.clienteId, vendedorId: p.vendedorId, pago: p.pago || 'EFECTIVO', estatus: 'CONSIGNACIÓN', fecha: ahora,
      items: p.items.map((it, i) => ({ ...it, cant: nueva[i] || 0 })), comentario: 'Se dejó al liquidar la consignación anterior.',
    });
  } else acompanar(opsResumen({ ...data, id: p.id }, p));
  return { total: tot.total, nuevaId };
}

function guardarSimple(col, obj, extra = {}) {
  const id = obj.id || newId();
  backend.set(col, id, clean({ ...obj, ...extra })).catch(fallo(`guardar en ${col}`));
  return id;
}
export const guardarCliente = c => guardarSimple('clientes', c, { editadoPor: quien() });
export const guardarProducto = p => guardarSimple('productos', p);
// filas = [{ anio, sem, montos: { persona: monto } }]. Se guarda el desglose por semana para poder comparar después.
export function registrarPago({ para = 'todos', filas, fecha = todayIso(), nota = '' }) {
  const porAnio = {};
  for (const f of filas) {
    const a = (porAnio[f.anio] ||= { semanas: [], montos: {}, porSemana: {} });
    a.semanas.push(+f.sem);
    a.porSemana[f.sem] = Object.fromEntries(Object.entries(f.montos).map(([p, v]) => [p, round2(v)]));
    for (const [p, v] of Object.entries(f.montos)) a.montos[p] = round2((a.montos[p] || 0) + round2(v));
  }
  return Object.entries(porAnio).map(([y, a]) => guardarSimple('pagos', { anio: +y, ...a, fecha, registrado: nowIso(), nota, para }, { por: quien() }));
}
export const guardarReceta = r => guardarSimple('recetas', r);
export const borrar = (col, id) => backend.remove(col, id).catch(fallo(`borrar en ${col}`));
export const guardarConfig = cfg => backend.set('config', 'app', clean({ ...S.config, ...cfg })).catch(fallo('guardar ajustes'));
const r4 = n => Math.round((+n || 0) * 10000) / 10000;

// Compras: los renglones de ingredientes suben el inventario y guardan el último precio por unidad.
const porInsumo = c => {
  const m = new Map();
  for (const l of c?.lineas || []) if (l.insumoId && +l.cantidad > 0) {
    const x = m.get(l.insumoId) || { cantidad: 0, total: 0 };
    x.cantidad += +l.cantidad;
    x.total += +l.total || 0;
    m.set(l.insumoId, x);
  }
  return m;
};
export function guardarCompra(c, anterior = null) {
  const id = c.id || newId();
  const lineas = (c.lineas || []).filter(l => (l.insumoId ? +l.cantidad > 0 : (l.concepto || +l.total > 0))).map(l => (l.insumoId
    ? { insumoId: l.insumoId, cantidad: r4(l.cantidad), total: round2(l.total) }
    : { concepto: (l.concepto || '').trim(), categoria: l.categoria || 'otro', total: round2(l.total) }));
  const total = round2(lineas.reduce((a, l) => a + (+l.total || 0), 0));
  const concepto = lineas.map(l => (l.insumoId ? insMap().get(l.insumoId)?.nombre : l.concepto)).filter(Boolean).join(', ');
  const data = clean({ ...c, lineas, total, concepto, por: quien() });
  const ops = [{ type: 'set', col: 'compras', id, data }];
  const antes = porInsumo(anterior), ahora = porInsumo(data);
  for (const insumoId of new Set([...antes.keys(), ...ahora.keys()])) {
    const nuevo = ahora.get(insumoId);
    const delta = r4((nuevo?.cantidad || 0) - (antes.get(insumoId)?.cantidad || 0));
    if (insMap().has(insumoId)) {
      const meta = nuevo && nuevo.total > 0 ? { costoUnitario: r4(nuevo.total / nuevo.cantidad), ultimaCompra: data.fecha } : {};
      if (delta || Object.keys(meta).length) ops.push({ type: 'merge', col: 'insumos', id: insumoId, data: meta, inc: delta ? { cantidad: delta } : null });
    }
    const movId = `${id}-${insumoId}`;
    if (nuevo) ops.push({ type: 'set', col: 'movimientos', id: movId, data: { fecha: data.fecha, insumoId, cantidad: nuevo.cantidad, tipo: 'compra', ref: id, nota: data.proveedor || '', por: quien() } });
    else ops.push({ type: 'delete', col: 'movimientos', id: movId });
  }
  backend.batchWrite(ops).catch(fallo('guardar la compra'));
  return id;
}
export function borrarCompra(c) {
  const ops = [{ type: 'delete', col: 'compras', id: c.id }, { type: 'delete', col: 'tickets', id: c.id }];
  for (const [insumoId, x] of porInsumo(c)) {
    if (insMap().has(insumoId)) ops.push({ type: 'merge', col: 'insumos', id: insumoId, data: {}, inc: { cantidad: -x.cantidad } });
    ops.push({ type: 'delete', col: 'movimientos', id: `${c.id}-${insumoId}` });
  }
  backend.batchWrite(ops).catch(fallo('borrar la compra'));
}
export const guardarTicket = (compraId, img) => backend.set('tickets', compraId, { img }).catch(fallo('guardar la foto del ticket'));
export const leerTicket = compraId => backend.get('tickets', compraId);

// Horneadas: se registran por tandas de receta; restan sus ingredientes y anotan cómo se empacó (bolsas, kilos…).
export function guardarHorneada(h) {
  const id = h.id || newId();
  const tandas = Math.round((+h.tandas || 0) * 100) / 100;
  const { insumos, receta } = consumoTandas(h.recetaId, tandas);
  const usado = Object.fromEntries([...insumos].filter(([k]) => insMap().has(k)).map(([k, v]) => [k, r4(v)]));
  const empaque = (h.empaque || []).filter(e => +e.cant > 0).map(e => ({ productoId: e.productoId, cant: Math.floor(+e.cant) }));
  const ops = [{ type: 'set', col: 'produccion', id, data: clean({ fecha: h.fecha, recetaId: h.recetaId, tandas, rindeGramos: +receta?.rindeGramos || 0, empaque, nota: h.nota || '', usado, por: quien() }) }];
  const nota = `${fmtNumCorto(tandas)} ${tandas === 1 ? 'tanda' : 'tandas'} de ${receta?.nombre || 'receta'}`;
  for (const [insumoId, cant] of Object.entries(usado)) {
    ops.push({ type: 'merge', col: 'insumos', id: insumoId, data: {}, inc: { cantidad: -cant } });
    ops.push({ type: 'set', col: 'movimientos', id: `${id}-${insumoId}`, data: { fecha: h.fecha, insumoId, cantidad: -cant, tipo: 'horneada', ref: id, nota, por: quien() } });
  }
  backend.batchWrite(ops).catch(fallo('guardar la horneada'));
  return { id, usado };
}
const fmtNumCorto = n => (Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100));
export function borrarHorneada(h) {
  const ops = [{ type: 'delete', col: 'produccion', id: h.id }];
  for (const [insumoId, cant] of Object.entries(h.usado || {})) {
    if (insMap().has(insumoId)) ops.push({ type: 'merge', col: 'insumos', id: insumoId, data: {}, inc: { cantidad: +cant } });
    ops.push({ type: 'delete', col: 'movimientos', id: `${h.id}-${insumoId}` });
  }
  backend.batchWrite(ops).catch(fallo('borrar la horneada'));
}

// Insumos: nombre, unidad y mínimo se editan; la cantidad solo cambia con compras, horneadas o un conteo.
export function guardarInsumo(i) {
  const { cantidad, ...meta } = clean(i);
  if (i.id) { backend.merge('insumos', i.id, meta).catch(fallo('guardar el insumo')); return i.id; }
  const id = newId();
  const ops = [{ type: 'set', col: 'insumos', id, data: { ...meta, cantidad: r4(cantidad) } }];
  if (+cantidad) ops.push({ type: 'set', col: 'movimientos', id: newId(), data: { fecha: nowIso(), insumoId: id, cantidad: r4(cantidad), tipo: 'ajuste', ref: '', nota: 'Cantidad inicial', por: quien() } });
  backend.batchWrite(ops).catch(fallo('guardar el insumo'));
  return id;
}
export function contarInsumo(i, real, nota = '') {
  const delta = r4(real - (+i.cantidad || 0));
  if (!delta) return 0;
  backend.batchWrite([
    { type: 'merge', col: 'insumos', id: i.id, data: { contadoEl: nowIso() }, inc: { cantidad: delta } },
    { type: 'set', col: 'movimientos', id: newId(), data: { fecha: nowIso(), insumoId: i.id, cantidad: delta, tipo: 'ajuste', ref: '', nota, por: quien() } },
  ]).catch(fallo('ajustar el insumo'));
  return delta;
}
export const escucharMovimientos = (insumoId, cb) => backend.listen('movimientos', { where: ['insumoId', '==', insumoId] }, docs => cb(docs.sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''))), fallo('leer movimientos'));

export function accesoDe(m, id) {
  const vende = !!m.vende && !compraParaVender(m); // quien compra para revender no anota ventas en la app
  return { miembroId: id, nombre: m.nombre || '', admin: !!m.admin, vende, cocina: !!m.cocina, activo: m.activo !== false && !!(m.admin || vende || m.cocina) };
}
export function guardarMiembro(m, correoAnterior = '') {
  const id = m.id || newId();
  const data = clean({ ...m, correo: (m.correo || '').trim().toLowerCase() });
  if (data.activo === false && !data.bajaEl) data.bajaEl = nowIso().slice(0, 10); // el sueldo fijo deja de contar desde aquí
  if (data.activo !== false && data.bajaEl) data.bajaEl = null;
  if (data.correo && data.correo === S.me?.email && S.me.admin) data.admin = true; // no quitarte a ti mismo el acceso de administrador
  const ops = [{ type: 'set', col: 'equipo', id, data }];
  if (correoAnterior && correoAnterior !== data.correo) ops.push({ type: 'delete', col: 'acceso', id: correoAnterior });
  if (data.correo) ops.push({ type: 'set', col: 'acceso', id: data.correo, data: accesoDe(data, id) });
  // Su ficha de cliente: a ella se le anota lo que se lleva.
  const cid = idClienteDe(id), c = cliMap().get(cid), activo = compraParaVender(data) && data.activo !== false;
  if (c ? c.nombre !== data.nombre || (c.activo !== false) !== activo : activo) {
    ops.push({ type: 'merge', col: 'clientes', id: cid, data: c ? { nombre: data.nombre, activo } : { nombre: data.nombre, tipoPrecio: 'VENDEDOR', miembroId: id, whatsapp: '', direccion: '', correo: '', notas: '', lat: null, lng: null, generico: false, activo, registrado: todayIso() } });
  }
  backend.batchWrite(ops).catch(fallo('guardar al equipo'));
  return id;
}

// ---------------------------------------------------------------- importar / respaldar / archivar
const esperar = async (listo, ms = 10000) => { for (let q = 0; q < ms && !listo(); q += 100) await new Promise(r => setTimeout(r, 100)); return listo(); };
// Año al que pertenece una venta: el de la semana en que cuenta (una venta a crédito cuenta cuando se cobra).
const anioDe = p => +String(fechaCuenta(p) || p.fecha).slice(0, 4);
export async function importar(json, onProgress) {
  if (!json || json.formato !== 'lamorita-app') throw new Error('Este archivo no es un respaldo de La Morita.');
  if (!(await esperar(() => ['config', 'clientes', 'pedidos', 'archivo'].every(c => S.loaded.has(c))))) throw new Error('Todavía no terminan de cargar tus datos. Espera un momento y vuelve a intentar.');
  const ops = [];
  const add = (col, arr) => (arr || []).forEach(d => ops.push({ type: 'set', col, id: String(d.id), data: clean(d) }));
  const equipo = (json.equipo || []).map(m => {
    const correo = (m.correo || '').toLowerCase();
    return correo && correo === S.me?.email && S.me.admin ? { ...m, correo, admin: true } : { ...m, correo };
  });
  add('equipo', equipo);
  equipo.filter(m => m.correo).forEach(m => ops.push({ type: 'set', col: 'acceso', id: m.correo, data: accesoDe(m, String(m.id)) }));
  // Ventas: solo se cierran los años de antes del pasado, y nunca una venta a la que le falte algo.
  const vivas = new Set(S.pedidos.map(p => p.id));
  const delArchivo = new Set(), abiertas = [], cerradas = {};
  for (const p of json.pedidos || []) {
    const id = String(p.id), y = anioDe(p);
    delArchivo.add(id);
    if (sePuedeCerrar(y) && !abierta(p)) {
      (cerradas[y] ||= []).push({ ...clean(p), id });
      if (vivas.has(id)) ops.push({ type: 'delete', col: 'pedidos', id }); // si no, seguiría saliendo la versión vieja
    } else {
      abiertas.push({ ...p, id });
      ops.push({ type: 'set', col: 'pedidos', id, data: clean(p) });
    }
  }
  // Años cerrados que ya había: se conserva lo que no viene en este archivo.
  const quedan = {};
  for (const [y, arr] of Object.entries(S.archivo)) quedan[y] = arr.filter(p => !delArchivo.has(p.id));
  for (const y of new Set([...Object.keys(S.archivo), ...Object.keys(cerradas)])) {
    const arr = [...(quedan[y] || []), ...(cerradas[y] || [])];
    ops.push(arr.length ? { type: 'set', col: 'archivo', id: String(y), data: { anio: +y, datos: JSON.stringify(arr.map(p => ({ ...clean(p), id: p.id }))) } } : { type: 'delete', col: 'archivo', id: String(y) });
  }
  const aniosCerrados = [...new Set([...Object.keys(quedan).filter(y => quedan[y].length), ...Object.keys(cerradas)])].map(Number).sort();
  ops.unshift({ type: 'set', col: 'config', id: 'app', data: clean({ ...DEFAULT_CONFIG, ...S.config, ...(json.config || {}), aniosCerrados }) });
  // Clientes, cada uno con su resumen (cuenta también lo que ya se había anotado en la app).
  const porCliente = new Map();
  const contar = p => { if (p.fecha && p.estatus !== 'CANCELADO') { const l = porCliente.get(p.clienteId) || []; l.push(p); porCliente.set(p.clienteId, l); } };
  [...abiertas, ...Object.values(cerradas).flat(), ...todosPedidos().filter(p => !delArchivo.has(p.id))].forEach(contar);
  add('clientes', (json.clientes || []).map(c => (c.generico || !porCliente.has(String(c.id)) ? c : { ...c, resumen: resumenDe(porCliente.get(String(c.id))) })));
  add('productos', json.productos);
  add('compras', json.compras);
  add('insumos', json.insumos);
  add('pagos', json.pagos);
  add('produccion', json.produccion);
  add('recetas', json.recetas);
  await backend.batchWrite(ops, onProgress);
  return { pedidos: (json.pedidos || []).length, clientes: (json.clientes || []).length, archivados: Object.keys(cerradas).sort() };
}

// Al abrir la app, administración deja al día lo que los demás no pueden calcular solos: el resumen de cada tienda, el
// desglose de los pagos que no lo traían y los años cerrados. Solo con datos recién bajados del servidor y una vez por sesión.
export function ponerAlDia() {
  if (alDia || !S.me?.admin || pendientes()) return 0;
  if (!['config', 'equipo', 'productos', 'clientes', 'pedidos', 'pagos', 'archivo'].every(c => S.loaded.has(c) && S.fresco[c])) return 0;
  alDia = true;
  const ops = [];
  const porCliente = new Map();
  for (const p of todosPedidos()) if (p.estatus !== 'CANCELADO') { const l = porCliente.get(p.clienteId) || []; l.push(p); porCliente.set(p.clienteId, l); }
  for (const c of S.clientes) {
    if (c.generico) continue;
    const r = resumenDe(porCliente.get(c.id) || []);
    if (firmaResumen(r) !== firmaResumen(c.resumen)) ops.push({ type: 'merge', col: 'clientes', id: c.id, data: { resumen: r } });
  }
  for (const p of S.pagos) {
    if (p.porSemana || !semanasDe(p).length) continue;
    const porSemana = {}, montos = {};
    for (const sem of semanasDe(p)) {
      const r = reparto(+p.anio, sem);
      porSemana[sem] = {};
      for (const id of [...Object.keys(r.personas), COCINA]) {
        const v = cubre(p, id) ? leToca(id, p.anio, sem) : 0;
        if (v) { porSemana[sem][id] = v; montos[id] = round2((montos[id] || 0) + v); }
      }
    }
    // Si traía montos y ya no cuadran, se deja como está: la diferencia sale como ajuste.
    if (p.montos && [...new Set([...Object.keys(montos), ...Object.keys(p.montos)])].some(id => Math.abs((montos[id] || 0) - (+p.montos[id] || 0)) >= 0.05)) continue;
    ops.push({ type: 'merge', col: 'pagos', id: p.id, data: { porSemana, montos } });
  }
  // Años cerrados: el pasado se vuelve a abrir si lo cerró una versión anterior, y lo que sigue pendiente sale del archivo.
  const vivas = new Set(S.pedidos.map(p => p.id));
  for (const [y, arr] of Object.entries(S.archivo)) {
    const salen = arr.filter(p => !sePuedeCerrar(y) || abierta(p));
    if (!salen.length) continue;
    salen.filter(p => !vivas.has(p.id)).forEach(p => ops.push({ type: 'set', col: 'pedidos', id: p.id, data: clean(p) }));
    const quedan = arr.filter(p => !salen.includes(p));
    ops.push(quedan.length ? { type: 'set', col: 'archivo', id: String(y), data: { anio: +y, datos: JSON.stringify(quedan) } } : { type: 'delete', col: 'archivo', id: String(y) });
  }
  const cerrados = Object.keys(S.archivo).filter(sePuedeCerrar).map(Number).sort();
  if (JSON.stringify(cerrados) !== JSON.stringify((S.config.aniosCerrados || []).map(Number).sort())) ops.push({ type: 'merge', col: 'config', id: 'app', data: { aniosCerrados: cerrados } });
  if (ops.length) backend.batchWrite(ops).catch(e => console.warn('poner al día', e));
  return ops.length;
}

export function respaldo() {
  const strip = arr => arr.map(d => ({ ...clean(d), id: d.id }));
  return {
    formato: 'lamorita-app', version: 1, generado: nowIso(), config: clean(S.config),
    equipo: strip(S.equipo), productos: strip(S.productos), clientes: strip(S.clientes),
    pedidos: strip(todosPedidos()), compras: strip(S.compras), insumos: strip(S.insumos), pagos: strip(S.pagos), produccion: strip(S.produccion), recetas: strip(S.recetas),
  };
}

export function csvVentas() {
  const pm = prodMap(), cm = cliMap();
  const q = v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const rows = [['fecha', 'semana', 'folio', 'cliente', 'vendedor', 'estatus', 'pago', 'producto', 'tipo', 'cantidad', 'precio', 'importe', 'costo_unitario', 'costo_total', 'comentario']];
  for (const p of [...todosPedidos()].reverse()) {
    const { sem } = semanaDe(p.fecha);
    for (const i of p.items) {
      rows.push([p.fecha.replace('T', ' '), sem, folio(p.id), cm.get(p.clienteId)?.nombre, nombreMiembro(p.vendedorId), p.estatus, p.pago,
        pm.get(i.productoId)?.nombre, i.tipo, i.cant, i.precio, round2(i.cant * i.precio), i.costo, round2(i.cant * i.costo), p.comentario]);
    }
  }
  return `﻿${rows.map(r => r.map(q).join(',')).join('\n')}`;
}

export async function archivarAnio(y) {
  if (!sePuedeCerrar(y)) throw new Error('El año en curso y el pasado se quedan abiertos.');
  const delAnio = S.pedidos.filter(p => anioDe(p) === +y);
  const live = delAnio.filter(p => !abierta(p));
  const byId = new Map((S.archivo[y] || []).map(p => [p.id, p]));
  live.forEach(p => byId.set(p.id, { ...clean(p), id: p.id }));
  const datos = JSON.stringify([...byId.values()]);
  if (datos.length > 900000) throw new Error('El año tiene demasiadas ventas para un solo archivo.');
  await backend.batchWrite([
    { type: 'set', col: 'archivo', id: String(y), data: { anio: +y, datos } },
    { type: 'merge', col: 'config', id: 'app', data: { aniosCerrados: [...new Set([...(S.config.aniosCerrados || []).map(Number), +y])].sort() } },
    ...live.map(p => ({ type: 'delete', col: 'pedidos', id: p.id })),
  ]);
  return { cerradas: live.length, abiertas: delAnio.length - live.length };
}

// ---------------------------------------------------------------- texto de la nota (WhatsApp)
export function textoNota(p) {
  const pm = prodMap();
  const lineas = p.items.filter(i => i.cant > 0).map(i => `${i.cant} × ${pm.get(i.productoId)?.nombre || 'producto'} a ${money(i.precio)} = ${money(i.cant * i.precio)}`);
  const est = ESTATUS[p.estatus]?.label || p.estatus;
  return [
    `*${S.config.negocio || 'La Morita'}*, nota de venta ${folio(p.id)}`,
    `${nombreCliente(p.clienteId)}, ${fmtFecha(p.fecha, { year: true })}`,
    '',
    ...lineas,
    '',
    `*Total: ${money(p.total)}*`,
    `${PAGOS[p.pago] || p.pago}, ${est.toLowerCase()}`,
    p.estatus === 'CONSIGNACIÓN' ? 'Producto a consignación: se cobra lo vendido en la próxima visita.' : '¡Gracias por tu compra!',
  ].join('\n');
}
