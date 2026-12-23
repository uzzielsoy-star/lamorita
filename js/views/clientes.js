// Clientes: a quién toca resurtir, mapa, lista completa, ficha del cliente, alta/edición y selector para la venta.
import {
  S, TIPOS, ESTATUS, listaResurtir, statsClientes, cliMap, todosPedidos, guardarCliente, resumenItems, subscribe, porCobrar,
} from '../store.js';
import { openSheet, onAct, toast, seg, bindSeg, field, check, pill, empty } from '../ui.js';
import {
  esc, money, hace, fmtFecha, distancia, fmtDist, tieneGeo, mapsLink, waLink, telBonito, norm, debounce, lsGet, lsSet,
  ubicacionActual, parseCoords, fmtNum, todayIso,
} from '../util.js';
import { ic } from '../icons.js';
import { abrirFormPedido, abrirPedido } from './pedido.js';
import { montarMapa } from './mapa.js';

const ESTADOS = {
  toca: { label: 'Toca resurtir', tono: 'bad' },
  pronto: { label: 'Pronto', tono: 'warn' },
  aldia: { label: 'Al día', tono: 'ok' },
  perdida: { label: 'Sin comprar', tono: 'mute' },
  nueva: { label: 'Sin compras', tono: 'mute' },
};
export const estadoInfo = e => ESTADOS[e] || ESTADOS.nueva;

let modo = lsGet('lm-cli-modo', 'resurtir');
let orden = 'urgencia';
let q = '';
let inactivos = false;
let mapa = null;
let rutaIncl = lsGet('lm-ruta-incl', 'toca');

export const vistaClientes = {
  mount(el) {
    this.el = el;
    mapa = null;
    el.innerHTML = `<div class="page">
      <div class="page-head"><h1>Clientes</h1><p class="sub" id="c-sub"></p></div>
      ${seg('modo', [['resurtir', `${ic('clock')} Resurtir`], ['ruta', `${ic('nav')} Ruta`], ['mapa', `${ic('map')} Mapa`], ['todos', `${ic('list')} Todos`]], modo, 'tabs3 tabs4')}
      <div id="c-tools" class="tools"></div>
      <div id="c-body"></div>
    </div>`;
    bindSeg(el, (n, v) => {
      if (n === 'modo') { modo = v; lsSet('lm-cli-modo', v); this.update(true); }
      if (n === 'rutaIncl') { rutaIncl = v; lsSet('lm-ruta-incl', v); this.update(); }
      if (n === 'orden') { orden = v; if (v === 'cerca' && !S.miUbicacion) pedirUbicacion(() => this.update()); else this.update(); }
    });
    el.addEventListener('input', debounce(e => { if (e.target.id === 'c-q') { q = e.target.value; this.update(); } }, 120));
    el.addEventListener('change', e => { if (e.target.id === 'c-inact') { inactivos = e.target.checked; this.update(); } });
    onAct(el, {
      vender: d => abrirFormPedido({ clienteId: d.id }),
      ver: d => abrirCliente(d.id),
      nuevo: () => abrirFormCliente({}),
      ubicar: () => pedirUbicacion(() => { orden = 'cerca'; this.update(true); }),
      rutaUbicar: () => pedirUbicacion(() => this.update()),
      omitir: d => { const k = `lm-ruta-omit-${todayIso()}`; lsSet(k, [...new Set([...lsGet(k, []), d.id])]); this.update(); toast('La quité de la ruta de hoy.', { accion: 'Deshacer', onAccion: () => { lsSet(k, lsGet(k, []).filter(x => x !== d.id)); this.update(); } }); },
      reponer: () => { lsSet(`lm-ruta-omit-${todayIso()}`, []); this.update(); },
    });
    this.update(true);
  },
  update(full = false) {
    const el = this.el;
    const lista = listaResurtir();
    const toca = lista.filter(x => x.estado === 'toca').length, pronto = lista.filter(x => x.estado === 'pronto').length;
    el.querySelector('#c-sub').textContent = `${toca} ${toca === 1 ? 'tienda toca' : 'tiendas tocan'} resurtir, ${pronto} pronto`;
    const tools = el.querySelector('#c-tools');
    const body = el.querySelector('#c-body');
    if (full) {
      tools.innerHTML = modo === 'ruta'
        ? `<div class="fv-row">${seg('rutaIncl', [['toca', 'Las que tocan'], ['pronto', 'También las de pronto']], rutaIncl)}</div>`
        : modo === 'resurtir'
        ? `<div class="fv-row">${seg('orden', [['urgencia', 'Por urgencia'], ['cerca', 'Por cercanía']], orden)}</div>`
        : modo === 'todos'
          ? `<label class="search">${ic('search')}<input id="c-q" type="search" placeholder="Buscar cliente" value="${esc(q)}" autocomplete="off"></label>
             <div class="tools-row"><label class="check mini"><input type="checkbox" id="c-inact"${inactivos ? ' checked' : ''}><span class="check-box">${ic('check')}</span><span>Ver inactivos</span></label>
             <button class="btn soft sm" data-act="nuevo">${ic('plus')} Nuevo cliente</button></div>`
          : '';
      if (modo !== 'mapa') mapa = null;
    }
    if (modo === 'resurtir') body.innerHTML = htmlResurtir(lista);
    else if (modo === 'ruta') body.innerHTML = htmlRuta(lista);
    else if (modo === 'todos') body.innerHTML = htmlTodos();
    else {
      const puntos = lista.filter(x => tieneGeo(x.c));
      if (!mapa || !body.contains(mapa.el)) {
        body.innerHTML = '<div class="mapa-wrap"></div><p class="muted small" id="c-mapa-nota"></p>';
        mapa = montarMapa(body.querySelector('.mapa-wrap'), { onVender: id => abrirFormPedido({ clienteId: id }), onVer: id => abrirCliente(id) });
      }
      mapa.pintar(puntos);
      const sin = lista.filter(x => !tieneGeo(x.c) && x.estado !== 'perdida').length;
      body.querySelector('#c-mapa-nota').textContent = sin ? `${sin} clientes no tienen ubicación guardada; edítalos y toca "Usar mi ubicación" cuando estés en la tienda.` : '';
    }
  },
};

function pedirUbicacion(after) {
  toast('Buscando tu ubicación…', { ms: 2000 });
  ubicacionActual().then(pos => { S.miUbicacion = pos; after?.(); }).catch(e => { orden = 'urgencia'; toast(e.message, { tono: 'bad' }); after?.(); });
}

function tarjeta(x) {
  const { c, s, estado } = x;
  const e = estadoInfo(estado);
  const dist = S.miUbicacion && tieneGeo(c) ? distancia(S.miUbicacion, c) : null;
  const consig = s?.consignas || [];
  const consigTot = consig.reduce((a, p) => a + p.total, 0);
  const cred = s?.creditos || [];
  const info = s?.ultimo
    ? `Última visita ${esc(hace(s.ultimo.fecha))}${s.intervalo ? `, suele comprar cada ${s.intervalo} días` : ''}${dist != null ? `, a ${fmtDist(dist)}` : ''}`
    : `Todavía sin ventas${dist != null ? `, a ${fmtDist(dist)}` : ''}`;
  return `<article class="rs-card ${estado}">
    <button class="rs-top" data-act="ver" data-id="${esc(c.id)}">
      <span><b>${esc(c.nombre)}</b>${c.direccion ? `<small>${esc(c.direccion)}</small>` : ''}</span>${pill(e.tono, e.label)}
    </button>
    <p class="rs-info">${info}</p>
    ${s?.ultimo ? `<p class="rs-ult">${esc(resumenItems(s.ultimo.items, 2))}${s.ultimo.ajeno ? '. La surtió alguien más del equipo' : `, ${money(s.ultimo.total)}`}</p>` : ''}
    ${consig.length ? `<p class="rs-badge info">${ic('store')} En consignación: ${money(consigTot)}, desde ${esc(fmtFecha(consig[0].fecha))}</p>` : ''}
    ${cred.length ? `<p class="rs-badge warn">${ic('coins')} Crédito sin cobrar: ${money(cred.reduce((a, p) => a + p.total, 0))}</p>` : ''}
    <div class="rs-acts">
      <button class="btn primary sm" data-act="vender" data-id="${esc(c.id)}">${ic('plus')} Vender</button>
      <a class="btn soft sm" href="${esc(mapsLink(c))}" target="_blank" rel="noopener">${ic('nav')} Cómo llegar</a>
      ${c.whatsapp ? `<a class="btn soft sm" href="${esc(waLink(c.whatsapp, ''))}" target="_blank" rel="noopener" aria-label="WhatsApp de ${esc(c.nombre)}">${ic('chat')}</a>` : ''}
    </div>
  </article>`;
}

function htmlResurtir(lista) {
  if (!lista.length) return empty('Aún no hay tiendas.', 'Agrega tus tiendas en Todos para ver a quién toca surtir.');
  if (orden === 'cerca' && S.miUbicacion) {
    const cerca = lista.filter(x => x.estado !== 'perdida' && tieneGeo(x.c)).sort((a, b) => distancia(S.miUbicacion, a.c) - distancia(S.miUbicacion, b.c));
    return `<p class="muted small">Ordenado por distancia desde donde estás.</p>${cerca.map(tarjeta).join('')}`;
  }
  const grupo = (est, titulo, abierto = true) => {
    const xs = lista.filter(x => x.estado === est);
    if (!xs.length) return '';
    const inner = xs.map(tarjeta).join('');
    return abierto
      ? `<h2 class="grp">${titulo} <span>${xs.length}</span></h2>${inner}`
      : `<details class="grp-d"><summary><h2 class="grp">${titulo} <span>${xs.length}</span></h2></summary>${inner}</details>`;
  };
  return grupo('toca', 'Toca resurtir') + grupo('pronto', 'Pronto') + grupo('aldia', 'Al día')
    + grupo('perdida', 'Sin comprar hace tiempo', false) + grupo('nueva', 'Nuevas, sin compras', false)
    + '<p class="muted small nota-calc">La frecuencia sale de las fechas en que les has vendido; si una tienda tiene una sola visita, se usan los días de Ajustes.</p>';
}

// ---------------------------------------------------------------- ruta del día
// Ordena las paradas: la más cercana primero y luego la más cercana a esa; después se quitan los cruces (2-opt).
export function ordenarRuta(paradas, inicio = null) {
  const pts = [...paradas];
  if (pts.length < 2) return pts;
  const P = x => x.c || x;
  const orden = [];
  let pos = inicio;
  if (!pos) { const prim = pts.shift(); orden.push(prim); pos = P(prim); }
  while (pts.length) {
    let k = 0, best = Infinity;
    pts.forEach((x, i) => { const d = distancia(pos, P(x)); if (d < best) { best = d; k = i; } });
    const sig = pts.splice(k, 1)[0];
    orden.push(sig);
    pos = P(sig);
  }
  const d = (a, b) => (a && b ? distancia(P(a), P(b)) : 0);
  const arr = inicio ? [inicio, ...orden] : orden;
  let mejoro = true, vueltas = 0;
  while (mejoro && vueltas++ < 50) {
    mejoro = false;
    for (let i = 0; i < arr.length - 2; i++) {
      for (let j = i + 2; j < arr.length; j++) {
        const antes = d(arr[i], arr[i + 1]) + d(arr[j], arr[j + 1]);
        const despues = d(arr[i], arr[j]) + d(arr[i + 1], arr[j + 1]);
        if (despues + 1 < antes) { arr.splice(i + 1, j - i, ...arr.slice(i + 1, j + 1).reverse()); mejoro = true; }
      }
    }
  }
  return inicio ? arr.slice(1) : arr;
}

const linkRuta = (origen, paradas) => {
  const ll = x => `${x.c.lat},${x.c.lng}`;
  const dest = paradas[paradas.length - 1];
  const medio = paradas.slice(0, -1).map(ll).join('|');
  return `https://www.google.com/maps/dir/?api=1${origen ? `&origin=${origen.lat},${origen.lng}` : ''}&destination=${ll(dest)}${medio ? `&waypoints=${encodeURIComponent(medio)}` : ''}&travelmode=driving`;
};

function avisoTexto(x) {
  const ult = x.s?.ultimo ? resumenItems(x.s.ultimo.items, 3) : '';
  return `Hola, ¿qué tal? Hoy paso a surtirte las galletas de ${S.config.negocio || 'La Morita'}.${ult ? ` ¿Te dejo lo de la vez pasada (${ult})?` : ' ¿Qué te dejo?'}`;
}

function htmlRuta(lista) {
  const omit = new Set(lsGet(`lm-ruta-omit-${todayIso()}`, []));
  const hoy = todayIso();
  const visitadas = [...new Map(todosPedidos().filter(p => p.fecha.slice(0, 10) === hoy && p.estatus !== 'CANCELADO' && !cliMap().get(p.clienteId)?.generico).map(p => [p.clienteId, p])).values()];
  const vis = new Set(visitadas.map(p => p.clienteId));
  const cand = lista.filter(x => (x.estado === 'toca' || (rutaIncl === 'pronto' && x.estado === 'pronto')) && !vis.has(x.c.id));
  const conGeo = cand.filter(x => tieneGeo(x.c) && !omit.has(x.c.id));
  const sinGeo = cand.filter(x => !tieneGeo(x.c));
  const omitidas = cand.filter(x => omit.has(x.c.id));
  const origen = S.miUbicacion || null;
  const ruta = ordenarRuta(conGeo, origen);
  let total = 0;
  const filas = ruta.map((x, i) => {
    const prev = i ? ruta[i - 1].c : origen;
    const tramo = prev ? distancia(prev, x.c) : null;
    if (tramo) total += tramo;
    return { x, tramo };
  });
  const tramos = [];
  for (let i = 0; i < ruta.length; i += 10) tramos.push(ruta.slice(i, i + 10));
  const head = `<section class="card ruta-head">
    <div class="ruta-res"><b>${ruta.length} ${ruta.length === 1 ? 'parada' : 'paradas'}</b>${ruta.length > 1 || origen ? `<span>unos ${fmtDist(total * 1.3)} de camino</span>` : ''}</div>
    ${origen ? '<p class="muted small">Empieza en donde estás ahora.</p>' : `<p class="muted small">Empieza en la tienda más urgente. Con tu ubicación la ruta empieza donde estás.</p><button class="btn soft sm" data-act="rutaUbicar">${ic('pin')} Usar mi ubicación</button>`}
    ${tramos.map((t, k) => `<a class="btn primary block" href="${esc(linkRuta(k === 0 ? origen : tramos[k - 1][tramos[k - 1].length - 1].c, t))}" target="_blank" rel="noopener">${ic('nav')} Abrir en Google Maps${tramos.length > 1 ? ` (paradas ${k * 10 + 1} a ${k * 10 + t.length})` : ''}</a>`).join('')}
    ${visitadas.length ? `<p class="ok-line">${ic('check')} Hoy ya fuiste a ${visitadas.length}: ${esc(visitadas.map(p => nombreCorto(p.clienteId)).join(', '))}.</p>` : ''}
  </section>`;
  if (!ruta.length && !sinGeo.length) {
    return head.replace(/<a class="btn primary block"[\s\S]*?<\/a>/g, '') + empty(visitadas.length ? 'Ya terminaste la ruta de hoy.' : 'Hoy no toca resurtir a ninguna tienda.', rutaIncl === 'toca' ? 'Puedes incluir las que tocan pronto.' : '');
  }
  const parada = ({ x, tramo }, i) => {
    const { c, s } = x;
    const e = estadoInfo(x.estado);
    const consig = s?.consignas || [];
    return `<article class="rs-card ruta-parada ${x.estado}">
      <div class="ruta-num" aria-hidden="true">${i + 1}</div>
      <button class="rs-top" data-act="ver" data-id="${esc(c.id)}"><span><b>${esc(c.nombre)}</b>${c.direccion ? `<small>${esc(c.direccion)}</small>` : ''}</span>${pill(e.tono, e.label)}</button>
      <p class="rs-info">${tramo != null ? `A ${fmtDist(tramo)} ${i ? 'de la anterior' : 'de ti'}. ` : ''}${s?.ultimo ? `Última visita ${esc(hace(s.ultimo.fecha))}.` : ''}</p>
      ${s?.ultimo ? `<p class="rs-ult">Suele llevar: ${esc(resumenItems(s.ultimo.items, 3))}</p>` : ''}
      ${consig.length ? `<p class="rs-badge info">${ic('store')} Liquidar consignación de ${money(consig.reduce((a, p) => a + p.total, 0))}</p>` : ''}
      <div class="rs-acts">
        <button class="btn primary sm" data-act="vender" data-id="${esc(c.id)}">${ic('plus')} Vender</button>
        <a class="btn soft sm" href="${esc(mapsLink(c))}" target="_blank" rel="noopener">${ic('nav')} Llegar</a>
        ${c.whatsapp ? `<a class="btn soft sm" href="${esc(waLink(c.whatsapp, avisoTexto(x)))}" target="_blank" rel="noopener">${ic('chat')} Avisar</a>` : ''}
        <button class="btn ghost sm" data-act="omitir" data-id="${esc(c.id)}">Hoy no</button>
      </div>
    </article>`;
  };
  return head + filas.map(parada).join('')
    + (sinGeo.length ? `<h2 class="grp">Sin ubicación <span>${sinGeo.length}</span></h2><p class="muted small">También tocan, pero no están en el mapa. Al llegar, abre la tienda, edítala y toca "Usar mi ubicación".</p>
      <ul class="list compact">${sinGeo.map(x => `<li><button class="row" data-act="ver" data-id="${esc(x.c.id)}"><span class="row-main"><b>${esc(x.c.nombre)}</b><small>${esc(x.c.direccion || 'Sin dirección')}</small></span>${ic('next', 'chev')}</button></li>`).join('')}</ul>` : '')
    + (omitidas.length ? `<p class="muted small center">Quitaste ${omitidas.length} de hoy. <button class="link" data-act="reponer">Regresarlas</button></p>` : '');
}
const nombreCorto = id => cliMap().get(id)?.nombre || 'cliente';

function htmlTodos() {
  const t = norm(q).trim();
  const st = statsClientes();
  const xs = S.clientes.filter(c => (inactivos || c.activo !== false) && (!t || norm(`${c.nombre} ${c.direccion}`).includes(t)));
  if (!xs.length) return empty(t ? 'Ningún cliente con ese nombre.' : 'Aún no hay clientes.', '', `<button class="btn primary" data-act="nuevo">${ic('plus')} Nuevo cliente</button>`);
  return `<ul class="list">${xs.map(c => {
    const s = st.get(c.id);
    return `<li><button class="row" data-act="ver" data-id="${esc(c.id)}">
      <span class="row-main"><b>${esc(c.nombre)}</b><small>${s?.ultimo ? `Última compra ${esc(hace(s.ultimo.fecha))}` : 'Sin compras'}${c.generico ? ', venta general' : ''}${c.activo === false ? ', inactivo' : ''}</small></span>
      <span class="row-side">${s?.totalAnio ? money(s.totalAnio) : ''}</span>${ic('next', 'chev')}</button></li>`;
  }).join('')}</ul>`;
}

// ---------------------------------------------------------------- ficha del cliente
export function abrirCliente(id) {
  let unsub = () => {};
  const s = openSheet({ title: 'Cliente', cls: 'tall', onClose: () => unsub() });
  function render() {
    const c = cliMap().get(id);
    if (!c) { s.body.innerHTML = empty('Este cliente ya no existe.'); s.setFoot(''); return; }
    s.setTitle(c.nombre);
    const st = statsClientes().get(id);
    const peds = todosPedidos().filter(p => p.clienteId === id);
    const abiertos = peds.filter(porCobrar);
    const anio = new Date().getFullYear();
    s.body.innerHTML = `
      <div class="tiles t4">
        <div class="tile"><small>Ventas ${anio}</small><b>${money(st?.totalAnio || 0)}</b></div>
        <div class="tile"><small>Pedidos vendidos</small><b>${fmtNum(st?.pedidos || 0)}</b></div>
        <div class="tile"><small>Compra cada</small><b>${st?.intervalo ? `${st.intervalo} días` : '—'}</b></div>
        <div class="tile"><small>Última visita</small><b>${st?.ultimo ? esc(hace(st.ultimo.fecha)) : '—'}</b></div>
      </div>
      <dl class="ficha">
        ${c.direccion ? `<div><dt>Dirección</dt><dd>${esc(c.direccion)}</dd></div>` : ''}
        ${c.whatsapp ? `<div><dt>WhatsApp</dt><dd>${esc(telBonito(c.whatsapp))}</dd></div>` : ''}
        ${c.correo ? `<div><dt>Correo</dt><dd>${esc(c.correo)}</dd></div>` : ''}
        <div><dt>Precio</dt><dd>${esc(TIPOS[c.tipoPrecio] || 'Menudeo')}</dd></div>
        <div><dt>Ubicación</dt><dd>${tieneGeo(c) ? `Guardada${S.miUbicacion ? `, a ${fmtDist(distancia(S.miUbicacion, c))} de ti` : ''}` : 'Sin guardar'}</dd></div>
        ${c.notas ? `<div><dt>Notas</dt><dd>${esc(c.notas)}</dd></div>` : ''}
      </dl>
      ${st?.ultimo?.ajeno ? `<p class="det-linea">${ic('store')} La última vez (${esc(fmtFecha(st.ultimo.fecha))}) la surtió alguien más del equipo: ${esc(resumenItems(st.ultimo.items, 3))}.</p>` : ''}
      ${abiertos.length ? `<h3 class="sec-t">Por cobrar</h3><ul class="list">${abiertos.map(filaPedido).join('')}</ul>` : ''}
      <h3 class="sec-t">Compras</h3>
      ${peds.length ? `<ul class="list">${peds.slice(0, 25).map(filaPedido).join('')}</ul>${peds.length > 25 ? `<p class="muted small">Y ${peds.length - 25} más en años anteriores.</p>` : ''}` : '<p class="muted">Todavía no le has vendido.</p>'}`;
    s.setFoot(`<button class="btn primary block" data-act="vender">${ic('plus')} Vender a ${esc(c.nombre)}</button>
      <div class="foot-row">
        <a class="btn soft" href="${esc(mapsLink(c))}" target="_blank" rel="noopener">${ic('nav')} Cómo llegar</a>
        ${c.whatsapp ? `<a class="btn soft" href="${esc(waLink(c.whatsapp, ''))}" target="_blank" rel="noopener">${ic('chat')} WhatsApp</a>` : ''}
        ${S.me.admin || S.me.vende ? `<button class="btn soft" data-act="editar">${ic('edit')} Editar</button>` : ''}
      </div>`);
  }
  onAct(s.el, {
    vender: () => { s.close(); setTimeout(() => abrirFormPedido({ clienteId: id }), 240); },
    editar: () => abrirFormCliente(cliMap().get(id)),
    ped: d => abrirPedido(d.id),
  });
  unsub = subscribe(render);
  render();
}

function filaPedido(p) {
  const e = ESTATUS[p.estatus] || { tono: 'mute', label: p.estatus };
  return `<li><button class="row" data-act="ped" data-id="${esc(p.id)}">
    <span class="row-main"><b>${esc(fmtFecha(p.fecha, { year: !p.fecha.startsWith(String(new Date().getFullYear())) }))}</b><small>${esc(resumenItems(p.items, 2))}</small></span>
    <span class="row-side">${money(p.total)}${p.estatus !== 'VENDIDO' || (p.pago === 'CRÉDITO' && !p.cobrado) ? pill(e.tono, p.estatus === 'VENDIDO' ? 'Crédito' : e.label) : ''}</span></button></li>`;
}

// ---------------------------------------------------------------- alta / edición
export function abrirFormCliente(c = {}, { onSaved } = {}) {
  const nuevo = !c.id;
  let geo = tieneGeo(c) ? { lat: c.lat, lng: c.lng } : null;
  const s = openSheet({
    title: nuevo ? 'Nuevo cliente' : 'Editar cliente', cls: 'tall',
    body: `<form class="form" autocomplete="off">
      ${field('Nombre de la tienda o persona', `<input name="nombre" value="${esc(c.nombre || '')}" required maxlength="80" autofocus>`)}
      <div class="fv-row"><span class="fv-label">Precio de siempre</span>${seg('tipoPrecio', Object.entries(TIPOS), c.tipoPrecio || 'MAYOREO')}</div>
      ${field('WhatsApp', `<input name="whatsapp" type="tel" inputmode="tel" value="${esc(c.whatsapp || '')}" placeholder="10 dígitos">`)}
      ${field('Dirección o referencia', `<input name="direccion" value="${esc(c.direccion || '')}" placeholder="Calle, colonia o enfrente de…">`)}
      <div class="field"><span class="field-label">Ubicación</span>
        <div class="geo-row"><input name="coords" value="${geo ? `${geo.lat}, ${geo.lng}` : ''}" placeholder="21.1250, -101.6860" inputmode="decimal">
        <button type="button" class="btn soft" data-act="aqui">${ic('locate')} Usar mi ubicación</button></div>
        <span class="field-hint" id="geo-msg">Úsala estando en la tienda: así se elige sola al vender y aparece en el mapa.</span></div>
      ${field('Correo', `<input name="correo" type="email" value="${esc(c.correo || '')}">`)}
      ${field('Notas', `<textarea name="notas" rows="2" maxlength="300">${esc(c.notas || '')}</textarea>`)}
      ${S.me.admin ? check('generico', 'Venta general', !!c.generico, 'Para ventas sueltas (menudeo o mayoreo general). No aparece en Resurtir.') : ''}
      ${nuevo ? '' : check('activo', 'Cliente activo', c.activo !== false, 'Si ya no le vendes, desactívalo y sale de las listas.')}
    </form>`,
    foot: `<button class="btn primary block" data-act="guardar">${nuevo ? 'Agregar cliente' : 'Guardar cambios'}</button>`,
  });
  const form = s.body.querySelector('form');
  bindSeg(form);
  form.addEventListener('submit', e => e.preventDefault());
  onAct(s.el, {
    aqui: () => {
      const msg = s.el.querySelector('#geo-msg');
      msg.textContent = 'Buscando tu ubicación…';
      ubicacionActual().then(pos => {
        geo = { lat: +pos.lat.toFixed(6), lng: +pos.lng.toFixed(6) };
        form.coords.value = `${geo.lat}, ${geo.lng}`;
        msg.textContent = `Listo, con precisión de ${Math.round(pos.precision)} m.`;
      }).catch(e => { msg.textContent = e.message; });
    },
    guardar: () => {
      const nombre = form.nombre.value.trim();
      if (!nombre) { toast('Escribe el nombre del cliente.', { tono: 'bad' }); form.nombre.focus(); return; }
      const coordsTxt = form.coords.value.trim();
      const g = coordsTxt ? parseCoords(coordsTxt) : null;
      if (coordsTxt && !g) { toast('La ubicación debe verse así: 21.1250, -101.6860', { tono: 'bad' }); return; }
      const data = {
        ...c, nombre,
        tipoPrecio: form.querySelector('[data-seg="tipoPrecio"] [aria-checked="true"]')?.dataset.val || 'MAYOREO',
        whatsapp: form.whatsapp.value.replace(/\D/g, ''), direccion: form.direccion.value.trim(), correo: form.correo.value.trim(),
        notas: form.notas.value.trim(), lat: g ? g.lat : null, lng: g ? g.lng : null,
        generico: form.generico ? form.generico.checked : !!c.generico,
        activo: form.activo ? form.activo.checked : true,
      };
      if (nuevo) data.registrado = todayIso();
      const id = guardarCliente(data);
      s.close();
      toast(nuevo ? `Cliente agregado: ${nombre}` : 'Cliente guardado.');
      onSaved?.(id, { ...data, id });
    },
  });
}

// ---------------------------------------------------------------- selector de cliente (desde la venta)
export function elegirCliente({ ubicacion = null, onPick }) {
  const st = statsClientes();
  let filtro = '';
  const s = openSheet({
    title: 'Elegir cliente', cls: 'tall',
    body: `<label class="search">${ic('search')}<input type="search" placeholder="Buscar por nombre" autocomplete="off" autofocus></label>
      <button class="btn soft block" data-act="nuevo">${ic('plus')} Cliente nuevo</button>
      <ul class="list" id="pick-list"></ul>`,
  });
  function render() {
    const t = norm(filtro).trim();
    let xs = S.clientes.filter(c => c.activo !== false && (!t || norm(`${c.nombre} ${c.direccion}`).includes(t)));
    const d = c => (ubicacion && tieneGeo(c) ? distancia(ubicacion, c) : null);
    xs = xs.map(c => ({ c, d: d(c), u: st.get(c.id)?.ultimo?.fecha || '' }));
    xs.sort((a, b) => (a.c.generico === b.c.generico ? 0 : a.c.generico ? -1 : 1)
      || (a.d != null && b.d != null ? a.d - b.d : a.d != null ? -1 : b.d != null ? 1 : 0)
      || b.u.localeCompare(a.u) || a.c.nombre.localeCompare(b.c.nombre));
    s.body.querySelector('#pick-list').innerHTML = xs.map(({ c, d: dist, u }) => `<li><button class="row" data-act="pick" data-id="${esc(c.id)}">
      <span class="row-main"><b>${esc(c.nombre)}</b><small>${[dist != null ? fmtDist(dist) : '', u ? `última compra ${hace(u)}` : (c.generico ? 'venta general' : 'sin compras'), TIPOS[c.tipoPrecio]?.toLowerCase()].filter(Boolean).map(esc).join(', ')}</small></span>
      ${ic('next', 'chev')}</button></li>`).join('') || '<li class="muted pad">Nadie con ese nombre. Agrégalo como cliente nuevo.</li>';
  }
  s.body.querySelector('input').addEventListener('input', e => { filtro = e.target.value; render(); });
  onAct(s.el, {
    pick: d => { s.close(); onPick?.(d.id, cliMap().get(d.id)); },
    nuevo: () => abrirFormCliente({ nombre: filtro }, { onSaved: (id, data) => { s.close(); onPick?.(id, data); } }),
  });
  render();
}
