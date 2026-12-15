// Estado de la app, sincronización con la base de datos, cálculos (comisiones, reparto) y acciones.
import { semanaDe, semanaActual, semanasDelAnio, rangoSemana, toLocalIso, round2, nowIso, todayIso, newId, diasDesde, diasEntre, clamp, norm, folio, fmtFecha, money } from './util.js';

export const ESTATUS = {
  'VENDIDO': { label: 'Vendido', tono: 'ok' },
  'POR ENTREGAR': { label: 'Por entregar', tono: 'warn' },
  'CONSIGNACIÓN': { label: 'Consignación', tono: 'info' },
  'CANCELADO': { label: 'Cancelado', tono: 'mute' },
};
export const PAGOS = { 'EFECTIVO': 'Efectivo', 'TRANSFERENCIA': 'Transferencia', 'CRÉDITO': 'Crédito' };
export const TIPOS = { 'MENUDEO': 'Menudeo', 'MAYOREO': 'Mayoreo' };
export const SABORES = { canela: 'Canela', nuez: 'Nuez', otro: 'Otro' };
export const DEFAULT_CONFIG = {
  negocio: 'La Morita', pctSueldos: 0.7, pctVendedores: 0.4,
  diasResurtir: 7, diasCredito: 15, pagosDesde: 2026,
};

export const S = {
  mode: 'demo', me: null, config: { ...DEFAULT_CONFIG },
  equipo: [], productos: [], clientes: [], pedidos: [], compras: [], insumos: [], pagos: [], produccion: [], recetas: [],
  archivo: {}, pend: {}, loaded: new Set(), errores: [], miUbicacion: null, v: 0,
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
export function stopSync() { unsubs.forEach(u => { try { u(); } catch { /* ya cerrado */ } }); unsubs = []; }
export function startSync() {
  stopSync();
  const me = S.me;
  Object.assign(S, { equipo: [], productos: [], clientes: [], pedidos: [], compras: [], insumos: [], pagos: [], produccion: [], recetas: [], archivo: {}, pend: {}, loaded: new Set() });
  const L = (col, opts, set) => unsubs.push(backend.listen(col, opts, (docs, meta) => {
    set(docs);
    S.pend[col] = meta?.pending || 0;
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
export const nombreCliente = id => cliMap().get(id)?.nombre || 'Cliente sin nombre';
export const nombreMiembro = id => eqMap().get(id)?.nombre || '—';
export const primerNombre = id => nombreMiembro(id).split(' ')[0];
export const productosActivos = () => S.productos.filter(p => p.activo !== false);
export const vendedores = () => S.equipo.filter(m => m.vende && m.activo !== false);

export const todosPedidos = () => memoize('todos', () => {
  const liveIds = new Set(S.pedidos.map(p => p.id));
  const arch = Object.values(S.archivo).flat().filter(p => !liveIds.has(p.id)).map(p => ({ ...p, archivado: true }));
  return [...S.pedidos, ...arch].filter(p => p.fecha).sort((a, b) => b.fecha.localeCompare(a.fecha));
});
export const aniosConVentas = () => memoize('anios', () => {
  const s = new Set(todosPedidos().map(p => +p.fecha.slice(0, 4)));
  s.add(new Date().getFullYear());
  return [...s].sort((a, b) => b - a);
});
export const porCobrar = p => p.estatus === 'CONSIGNACIÓN' || (p.estatus === 'VENDIDO' && p.pago === 'CRÉDITO' && !p.cobrado);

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
      if (!w) m.set(sem, w = { anio, sem, venta: 0, costo: 0, pedidos: 0, kilos: 0, porVendedor: {} });
      const t = +p.total || 0, c = +p.costoTotal || 0;
      w.venta += t;
      w.costo += c;
      w.pedidos++;
      w.kilos += kilosDe(p);
      const v = (w.porVendedor[p.vendedorId] ||= { venta: 0, costo: 0, pedidos: 0 });
      v.venta += t;
      v.costo += c;
      v.pedidos++;
    }
    return m;
  });
}

export const ESQUEMAS = { comision: 'Solo comisión', sueldo: 'Sueldo + comisión' };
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
export const pctDeCondicion = c => (c && c.comision != null && c.comision !== '' ? +c.comision : pctComisionGeneral());
export const pctComisionDe = (m, dia = todayIso()) => pctDeCondicion(condicionEn(m, dia));
const finSemana = (anio, sem) => toLocalIso(rangoSemana(anio, sem)[1]).slice(0, 10);
// Sueldo fijo de un vendedor en una semana: cuenta completa la semana en que empieza, y hasta la semana en que se da de baja.
export function sueldoFijo(m, anio, sem) {
  if (!m?.vende) return 0;
  if (m.activo === false && !m.bajaEl) return 0;
  const [ini] = rangoSemana(anio, sem);
  if (m.bajaEl && toLocalIso(ini).slice(0, 10) > m.bajaEl) return 0;
  const c = condicionEn(m, finSemana(anio, sem));
  return c.esquema === 'sueldo' && +c.sueldoSemanal > 0 ? +c.sueldoSemanal : 0;
}
// Reparto de una semana: costo de producto, parte de cocina, comisiones y sueldos fijos; lo que queda es del negocio.
export function reparto(anio, sem, cfg = S.config) {
  return memoize(`rep${anio}-${sem}`, () => {
    const w = semanas(anio).get(sem);
    const venta = w?.venta || 0, costo = w?.costo || 0, ganancia = venta - costo;
    const cocina = Math.max(0, ganancia) * pctCocina(cfg);
    const personas = {};
    const fin = finSemana(anio, sem);
    for (const [id, v] of Object.entries(w?.porVendedor || {})) {
      const pct = pctComisionDe(eqMap().get(id), fin);
      const gan = v.venta - v.costo;
      personas[id] = { id, venta: v.venta, costo: v.costo, ganancia: gan, pedidos: v.pedidos, pct, comision: Math.max(0, gan) * pct, sueldo: 0 };
    }
    for (const m of S.equipo) {
      const sf = sueldoFijo(m, anio, sem);
      if (sf) (personas[m.id] ||= { id: m.id, venta: 0, costo: 0, ganancia: 0, pedidos: 0, pct: pctComisionDe(m, fin), comision: 0, sueldo: 0 }).sueldo = sf;
    }
    let comisiones = 0, sueldosFijos = 0;
    for (const p of Object.values(personas)) { p.total = p.comision + p.sueldo; comisiones += p.comision; sueldosFijos += p.sueldo; }
    return {
      anio, sem, venta, costo, ganancia, cocina, comisiones, sueldosFijos, vendedores: comisiones + sueldosFijos,
      negocio: ganancia - cocina - comisiones - sueldosFijos, personas, margen: venta ? ganancia / venta : 0, pedidos: w?.pedidos || 0, kilos: w?.kilos || 0,
    };
  });
}
export function sumaReparto(lista) {
  const t = { venta: 0, costo: 0, ganancia: 0, cocina: 0, comisiones: 0, sueldosFijos: 0, vendedores: 0, negocio: 0, pedidos: 0, kilos: 0, personas: {} };
  for (const r of lista) {
    for (const k of ['venta', 'costo', 'ganancia', 'cocina', 'comisiones', 'sueldosFijos', 'vendedores', 'negocio', 'pedidos', 'kilos']) t[k] += r[k] || 0;
    for (const p of Object.values(r.personas || {})) {
      const x = (t.personas[p.id] ||= { id: p.id, venta: 0, costo: 0, ganancia: 0, pedidos: 0, comision: 0, sueldo: 0, total: 0 });
      for (const k of ['venta', 'costo', 'ganancia', 'pedidos', 'comision', 'sueldo', 'total']) x[k] += p[k] || 0;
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
// Pagos de sueldos: un pago cubre semanas de una persona, o de todos (los que venían de tus notas "cobrado").
export function pagado(persona, anio, sem) {
  return memoize(`pg${persona}-${anio}-${sem}`, () => S.pagos.find(p => +p.anio === +anio && (p.semanas || []).map(Number).includes(+sem)
    && (!p.para || p.para === 'todos' || p.para === persona)) || null);
}
// Una venta vendida en una semana que ya se pagó: cambiarla movería sueldos ya entregados.
export function semanaPagadaDe(p) {
  const f = p?.estatus === 'VENDIDO' ? fechaCuenta(p) : null;
  if (!f) return false;
  const w = semanaDe(f);
  return S.pagos.some(x => +x.anio === +w.anio && (x.semanas || []).map(Number).includes(+w.sem));
}
export function deudasSemana(anio, sem) {
  const r = reparto(anio, sem);
  const d = Object.values(r.personas).filter(p => p.total > 0.004).map(p => ({ persona: p.id, monto: p.total }));
  if (r.cocina > 0.004) d.push({ persona: COCINA, monto: r.cocina });
  return d.map(x => ({ ...x, pago: pagado(x.persona, anio, sem) }));
}
export function estadoPagoSemana(anio, sem) {
  const d = deudasSemana(anio, sem);
  if (!d.length) return '';
  const n = d.filter(x => x.pago).length;
  return n === d.length ? 'pagada' : n ? 'parcial' : 'pendiente';
}
// Lo que se debe por persona de semanas ya cerradas (desde Ajustes, "controlar pagos desde").
export function porPagar() {
  return memoize('porPagar', () => {
    const hoy = semanaActual();
    const out = {};
    for (let y = +S.config.pagosDesde || hoy.anio; y <= hoy.anio; y++) {
      const ultima = y === hoy.anio ? hoy.sem - 1 : semanasDelAnio(y);
      for (let sem = 1; sem <= ultima; sem++) {
        for (const x of deudasSemana(y, sem)) {
          if (x.pago) continue;
          const o = (out[x.persona] ||= { persona: x.persona, monto: 0, semanas: [] });
          o.monto += x.monto;
          o.semanas.push({ anio: y, sem, monto: x.monto });
        }
      }
    }
    return out;
  });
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
    const desde = new Date(Date.now() - 28 * 864e5).toISOString().slice(0, 10);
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
      if (c.activo === false || c.generico) continue;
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

export function guardarPedido(p) {
  const items = (p.items || []).filter(i => +i.cant > 0).map(i => ({ ...i, cant: +i.cant, precio: round2(+i.precio || 0), costo: +i.costo || 0 }));
  const data = clean({ ...p, items, ...totalesItems(items), editadoPor: quien() });
  if (!data.registrado) data.registrado = nowIso();
  if (data.estatus !== 'POR ENTREGAR') delete data.entrega;
  if (data.cobrado === undefined) data.cobrado = data.pago !== 'CRÉDITO';
  const id = p.id || newId();
  backend.set('pedidos', id, data).catch(fallo('guardar la venta'));
  return id;
}
export const actualizarPedido = (id, patch) => backend.update('pedidos', id, clean(patch)).catch(fallo('actualizar la venta'));
export const borrarPedido = id => backend.remove('pedidos', id).catch(fallo('borrar la venta'));
export const marcarEntregado = p => actualizarPedido(p.id, { estatus: 'VENDIDO', fecha: nowIso(), pedidoEl: p.fecha, editadoPor: quien() });
export const marcarCobrado = p => actualizarPedido(p.id, { cobrado: true, cobradoEl: nowIso(), editadoPor: quien() });
export const togglePreparado = p => actualizarPedido(p.id, { preparado: !p.preparado });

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
  let nuevaId = null;
  if (nueva && nueva.some(n => n > 0)) {
    nuevaId = guardarPedido({
      clienteId: p.clienteId, vendedorId: p.vendedorId, pago: p.pago || 'EFECTIVO', estatus: 'CONSIGNACIÓN', fecha: ahora,
      items: p.items.map((it, i) => ({ ...it, cant: nueva[i] || 0 })), comentario: 'Se dejó al liquidar la consignación anterior.',
    });
  }
  return { total: tot.total, nuevaId };
}

function guardarSimple(col, obj, extra = {}) {
  const id = obj.id || newId();
  backend.set(col, id, clean({ ...obj, ...extra })).catch(fallo(`guardar en ${col}`));
  return id;
}
export const guardarCliente = c => guardarSimple('clientes', c, { editadoPor: quien() });
export const guardarProducto = p => guardarSimple('productos', p);
export const guardarPago = p => guardarSimple('pagos', p, { por: quien() });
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
  return { miembroId: id, nombre: m.nombre || '', admin: !!m.admin, vende: !!m.vende, cocina: !!m.cocina, activo: m.activo !== false };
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
  backend.batchWrite(ops).catch(fallo('guardar al equipo'));
  return id;
}

// ---------------------------------------------------------------- importar / respaldar / archivar
export async function importar(json, onProgress) {
  if (!json || json.formato !== 'lamorita-app') throw new Error('Este archivo no es un respaldo de La Morita.');
  const anioActual = new Date().getFullYear();
  const ops = [];
  const add = (col, arr) => (arr || []).forEach(d => ops.push({ type: 'set', col, id: String(d.id), data: clean(d) }));
  ops.push({ type: 'set', col: 'config', id: 'app', data: clean({ ...DEFAULT_CONFIG, ...S.config, ...(json.config || {}) }) });
  const equipo = (json.equipo || []).map(m => {
    const correo = (m.correo || '').toLowerCase();
    return correo && correo === S.me?.email && S.me.admin ? { ...m, correo, admin: true } : { ...m, correo };
  });
  add('equipo', equipo);
  equipo.filter(m => m.correo).forEach(m => ops.push({ type: 'set', col: 'acceso', id: m.correo, data: accesoDe(m, String(m.id)) }));
  add('productos', json.productos);
  add('clientes', json.clientes);
  add('compras', json.compras);
  add('insumos', json.insumos);
  add('pagos', json.pagos);
  add('produccion', json.produccion);
  add('recetas', json.recetas);
  const viejos = {};
  for (const p of json.pedidos || []) {
    const y = +String(p.fecha).slice(0, 4);
    if (y < anioActual) (viejos[y] ||= []).push({ ...clean(p), id: String(p.id) });
    else ops.push({ type: 'set', col: 'pedidos', id: String(p.id), data: clean(p) });
  }
  for (const [y, arr] of Object.entries(viejos)) {
    const prev = (S.archivo[y] || []).filter(p => !arr.some(a => a.id === p.id));
    ops.push({ type: 'set', col: 'archivo', id: String(y), data: { anio: +y, datos: JSON.stringify([...prev.map(p => ({ ...clean(p), id: p.id })), ...arr]) } });
  }
  await backend.batchWrite(ops, onProgress);
  return { pedidos: (json.pedidos || []).length, clientes: (json.clientes || []).length, archivados: Object.keys(viejos).sort() };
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
  const live = S.pedidos.filter(p => p.fecha.startsWith(String(y)));
  const byId = new Map((S.archivo[y] || []).map(p => [p.id, p]));
  live.forEach(p => byId.set(p.id, { ...clean(p), id: p.id }));
  const datos = JSON.stringify([...byId.values()]);
  if (datos.length > 900000) throw new Error('El año tiene demasiadas ventas para un solo archivo.');
  await backend.batchWrite([
    { type: 'set', col: 'archivo', id: String(y), data: { anio: +y, datos } },
    ...live.map(p => ({ type: 'delete', col: 'pedidos', id: p.id })),
  ]);
  return live.length;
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
