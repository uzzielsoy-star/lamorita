// Venta: la pantalla para anotarla, detalle de la nota y liquidación de consignaciones.
import { LOGO } from '../logo.js';
import {
  S, ESTATUS, PAGOS, TIPOS, SABORES, prodMap, cliMap, eqMap, vendedores, guardarPedido, guardarCliente, nombreCliente, nombreMiembro, todosPedidos,
  textoNota, totalesItems, subscribe, marcarEntregado, marcarCobrado, borrarPedido, liquidar, statsClientes, listaResurtir, semanaPagadaDe, caeEnPagada, abierta,
  reparto, pctComisionDe, precioVendedor, compraParaVender,
} from '../store.js';
import { celebrar, confeti } from '../animaciones.js';
import { mascota } from '../mascota.js';
import { openSheet, onAct, toast, confirmar, seg, bindSeg, pill, empty, field } from '../ui.js';
import {
  money, money0, esc, norm, nowIso, ubicacionActual, distancia, fmtDist, tieneGeo, waLink, lsGet, lsSet, lsDel, fmtFecha, folio, hace, diasDesde, round2, semanaActual, semanaDe,
} from '../util.js';
import { ic } from '../icons.js';
import { abrirFormCliente } from './clientes.js';
import { imprimirVenta } from './impresora.js';

const sabor = p => (p?.sabor === 'nuez' ? 'nuez' : p?.sabor === 'canela' ? 'canela' : 'otro');
// Una venta de un año cerrado solo se puede tocar si le falta algo: entregarla, liquidarla o cobrarla.
const cerrada = p => !!p.archivado && !abierta(p);
export const puedeEditar = p => !cerrada(p) && (S.me.admin || (S.me.vende && p.vendedorId === S.me.miembroId && !semanaPagadaDe(p)));

// Lo que se va capturando se guarda en el teléfono: si se cierra la hoja o la app, la venta no se pierde.
const claveBorrador = id => `lm-borrador-${S.me?.email || ''}-${id || 'nueva'}`;
function leerBorrador(id) {
  const b = lsGet(claveBorrador(id));
  if (b && Date.now() - b.ts < 24 * 36e5) return b;
  if (b) lsDel(claveBorrador(id));
  return null;
}

function vendedorPorDefecto() {
  if (S.me.vende && S.me.miembroId) return S.me.miembroId;
  const ult = lsGet('lm-ultimo-vendedor');
  const vs = vendedores();
  return vs.some(v => v.id === ult) ? ult : vs[0]?.id || '';
}

// ---------------------------------------------------------------- venta en una pantalla
// Todo a la vista y con lo más común ya puesto: la tienda más cercana, menudeo o mayoreo según la tienda, vendido y en efectivo.
// Lo normal es tocar las galletas y guardar. Nada se guarda antes de ese botón.
const ESTADOS = [['VENDIDO', 'Venta'], ['POR ENTREGAR', 'Pedido'], ['CONSIGNACIÓN', 'Consignación']];
const COBROS = [['EFECTIVO', 'Efectivo'], ['TRANSFERENCIA', 'Transferencia'], ['CRÉDITO', 'Me lo debe']];
// Las ventas a medias que dejó la versión 13 guardaban una sola palabra para estatus y pago.
const MODO_V13 = { efectivo: ['VENDIDO', 'EFECTIVO'], transferencia: ['VENDIDO', 'TRANSFERENCIA'], debe: ['VENDIDO', 'CRÉDITO'], consigna: ['CONSIGNACIÓN'], entregar: ['POR ENTREGAR'], cancelada: ['CANCELADO'] };
const piezas = n => `${n} ${n === 1 ? 'pieza' : 'piezas'}`;
// "lamorita 100 g" → "100 g": en el mostrador ya se sabe que todas son lamorita
const nomCorto = p => { const t = String(p?.nombre || 'Producto borrado').replace(/lamorita/ig, '').replace(/\s+/g, ' ').trim() || p.nombre; return t.charAt(0).toUpperCase() + t.slice(1); };
const dibujo = p => `<svg viewBox="8 4 68 84" aria-hidden="true"><g><path d="M14 22l5-9 7 7 8-8 8 8 8-8 8 8 7-7 5 9 5 54c0 4-3 6-6 6H15c-3 0-6-2-6-6z" fill="var(--bolsa)"/><circle cx="42" cy="53" r="17" fill="${p?.sabor === 'nuez' ? '#b98a57' : '#e0a257'}"/><path d="M42 53c0-4 5-3 5 1s-7 6-10 2 1-12 7-11 9 7 7 12" fill="none" stroke="#4a2a14" stroke-width="2.6" stroke-linecap="round"/></g></svg>`;
const pesos = n => (Number.isInteger(+n) ? money0(n) : money(n));

// Si quedó una venta a medias, el inicio ofrece seguirla.
export function htmlAMedias() {
  if (!S.me.vende && !S.me.admin) return '';
  const b = leerBorrador();
  if (!b) return '';
  const pm = prodMap(), c = cliMap().get(b.clienteId);
  const lleva = (b.lineas || []).filter(l => l.cant > 0).map(l => `${l.cant} × ${nomCorto(pm.get(l.productoId))}`).join(', ');
  return `<section class="card media"><b>Dejaste una venta a medias</b><p class="muted">${esc([lleva, c ? `para ${nombreCliente(c.id)}` : ''].filter(Boolean).join(', '))}</p>
    <div class="par"><button type="button" class="btn sec" data-act="tirarVenta">Tirarla</button><button type="button" class="btn primary" data-act="nuevaVenta">Seguir</button></div></section>`;
}
export const accionesVenta = alCambiar => ({
  nuevaVenta: () => abrirFormPedido(),
  tirarVenta: () => {
    const k = claveBorrador(), b = lsGet(k);
    lsDel(k);
    alCambiar();
    toast('Tiré la venta a medias.', { accion: 'Deshacer', onAccion: () => { lsSet(k, b); alCambiar(); } });
  },
});

export function abrirFormPedido({ pedido = null, clienteId = null, seguir = false } = {}) {
  const pm = prodMap();
  const editando = !!pedido;
  const claveB = claveBorrador(pedido?.id);
  const precioDe = (prod, tipo) => (tipo === 'VENDEDOR' ? precioVendedor(prod) : +(prod?.precios?.[tipo] ?? prod?.precios?.MENUDEO ?? 0));
  const orden = id => pm.get(id)?.orden ?? 999;
  // Primero lo que más se vende (piezas de los últimos 4 meses); lo de temporada queda al final.
  const usadas = new Map();
  todosPedidos().forEach(p => { if (p.estatus !== 'CANCELADO' && diasDesde(p.fecha) <= 120) (p.items || []).forEach(i => usadas.set(i.productoId, (usadas.get(i.productoId) || 0) + (+i.cant || 0))); });
  const uso = id => usadas.get(id) || 0;
  const inicial = () => {
    const cli0 = cliMap().get(pedido?.clienteId || clienteId);
    const x = {
      clienteId: pedido?.clienteId || cli0?.id || null,
      clienteObj: null,
      tipo: pedido?.items?.[0]?.tipo || cli0?.tipoPrecio || 'MENUDEO',
      estatus: pedido?.estatus || 'VENDIDO',
      pago: pedido?.pago || 'EFECTIVO',
      vendedorId: pedido?.vendedorId || vendedorPorDefecto(),
      fecha: pedido?.fecha || nowIso(),
      fechaTocada: false,
      entrega: pedido?.entrega || '',
      comentario: pedido?.comentario || '',
      lineas: [],
      clienteTocado: editando || !!cli0, // si lo eligió la persona, la ubicación ya no lo cambia
    };
    // líneas: las del pedido (aunque se repita un producto) + una por cada producto activo que falte
    (pedido?.items || []).forEach(it => x.lineas.push({ ...it }));
    S.productos.filter(p => p.activo !== false && !x.lineas.some(l => l.productoId === p.id)).forEach(p => x.lineas.push({
      productoId: p.id, cant: 0, tipo: x.tipo, precio: precioDe(p, x.tipo), precioLista: precioDe(p, x.tipo), costo: +p.costo || 0,
    }));
    x.lineas.sort((a, b) => uso(b.productoId) - uso(a.productoId) || orden(a.productoId) - orden(b.productoId));
    return x;
  };
  const st = { ...inicial(), gps: null, tocada: false, verTodas: matchMedia('(min-width: 900px) and (min-height: 560px)').matches };
  let guardada = false, da = 0, deSiempre = '', buscandoGps = false;
  const enVenta = () => st.lineas.filter(l => +l.cant > 0);
  const hayAlgo = () => enVenta().length > 0 || !!st.comentario;
  const total = () => totalesItems(st.lineas).total;
  const cuantas = () => st.lineas.reduce((a, l) => a + (+l.cant || 0), 0);
  const clienteActual = () => cliMap().get(st.clienteId) || (st.clienteObj?.id === st.clienteId ? st.clienteObj : null);
  // Se le está vendiendo a un vendedor, a su precio, para que él las revenda.
  const paraVendedor = () => clienteActual()?.miembroId || null;
  // Lo pendiente (que deben, que se dejó, que se va a entregar) necesita un nombre: si no, no se sabe de quién es.
  const pideNombre = () => !editando && (st.pago === 'CRÉDITO' || ['CONSIGNACIÓN', 'POR ENTREGAR'].includes(st.estatus)) && (!st.clienteId || !!clienteActual()?.generico);

  // ---------- borrador
  let pendiente = null; // borrador que se ofrece recuperar
  let recuperada = false;
  function recuperar(b) {
    const x = inicial(), [e13, p13] = MODO_V13[b.modo] || [];
    Object.assign(st, x, {
      clienteId: cliMap().has(b.clienteId) ? b.clienteId : x.clienteId, tipo: b.tipo || x.tipo, estatus: b.estatus || e13 || x.estatus, pago: p13 || b.pago || x.pago,
      vendedorId: (S.me.admin && b.vendedorId) || x.vendedorId, entrega: b.entrega || '', comentario: b.comentario || '', clienteTocado: x.clienteTocado || cliMap().has(b.clienteId),
      ...(b.fecha ? { fecha: b.fecha, fechaTocada: true } : {}), tocada: true,
    });
    st.lineas.forEach((l, k) => {
      const g = b.lineas?.[k]?.productoId === l.productoId ? b.lineas[k] : b.lineas?.find(y => y.productoId === l.productoId);
      const p = pm.get(l.productoId);
      if (p && !editando) { l.tipo = st.tipo; l.precioLista = precioDe(p, st.tipo); l.precio = l.precioLista; }
      if (g) Object.assign(l, { cant: +g.cant || 0, precio: +g.precio, manual: !!g.manual, tipo: g.tipo || l.tipo });
    });
    recuperada = true;
    pendiente = null;
    deSiempre = '';
  }
  // A una tienda que ya compró se le propone lo que llevó la última vez.
  function loDeSiempre() {
    const ult = clienteId && !clienteActual()?.generico ? statsClientes().get(clienteId)?.ultimo : null;
    let n = 0;
    (ult?.items || []).forEach(i => { const l = st.lineas.find(x => x.productoId === i.productoId && pm.get(x.productoId)?.activo !== false); if (l) { l.cant = +i.cant || 0; n += l.cant; } });
    if (n) deSiempre = hace(ult.fecha);
  }
  const generico = () => { const g = S.clientes.filter(c => c.activo !== false && c.generico); return g.find(c => (c.tipoPrecio || 'MENUDEO') === st.tipo) || g[0]; };
  function empezar() {
    if (editando) return;
    if (clienteId) loDeSiempre();
    else { st.clienteId = generico()?.id || null; elegirCercana(); }
  }
  const b0 = leerBorrador(pedido?.id);
  if (b0) {
    // En una venta nueva se recupera sola; si vas a venderle a otra tienda o estás editando, primero se pregunta.
    if (!seguir && (editando || (clienteId && b0.clienteId !== clienteId))) pendiente = b0;
    else recuperar(b0);
  }
  // Se llama con cada cambio que hace la persona.
  function anotar() {
    if (guardada) return;
    st.tocada = true;
    if (!editando && !hayAlgo()) { lsDel(claveB); return; }
    lsSet(claveB, {
      ts: Date.now(), clienteId: st.clienteId, tipo: st.tipo, estatus: st.estatus, pago: st.pago, vendedorId: st.vendedorId,
      fecha: st.fechaTocada ? st.fecha : '', entrega: st.entrega, comentario: st.comentario,
      lineas: st.lineas.map(l => ({ productoId: l.productoId, cant: +l.cant || 0, precio: l.precio, manual: !!l.manual, tipo: l.tipo })),
    });
  }

  document.querySelector('.toast')?.remove(); // el aviso anterior taparía el encabezado
  const s = openSheet({
    title: editando ? `Editar venta ${folio(pedido.id)}` : 'Nueva venta',
    cls: 'venta',
    onClose: () => {
      if (guardada) return;
      window.dispatchEvent(new Event('lm-borrador'));
      if (!st.tocada) return;
      if (editando) toast('No guardaste los cambios de esa venta.', { ms: 6000, accion: 'Seguir', onAccion: () => abrirFormPedido({ pedido, seguir: true }) });
      else if (hayAlgo()) toast('Guardé lo que llevabas de la venta.', { ms: 6000, accion: 'Seguir', onAccion: () => abrirFormPedido() });
    },
  });
  const cab = document.createElement('header');
  cab.className = 'venta-cab';
  s.body.before(cab);

  // ---------- pantalla
  function htmlAviso() {
    if (pendiente) {
      const t = totalesItems(pendiente.lineas || []).total, c = cliMap().get(pendiente.clienteId);
      return `<div class="fv-aviso">${ic('refresh')}<span>${editando ? 'Dejaste cambios sin guardar en esta venta.' : `Dejaste una venta a medias${c ? ` de ${esc(nombreCliente(c.id))}` : ''}${t ? `, por ${money(t)}` : ''}.`}</span><button type="button" class="btn sm" data-act="recuperar">${editando ? 'Recuperarlos' : 'Seguir con esa'}</button></div>`;
    }
    if (recuperada) return `<div class="fv-aviso">${ic('refresh')}<span>Sigue donde te quedaste.</span><button type="button" class="btn sm" data-act="deCero">Empezar de cero</button></div>`;
    if (deSiempre) return `<div class="fv-aviso">${ic('store')}<span>Puse lo que llevó la última vez, ${esc(deSiempre)}. Cambia lo que sea distinto.</span></div>`;
    return '';
  }

  // Arriba la galleta que más se vende, con las cantidades de siempre a un toque; las demás en renglones.
  const RAPIDAS = +pm.get(st.lineas[0]?.productoId)?.gramos > 100 ? [1, 2, 3, 5, 10] : [5, 10, 15, 20, 30];
  const nomDe = l => pm.get(l.productoId)?.nombre || 'Producto borrado';
  const botones = (k, n, nom) => `${n || k === 0 ? `<button type="button" class="redondo" data-act="menos" data-k="${k}" aria-label="Quitar una de ${esc(nom)}"${n ? '' : ' disabled'}>${ic('minus')}</button><button type="button" class="l-n" data-act="linea" data-k="${k}" aria-label="${n} de ${esc(nom)}. Escribir cantidad o precio">${n}</button>` : ''}<button type="button" class="redondo" data-act="mas" data-k="${k}" aria-label="Agregar una de ${esc(nom)}">${ic('plus')}</button>`;
  const htmlLinea = k => {
    const l = st.lineas[k], n = +l.cant || 0, nom = nomDe(l), x2 = st.lineas.some((y, i) => i !== k && y.productoId === l.productoId);
    const precio = `${pesos(l.precio)}${l.manual ? ', especial' : ''}`;
    if (k === 0) return `<section class="heroe" data-k="0"><div class="fila">${dibujo(pm.get(l.productoId))}<div><h2>${esc(nom)}</h2><p>${precio}${l.manual ? '' : ' cada una'}</p></div><span class="l-b">${botones(0, n, nom)}</span></div>
      <div class="rapidas" role="group" aria-label="Cantidad de ${esc(nom)}">${RAPIDAS.map(c => `<button type="button" data-act="poner" data-n="${c}" aria-pressed="${n === c}">${c}</button>`).join('')}</div></section>`;
    return `<div class="linea${n ? ' hay' : ''}" data-k="${k}"><button type="button" class="l-t" data-act="linea" data-k="${k}" aria-label="${esc(nom)}, ${precio}. Escribir cantidad o precio"><b>${esc(nom)}</b> <span>${precio}${x2 && n ? ', aparte' : ''}</span></button><span class="l-b">${botones(k, n, nom)}</span></div>`;
  };
  // Tiendas en orden de cercanía. Sin ubicación guardada (o sin permiso): por la compra más reciente.
  function porCercania() {
    const sc = statsClientes();
    return S.clientes.filter(c => c.activo !== false && !c.generico && !c.miembroId)
      .map(c => ({ c, u: sc.get(c.id)?.ultimo?.fecha || '', d: st.gps && tieneGeo(c) ? distancia(st.gps, c) : Infinity }))
      .sort((a, b) => (a.d === b.d ? 0 : a.d - b.d) || b.u.localeCompare(a.u));
  }
  const lejos = x => (x.d <= 150 ? 'Estás aquí' : Number.isFinite(x.d) ? `a ${fmtDist(x.d)}` : x.u ? hace(x.u) : 'nueva');
  // Para quién es: ya viene la más cercana y se cambia con un toque.
  const htmlPara = () => {
    const c = clienteActual(), g = !!c?.generico, x = !g && st.clienteId ? porCercania().find(y => y.c.id === st.clienteId) : null;
    const sub = c?.miembroId ? 'Se las lleva para revender' : buscandoGps ? 'Buscando la más cercana…' : !st.clienteId ? 'Toca para elegir' : g ? 'Venta sin nombre' : !x ? 'Elegido'
      : !st.clienteTocado && Number.isFinite(x.d) ? `La más cercana${x.d <= 150 ? ', estás aquí' : `, a ${fmtDist(x.d)}`}` : lejos(x).replace(/^./, y => y.toUpperCase());
    return `<button type="button" class="para" data-act="buscar"><span><b>${esc(!st.clienteId ? '¿Para quién?' : g ? 'General' : c?.nombre || nombreCliente(st.clienteId))}</b><small>${esc(sub)}</small></span><u>Cambiar</u></button>`;
  };
  // El precio cambia al tocarlo; el pago abre sus opciones (transferencia, a deber, pedido, consignación).
  const modoVenta = () => {
    const cobro = COBROS.find(x => x[0] === st.pago)?.[1] || 'Efectivo';
    return { VENDIDO: cobro, CANCELADO: 'Cancelada', CONSIGNACIÓN: 'Consignación', 'POR ENTREGAR': `Pedido${st.entrega ? `, ${fmtFecha(st.entrega, { dow: true })}` : ''}` }[st.estatus] || cobro;
  };
  const htmlModo = () => `<div class="modo">${paraVendedor() ? `<span class="ficha-b fija">${esc(TIPOS.VENDEDOR)}</span>` : ''}<button type="button" class="ficha-b"${paraVendedor() ? ' hidden' : ''} data-act="tipo" aria-label="Precio de ${esc(TIPOS[st.tipo] || '')}. Tocar para cambiar">${esc(TIPOS[st.tipo] || 'Menudeo')}${ic('refresh')}</button><button type="button" class="ficha-b${st.estatus !== 'VENDIDO' || st.pago !== 'EFECTIVO' ? ' otro' : ''}" data-act="cobro" aria-label="${esc(modoVenta())}. Cambiar cómo paga o si es pedido o consignación">${esc(modoVenta())}${ic('down')}</button></div>`;

  const pie = () => { const n = cuantas(); return `<button type="button" class="cta${n ? ' dos' : ''}" data-act="guardar"${n ? '' : ' disabled'}>${n ? `<span>${editando ? 'Guardar cambios' : st.estatus === 'POR ENTREGAR' ? 'Anotar pedido' : st.estatus === 'CONSIGNACIÓN' ? 'Anotar consignación' : 'Anotar venta'}</span><span class="fv-tot">${pesos(total())}</span>` : 'Toca cuántas se llevan'}</button>`; };
  const detalle = () => {
    const hoyMismo = st.fecha.slice(0, 10) === nowIso().slice(0, 10), mia = st.vendedorId === S.me.miembroId;
    return `<button type="button" class="v-det" data-act="detalles"><span>${paraVendedor() ? 'Sin comisión: él gana al revender' : mia ? 'Vendes tú' : st.vendedorId ? `Vende ${esc(nombreMiembro(st.vendedorId))}` : '<b class="alerta">Falta quién vende</b>'}, ${hoyMismo ? 'hoy' : esc(fmtFecha(st.fecha, { dow: true }))} ${esc(fmtFecha(st.fecha, { time: true }).split(', ')[1] || '')}${st.comentario ? `. ${esc(st.comentario)}` : ''}</span><u>${st.comentario ? 'Cambiar' : 'Cambiar o poner nota'}</u></button>`;
  };

  function render() {
    // Lo que no se ha vendido en 4 meses espera detrás de "Otras", para que todo quepa sin deslizar.
    const sinUso = st.verTodas || st.lineas.filter(l => uso(l.productoId)).length < 3 ? [] : st.lineas.map((l, k) => (k === 0 || uso(l.productoId) || +l.cant ? -1 : k)).filter(k => k >= 0);
    const guardadas = new Set(sinUso.length > 1 ? sinUso : []);
    cab.innerHTML = `<div class="fila"><h1>${editando ? `Editar nota ${folio(pedido.id)}` : 'Nueva venta'}</h1><button type="button" class="cerrar" data-act="salir" aria-label="Salir">${ic('x')}</button></div>`;
    s.body.innerHTML = `${htmlAviso()}${htmlPara()}${htmlModo()}
      ${st.lineas.length ? `${htmlLinea(0)}<div class="lineas">${st.lineas.map((_, k) => (!k || guardadas.has(k) ? '' : htmlLinea(k))).join('')}${guardadas.size ? `<button type="button" class="linea otras" data-act="otras"><span>Otras ${guardadas.size}, sin venta reciente</span>${ic('down')}</button>` : ''}</div>` : '<p class="muted">No hay productos activos. Agrégalos en Más, Productos.</p>'}
      ${detalle()}`;
    s.setFoot(pie());
  }
  const pintarLinea = k => {
    const viejo = s.body.querySelector(`.heroe[data-k="${k}"], .linea[data-k="${k}"]`), a = document.activeElement, foco = a && viejo?.contains(a) ? `[data-act="${a.dataset.act}"]${a.dataset.n ? `[data-n="${a.dataset.n}"]` : ''}` : '';
    if (!viejo) { render(); return; }
    viejo.outerHTML = htmlLinea(k);
    const nuevo = s.body.querySelector(`.heroe[data-k="${k}"], .linea[data-k="${k}"]`);
    if (foco) (nuevo.querySelector(`${foco}:not(:disabled)`) || nuevo.querySelector('[data-act=mas]')).focus({ preventScroll: true });
    s.setFoot(pie());
  };
  const sumar = (k, d) => { const l = st.lineas[k]; l.cant = Math.max(0, (+l.cant || 0) + d); pintarLinea(k); anotar(); };

  function cambiarTipo(t) {
    st.tipo = t;
    st.lineas.forEach(l => {
      const p = pm.get(l.productoId);
      if (!p) return;
      l.tipo = t;
      l.precioLista = precioDe(p, t);
      if (!l.manual) l.precio = l.precioLista; // un precio puesto a mano se respeta
    });
  }
  function ponerCliente(id, obj = null) {
    let c = cliMap().get(id) || obj;
    if (!c) return;
    if (c.generico && !st.tipoTocado) { cambiarTipo('MENUDEO'); c = generico() || c; id = c.id; } // General empieza a menudeo
    st.clienteId = id;
    st.clienteObj = { ...c, id };
    st.clienteTocado = true;
    const tp = c.tipoPrecio || (st.tipo === 'VENDEDOR' ? 'MENUDEO' : st.tipo);
    if (tp !== st.tipo) cambiarTipo(tp); // cada tienda con su precio
    if (!c.miembroId && compraParaVender(eqMap().get(st.vendedorId))) st.vendedorId = vendedorPorDefecto(); // la nota era de un vendedor y pasó a una tienda
    anotar();
    render();
  }
  // Con la ubicación se elige sola la tienda más cercana, mientras la persona no haya elegido otra.
  function elegirCercana() {
    if (st.clienteTocado || editando) return;
    const x = porCercania()[0];
    if (!x || !Number.isFinite(x.d)) return;
    st.clienteId = x.c.id;
    st.clienteObj = x.c;
    if (x.c.tipoPrecio && x.c.tipoPrecio !== st.tipo && !st.tipoTocado) cambiarTipo(x.c.tipoPrecio);
  }
  // Todas las tiendas, con buscador, para la que no está a la mano o es nueva.
  function abrirBuscador(alerta = '') {
    let busca = '';
    const fila = (c, sub, on) => `<button type="button" class="opcion${on ? ' acento' : ''}" data-act="elige" data-id="${esc(c.id)}"><span><b>${esc(c.nombre)}</b><small>${esc(sub)}</small></span></button>`;
    const lista = () => {
      const t = norm(busca).trim(), xs = porCercania().filter(({ c }) => !t || norm(`${c.nombre} ${c.direccion || ''}`).includes(t));
      const filas = xs.slice(0, 60).map(x => fila(x.c, [Number.isFinite(x.d) ? lejos(x) : '', x.u ? `compró ${hace(x.u)}` : 'primera compra'].filter(Boolean).join(', ').replace(/^./, y => y.toUpperCase()), x.c.id === st.clienteId));
      // Primero la más cercana, luego General y después las demás por cercanía.
      const g = generico();
      if (g && (!t || 'general'.includes(t))) filas.splice(!t && Number.isFinite(xs[0]?.d) ? 1 : 0, 0, fila({ id: g.id, nombre: 'General' }, 'Venta sin nombre', !!clienteActual()?.generico));
      // Los vendedores que compran a su precio, después de General.
      S.clientes.filter(c => c.miembroId && c.activo !== false && (!t || norm(c.nombre).includes(t))).reverse().forEach(c => filas.splice(Math.min(filas.length, t ? 0 : Number.isFinite(xs[0]?.d) ? 2 : 1), 0, fila(c, 'Vendedor, a su precio', c.id === st.clienteId)));
      const exacto = S.clientes.some(c => norm(c.nombre).trim() === t);
      return `${t && !exacto ? `<button type="button" class="opcion acento" data-act="agregar"><span><b>Agregar a ${esc(busca.trim())}</b><small>Queda guardado para la próxima</small></span></button>` : ''}
        ${filas.join('')}
        <button type="button" class="linkbtn" data-act="completo">Cliente nuevo con dirección y WhatsApp</button>`;
    };
    const e = openSheet({
      title: '¿Para quién es?', cls: 'buscador',
      body: `${alerta ? `<p class="alerta">${esc(alerta)}</p>` : ''}<label class="search">${ic('search')}<input type="search" name="busca" placeholder="Busca o escribe un nombre" autocomplete="off" aria-label="Nombre de quien compra"></label><div class="opciones" id="gente">${lista()}</div>`,
    });
    e.body.addEventListener('input', ev => { if (ev.target.name === 'busca') { busca = ev.target.value; e.body.querySelector('#gente').innerHTML = lista(); } });
    const listo = (id, obj) => { e.close(); ponerCliente(id, obj); };
    onAct(e.el, {
      elige: d => listo(d.id),
      agregar: () => {
        const data = { nombre: busca.trim(), tipoPrecio: st.tipo === 'VENDEDOR' ? 'MAYOREO' : st.tipo, whatsapp: '', direccion: '', correo: '', notas: '', lat: null, lng: null, generico: false, activo: true, registrado: nowIso().slice(0, 10) };
        listo(guardarCliente(data), data);
      },
      completo: () => abrirFormCliente({ nombre: busca.trim(), tipoPrecio: st.tipo === 'VENDEDOR' ? 'MAYOREO' : st.tipo }, { onSaved: (id, obj) => listo(id, obj) }),
    });
  }

  // Cantidad y precio de un producto, para escribirlos (40 bolsas, un precio especial).
  function editarLinea(k) {
    const l = st.lineas[k], p = pm.get(l.productoId);
    const e = openSheet({
      title: p?.nombre || 'Producto', cls: 'dialog',
      body: `<div class="grid2">${field('Cantidad', `<input type="number" inputmode="numeric" min="0" step="1" name="cant" value="${l.cant || ''}" autofocus>`)}${field('Precio por pieza', `<input type="number" inputmode="decimal" step="0.5" min="0" name="precio" value="${l.precio}">`)}</div>
        <p class="muted small">Lista: menudeo ${money(precioDe(p, 'MENUDEO'))}, mayoreo ${money(precioDe(p, 'MAYOREO'))}${st.tipo === 'VENDEDOR' ? `, vendedor ${money(precioDe(p, 'VENDEDOR'))}` : ''}.</p>`,
      foot: '<button class="btn ghost" data-close>Cancelar</button><button class="btn primary" data-ok>Listo</button>',
    });
    const cant = e.el.querySelector('[name=cant]'), precio = e.el.querySelector('[name=precio]');
    setTimeout(() => { cant.focus(); cant.select(); }, 80);
    const ok = () => {
      l.cant = Math.max(0, Math.floor(+cant.value || 0));
      if (precio.value !== '' && +precio.value >= 0) { l.precio = round2(+precio.value); l.manual = l.precio !== precioDe(p, l.tipo || st.tipo); }
      e.close();
      anotar();
      pintarLinea(k);
    };
    e.el.querySelector('[data-ok]').onclick = ok;
    e.el.addEventListener('keydown', ev => { if (ev.key === 'Enter' && ev.target.tagName === 'INPUT') ok(); });
  }
  function detalles() {
    const vs = vendedores();
    const e = openSheet({
      title: 'Más datos', cls: 'dialog',
      body: `${S.me.admin && !paraVendedor() ? field('Vendió', `<select name="vendedorId">${st.vendedorId ? '' : '<option value="">Elige</option>'}${vs.map(v => `<option value="${esc(v.id)}"${v.id === st.vendedorId ? ' selected' : ''}>${esc(v.nombre)}</option>`).join('')}${vs.some(v => v.id === st.vendedorId) || !st.vendedorId ? '' : `<option value="${esc(st.vendedorId)}" selected>${esc(nombreMiembro(st.vendedorId))}</option>`}</select>`) : ''}
        ${field('Fecha de la venta', `<input type="datetime-local" name="fecha" value="${esc(st.fecha.slice(0, 16))}">`, { hint: 'Cuenta para la semana de esta fecha.' })}
        ${field('Nota (opcional)', `<input name="comentario" value="${esc(st.comentario)}" placeholder="Ej. pedido de Facebook" maxlength="200" autocomplete="off">`)}`,
      foot: '<button class="btn ghost" data-close>Cancelar</button><button class="btn primary" data-ok>Listo</button>',
    });
    e.el.querySelector('[data-ok]').onclick = () => {
      const v = e.el.querySelector('[name=vendedorId]')?.value, f = e.el.querySelector('[name=fecha]').value;
      if (v) st.vendedorId = v;
      st.comentario = e.el.querySelector('[name=comentario]').value.trim();
      if (f && f !== st.fecha.slice(0, 16)) { st.fecha = f.length === 16 ? `${f}:00` : f; st.fechaTocada = true; }
      e.close();
      anotar();
      render();
    };
  }

  const repintar = () => { anotar(); const y = s.body.scrollTop; render(); s.body.scrollTop = y; };
  // Cómo paga y si se queda en pedido o consignación. Lo normal (venta en efectivo) no pasa por aquí.
  function abrirCobro() {
    const html = () => `<p class="fv-label">¿Cómo paga?</p>${seg('pago', COBROS, st.pago, 'lleno')}
      <p class="fv-label">¿Qué es?</p>${seg('estatus', editando ? [...ESTADOS, ['CANCELADO', 'Cancelada']] : ESTADOS, st.estatus, 'lleno')}
      ${st.estatus === 'POR ENTREGAR' ? `<label class="v-fecha"><span>¿Para cuándo?</span><input type="date" name="entrega" value="${esc(st.entrega)}"></label>` : st.estatus === 'CONSIGNACIÓN' ? '<p class="muted small">Se cobra cuando la liquides.</p>' : ''}`;
    const e = openSheet({ title: 'Pago y tipo de venta', cls: 'dialog cobro', body: html(), foot: '<button class="btn primary block big" data-close>Listo</button>' });
    bindSeg(e.body, (name, val) => {
      if (name === 'estatus') st.estatus = val; else st.pago = val;
      e.body.innerHTML = html();
      e.body.querySelector(`[data-seg="${name}"] [aria-checked=true]`)?.focus({ preventScroll: true });
      repintar();
    });
    e.body.addEventListener('input', ev => { if (ev.target.name === 'entrega') { st.entrega = ev.target.value; repintar(); } });
  }
  onAct(s.el, {
    salir: () => s.close(),
    mas: d => sumar(+d.k, 1),
    menos: d => sumar(+d.k, -1),
    linea: d => editarLinea(+d.k),
    // Tocar otra vez la misma cantidad la quita.
    poner: d => { const l = st.lineas[0]; sumar(0, (+l.cant === +d.n ? 0 : +d.n) - (+l.cant || 0)); },
    tipo: () => {
      cambiarTipo(st.tipo === 'MAYOREO' ? 'MENUDEO' : 'MAYOREO');
      st.tipoTocado = true;
      if (clienteActual()?.generico) { st.clienteId = generico()?.id || st.clienteId; st.clienteObj = null; }
      repintar();
      s.body.querySelector('[data-act=tipo]')?.focus({ preventScroll: true });
    },
    cobro: () => abrirCobro(),
    otras: () => { st.verTodas = true; const y = s.body.scrollTop; render(); s.body.scrollTop = y; },
    buscar: () => abrirBuscador(),
    detalles: () => detalles(),
    recuperar: () => { recuperar(pendiente); render(); },
    deCero: () => { lsDel(claveB); recuperada = false; Object.assign(st, inicial(), { tocada: false, tipoTocado: false }); empezar(); render(); },
    guardar: () => guardar(),
    otra: () => { s.close(); setTimeout(() => abrirFormPedido(), 240); },
    terminar: () => s.close(),
  });

  function guardar() {
    if (guardada) return;
    const items = enVenta().map(l => ({ productoId: l.productoId, tipo: l.tipo || st.tipo, cant: +l.cant, precio: +l.precio, precioLista: +(l.precioLista ?? l.precio), costo: +l.costo || 0, ...(l.nota ? { nota: l.nota } : {}) }));
    if (!items.length) { toast('Agrega al menos un producto.', { tono: 'bad' }); return; }
    if (!st.clienteId || pideNombre()) { abrirBuscador('Falta el nombre, para saber de quién es lo pendiente.'); return; }
    if (!st.vendedorId) { toast('Falta quién vendió. Agrégalo en Más, Equipo.', { tono: 'bad' }); return; }
    const { estatus } = st;
    const data = {
      // Lo que se lleva un vendedor queda a su nombre (la base de datos solo deja hacerlo a quien administra).
      ...(pedido || {}), id: pedido?.id, clienteId: st.clienteId, vendedorId: (S.me.admin && paraVendedor()) || st.vendedorId, estatus, pago: st.pago,
      fecha: st.fecha, entrega: st.entrega, comentario: st.comentario, items,
    };
    if (!editando) data.cobrado = st.pago !== 'CRÉDITO';
    else if (st.pago === 'CRÉDITO' && pedido.pago !== 'CRÉDITO') data.cobrado = false;
    else if (st.pago !== 'CRÉDITO') data.cobrado = true;
    if (S.me.admin && !paraVendedor()) lsSet('lm-ultimo-vendedor', st.vendedorId);
    // ¿Con esta venta ya alcanza a la semana pasada? (todo el negocio para el admin; lo suyo para el vendedor)
    const hw = semanaActual(), fw = semanaDe(st.fecha || nowIso());
    const cuentaHoy = !editando && estatus === 'VENDIDO' && st.pago !== 'CRÉDITO' && fw.anio === hw.anio && fw.sem === hw.sem && hw.sem > 1;
    const deQuien = rr => (S.me.admin ? rr.venta : rr.personas[S.me.miembroId]?.venta || 0);
    const antes = cuentaHoy ? deQuien(reparto(hw.anio, hw.sem)) : 0, meta = cuentaHoy ? deQuien(reparto(hw.anio, hw.sem - 1)) : 0;
    const id = guardarPedido(data);
    guardada = true;
    lsDel(claveB);
    window.dispatchEvent(new Event('lm-borrador'));
    const guardado = { ...data, id, ...totalesItems(items) };
    const supera = cuentaHoy && meta > 0 && antes < meta && antes + guardado.total >= meta;
    const ajuste = caeEnPagada(guardado) ? (S.me.admin ? 'Esa semana ya se había pagado: la diferencia sale en Cuentas, Sueldos por pagar.' : 'Esa semana ya se había pagado: lo que te toca sale como ajuste en Mi pago.') : '';
    if (editando) {
      s.close();
      celebrar(`Cambios guardados: ${money(guardado.total)}`, { expr: 'consejo', ms: ajuste ? 9000 : 6000, sub: ajuste, accion: 'Enviar nota', href: waLink(clienteActual()?.whatsapp, textoNota(guardado)) });
      return;
    }
    pantallaHecho(guardado, supera, ajuste);
  }

  function pantallaHecho(p, supera, ajuste) {
    const c = clienteActual(), nom = c && !c.generico ? c.nombre : '';
    const pzas = piezas(cuantas());
    const modo = p.estatus === 'CONSIGNACIÓN' ? 'consigna' : p.estatus === 'POR ENTREGAR' ? 'entregar' : p.pago === 'CRÉDITO' ? 'debe' : p.pago === 'TRANSFERENCIA' ? 'transferencia' : 'efectivo';
    const [titulo, texto] = {
      efectivo: ['Venta guardada', `${money(p.total)}${nom ? ` de ${nom}` : ''}, en efectivo.`],
      transferencia: ['Venta guardada', `${money(p.total)}${nom ? ` de ${nom}` : ''}, por transferencia.`],
      debe: ['Anotado, te debe', `${nom || 'El cliente'} te debe ${money(p.total)}.`],
      consigna: ['Quedó a consignación', `${pzas} en ${nom || 'la tienda'}, por ${money(p.total)}.`],
      entregar: ['Pedido guardado', `${nom || 'Pedido'}: ${pzas}${p.entrega ? `, para el ${fmtFecha(p.entrega, { dow: true })}` : ''}.`],
    }[modo];
    const m = eqMap().get(p.vendedorId), gana = ['efectivo', 'transferencia'].includes(modo) && m && !c?.miembroId ? (p.total - p.costoTotal) * pctComisionDe(m, p.fecha.slice(0, 10)) : 0;
    const mia = p.vendedorId === S.me.miembroId;
    // Lo que puede ganar el vendedor con lo que se llevó.
    const sacaria = t => p.items.reduce((a, i) => a + i.cant * (precioDe(pm.get(i.productoId), t) - i.precio), 0);
    const revende = c?.miembroId ? `Si las deja en tiendas gana ${money(sacaria('MAYOREO'))}; si las vende directo, ${money(sacaria('MENUDEO'))}.` : '';
    cab.hidden = true;
    s.el.classList.add('hecho');
    document.querySelector('.toast')?.remove();
    const bill = modo === 'efectivo' ? [50, 100, 200, 500, 1000].filter(b => b > p.total).slice(0, 3) : [];
    const cambio = () => (bill.length ? `<p>${da > p.total ? `Dale <b class="cambio">${money(da - p.total)}</b> de cambio.` : '¿Con cuánto te pagó?'}</p><div class="billetes">${bill.map(b => `<button type="button" data-act="da" data-v="${b}" aria-pressed="${da === b}">${money0(b)}</button>`).join('')}</div>` : '');
    s.body.scrollTop = 0;
    s.body.innerHTML = `<div class="festejo">${mascota(supera ? 'nieta' : 'abuela', supera ? { cls: 'pop' } : { pose: 'cabeza', expr: 'guiño', cls: 'pop' })}
      <h1>${supera ? '¡Ya alcanzaste la semana pasada!' : titulo}</h1><p>${esc(texto)}</p>${revende ? `<p>${esc(revende)}</p>` : ''}
      ${gana > 0 && (mia || S.me.admin) ? `<p>${mia ? 'Ganaste' : `${esc(nombreMiembro(p.vendedorId).split(' ')[0])} ganó`} <b>${money(gana)}</b> con esta venta.</p>` : ''}${ajuste ? `<p>${esc(ajuste)}</p>` : ''}<div id="v-cambio">${cambio()}</div></div>`;
    s.setFoot(`<div class="par"><button type="button" class="btn sec" data-act="ticket">${ic('print')} Ticket</button><a class="btn sec" href="${esc(waLink(c?.whatsapp, textoNota(p)))}" target="_blank" rel="noopener">${ic('chat')} WhatsApp</a></div>
      <button type="button" class="cta" data-act="terminar">Terminar</button>
      <div class="par"><button type="button" class="linkbtn" data-act="otra">Hacer otra venta</button>${puedeEditar(p) ? '<button type="button" class="linkbtn" data-act="corregir">Corregir esta</button>' : ''}</div>`);
    if (supera) confeti();
    const buscar = () => todosPedidos().find(x => x.id === p.id) || p;
    onAct(s.el, {
      da: d => { da = da === +d.v ? 0 : +d.v; s.body.querySelector('#v-cambio').innerHTML = cambio(); },
      ticket: () => imprimirVenta(buscar()),
      corregir: () => { s.close(); setTimeout(() => abrirFormPedido({ pedido: buscar() }), 240); },
    });
  }

  if (!editando && !recuperada) empezar();
  const reciente = S.miUbicacion && Date.now() - (S.miUbicacion.ts || 0) < 6e5 ? S.miUbicacion : null;
  if (reciente) { st.gps = reciente; if (!editando) elegirCercana(); } // la de hace un momento, mientras llega la nueva
  buscandoGps = !editando && !st.gps && !st.clienteTocado;
  render();
  if (!editando) {
    const pintar = () => { buscandoGps = false; if (s.el.isConnected && !guardada) { const y = s.body.scrollTop; render(); s.body.scrollTop = y; } };
    ubicacionActual().then(pos => {
      S.miUbicacion = pos;
      st.gps = pos;
      if (!guardada) elegirCercana();
      pintar();
    }).catch(pintar); // sin ubicación: se queda en General
  }
}

// ---------------------------------------------------------------- la nota (detalle)
export function notaHtml(p, { costo = false } = {}) {
  const pm = prodMap();
  const est = ESTATUS[p.estatus] || { label: p.estatus, tono: 'mute' };
  const rows = p.items.map(i => {
    const prod = pm.get(i.productoId);
    return `<tr><td class="n">${i.cant}</td><td><i class="dot ${sabor(prod)}"></i>${esc(prod?.nombre || 'Producto')}<small>a ${money(i.precio)}${i.tipo === 'MAYOREO' ? ', mayoreo' : i.tipo === 'VENDEDOR' ? ', precio vendedor' : ''}</small></td><td class="n">${money(i.cant * i.precio)}</td></tr>`;
  }).join('');
  const sumaItems = totalesItems(p.items).total;
  return `<article class="nota">
    <header class="nota-head"><span class="wm">${LOGO}</span><span class="nota-folio">Nota ${folio(p.id)}<small>${esc(fmtFecha(p.fecha, { year: true, dow: true, time: true }))}</small></span></header>
    <div class="nota-cliente"><small>Cliente</small><b>${esc(nombreCliente(p.clienteId))}</b></div>
    <table class="nota-tabla"><thead><tr><th class="n">Cant.</th><th>Producto</th><th class="n">Importe</th></tr></thead><tbody>${rows || '<tr><td colspan="3" class="muted">Sin productos</td></tr>'}</tbody></table>
    <div class="nota-total"><span>Total</span><b>${money(p.total)}</b></div>
    ${Math.abs(sumaItems - (+p.total || 0)) > 0.01 ? `<p class="nota-aviso">El total viene de AppSheet y no cuadra con la suma de productos (${money(sumaItems)}).</p>` : ''}
    <footer class="nota-pie">${pill(est.tono, est.label)}<span>${esc(PAGOS[p.pago] || p.pago || '')}</span><span>${esc(nombreMiembro(p.vendedorId))}</span></footer>
    ${costo ? `<div class="nota-costo"><span>Costo ${money(p.costoTotal)}</span><span>Ganancia ${money(p.total - p.costoTotal)}${p.total ? ` (${Math.round(((p.total - p.costoTotal) / p.total) * 100)}%)` : ''}</span></div>` : ''}
  </article>`;
}

export function abrirPedido(id) {
  let unsub = () => {};
  const s = openSheet({ title: 'Nota de venta', cls: 'tall', onClose: () => unsub() });
  const buscar = () => todosPedidos().find(x => x.id === id);
  function render() {
    const p = buscar();
    if (!p) { s.body.innerHTML = empty('Esta venta ya no existe.'); s.setFoot(''); return; }
    const me = S.me;
    const edit = puedeEditar(p);
    const c = cliMap().get(p.clienteId);
    const extra = [];
    if (p.comentario) extra.push(`<p class="det-coment">${esc(p.comentario)}</p>`);
    if (p.estatus === 'POR ENTREGAR') extra.push(`<p class="det-linea">${ic('clock')} ${p.entrega ? `Entregar el ${esc(fmtFecha(p.entrega, { dow: true }))}` : 'Sin fecha de entrega'}${p.preparado ? `, ${pill('ok', 'Listo en cocina')}` : ''}</p>`);
    if (p.estatus === 'CONSIGNACIÓN') extra.push(`<p class="det-linea">${ic('store')} Se dejó ${esc(hace(p.fecha))}. Se cobra lo vendido al liquidar.</p>`);
    if (p.pago === 'CRÉDITO' && p.estatus === 'VENDIDO') {
      const d = diasDesde(p.fecha);
      extra.push(p.cobrado ? `<p class="det-linea">${ic('check')} Crédito cobrado ${p.cobradoEl ? esc(fmtFecha(p.cobradoEl)) : ''}</p>`
        : `<p class="det-linea ${d > (+S.config.diasCredito || 15) ? 'alerta' : ''}">${ic('alert')} Crédito sin cobrar, ${esc(hace(p.fecha))}. Cuenta para sueldos en la semana en que se cobre.</p>`);
    }
    if (p.consignacion) {
      const k = p.consignacion;
      const dej = k.original.reduce((a, x) => a + x.cant, 0), qued = k.quedaron.reduce((a, x) => a + x, 0), mer = k.merma.reduce((a, x) => a + x, 0);
      extra.push(`<p class="det-linea">${ic('receipt')} Consignación del ${esc(fmtFecha(k.dejadoEl))}: dejaste ${dej}, quedaron ${qued}${mer ? ` (${mer} de merma, ${money(k.mermaCosto || 0)} de costo)` : ''}. Liquidada el ${esc(fmtFecha(k.liquidadoEl))}.</p>`);
    }
    if (p.pedidoEl) extra.push(`<p class="det-linea muted">Pedido el ${esc(fmtFecha(p.pedidoEl))}, entregado el ${esc(fmtFecha(p.fecha))}.</p>`);
    if (cerrada(p)) extra.push('<p class="det-linea muted">Año cerrado: esta venta es de solo lectura.</p>');
    else if (p.archivado) extra.push(`<p class="det-linea">${ic('alert')} Es de un año cerrado, pero sigue pendiente: aquí la puedes terminar.</p>`);
    else if (semanaPagadaDe(p)) extra.push(me.admin ? `<p class="det-linea">${ic('alert')} Los sueldos de esta semana ya se pagaron: si cambias esta venta, la diferencia sale como ajuste en Sueldos por pagar.</p>`
      : '<p class="det-linea muted">Los sueldos de esta semana ya se pagaron. Si hay que corregir esta venta, pídeselo a quien administra.</p>');
    else if (caeEnPagada(p)) extra.push(`<p class="det-linea">${ic('coins')} Se anotó después de pagar los sueldos de esa semana: lo que toca sale como ajuste.</p>`);
    s.body.innerHTML = `${notaHtml(p, { costo: me.admin })}<div class="det-extra">${extra.join('')}</div>`;

    const prim = [];
    if (edit && p.estatus === 'CONSIGNACIÓN') prim.push(`<button class="btn primary block" data-act="liquidar">${ic('coins')} Liquidar consignación</button>`);
    if (edit && p.estatus === 'POR ENTREGAR') prim.push(`<button class="btn primary block" data-act="entregar">${ic('check')} Marcar entregado y vendido</button>`);
    const propia = !cerrada(p) && (me.admin || (me.vende && p.vendedorId === me.miembroId));
    if (propia && p.estatus === 'VENDIDO' && p.pago === 'CRÉDITO' && !p.cobrado) prim.push(`<button class="btn primary block" data-act="cobrar">${ic('coins')} Marcar cobrado</button>`);
    const sec = [
      `<a class="btn soft" href="${esc(waLink(c?.whatsapp, textoNota(p)))}" target="_blank" rel="noopener">${ic('chat')} WhatsApp</a>`,
      edit ? `<button class="btn soft" data-act="editar">${ic('edit')} Editar</button>` : '',
      `<button class="btn soft" data-act="imprimir">${ic('print')} Imprimir</button>`,
      me.admin && !cerrada(p) ? `<button class="btn soft danger-t" data-act="borrar" aria-label="Borrar venta">${ic('trash')}</button>` : '',
    ].filter(Boolean).join('');
    s.setFoot(`${prim.join('')}<div class="foot-row">${sec}</div>`);
  }
  onAct(s.el, {
    editar: () => { const p = buscar(); s.close(); setTimeout(() => abrirFormPedido({ pedido: p }), 240); },
    liquidar: () => abrirLiquidar(buscar()),
    entregar: async () => {
      const p = buscar();
      if (await confirmar({ titulo: 'Marcar entregado', texto: `La venta de ${nombreCliente(p.clienteId)} pasa a vendida con fecha de hoy, para que cuente en esta semana.`, ok: 'Marcar entregado' })) {
        marcarEntregado(p); celebrar('¡Entregado!', { sub: 'Ya cuenta como vendida esta semana.' });
      }
    },
    cobrar: () => { marcarCobrado(buscar()); celebrar('¡Cobrado!', { expr: 'platicando', sub: 'Ya cuenta en los sueldos de esta semana.' }); },
    imprimir: () => imprimirVenta(buscar()),
    borrar: async () => {
      const p = buscar();
      if (await confirmar({ titulo: '¿Borrar esta venta?', texto: `${nombreCliente(p.clienteId)}, ${money(p.total)}. No se puede deshacer.`, ok: 'Borrar', peligro: true })) {
        borrarPedido(p.id); s.close(); toast('Venta borrada.');
      }
    },
  });
  unsub = subscribe(render);
  render();
}

// ---------------------------------------------------------------- liquidar consignación
export function abrirLiquidar(p) {
  const pm = prodMap();
  const filas = p.items.map(() => ({ quedan: 0, merma: 0 }));
  const nueva = p.items.map(it => it.cant);
  let dejar = true;
  const s = openSheet({ title: `Liquidar: ${nombreCliente(p.clienteId)}`, cls: 'tall' });
  const step = (act, k, val, label) => `<div class="stepper sm"><button type="button" data-act="${act}-" data-k="${k}" aria-label="Menos">${ic('minus')}</button><output aria-label="${esc(label)}">${val}</output><button type="button" data-act="${act}+" data-k="${k}" aria-label="Más">${ic('plus')}</button></div>`;
  function render() {
    const vend = p.items.map((it, k) => ({ ...it, cant: it.cant - filas[k].quedan }));
    const cobro = totalesItems(vend).total;
    const merma = filas.reduce((a, f) => a + f.merma, 0);
    const mermaCosto = p.items.reduce((a, it, k) => a + filas[k].merma * (+it.costo || 0), 0);
    const nuevaPzas = dejar ? nueva.reduce((a, b) => a + b, 0) : 0;
    s.body.innerHTML = `<p class="muted">Dejaste esto ${esc(hace(p.fecha))} (${esc(fmtFecha(p.fecha))}). ${cliMap().get(p.clienteId)?.miembroId ? 'Cuenta lo que no vendió.' : 'Cuenta lo que queda en el exhibidor.'}</p>
      ${p.items.map((it, k) => {
        const prod = pm.get(it.productoId);
        return `<div class="liq">
          <div class="liq-h"><b><i class="dot ${sabor(prod)}"></i>${esc(prod?.nombre || 'Producto')}</b><small>Dejaste ${it.cant} a ${money(it.precio)}</small></div>
          <div class="liq-r"><span>${cliMap().get(p.clienteId)?.miembroId ? 'Le quedan' : 'Quedan en la tienda'}</span>${step('q', k, filas[k].quedan, 'Quedan')}</div>
          <div class="liq-r"><span>De esas, caducas o dañadas</span>${step('m', k, filas[k].merma, 'Merma')}</div>
          <div class="liq-r"><span>Vendidas</span><b>${it.cant - filas[k].quedan} = ${money((it.cant - filas[k].quedan) * it.precio)}</b></div>
          ${dejar ? `<div class="liq-r nueva"><span>Dejar en total ahora<small>Incluye las que siguen en la tienda</small></span>${step('n', k, nueva[k], 'Dejar')}</div>` : ''}
        </div>`;
      }).join('')}
      <label class="check"><input type="checkbox" data-dejar${dejar ? ' checked' : ''}><span class="check-box">${ic('check')}</span><span><b>Dejar producto otra vez a consignación</b><small>Se crea una consignación nueva para la próxima visita.</small></span></label>
      <dl class="resumen">
        <div><dt>Cobras hoy</dt><dd class="big">${money(cobro)}</dd></div>
        ${merma ? `<div><dt>Merma</dt><dd>${merma} ${merma === 1 ? 'pieza' : 'piezas'}, ${money(mermaCosto)} de costo</dd></div>` : ''}
        ${dejar ? `<div><dt>Nueva consignación</dt><dd>${nuevaPzas} ${nuevaPzas === 1 ? 'pieza' : 'piezas'}</dd></div>` : ''}
      </dl>`;
    s.setFoot(`<button class="btn primary block big" data-act="ok"><span>Cobrar y liquidar</span><b>${money(cobro)}</b></button>`);
  }
  s.el.addEventListener('change', e => { if (e.target.matches('[data-dejar]')) { dejar = e.target.checked; render(); } });
  const lim = (k, f) => {
    const it = p.items[k];
    filas[k].quedan = Math.min(it.cant, Math.max(0, filas[k].quedan));
    filas[k].merma = Math.min(filas[k].quedan, Math.max(0, filas[k].merma));
    nueva[k] = Math.max(0, nueva[k]);
    f?.();
  };
  onAct(s.el, {
    'q+': d => { filas[d.k].quedan++; lim(+d.k); render(); },
    'q-': d => { filas[d.k].quedan--; lim(+d.k); render(); },
    'm+': d => { filas[d.k].merma++; lim(+d.k); render(); },
    'm-': d => { filas[d.k].merma--; lim(+d.k); render(); },
    'n+': d => { nueva[d.k]++; lim(+d.k); render(); },
    'n-': d => { nueva[d.k]--; lim(+d.k); render(); },
    ok: () => {
      const r = liquidar(p, filas, dejar ? nueva : null);
      s.close();
      celebrar(`Consignación liquidada: ${money(r.total)}`, { expr: 'platicando', sub: r.nuevaId ? 'Y quedó una nueva en la tienda.' : '', ms: 5000 });
    },
  });
  render();
}

