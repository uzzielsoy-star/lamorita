// Venta: formulario en una sola pantalla (la nota se llena sola), detalle de la nota y liquidación de consignaciones.
import { LOGO } from '../logo.js';
import {
  S, ESTATUS, PAGOS, TIPOS, prodMap, cliMap, vendedores, guardarPedido, nombreCliente, nombreMiembro, todosPedidos,
  textoNota, totalesItems, subscribe, marcarEntregado, marcarCobrado, borrarPedido, liquidar, statsClientes, semanaPagadaDe, reparto,
} from '../store.js';
import { celebrar } from '../animaciones.js';
import { openSheet, onAct, toast, confirmar, seg, bindSeg, pill, empty, field } from '../ui.js';
import {
  money, esc, nowIso, ubicacionActual, distancia, fmtDist, tieneGeo, waLink, lsGet, lsSet, fmtFecha, folio, hace, diasDesde, round2, semanaActual, semanaDe,
} from '../util.js';
import { ic } from '../icons.js';
import { elegirCliente } from './clientes.js';
import { imprimirVenta } from './impresora.js';

const sabor = p => (p?.sabor === 'nuez' ? 'nuez' : p?.sabor === 'canela' ? 'canela' : 'otro');
export const puedeEditar = p => !p.archivado && (S.me.admin || (S.me.vende && p.vendedorId === S.me.miembroId && !semanaPagadaDe(p)));

function vendedorPorDefecto() {
  if (S.me.vende && S.me.miembroId) return S.me.miembroId;
  const ult = lsGet('lm-ultimo-vendedor');
  const vs = vendedores();
  return vs.some(v => v.id === ult) ? ult : vs[0]?.id || '';
}

// ---------------------------------------------------------------- formulario
export function abrirFormPedido({ pedido = null, clienteId = null } = {}) {
  const pm = prodMap();
  const editando = !!pedido;
  const cli0 = cliMap().get(pedido?.clienteId || clienteId);
  const st = {
    clienteId: cli0?.id || null,
    tipo: pedido?.items?.[0]?.tipo || cli0?.tipoPrecio || 'MENUDEO',
    estatus: pedido?.estatus || 'VENDIDO',
    pago: pedido?.pago || 'EFECTIVO',
    vendedorId: pedido?.vendedorId || vendedorPorDefecto(),
    fecha: pedido?.fecha || nowIso(),
    entrega: pedido?.entrega || '',
    comentario: pedido?.comentario || '',
    lineas: [],
    gps: null,
    gpsMsg: '',
  };
  const precioDe = (prod, tipo) => +(prod?.precios?.[tipo] ?? prod?.precios?.MENUDEO ?? 0);
  // líneas: las del pedido (aunque se repita un producto) + una por cada producto activo que falte
  (pedido?.items || []).forEach(it => st.lineas.push({ ...it }));
  S.productos.filter(p => p.activo !== false && !st.lineas.some(l => l.productoId === p.id)).forEach(p => st.lineas.push({
    productoId: p.id, cant: 0, tipo: st.tipo, precio: precioDe(p, st.tipo), precioLista: precioDe(p, st.tipo), costo: +p.costo || 0,
  }));
  const orden = id => pm.get(id)?.orden ?? 999;
  st.lineas.sort((a, b) => orden(a.productoId) - orden(b.productoId));

  const s = openSheet({
    title: editando ? `Editar venta ${folio(pedido.id)}` : 'Nueva venta',
    cls: 'tall form-venta',
    body: `<div class="fv"></div>`,
    foot: `<button class="btn primary block big" data-act="guardar"><span>${editando ? 'Guardar cambios' : 'Guardar venta'}</span><b class="fv-tot"></b></button>`,
  });
  const root = s.body.querySelector('.fv');

  function render() {
    const me = S.me;
    const c = cliMap().get(st.clienteId) || st.clienteObj;
    const dist = c && st.gps && tieneGeo(c) ? distancia(st.gps, c) : null;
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
    const sug = sugerencias();
    root.innerHTML = `
      <section class="fv-sec">
        <button type="button" class="cli-card${c ? '' : ' vacio'}" data-act="cliente">
          <span class="cli-ic">${ic(c ? 'store' : 'search')}</span>
          <span class="cli-txt"><b>${c ? esc(c.nombre) : 'Elige cliente'}</b>
            <small>${c ? [dist != null ? `A ${fmtDist(dist)}` : '', `precio ${TIPOS[c.tipoPrecio]?.toLowerCase() || 'menudeo'}`].filter(Boolean).join(', ') : esc(st.gpsMsg || 'Toca para buscar')}</small></span>
          ${ic('next', 'chev')}
        </button>
        ${sug.length ? `<div class="chips sug">${sug.map(x => `<button type="button" class="chip${x.c.id === st.clienteId ? ' on' : ''}" data-act="pick" data-id="${esc(x.c.id)}">${esc(x.c.nombre)}${x.d != null ? ` <small>${fmtDist(x.d)}</small>` : ''}</button>`).join('')}</div>` : ''}
      </section>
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
  function ponerCliente(id, obj = null) {
    const c = cliMap().get(id) || obj;
    if (!c) return;
    st.clienteId = id;
    st.clienteObj = c;
    if (c.tipoPrecio && c.tipoPrecio !== st.tipo) cambiarTipo(c.tipoPrecio);
    render();
  }
  function cambiarTipo(t) {
    st.tipo = t;
    st.lineas.forEach(l => { const p = pm.get(l.productoId); if (p) { l.tipo = t; l.precio = precioDe(p, t); l.precioLista = l.precio; } });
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
    leerCampos();
    if (name === 'tipo') { cambiarTipo(val); render(); }
    if (name === 'estatus') { st.estatus = val; root.querySelector('.entrega').hidden = val !== 'POR ENTREGAR'; }
    if (name === 'pago') st.pago = val;
  });
  root.addEventListener('input', e => {
    const k = e.target.dataset.k;
    if (k == null || e.target.tagName !== 'INPUT') return;
    st.lineas[k].cant = Math.max(0, Math.floor(+e.target.value || 0));
    pintarLinea(+k);
  });
  onAct(s.el, {
    mas: d => { st.lineas[d.k].cant = (+st.lineas[d.k].cant || 0) + 1; pintarLinea(+d.k); },
    menos: d => { st.lineas[d.k].cant = Math.max(0, (+st.lineas[d.k].cant || 0) - 1); pintarLinea(+d.k); },
    precio: d => editarPrecio(+d.k),
    pick: d => { leerCampos(); ponerCliente(d.id); },
    cliente: () => { leerCampos(); elegirCliente({ ubicacion: st.gps, onPick: (id, obj) => ponerCliente(id, obj) }); },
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
    const ok = () => { const v = +inp.value; if (v >= 0) { l.precio = round2(v); pintarLinea(k); } e.close(); };
    e.el.querySelector('[data-ok]').onclick = ok;
    inp.addEventListener('keydown', ev => { if (ev.key === 'Enter') ok(); });
  }

  function guardar() {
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
    const guardado = { ...data, id, ...totalesItems(items) };
    s.close();
    const c = cliMap().get(st.clienteId) || st.clienteObj;
    const supera = cuentaHoy && meta > 0 && antes < meta && antes + guardado.total >= meta;
    celebrar(supera ? '¡Ya alcanzaste la semana pasada!' : `${editando ? 'Cambios guardados' : 'Venta guardada'}: ${money(guardado.total)}`, {
      quien: supera ? 'nieta' : 'abuela', expr: editando ? 'consejo' : 'sonrisa', fiesta: supera, ms: 6000,
      sub: supera ? `Venta de ${money(guardado.total)} guardada.` : editando ? '' : '¡Anotado, mijo!',
      accion: 'Enviar nota', href: waLink(c?.whatsapp, textoNota(guardado)),
    });
  }

  render();
  // Tienda más cercana con el GPS (solo en ventas nuevas)
  if (!editando) {
    st.gpsMsg = 'Buscando la tienda más cercana…';
    render();
    ubicacionActual().then(pos => {
      if (!s.el.isConnected) return;
      st.gps = pos;
      S.miUbicacion = pos;
      st.gpsMsg = 'Toca para buscar';
      if (!st.clienteId) {
        const cerca = S.clientes.filter(c => c.activo !== false && !c.generico && tieneGeo(c)).map(c => ({ c, d: distancia(pos, c) })).sort((a, b) => a.d - b.d)[0];
        if (cerca && cerca.d <= 150) { leerCampos(); ponerCliente(cerca.c.id); toast(`Elegí ${cerca.c.nombre}, a ${fmtDist(cerca.d)}.`, { ms: 2500 }); return; }
      }
      leerCampos();
      render();
    }).catch(err => {
      if (!s.el.isConnected) return;
      st.gpsMsg = S.mode === 'demo' ? 'En la vista previa no hay GPS. Toca para buscar.' : `${err.message} Toca para buscar.`;
      leerCampos();
      render();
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
    if (p.archivado) extra.push('<p class="det-linea muted">Año cerrado: esta venta es de solo lectura.</p>');
    else if (semanaPagadaDe(p)) extra.push(me.admin ? `<p class="det-linea">${ic('alert')} Los sueldos de esta semana ya se pagaron: si cambias esta venta, cambia lo que le tocaba a cada quien.</p>`
      : '<p class="det-linea muted">Los sueldos de esta semana ya se pagaron. Si hay que corregir esta venta, pídeselo a quien administra.</p>');
    s.body.innerHTML = `${notaHtml(p, { costo: me.admin })}<div class="det-extra">${extra.join('')}</div>`;

    const prim = [];
    if (edit && p.estatus === 'CONSIGNACIÓN') prim.push(`<button class="btn primary block" data-act="liquidar">${ic('coins')} Liquidar consignación</button>`);
    if (edit && p.estatus === 'POR ENTREGAR') prim.push(`<button class="btn primary block" data-act="entregar">${ic('check')} Marcar entregado y vendido</button>`);
    const propia = !p.archivado && (me.admin || (me.vende && p.vendedorId === me.miembroId));
    if (propia && p.estatus === 'VENDIDO' && p.pago === 'CRÉDITO' && !p.cobrado) prim.push(`<button class="btn primary block" data-act="cobrar">${ic('coins')} Marcar cobrado</button>`);
    const sec = [
      `<a class="btn soft" href="${esc(waLink(c?.whatsapp, textoNota(p)))}" target="_blank" rel="noopener">${ic('chat')} WhatsApp</a>`,
      edit ? `<button class="btn soft" data-act="editar">${ic('edit')} Editar</button>` : '',
      `<button class="btn soft" data-act="imprimir">${ic('print')} Imprimir</button>`,
      me.admin && !p.archivado ? `<button class="btn soft danger-t" data-act="borrar" aria-label="Borrar venta">${ic('trash')}</button>` : '',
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

