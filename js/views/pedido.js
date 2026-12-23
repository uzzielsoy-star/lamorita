// Venta: formulario en una sola pantalla (la nota se llena sola), detalle de la nota y liquidación de consignaciones.
import { LOGO } from '../logo.js';
import {
  S, ESTATUS, PAGOS, TIPOS, prodMap, cliMap, vendedores, guardarPedido, nombreCliente, nombreMiembro, todosPedidos,
  textoNota, totalesItems, subscribe, marcarEntregado, marcarCobrado, borrarPedido, liquidar, statsClientes, semanaPagadaDe, caeEnPagada, abierta, reparto,
} from '../store.js';
import { celebrar } from '../animaciones.js';
import { openSheet, onAct, toast, confirmar, seg, bindSeg, pill, empty, field } from '../ui.js';
import {
  money, esc, nowIso, ubicacionActual, distancia, fmtDist, tieneGeo, waLink, lsGet, lsSet, lsDel, fmtFecha, folio, hace, diasDesde, round2, semanaActual, semanaDe,
} from '../util.js';
import { ic } from '../icons.js';
import { elegirCliente } from './clientes.js';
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

// ---------------------------------------------------------------- formulario
export function abrirFormPedido({ pedido = null, clienteId = null, seguir = false } = {}) {
  const pm = prodMap();
  const editando = !!pedido;
  const claveB = claveBorrador(pedido?.id);
  const precioDe = (prod, tipo) => +(prod?.precios?.[tipo] ?? prod?.precios?.MENUDEO ?? 0);
  const orden = id => pm.get(id)?.orden ?? 999;
  const inicial = () => {
    const cli0 = cliMap().get(pedido?.clienteId || clienteId);
    const x = {
      clienteId: cli0?.id || null,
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
    };
    // líneas: las del pedido (aunque se repita un producto) + una por cada producto activo que falte
    (pedido?.items || []).forEach(it => x.lineas.push({ ...it }));
    S.productos.filter(p => p.activo !== false && !x.lineas.some(l => l.productoId === p.id)).forEach(p => x.lineas.push({
      productoId: p.id, cant: 0, tipo: x.tipo, precio: precioDe(p, x.tipo), precioLista: precioDe(p, x.tipo), costo: +p.costo || 0,
    }));
    x.lineas.sort((a, b) => orden(a.productoId) - orden(b.productoId));
    return x;
  };
  const st = { ...inicial(), gps: null, gpsMsg: '', tocada: false };
  let guardada = false;
  const hayAlgo = () => st.lineas.some(l => +l.cant > 0) || !!st.comentario;

  // ---------- borrador
  let pendiente = null; // borrador que se ofrece recuperar
  let recuperada = false;
  function recuperar(b) {
    const x = inicial();
    Object.assign(st, x, {
      clienteId: cliMap().has(b.clienteId) ? b.clienteId : x.clienteId, tipo: b.tipo || x.tipo, estatus: b.estatus || x.estatus, pago: b.pago || x.pago,
      vendedorId: (S.me.admin && b.vendedorId) || x.vendedorId, entrega: b.entrega || '', comentario: b.comentario || '',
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
  }
  const b0 = leerBorrador(pedido?.id);
  if (b0) {
    // En una venta nueva se recupera sola; si vas a venderle a otra tienda o estás editando, primero se pregunta.
    if (!seguir && (editando || (clienteId && b0.clienteId && b0.clienteId !== clienteId))) pendiente = b0;
    else recuperar(b0);
  }
  // Se llama con cada cambio que hace la persona.
  function anotar() {
    if (guardada) return;
    leerCampos();
    st.tocada = true;
    if (!editando && !hayAlgo()) { lsDel(claveB); return; }
    lsSet(claveB, {
      ts: Date.now(), clienteId: st.clienteId, tipo: st.tipo, estatus: st.estatus, pago: st.pago, vendedorId: st.vendedorId,
      fecha: st.fechaTocada ? st.fecha : '', entrega: st.entrega, comentario: st.comentario,
      lineas: st.lineas.map(l => ({ productoId: l.productoId, cant: +l.cant || 0, precio: l.precio, manual: !!l.manual, tipo: l.tipo })),
    });
  }

  document.querySelector('.toast')?.remove(); // el aviso anterior taparía el botón de cerrar
  const s = openSheet({
    title: editando ? `Editar venta ${folio(pedido.id)}` : 'Nueva venta',
    cls: 'tall form-venta',
    body: `<div class="fv"></div>`,
    foot: `<button class="btn primary block big" data-act="guardar"><span>${editando ? 'Guardar cambios' : 'Guardar venta'}</span><b class="fv-tot"></b></button>`,
    onClose: () => {
      if (guardada || !st.tocada) return;
      if (editando) toast('No guardaste los cambios de esa venta.', { ms: 6000, accion: 'Seguir', onAccion: () => abrirFormPedido({ pedido, seguir: true }) });
      else if (hayAlgo()) toast('Guardé lo que llevabas de la venta.', { ms: 6000, accion: 'Seguir', onAccion: () => abrirFormPedido() });
    },
  });
  const root = s.body.querySelector('.fv');
  const clienteActual = () => cliMap().get(st.clienteId) || st.clienteObj;

  // ---------- pantalla. Se dibuja completa una sola vez; después cada cambio toca solo su parte, para no cerrar el
  // teclado ni perder lo que se está escribiendo (por ejemplo, cuando llega la ubicación).
  const htmlAviso = () => {
    if (recuperada) return `<div class="fv-aviso">${ic('refresh')}<span>Sigue donde te quedaste.</span><button type="button" class="btn soft sm" data-act="deCero">Empezar de cero</button></div>`;
    if (!pendiente) return '';
    const total = totalesItems(pendiente.lineas || []).total, c = cliMap().get(pendiente.clienteId);
    return `<div class="fv-aviso">${ic('refresh')}<span>${editando ? 'Dejaste cambios sin guardar en esta venta.' : `Dejaste una venta a medias${c ? ` de ${esc(c.nombre)}` : ''}${total ? `, por ${money(total)}` : ''}.`}</span><button type="button" class="btn soft sm" data-act="recuperar">${editando ? 'Recuperarlos' : 'Seguir con esa'}</button></div>`;
  };
  function htmlCliente() {
    const c = clienteActual();
    const dist = c && st.gps && tieneGeo(c) ? distancia(st.gps, c) : null;
    const sug = sugerencias();
    return `<button type="button" class="cli-card${c ? '' : ' vacio'}" data-act="cliente">
          <span class="cli-ic">${ic(c ? 'store' : 'search')}</span>
          <span class="cli-txt"><b>${c ? esc(c.nombre) : 'Elige cliente'}</b>
            <small>${c ? [dist != null ? `A ${fmtDist(dist)}` : '', `precio ${TIPOS[c.tipoPrecio]?.toLowerCase() || 'menudeo'}`].filter(Boolean).join(', ') : esc(st.gpsMsg || 'Toca para buscar')}</small></span>
          ${ic('next', 'chev')}
        </button>
        ${sug.length ? `<div class="chips sug">${sug.map(x => `<button type="button" class="chip${x.c.id === st.clienteId ? ' on' : ''}" data-act="pick" data-id="${esc(x.c.id)}">${esc(x.c.nombre)}${x.d != null ? ` <small>${fmtDist(x.d)}</small>` : ''}</button>`).join('')}</div>` : ''}`;
  }
  function render() {
    const me = S.me;
    const lineas = st.lineas.map((l, k) => {
      const p = pm.get(l.productoId);
      const imp = l.cant * l.precio;
      return `<div class="linea${l.cant > 0 ? ' on' : ''}" data-k="${k}">
        <div class="linea-nom"><i class="dot ${sabor(p)}"></i><b>${esc(p?.nombre || 'Producto borrado')}</b></div>
        <div class="linea-imp">${l.cant > 0 ? money(imp) : '—'}</div>
        <button type="button" class="precio-btn" data-act="precio" data-k="${k}" aria-label="Cambiar precio">${money(l.precio)} c/u ${ic('edit')}</button>
        <div class="stepper">
          <button type="button" data-act="menos" data-k="${k}" aria-label="Quitar uno">${ic('minus')}</button>
          <input type="number" inputmode="numeric" min="0" step="1" value="${l.cant || ''}" placeholder="0" data-k="${k}" aria-label="Cantidad de ${esc(p?.nombre || '')}">
          <button type="button" data-act="mas" data-k="${k}" aria-label="Agregar uno">${ic('plus')}</button>
        </div>
      </div>`;
    }).join('');
    const vs = vendedores();
    root.innerHTML = `
      <div class="fv-avisos">${htmlAviso()}</div>
      <section class="fv-sec fv-cli">${htmlCliente()}</section>
      <section class="fv-sec">
        <div class="fv-row"><span class="fv-label">Precio</span>${seg('tipo', Object.entries(TIPOS), st.tipo)}</div>
      </section>
      <section class="nota nota-form" aria-label="Productos de la nota">
        <header class="nota-head"><span class="wm">${LOGO}</span><span class="nota-folio">${editando ? `Nota ${folio(pedido.id)}` : 'Nota nueva'}</span></header>
        <div class="nota-lineas">${lineas || '<p class="muted">No hay productos activos. Agrégalos en Más, Productos.</p>'}</div>
        <div class="nota-total"><span>Total</span><b class="fv-tot2"></b></div>
      </section>
      <section class="fv-sec">
        <div class="fv-row"><span class="fv-label">Estatus</span>${seg('estatus', Object.entries(ESTATUS).filter(([k]) => editando || k !== 'CANCELADO').map(([k, v]) => [k, v.label]), st.estatus, 'wrap')}</div>
        <div class="fv-row entrega"${st.estatus === 'POR ENTREGAR' ? '' : ' hidden'}>${field('Fecha de entrega', `<input type="date" name="entrega" value="${esc(st.entrega)}">`)}</div>
        <div class="fv-row"><span class="fv-label">Pago</span>${seg('pago', Object.entries(PAGOS), st.pago, 'wrap')}</div>
        ${field('Comentario', `<input name="comentario" value="${esc(st.comentario)}" placeholder="Ej. pedido de Facebook, kilo para la señora Eva" maxlength="200">`)}
        <details class="fv-mas"${me.admin && !me.vende ? ' open' : ''}>
          <summary>Fecha y vendedor <small>${esc(fmtFecha(st.fecha, { time: true }))}, ${esc(nombreMiembro(st.vendedorId))}</small></summary>
          ${field('Fecha de la venta', `<input type="datetime-local" name="fecha" value="${esc(st.fecha.slice(0, 16))}">`, { hint: 'Cuenta para la semana de esta fecha.' })}
          ${me.admin ? field('Vendedor', `<select name="vendedorId">${vs.map(v => `<option value="${esc(v.id)}"${v.id === st.vendedorId ? ' selected' : ''}>${esc(v.nombre)}</option>`).join('')}${vs.some(v => v.id === st.vendedorId) || !st.vendedorId ? '' : `<option value="${esc(st.vendedorId)}" selected>${esc(nombreMiembro(st.vendedorId))}</option>`}</select>`) : ''}
        </details>
      </section>`;
    pintarTotal();
  }

  function sugerencias() {
    const cs = S.clientes.filter(c => c.activo !== false);
    let lista = [];
    if (st.gps) {
      lista = cs.filter(c => tieneGeo(c) && !c.generico).map(c => ({ c, d: distancia(st.gps, c) })).sort((a, b) => a.d - b.d).slice(0, 3);
    } else {
      const sc = statsClientes();
      lista = cs.filter(c => !c.generico && sc.get(c.id)?.ultimo).sort((a, b) => sc.get(b.id).ultimo.fecha.localeCompare(sc.get(a.id).ultimo.fecha)).slice(0, 3).map(c => ({ c, d: null }));
    }
    cs.filter(c => c.generico).forEach(c => lista.push({ c, d: null }));
    return lista;
  }

  const pintarCliente = () => { root.querySelector('.fv-cli').innerHTML = htmlCliente(); };
  const pintarAviso = () => { root.querySelector('.fv-avisos').innerHTML = htmlAviso(); };
  function pintarTotal() {
    const { total } = totalesItems(st.lineas);
    const n = st.lineas.reduce((a, l) => a + (+l.cant || 0), 0);
    s.foot.querySelector('.fv-tot').textContent = n ? money(total) : '';
    const t2 = root.querySelector('.fv-tot2');
    if (t2) t2.textContent = money(total);
  }
  function pintarLinea(k) {
    const l = st.lineas[k];
    const row = root.querySelector(`.linea[data-k="${k}"]`);
    if (!row) return;
    row.classList.toggle('on', l.cant > 0);
    row.querySelector('.linea-imp').textContent = l.cant > 0 ? money(l.cant * l.precio) : '—';
    row.querySelector('.precio-btn').innerHTML = `${money(l.precio)} c/u ${ic('edit')}`;
    const inp = row.querySelector('input');
    if (document.activeElement !== inp) inp.value = l.cant || '';
    pintarTotal();
  }
  function ponerCliente(id, obj = null, { sola = false } = {}) {
    const c = cliMap().get(id) || obj;
    if (!c) return;
    st.clienteId = id;
    st.clienteObj = c;
    if (c.tipoPrecio && c.tipoPrecio !== st.tipo) cambiarTipo(c.tipoPrecio);
    pintarCliente();
    if (!sola || st.tocada) anotar();
  }
  function cambiarTipo(t) {
    st.tipo = t;
    root.querySelectorAll('[data-seg="tipo"] [data-val]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.val === t)));
    st.lineas.forEach((l, k) => {
      const p = pm.get(l.productoId);
      if (!p) return;
      l.tipo = t;
      l.precioLista = precioDe(p, t);
      if (!l.manual) l.precio = l.precioLista; // un precio puesto a mano se respeta
      pintarLinea(k);
    });
  }
  function leerCampos() {
    st.comentario = root.querySelector('[name=comentario]')?.value.trim() || '';
    const f = root.querySelector('[name=fecha]')?.value;
    if (f) st.fecha = f.length === 16 ? `${f}:00` : f;
    const v = root.querySelector('[name=vendedorId]')?.value;
    if (v) st.vendedorId = v;
    st.entrega = root.querySelector('[name=entrega]')?.value || '';
  }

  bindSeg(root, (name, val) => {
    if (name === 'tipo') cambiarTipo(val);
    if (name === 'estatus') { st.estatus = val; root.querySelector('.entrega').hidden = val !== 'POR ENTREGAR'; }
    if (name === 'pago') st.pago = val;
    anotar();
  });
  root.addEventListener('input', e => {
    const k = e.target.dataset.k;
    if (k != null && e.target.tagName === 'INPUT') {
      st.lineas[k].cant = Math.max(0, Math.floor(+e.target.value || 0));
      pintarLinea(+k);
    }
    if (e.target.name === 'fecha') st.fechaTocada = true;
    if (e.target.name || k != null) anotar();
  });
  onAct(s.el, {
    mas: d => { st.lineas[d.k].cant = (+st.lineas[d.k].cant || 0) + 1; pintarLinea(+d.k); anotar(); },
    menos: d => { st.lineas[d.k].cant = Math.max(0, (+st.lineas[d.k].cant || 0) - 1); pintarLinea(+d.k); anotar(); },
    precio: d => editarPrecio(+d.k),
    pick: d => ponerCliente(d.id),
    cliente: () => elegirCliente({ ubicacion: st.gps, onPick: (id, obj) => ponerCliente(id, obj) }),
    recuperar: () => { recuperar(pendiente); render(); },
    deCero: () => { lsDel(claveB); recuperada = false; Object.assign(st, inicial(), { tocada: false }); render(); elegirCercana(); },
    guardar: () => guardar(),
  });

  function editarPrecio(k) {
    const l = st.lineas[k];
    const p = pm.get(l.productoId);
    const e = openSheet({
      title: 'Precio por pieza', cls: 'dialog',
      body: `<p class="dialog-text">${esc(p?.nombre || '')}. Lista: menudeo ${money(precioDe(p, 'MENUDEO'))}, mayoreo ${money(precioDe(p, 'MAYOREO'))}.</p>
        ${field('Precio', `<input type="number" inputmode="decimal" step="0.5" min="0" name="precio" value="${l.precio}" autofocus>`)}`,
      foot: '<button class="btn ghost" data-close>Cancelar</button><button class="btn primary" data-ok>Usar precio</button>',
    });
    const inp = e.el.querySelector('input');
    setTimeout(() => { inp.focus(); inp.select(); }, 80);
    const ok = () => {
      const v = +inp.value;
      if (v >= 0) { l.precio = round2(v); l.manual = l.precio !== precioDe(p, l.tipo || st.tipo); pintarLinea(k); anotar(); }
      e.close();
    };
    e.el.querySelector('[data-ok]').onclick = ok;
    inp.addEventListener('keydown', ev => { if (ev.key === 'Enter') ok(); });
  }

  function guardar() {
    if (guardada) return;
    leerCampos();
    if (!st.clienteId) { toast('Elige el cliente de la venta.', { tono: 'bad' }); root.querySelector('.cli-card')?.focus(); return; }
    const items = st.lineas.filter(l => l.cant > 0).map(l => ({ productoId: l.productoId, tipo: l.tipo || st.tipo, cant: +l.cant, precio: +l.precio, precioLista: +(l.precioLista ?? l.precio), costo: +l.costo || 0, ...(l.nota ? { nota: l.nota } : {}) }));
    if (!items.length) { toast('Agrega al menos un producto.', { tono: 'bad' }); return; }
    if (!st.vendedorId) { toast('Falta el vendedor. Agrégalo en Más, Equipo.', { tono: 'bad' }); return; }
    const data = {
      ...(pedido || {}), id: pedido?.id, clienteId: st.clienteId, vendedorId: st.vendedorId, estatus: st.estatus, pago: st.pago,
      fecha: st.fecha, entrega: st.entrega, comentario: st.comentario, items,
    };
    if (!editando) data.cobrado = st.pago !== 'CRÉDITO';
    else if (st.pago === 'CRÉDITO' && pedido.pago !== 'CRÉDITO') data.cobrado = false;
    else if (st.pago !== 'CRÉDITO') data.cobrado = true;
    if (S.me.admin) lsSet('lm-ultimo-vendedor', st.vendedorId);
    // ¿Con esta venta ya alcanza a la semana pasada? (todo el negocio para el admin; lo suyo para el vendedor)
    const hw = semanaActual(), fw = semanaDe(st.fecha || nowIso());
    const cuentaHoy = !editando && st.estatus === 'VENDIDO' && st.pago !== 'CRÉDITO' && fw.anio === hw.anio && fw.sem === hw.sem && hw.sem > 1;
    const deQuien = rr => (S.me.admin ? rr.venta : rr.personas[S.me.miembroId]?.venta || 0);
    const antes = cuentaHoy ? deQuien(reparto(hw.anio, hw.sem)) : 0, meta = cuentaHoy ? deQuien(reparto(hw.anio, hw.sem - 1)) : 0;
    const id = guardarPedido(data);
    guardada = true;
    lsDel(claveB);
    const guardado = { ...data, id, ...totalesItems(items) };
    s.close();
    const c = clienteActual();
    const supera = cuentaHoy && meta > 0 && antes < meta && antes + guardado.total >= meta;
    const ajuste = caeEnPagada(guardado) ? (S.me.admin ? 'Esa semana ya se había pagado: la diferencia sale en Panel, Sueldos por pagar.' : 'Esa semana ya se había pagado: lo que te toca sale como ajuste en Mi semana.') : '';
    celebrar(supera ? '¡Ya alcanzaste la semana pasada!' : `${editando ? 'Cambios guardados' : 'Venta guardada'}: ${money(guardado.total)}`, {
      quien: supera ? 'nieta' : 'abuela', expr: editando || ajuste ? 'consejo' : 'sonrisa', fiesta: supera, ms: ajuste ? 9000 : 6000,
      sub: supera ? `Venta de ${money(guardado.total)} guardada.` : ajuste || (editando ? '' : '¡Anotado, mijo!'),
      accion: 'Enviar nota', href: waLink(c?.whatsapp, textoNota(guardado)),
    });
  }

  // Tienda más cercana con el GPS (solo en ventas nuevas)
  function elegirCercana() {
    if (st.clienteId || !st.gps) return false;
    const cerca = S.clientes.filter(c => c.activo !== false && !c.generico && tieneGeo(c)).map(c => ({ c, d: distancia(st.gps, c) })).sort((a, b) => a.d - b.d)[0];
    if (!cerca || cerca.d > 150) return false;
    ponerCliente(cerca.c.id, null, { sola: true });
    toast(`Elegí ${cerca.c.nombre}, a ${fmtDist(cerca.d)}.`, { ms: 2500 });
    return true;
  }
  if (!editando) st.gpsMsg = 'Buscando la tienda más cercana…';
  render();
  if (!editando) {
    ubicacionActual().then(pos => {
      if (!s.el.isConnected) return;
      st.gps = pos;
      S.miUbicacion = pos;
      st.gpsMsg = 'Toca para buscar';
      if (!elegirCercana()) pintarCliente();
    }).catch(err => {
      if (!s.el.isConnected) return;
      st.gpsMsg = S.mode === 'demo' ? 'En la vista previa no hay GPS. Toca para buscar.' : `${err.message} Toca para buscar.`;
      pintarCliente();
    });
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

