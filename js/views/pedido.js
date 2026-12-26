// Venta: los pasos para anotarla (galletas, para quién, cómo paga, resumen), detalle de la nota y liquidación de consignaciones.
import { LOGO } from '../logo.js';
import {
  S, ESTATUS, PAGOS, TIPOS, SABORES, prodMap, cliMap, eqMap, vendedores, guardarPedido, guardarCliente, nombreCliente, nombreMiembro, todosPedidos,
  textoNota, totalesItems, subscribe, marcarEntregado, marcarCobrado, borrarPedido, liquidar, statsClientes, listaResurtir, semanaPagadaDe, caeEnPagada, abierta,
  reparto, pctComisionDe,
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

// ---------------------------------------------------------------- venta por pasos
// Un paso por pantalla (galletas, para quién, cómo paga) y al final el resumen para confirmar. Nada se guarda hasta confirmar.
const MODOS = {
  efectivo: { t: 'Efectivo', s: 'Paga ahora', estatus: 'VENDIDO', pago: 'EFECTIVO' },
  transferencia: { t: 'Transferencia', s: 'Paga ahora', estatus: 'VENDIDO', pago: 'TRANSFERENCIA' },
  debe: { t: 'Me lo debe', s: 'Cuenta para sueldos cuando se cobre', estatus: 'VENDIDO', pago: 'CRÉDITO' },
  consigna: { t: 'A consignación', s: 'Se cobra lo que se venda', estatus: 'CONSIGNACIÓN' },
  entregar: { t: 'Es pedido', s: 'Se entrega otro día', estatus: 'POR ENTREGAR' },
  cancelada: { t: 'Cancelada', s: 'No cuenta como venta', estatus: 'CANCELADO' },
};
const modoDe = (estatus, pago) => (estatus === 'VENDIDO' ? (pago === 'CRÉDITO' ? 'debe' : pago === 'TRANSFERENCIA' ? 'transferencia' : 'efectivo')
  : estatus === 'CONSIGNACIÓN' ? 'consigna' : estatus === 'POR ENTREGAR' ? 'entregar' : 'cancelada');
const PASOS = ['galletas', 'quien', 'pago', 'revisa'];
const piezas = n => `${n} ${n === 1 ? 'pieza' : 'piezas'}`;
// "lamorita 100 g" → "100 g": en el mostrador ya se sabe que todas son lamorita
const nomCorto = p => { const t = String(p?.nombre || 'Producto borrado').replace(/lamorita/ig, '').replace(/\s+/g, ' ').trim() || p.nombre; return t.charAt(0).toUpperCase() + t.slice(1); };
const dibujo = p => {
  const g = +p?.gramos || 0, k = g >= 1000 ? 1 : g >= 500 ? 0.82 : 0.62;
  return `<svg viewBox="0 0 84 84" aria-hidden="true"><g transform="translate(0 84) scale(${k}) translate(0 -84)"><path d="M14 22l5-9 7 7 8-8 8 8 8-8 8 8 7-7 5 9 5 54c0 4-3 6-6 6H15c-3 0-6-2-6-6z" fill="var(--bolsa)"/><circle cx="42" cy="53" r="17" fill="${p?.sabor === 'nuez' ? '#b98a57' : '#e0a257'}"/><path d="M42 53c0-4 5-3 5 1s-7 6-10 2 1-12 7-11 9 7 7 12" fill="none" stroke="#4a2a14" stroke-width="2.6" stroke-linecap="round"/></g></svg>`;
};

// Botón "Nueva venta" del inicio. Si quedó una a medias, ofrece seguirla.
export function htmlNuevaVenta() {
  if (!S.me.vende && !S.me.admin) return '';
  const b = leerBorrador();
  if (!b) return `<button type="button" class="cta" data-act="nuevaVenta">${ic('plus')} Nueva venta</button>`;
  const pm = prodMap(), c = cliMap().get(b.clienteId);
  const lleva = (b.lineas || []).filter(l => l.cant > 0).map(l => `${l.cant} × ${nomCorto(pm.get(l.productoId))}`).join(', ');
  return `<section class="card media"><b>Dejaste una venta a medias</b><p class="muted">${esc([lleva, c ? `para ${c.nombre}` : ''].filter(Boolean).join(', '))}</p>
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
  const precioDe = (prod, tipo) => +(prod?.precios?.[tipo] ?? prod?.precios?.MENUDEO ?? 0);
  const orden = id => pm.get(id)?.orden ?? 999;
  const inicial = () => {
    const cli0 = cliMap().get(pedido?.clienteId || clienteId);
    const x = {
      clienteId: pedido?.clienteId || cli0?.id || null,
      clienteObj: null,
      tipo: pedido?.items?.[0]?.tipo || cli0?.tipoPrecio || 'MENUDEO',
      modo: pedido ? modoDe(pedido.estatus, pedido.pago) : '',
      pago: pedido?.pago || 'EFECTIVO',
      vendedorId: pedido?.vendedorId || vendedorPorDefecto(),
      fecha: pedido?.fecha || nowIso(),
      fechaTocada: false,
      entrega: pedido?.entrega || '',
      comentario: pedido?.comentario || '',
      lineas: [],
      revisa: editando,
    };
    // líneas: las del pedido (aunque se repita un producto) + una por cada producto activo que falte
    (pedido?.items || []).forEach(it => x.lineas.push({ ...it }));
    S.productos.filter(p => p.activo !== false && !x.lineas.some(l => l.productoId === p.id)).forEach(p => x.lineas.push({
      productoId: p.id, cant: 0, tipo: x.tipo, precio: precioDe(p, x.tipo), precioLista: precioDe(p, x.tipo), costo: +p.costo || 0,
    }));
    x.lineas.sort((a, b) => orden(a.productoId) - orden(b.productoId));
    return x;
  };
  const st = { ...inicial(), gps: null, tocada: false };
  let guardada = false, paso = 'galletas', entroEnResumen = false, busca = '', da = 0, deSiempre = '', notaPrecio = '';
  const enVenta = () => st.lineas.filter(l => +l.cant > 0);
  const hayAlgo = () => enVenta().length > 0 || !!st.comentario;
  const total = () => totalesItems(st.lineas).total;
  const cuantas = () => st.lineas.reduce((a, l) => a + (+l.cant || 0), 0);
  const clienteActual = () => cliMap().get(st.clienteId) || (st.clienteObj?.id === st.clienteId ? st.clienteObj : null);
  // Lo pendiente (que deben, que se dejó, que se va a entregar) necesita un nombre: si no, no se sabe de quién es.
  const pideNombre = () => !editando && ['debe', 'consigna', 'entregar'].includes(st.modo) && (!st.clienteId || !!clienteActual()?.generico);

  // ---------- borrador
  let pendiente = null; // borrador que se ofrece recuperar
  let recuperada = false;
  function recuperar(b) {
    const x = inicial();
    Object.assign(st, x, {
      clienteId: cliMap().has(b.clienteId) ? b.clienteId : x.clienteId, tipo: b.tipo || x.tipo, modo: MODOS[b.modo] ? b.modo : x.modo, pago: b.pago || x.pago,
      vendedorId: (S.me.admin && b.vendedorId) || x.vendedorId, entrega: b.entrega || '', comentario: b.comentario || '', revisa: editando || !!b.revisa,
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
    paso = editando || (st.modo && st.clienteId && enVenta().length) ? 'revisa' : enVenta().length && st.clienteId ? 'pago' : 'galletas';
    entroEnResumen = paso === 'revisa';
    if (entroEnResumen) st.revisa = true;
  }
  // A una tienda que ya compró se le propone lo que llevó la última vez, directo en el resumen.
  function loDeSiempre() {
    const ult = clienteId && !clienteActual()?.generico ? statsClientes().get(clienteId)?.ultimo : null;
    let n = 0;
    (ult?.items || []).forEach(i => { const l = st.lineas.find(x => x.productoId === i.productoId && pm.get(x.productoId)?.activo !== false); if (l) { l.cant = +i.cant || 0; n += l.cant; } });
    if (!n) return;
    Object.assign(st, { modo: 'efectivo', pago: 'EFECTIVO', revisa: true });
    deSiempre = hace(ult.fecha);
    paso = 'revisa';
    entroEnResumen = true;
  }
  function empezar() {
    paso = editando ? 'revisa' : 'galletas';
    entroEnResumen = editando;
    if (!editando) loDeSiempre();
  }
  empezar();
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
      ts: Date.now(), clienteId: st.clienteId, tipo: st.tipo, modo: st.modo, pago: st.pago, vendedorId: st.vendedorId, revisa: st.revisa,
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

  // ---------- pasos
  const ir = p => { paso = p; if (p === 'galletas' || p === 'quien') notaPrecio = ''; if (p !== 'quien') busca = ''; render(true); };
  const seguirA = p => { anotar(); ir(st.revisa ? 'revisa' : p); };
  // A dónde regresa "Atrás" (el de la pantalla y el del teléfono). null = salir de la venta.
  function anterior() {
    if (paso === 'hecho' || (paso === 'revisa' && entroEnResumen)) return null;
    if (paso === 'revisa') return 'pago';
    if (st.revisa) return paso === 'quien' && pideNombre() ? 'pago' : 'revisa';
    const i = PASOS.indexOf(paso);
    return i > 0 ? PASOS[i - 1] : null;
  }
  s.onBack = () => { const p = anterior(); if (!p) return false; ir(p); return true; };

  function htmlAviso() {
    if (pendiente) {
      const t = totalesItems(pendiente.lineas || []).total, c = cliMap().get(pendiente.clienteId);
      return `<div class="fv-aviso">${ic('refresh')}<span>${editando ? 'Dejaste cambios sin guardar en esta venta.' : `Dejaste una venta a medias${c ? ` de ${esc(c.nombre)}` : ''}${t ? `, por ${money(t)}` : ''}.`}</span><button type="button" class="btn sm" data-act="recuperar">${editando ? 'Recuperarlos' : 'Seguir con esa'}</button></div>`;
    }
    if (recuperada) return `<div class="fv-aviso">${ic('refresh')}<span>Sigue donde te quedaste.</span><button type="button" class="btn sm" data-act="deCero">Empezar de cero</button></div>`;
    if (notaPrecio) return `<div class="fv-aviso">${ic('tag')}<span>${esc(notaPrecio)}</span></div>`;
    if (deSiempre && paso === 'revisa') return `<div class="fv-aviso">${ic('store')}<span>Puse lo que llevó la última vez, ${esc(deSiempre)}. Cambia lo que sea distinto.</span></div>`;
    return '';
  }

  const htmlTile = k => {
    const l = st.lineas[k], p = pm.get(l.productoId), n = +l.cant || 0;
    const nom = `${nomCorto(p)}, ${SABORES[p?.sabor] || ''}`;
    return `<div class="tile-g${n ? ' hay' : ''}" data-k="${k}"><button type="button" data-act="mas" data-k="${k}" aria-label="Agregar ${esc(nom)}, ${money(l.precio)}">${dibujo(p)}<b>${esc(nomCorto(p))}</b><span>${esc(p?.sabor && p.sabor !== 'otro' ? SABORES[p.sabor] : '')}</span><span>${money(l.precio)}</span></button>${n
      ? `<button type="button" class="tile-n" data-act="linea" data-k="${k}" aria-label="${n} de ${esc(nom)}. Escribir cantidad o precio">${n}</button><button type="button" class="tile-menos" data-act="menos" data-k="${k}" aria-label="Quitar una de ${esc(nom)}">${ic('minus')}</button>` : ''}</div>`;
  };
  const pieGalletas = () => { const n = cuantas(); return `<button type="button" class="cta${n ? ' dos' : ''}" data-act="aquien"${n ? '' : ' disabled'}>${n ? `<span>${st.revisa ? 'Listo, ' : 'Seguir con '}${piezas(n)}</span><span>${money(total())}</span>` : 'Toca las galletas para agregarlas'}</button>`; };

  function gente() {
    const t = norm(busca).trim(), sc = statsClientes(), toca = new Set(listaResurtir().filter(x => x.estado === 'toca').map(x => x.c.id));
    const xs = S.clientes.filter(c => c.activo !== false && !c.generico && (!t || norm(`${c.nombre} ${c.direccion || ''}`).includes(t)))
      .map(c => ({ c, u: sc.get(c.id)?.ultimo?.fecha || '', d: st.gps && tieneGeo(c) ? distancia(st.gps, c) : Infinity }));
    const aqui = x => x.d <= 150;
    xs.sort((a, b) => (b.c.id === st.clienteId) - (a.c.id === st.clienteId) || aqui(b) - aqui(a) || (aqui(a) ? a.d - b.d : 0) || toca.has(b.c.id) - toca.has(a.c.id) || b.u.localeCompare(a.u));
    const exacto = S.clientes.some(c => norm(c.nombre).trim() === t);
    return `${t && !exacto ? `<button type="button" class="opcion acento" data-act="agregar"><span><b>Agregar a ${esc(busca.trim())}</b><small>Queda guardado para la próxima</small></span></button>` : ''}
      ${xs.slice(0, 40).map(({ c, u, d }) => `<button type="button" class="opcion${c.id === st.clienteId ? ' acento' : ''}" data-act="pick" data-id="${esc(c.id)}"><span><b>${esc(c.nombre)}</b><small>${[d <= 150 ? `Estás aquí, a ${fmtDist(d)}` : Number.isFinite(d) ? `A ${fmtDist(d)}` : '', toca.has(c.id) ? 'le toca' : '', u ? `compró ${hace(u)}` : 'primera compra'].filter(Boolean).join(', ').replace(/^./, x => x.toUpperCase())}</small></span></button>`).join('')}
      <button type="button" class="linkbtn" data-act="completo">Cliente nuevo con dirección y WhatsApp</button>`;
  }
  const generico = () => { const g = S.clientes.filter(c => c.activo !== false && c.generico); return g.find(c => (c.tipoPrecio || 'MENUDEO') === st.tipo) || g[0]; };

  function htmlPago() {
    const t = total(), bill = [50, 100, 200, 500, 1000].filter(b => b > t).slice(0, 3);
    const extra = k => {
      if (k !== st.modo) return '';
      if (k === 'efectivo' && bill.length) return `<div class="card sub"><span>¿Con cuánto te paga? <small class="muted">Solo si necesitas el cambio</small></span><div class="billetes">${bill.map(b => `<button type="button" data-act="da" data-v="${b}" aria-pressed="${da === b}">${money0(b)}</button>`).join('')}</div>${da > t ? `<p class="fila"><span>Dale de cambio</span><b class="cambio">${money(da - t)}</b></p>` : ''}</div>`;
      if (k === 'entregar' || k === 'consigna') return `<div class="card sub">${k === 'entregar' ? field('¿Para cuándo?', `<input type="date" name="entrega" value="${esc(st.entrega)}">`) : ''}<span class="fv-label">${k === 'entregar' ? '¿Cómo va a pagar?' : '¿Cómo suele pagar?'}</span>${seg('pagoLuego', [['EFECTIVO', 'Efectivo'], ['TRANSFERENCIA', 'Transferencia'], ['CRÉDITO', 'A crédito']], st.pago, 'lleno')}</div>`;
      return '';
    };
    return Object.entries(MODOS).filter(([k]) => k !== 'cancelada' || editando).map(([k, m]) => `<button type="button" class="opcion" data-act="modo" data-v="${k}" aria-pressed="${st.modo === k}"><i class="pal">${st.modo === k ? ic('check') : ''}</i><span><b>${m.t}</b><small>${m.s}</small></span></button>${extra(k)}`).join('');
  }

  const parte = (titulo, cuerpo, act) => `<section class="card parte"><div class="fila"><small class="muted">${titulo}</small>${act ? `<button type="button" class="linkbtn" data-act="${act}" aria-label="Cambiar: ${titulo}">Cambiar</button>` : ''}</div>${cuerpo}</section>`;
  function htmlResumen() {
    const c = clienteActual(), t = total(), m = MODOS[st.modo], hoyMismo = st.fecha.slice(0, 10) === nowIso().slice(0, 10);
    const deTi = st.vendedorId === S.me.miembroId;
    return `<h1>${editando ? 'Revisa los cambios' : 'Revisa la venta'}</h1>
      ${parte('Se llevan', `${st.lineas.map((l, k) => (+l.cant > 0 ? `<button type="button" class="rl" data-act="linea" data-k="${k}"><span><b>${l.cant} × ${esc(pm.get(l.productoId)?.nombre || 'Producto borrado')}</b><small>a ${money(l.precio)}${l.manual ? ', precio especial' : ''}</small></span><span>${money(l.cant * l.precio)}</span></button>` : '')).join('') || '<p class="alerta">Falta elegir las galletas.</p>'}<div class="fila total"><b>Total</b><b class="fv-tot2">${money(t)}</b></div>`, 'cGalletas')}
      ${parte('Para', `<b>${esc(c?.nombre || (st.clienteId ? nombreCliente(st.clienteId) : 'Falta elegir'))}</b><small class="muted">Precio de ${(TIPOS[st.tipo] || '').toLowerCase()}</small>`, 'cQuien')}
      ${parte('Pago', `<b>${m.t}${st.modo === 'entregar' ? (st.entrega ? `, para el ${esc(fmtFecha(st.entrega, { dow: true }))}` : ', sin fecha de entrega') : ''}</b><small class="muted">${st.modo === 'efectivo' && da > t ? `Paga con ${money0(da)}, dale ${money(da - t)} de cambio` : ['entregar', 'consigna'].includes(st.modo) ? `Va a pagar ${st.pago === 'CRÉDITO' ? 'a crédito' : st.pago === 'TRANSFERENCIA' ? 'por transferencia' : 'en efectivo'}` : m.s}</small>`, 'cPago')}
      ${parte('Vendió', `<b>${esc(st.vendedorId ? nombreMiembro(st.vendedorId) : 'Falta elegir')}${deTi ? ' (tú)' : ''}</b><small class="muted">${hoyMismo ? 'Hoy' : esc(fmtFecha(st.fecha, { dow: true, year: true }))}, ${esc(fmtFecha(st.fecha, { time: true }).split(', ')[1] || '')}</small>`, 'cVendio')}
      <section class="card parte">${field('Nota (opcional)', `<input name="comentario" value="${esc(st.comentario)}" placeholder="Ej. pedido de Facebook" maxlength="200" autocomplete="off">`)}</section>`;
  }

  function render(arriba = false) {
    const i = PASOS.indexOf(paso), ant = anterior();
    cab.hidden = paso === 'hecho';
    s.el.classList.toggle('hecho', paso === 'hecho');
    cab.innerHTML = i < 0 ? '' : `<div class="fila"><button type="button" class="linkbtn" data-act="atras">${!ant ? 'Salir' : st.revisa && ant === 'revisa' ? 'Volver al resumen' : 'Atrás'}</button><span class="muted">${editando ? `Nota ${folio(pedido.id)}` : `Paso ${i + 1} de 4`}</span></div>${editando ? '' : `<div class="pasos" aria-hidden="true">${PASOS.map((_, k) => `<i class="${k <= i ? 'on' : ''}"></i>`).join('')}</div>`}`;
    if (paso === 'galletas') {
      s.body.innerHTML = `${htmlAviso()}<h1>¿Qué se llevan?</h1>${seg('tipo', Object.entries(TIPOS), st.tipo, 'lleno')}
        <div class="mostrador">${st.lineas.map((_, k) => htmlTile(k)).join('') || '<p class="muted">No hay productos activos. Agrégalos en Más, Productos.</p>'}</div>`;
      s.setFoot(pieGalletas());
    } else if (paso === 'quien') {
      const g = generico();
      s.body.innerHTML = `<h1>¿Para quién es?</h1>${pideNombre() ? '<p class="alerta">Falta el nombre, para saber de quién es lo pendiente.</p>' : ''}
        <label class="search">${ic('search')}<input type="search" name="busca" value="${esc(busca)}" placeholder="Busca o escribe un nombre" autocomplete="off" aria-label="Nombre de quien compra"></label><div class="opciones" id="gente">${gente()}</div>`;
      s.setFoot(g && !pideNombre() ? `<button type="button" class="btn sec big" data-act="sinNombre">Seguir sin nombre</button>` : '');
    } else if (paso === 'pago') {
      s.body.innerHTML = `<h1>¿Cómo paga?</h1><p class="muted">${esc(clienteActual()?.nombre || 'Sin nombre')}, ${money(total())}</p>${notaPrecio ? `<div class="fv-aviso">${ic('tag')}<span>${esc(notaPrecio)}</span></div>` : ''}<div class="opciones">${htmlPago()}</div>`;
      s.setFoot(`<button type="button" class="cta" data-act="revisar"${st.modo ? '' : ' disabled'}>${st.modo ? 'Revisar la venta' : 'Elige una'}</button>`);
    } else if (paso === 'revisa') {
      s.body.innerHTML = htmlAviso() + htmlResumen();
      s.setFoot(`<button type="button" class="cta dos" data-act="guardar"><span>${editando ? 'Guardar cambios' : st.modo === 'entregar' ? 'Guardar pedido' : 'Confirmar venta'}</span><span class="fv-tot">${money(total())}</span></button>`);
    }
    if (arriba) s.body.scrollTop = 0;
  }
  const pintarTile = k => {
    const viejo = s.body.querySelector(`.tile-g[data-k="${k}"]`), foco = document.activeElement?.closest('.tile-g') === viejo ? document.activeElement?.dataset.act : null;
    if (!viejo) { render(); return; }
    viejo.outerHTML = htmlTile(k);
    const nuevo = s.body.querySelector(`.tile-g[data-k="${k}"]`);
    if (foco) (nuevo.querySelector(`[data-act="${foco}"]`) || nuevo.querySelector('button')).focus({ preventScroll: true });
    s.setFoot(pieGalletas());
  };
  const sumar = (k, d) => { const l = st.lineas[k]; l.cant = Math.max(0, (+l.cant || 0) + d); pintarTile(k); anotar(); };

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
    const c = cliMap().get(id) || obj;
    if (!c) return;
    const antes = total();
    st.clienteId = id;
    st.clienteObj = { ...c, id };
    if (c.tipoPrecio && c.tipoPrecio !== st.tipo) {
      cambiarTipo(c.tipoPrecio);
      if (total() !== antes) notaPrecio = `Se le da precio de ${TIPOS[c.tipoPrecio].toLowerCase()}: eran ${money(antes)}, son ${money(total())}.`;
    }
    seguirA('pago');
  }

  // Cantidad y precio de un producto, para escribirlos (40 bolsas, un precio especial).
  function editarLinea(k) {
    const l = st.lineas[k], p = pm.get(l.productoId);
    const e = openSheet({
      title: p?.nombre || 'Producto', cls: 'dialog',
      body: `<div class="grid2">${field('Cantidad', `<input type="number" inputmode="numeric" min="0" step="1" name="cant" value="${l.cant || ''}" autofocus>`)}${field('Precio por pieza', `<input type="number" inputmode="decimal" step="0.5" min="0" name="precio" value="${l.precio}">`)}</div>
        <p class="muted small">Lista: menudeo ${money(precioDe(p, 'MENUDEO'))}, mayoreo ${money(precioDe(p, 'MAYOREO'))}.</p>`,
      foot: '<button class="btn ghost" data-close>Cancelar</button><button class="btn primary" data-ok>Listo</button>',
    });
    const cant = e.el.querySelector('[name=cant]'), precio = e.el.querySelector('[name=precio]');
    setTimeout(() => { cant.focus(); cant.select(); }, 80);
    const ok = () => {
      l.cant = Math.max(0, Math.floor(+cant.value || 0));
      if (precio.value !== '' && +precio.value >= 0) { l.precio = round2(+precio.value); l.manual = l.precio !== precioDe(p, l.tipo || st.tipo); }
      e.close();
      anotar();
      if (paso === 'galletas') pintarTile(k); else render();
    };
    e.el.querySelector('[data-ok]').onclick = ok;
    e.el.addEventListener('keydown', ev => { if (ev.key === 'Enter' && ev.target.tagName === 'INPUT') ok(); });
  }
  function quienYCuando() {
    const vs = vendedores();
    const e = openSheet({
      title: S.me.admin ? '¿Quién y cuándo?' : '¿Cuándo fue?', cls: 'dialog',
      body: `${S.me.admin ? field('Vendió', `<select name="vendedorId">${st.vendedorId ? '' : '<option value="">Elige</option>'}${vs.map(v => `<option value="${esc(v.id)}"${v.id === st.vendedorId ? ' selected' : ''}>${esc(v.nombre)}</option>`).join('')}${vs.some(v => v.id === st.vendedorId) || !st.vendedorId ? '' : `<option value="${esc(st.vendedorId)}" selected>${esc(nombreMiembro(st.vendedorId))}</option>`}</select>`) : ''}
        ${field('Fecha de la venta', `<input type="datetime-local" name="fecha" value="${esc(st.fecha.slice(0, 16))}">`, { hint: 'Cuenta para la semana de esta fecha.' })}`,
      foot: '<button class="btn ghost" data-close>Cancelar</button><button class="btn primary" data-ok>Listo</button>',
    });
    e.el.querySelector('[data-ok]').onclick = () => {
      const v = e.el.querySelector('[name=vendedorId]')?.value, f = e.el.querySelector('[name=fecha]').value;
      if (v) st.vendedorId = v;
      if (f && f !== st.fecha.slice(0, 16)) { st.fecha = f.length === 16 ? `${f}:00` : f; st.fechaTocada = true; }
      e.close();
      anotar();
      render();
    };
  }

  bindSeg(s.body, (name, val) => {
    if (name === 'tipo') {
      cambiarTipo(val);
      if (clienteActual()?.generico) st.clienteId = generico()?.id || st.clienteId; // "sin nombre" pasa al general del otro precio
      render();
    }
    if (name === 'pagoLuego') st.pago = val;
    anotar();
  });
  s.body.addEventListener('input', e => {
    if (e.target.name === 'busca') { busca = e.target.value; s.body.querySelector('#gente').innerHTML = gente(); return; }
    if (e.target.name === 'comentario') { st.comentario = e.target.value.trim(); anotar(); }
    if (e.target.name === 'entrega') { st.entrega = e.target.value; anotar(); }
  });
  onAct(s.el, {
    atras: () => { if (!s.onBack()) s.close(); },
    mas: d => sumar(+d.k, 1),
    menos: d => sumar(+d.k, -1),
    linea: d => editarLinea(+d.k),
    aquien: () => seguirA(st.clienteId ? 'pago' : 'quien'),
    pick: d => ponerCliente(d.id),
    agregar: () => {
      const data = { nombre: busca.trim(), tipoPrecio: st.tipo, whatsapp: '', direccion: '', correo: '', notas: '', lat: null, lng: null, generico: false, activo: true, registrado: nowIso().slice(0, 10) };
      ponerCliente(guardarCliente(data), data);
    },
    completo: () => abrirFormCliente({ nombre: busca.trim(), tipoPrecio: st.tipo }, { onSaved: (id, obj) => ponerCliente(id, obj) }),
    sinNombre: () => { const g = generico(); if (g) { st.clienteId = g.id; st.clienteObj = g; seguirA('pago'); } },
    modo: d => { st.modo = d.v; if (MODOS[d.v].pago) st.pago = MODOS[d.v].pago; else if (d.v !== 'cancelada' && !editando) st.pago = 'EFECTIVO'; anotar(); render(); },
    da: d => { da = da === +d.v ? 0 : +d.v; render(); },
    revisar: () => { st.revisa = true; notaPrecio = ''; anotar(); ir(pideNombre() ? 'quien' : 'revisa'); },
    cGalletas: () => ir('galletas'),
    cQuien: () => ir('quien'),
    cPago: () => ir('pago'),
    cVendio: () => quienYCuando(),
    recuperar: () => { recuperar(pendiente); render(true); },
    deCero: () => { lsDel(claveB); recuperada = false; da = 0; Object.assign(st, inicial(), { tocada: false }); empezar(); render(true); },
    guardar: () => guardar(),
    otra: () => { s.close(); setTimeout(() => abrirFormPedido(), 240); },
    terminar: () => s.close(),
  });

  function guardar() {
    if (guardada) return;
    const items = enVenta().map(l => ({ productoId: l.productoId, tipo: l.tipo || st.tipo, cant: +l.cant, precio: +l.precio, precioLista: +(l.precioLista ?? l.precio), costo: +l.costo || 0, ...(l.nota ? { nota: l.nota } : {}) }));
    if (!items.length) { toast('Agrega al menos un producto.', { tono: 'bad' }); ir('galletas'); return; }
    if (!st.clienteId || pideNombre()) { if (!st.clienteId) toast('Elige para quién es.', { tono: 'bad' }); ir('quien'); return; }
    if (!st.vendedorId) { toast('Falta quién vendió. Agrégalo en Más, Equipo.', { tono: 'bad' }); return; }
    const { estatus } = MODOS[st.modo];
    const data = {
      ...(pedido || {}), id: pedido?.id, clienteId: st.clienteId, vendedorId: st.vendedorId, estatus, pago: st.pago,
      fecha: st.fecha, entrega: st.entrega, comentario: st.comentario, items,
    };
    if (!editando) data.cobrado = st.pago !== 'CRÉDITO';
    else if (st.pago === 'CRÉDITO' && pedido.pago !== 'CRÉDITO') data.cobrado = false;
    else if (st.pago !== 'CRÉDITO') data.cobrado = true;
    if (S.me.admin) lsSet('lm-ultimo-vendedor', st.vendedorId);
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
    const [titulo, texto] = {
      efectivo: ['Venta guardada', `${money(p.total)}${nom ? ` de ${nom}` : ''}, en efectivo.`],
      transferencia: ['Venta guardada', `${money(p.total)}${nom ? ` de ${nom}` : ''}, por transferencia.`],
      debe: ['Anotado, te debe', `${nom || 'El cliente'} te debe ${money(p.total)}.`],
      consigna: ['Quedó a consignación', `${pzas} en ${nom || 'la tienda'}, por ${money(p.total)}.`],
      entregar: ['Pedido guardado', `${nom || 'Pedido'}: ${pzas}${p.entrega ? `, para el ${fmtFecha(p.entrega, { dow: true })}` : ''}.`],
    }[st.modo];
    const m = eqMap().get(p.vendedorId), gana = ['efectivo', 'transferencia'].includes(st.modo) && m ? (p.total - p.costoTotal) * pctComisionDe(m, p.fecha.slice(0, 10)) : 0;
    const mia = p.vendedorId === S.me.miembroId;
    paso = 'hecho';
    document.querySelector('.toast')?.remove();
    render(true);
    s.body.innerHTML = `<div class="festejo">${mascota(supera ? 'nieta' : 'abuela', supera ? { cls: 'pop' } : { pose: 'cabeza', expr: 'guiño', cls: 'pop' })}
      <h1>${supera ? '¡Ya alcanzaste la semana pasada!' : titulo}</h1><p>${esc(texto)}</p>
      ${gana > 0 && (mia || S.me.admin) ? `<p>${mia ? 'Ganaste' : `${esc(nombreMiembro(p.vendedorId).split(' ')[0])} ganó`} <b>${money(gana)}</b> con esta venta.</p>` : ''}${ajuste ? `<p>${esc(ajuste)}</p>` : ''}</div>`;
    s.setFoot(`<div class="par"><button type="button" class="btn sec" data-act="ticket">${ic('print')} Ticket</button><a class="btn sec" href="${esc(waLink(c?.whatsapp, textoNota(p)))}" target="_blank" rel="noopener">${ic('chat')} WhatsApp</a></div>
      <button type="button" class="cta" data-act="terminar">Terminar</button>
      <div class="par"><button type="button" class="linkbtn" data-act="otra">Hacer otra venta</button>${puedeEditar(p) ? '<button type="button" class="linkbtn" data-act="corregir">Corregir esta</button>' : ''}</div>`);
    if (supera) confeti();
    const buscar = () => todosPedidos().find(x => x.id === p.id) || p;
    onAct(s.el, {
      ticket: () => imprimirVenta(buscar()),
      corregir: () => { s.close(); setTimeout(() => abrirFormPedido({ pedido: buscar() }), 240); },
    });
  }

  render(true);
  if (!editando) {
    ubicacionActual().then(pos => {
      if (!s.el.isConnected) return;
      st.gps = pos;
      S.miUbicacion = pos;
      const lista = s.body.querySelector('#gente');
      if (lista) lista.innerHTML = gente(); // la tienda donde estás sube al principio; no se elige sola
    }).catch(() => { /* sin ubicación: se elige de la lista */ });
  }
}

// ---------------------------------------------------------------- la nota (detalle)
export function notaHtml(p, { costo = false } = {}) {
  const pm = prodMap();
  const est = ESTATUS[p.estatus] || { label: p.estatus, tono: 'mute' };
  const rows = p.items.map(i => {
    const prod = pm.get(i.productoId);
    return `<tr><td class="n">${i.cant}</td><td><i class="dot ${sabor(prod)}"></i>${esc(prod?.nombre || 'Producto')}<small>a ${money(i.precio)}${i.tipo === 'MAYOREO' ? ', mayoreo' : ''}</small></td><td class="n">${money(i.cant * i.precio)}</td></tr>`;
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
    s.body.innerHTML = `<p class="muted">Dejaste esto ${esc(hace(p.fecha))} (${esc(fmtFecha(p.fecha))}). Cuenta lo que queda en el exhibidor.</p>
      ${p.items.map((it, k) => {
        const prod = pm.get(it.productoId);
        return `<div class="liq">
          <div class="liq-h"><b><i class="dot ${sabor(prod)}"></i>${esc(prod?.nombre || 'Producto')}</b><small>Dejaste ${it.cant} a ${money(it.precio)}</small></div>
          <div class="liq-r"><span>Quedan en la tienda</span>${step('q', k, filas[k].quedan, 'Quedan')}</div>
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

