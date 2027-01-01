// Cocina: qué preparar (pedidos por entregar), horneadas, inventario estimado de galletas e insumos.
import {
  S, todosPedidos, prodMap, nombreCliente, togglePreparado, guardarHorneada, borrarHorneada, borrar, guardarInsumo, contarInsumo,
  consumoTandas, empacadoDe, gramosEmpacados, necesidadPorReceta, tandasPara, planSemana, recetaMap, insMap, alcanza, bajoMinimo, escucharMovimientos, subscribe,
} from '../store.js';
import { onAct, openSheet, toast, field, pill, empty, confirmar, seg, bindSeg } from '../ui.js';
import { esc, fmtNum, fmtFecha, todayIso, semanaDe, semanaActual, hace, money, waLink } from '../util.js';
import { ic } from '../icons.js';
import { abrirPedido, htmlAMedias, accionesVenta } from './pedido.js';
import { celebrar } from '../animaciones.js';
import { htmlAbuela, abrirAvisos } from './avisos.js';

const sabor = p => (p?.sabor === 'nuez' ? 'nuez' : p?.sabor === 'canela' ? 'canela' : 'otro');
const saborReceta = r => (/nuez/i.test(r?.nombre || '') ? 'nuez' : /canela/i.test(r?.nombre || '') ? 'canela' : 'otro');
const kg = g => `${fmtNum(g / 1000, g < 1000 ? 2 : 1)} kg`;
const textoTandas = n => `${fmtNum(n, 2)} ${n === 1 ? 'tanda' : 'tandas'}`;

export const vistaCocina = {
  mount(el, { titulo = 'Cocina' } = {}) {
    this.el = el;
    el.innerHTML = `<div class="page ancha">
      ${S.me?.cocina && !S.me.admin ? '<div id="k-abue"></div><p id="k-sub" hidden></p>' : `<div class="page-head"><h1>${esc(titulo)}</h1><p class="sub" id="k-sub"></p></div>`}
      <div id="k-venta"></div>
      <div class="muro">
      <section class="card" id="k-prep"></section>
      <section class="card" id="k-plan"></section>
      <section class="card" id="k-horn"></section>
      <section class="card" id="k-inv" hidden></section>
      <section class="card" id="k-ins"></section>
      </div>
    </div>`;
    onAct(el, {
      listo: d => { const p = todosPedidos().find(x => x.id === d.id); if (p) togglePreparado(p); },
      ped: d => abrirPedido(d.id),
      hornear: () => abrirHorneada(),
      borrarH: async d => {
        const h = S.produccion.find(x => x.id === d.id);
        if (h && await confirmar({ titulo: 'Borrar horneada', texto: 'Se quita del registro y los insumos que restó regresan al inventario.', ok: 'Borrar', peligro: true })) borrarHorneada(h);
      },
      avisos: () => abrirAvisos(() => this.update()),
      ...accionesInsumos,
      ...accionesVenta(() => this.update()),
    });
    this.update();
  },
  update() {
    const el = this.el;
    const pm = prodMap();
    if (el.querySelector('#k-abue')) { el.querySelector('#k-abue').innerHTML = htmlAbuela(); el.querySelector('#k-venta').innerHTML = htmlAMedias(); } // su inicio es esta pantalla
    // --- por preparar
    const porEntregar = todosPedidos().filter(p => p.estatus === 'POR ENTREGAR').sort((a, b) => (a.entrega || '9999').localeCompare(b.entrega || '9999') || a.fecha.localeCompare(b.fecha));
    const falta = porEntregar.filter(p => !p.preparado);
    const suma = new Map();
    falta.forEach(p => p.items.forEach(i => suma.set(i.productoId, (suma.get(i.productoId) || 0) + i.cant)));
    const kilos = [...suma].reduce((a, [id, n]) => a + (n * (pm.get(id)?.gramos || 0)) / 1000, 0);
    el.querySelector('#k-sub').textContent = falta.length ? `${falta.length} ${falta.length === 1 ? 'pedido' : 'pedidos'} por preparar${kilos ? `, ${fmtNum(kilos, 1)} kg en total` : ''}` : 'Sin pedidos pendientes';
    const nec = [...necesidadPorReceta()].map(([rid, x]) => ({ r: recetaMap().get(rid), ...x })).filter(x => x.r);
    el.querySelector('#k-prep').innerHTML = `<h2>Sobre pedido, por preparar</h2>
      ${nec.length ? `<div class="prep-suma">${nec.map(x => `<div class="prep-n"><b>${tandasPara(x.gramos, x.r)} ${tandasPara(x.gramos, x.r) === 1 ? 'tanda' : 'tandas'}</b><span><i class="dot ${saborReceta(x.r)}"></i>${esc(x.r.nombre)}</span><small>${kg(x.gramos)} para los pedidos; rinde ${kg(+x.r.rindeGramos)} cada una</small></div>`).join('')}</div>` : ''}
      ${suma.size ? `<p class="muted small">Para empacar: ${[...suma].map(([id, n]) => `${fmtNum(n)} × ${esc(pm.get(id)?.nombre || 'Producto')}`).join(', ')}.</p>` : ''}
      ${porEntregar.length ? `<ul class="list">${porEntregar.map(p => `<li class="prep${p.preparado ? ' hecho' : ''}">
        <button class="row" data-act="ped" data-id="${esc(p.id)}"><span class="row-main"><b>${esc(nombreCliente(p.clienteId))}</b>
          <small>${p.entrega ? `Entregar ${esc(fmtFecha(p.entrega, { dow: true }))}` : `Pedido ${esc(hace(p.fecha))}`}${p.comentario ? `, ${esc(p.comentario)}` : ''}</small>
          <small class="prep-items">${p.items.map(i => `${i.cant} × ${esc(pm.get(i.productoId)?.nombre || '')}`).join('<br>')}</small></span></button>
        <button class="btn ${p.preparado ? 'soft' : 'primary'} sm" data-act="listo" data-id="${esc(p.id)}" aria-pressed="${!!p.preparado}">${p.preparado ? `${ic('check')} Listo` : 'Marcar listo'}</button></li>`).join('')}</ul>`
        : empty('No hay pedidos por entregar.', 'Cuando alguien registre una venta como pedido aparece aquí.')}`;

    // --- plan de la semana
    const semK = semanaActual().key;
    const hechas = new Map();
    S.produccion.filter(h => h.recetaId && h.fecha && semanaDe(h.fecha).key === semK).forEach(h => hechas.set(h.recetaId, (hechas.get(h.recetaId) || 0) + (+h.tandas || 0)));
    const plan = planSemana(7).map(f => ({ ...f, r: recetaMap().get(f.recetaId) })).filter(f => f.r);
    const partes = f => [f.pedidos > 0 && `${kg(f.pedidos)} de pedidos`, f.tiendas > 0 && `${kg(f.tiendas)} para ${f.listaTiendas.length} ${f.listaTiendas.length === 1 ? 'tienda que toca' : 'tiendas que tocan'} resurtir`, f.menudeo > 0 && `${kg(f.menudeo)} de menudeo`].filter(Boolean).join(', ');
    el.querySelector('#k-plan').innerHTML = `<h2>Plan de los próximos 7 días</h2>
      ${plan.length ? `<div class="prep-suma">${plan.map(f => { const n = f.gramos > 0 ? tandasPara(f.gramos, f.r) : 0; return `<div class="prep-n"><b>${n ? `${n} ${n === 1 ? 'tanda' : 'tandas'}` : 'Nada por ahora'}</b><span><i class="dot ${saborReceta(f.r)}"></i>${esc(f.r.nombre)}</span>
        <small>${f.gramos > 0 ? (partes(f).includes(',') ? `${kg(f.gramos)}: ${esc(partes(f))}.` : `${esc(partes(f))}.`) : ''} Últimas 4 semanas: ${kg(f.promedio)} por semana.${hechas.get(f.recetaId) ? ` Esta semana ya van ${textoTandas(hechas.get(f.recetaId))}.` : ''}</small></div>`; }).join('')}</div>
        <details class="plan-det"><summary>Ver por producto y tienda</summary>${plan.map(f => `<p class="small"><b>${esc(f.r.nombre)}:</b> ${[...f.porProducto].filter(([, n]) => n >= 0.5).sort((a, b) => b[1] - a[1]).map(([id, n]) => `unas ${fmtNum(Math.round(n))} × ${esc(pm.get(id)?.nombre || '')}`).join(', ') || 'nada'}${f.listaTiendas.length ? `. Tiendas: ${esc(f.listaTiendas.join(', '))}` : ''}.</p>`).join('')}</details>
        <p class="muted small">Es un estimado con lo que cada tienda llevó en sus últimas 3 compras y cada cuánto compra. Los pedidos por entregar cuentan completos.</p>`
        : '<p class="muted">Todavía no hay ventas suficientes para estimar la semana.</p>'}`;

    // --- horneadas (por tandas de receta)
    const hoy = semanaActual();
    const horn = [...S.produccion].sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''));
    const estaSemana = horn.filter(h => h.fecha && semanaDe(h.fecha).key === hoy.key && h.recetaId);
    const sumSem = new Map();
    estaSemana.forEach(h => sumSem.set(h.recetaId, (sumSem.get(h.recetaId) || 0) + (+h.tandas || 0)));
    const titulo = h => (h.recetaId ? `${textoTandas(+h.tandas || 0)} de ${recetaMap().get(h.recetaId)?.nombre || 'receta'}` : `${fmtNum(h.cant)} × ${pm.get(h.productoId)?.nombre || 'Producto'}`);
    const detalle = h => {
      const emp = empacadoDe(h).filter(e => e.cant > 0);
      const partes = [fmtFecha(h.fecha, { dow: true })];
      if (h.recetaId) {
        const rinde = (+h.tandas || 0) * (+h.rindeGramos || +recetaMap().get(h.recetaId)?.rindeGramos || 0);
        partes.push(emp.length ? `empacado: ${emp.map(e => `${fmtNum(e.cant)} × ${pm.get(e.productoId)?.nombre || ''}`).join(', ')}` : 'sin anotar cómo se empacó');
        const sobra = rinde - gramosEmpacados(h);
        if (emp.length && rinde && sobra > 50) partes.push(`sobraron unos ${kg(sobra)}`);
      }
      if (h.nota) partes.push(h.nota);
      return partes.join('; ');
    };
    el.querySelector('#k-horn').innerHTML = `<div class="sec-h"><h2>Horneadas</h2><button class="btn primary sm" data-act="hornear">${ic('flame')} Registrar horneada</button></div>
      ${sumSem.size ? `<p class="muted">Esta semana: ${[...sumSem].map(([rid, n]) => `${textoTandas(n)} de ${esc(recetaMap().get(rid)?.nombre || '')}`).join(', ')}.</p>` : '<p class="muted">Anota cada tanda que hagas: se restan sus ingredientes y, si anotas cómo la empacaste, sabes cuántas galletas hay listas.</p>'}
      ${horn.length ? `<ul class="list compact">${horn.slice(0, 8).map(h => `<li class="row-static"><span class="row-main"><b>${esc(titulo(h))}</b><small>${esc(detalle(h))}</small></span>
        ${S.me.admin || h.por === S.me.email ? `<button class="icon-btn" data-act="borrarH" data-id="${esc(h.id)}" aria-label="Borrar horneada">${ic('trash')}</button>` : ''}</li>`).join('')}</ul>` : ''}`;

    // --- galletas listas (estimado): lo empacado menos lo que salió
    const inv = el.querySelector('#k-inv');
    const conEmpaque = horn.filter(h => empacadoDe(h).length);
    if (conEmpaque.length) {
      const inicio = conEmpaque.map(h => h.fecha).sort()[0];
      const prod = new Map(), sal = new Map();
      conEmpaque.forEach(h => empacadoDe(h).forEach(e => prod.set(e.productoId, (prod.get(e.productoId) || 0) + (+e.cant || 0))));
      for (const p of todosPedidos()) {
        if (p.fecha.slice(0, 10) < inicio) continue;
        const sale = p.estatus === 'VENDIDO' || p.estatus === 'CONSIGNACIÓN' || (p.estatus === 'POR ENTREGAR' && p.preparado);
        if (sale) p.items.forEach(i => sal.set(i.productoId, (sal.get(i.productoId) || 0) + i.cant));
        if (p.consignacion) p.consignacion.original.forEach((o, k) => sal.set(o.productoId, (sal.get(o.productoId) || 0) + (p.consignacion.merma[k] || 0)));
      }
      inv.hidden = false;
      inv.innerHTML = `<h2>Galletas listas (estimado)</h2>
        <ul class="list compact">${[...prod.keys()].map(id => { const n = (prod.get(id) || 0) - (sal.get(id) || 0); return `<li class="row-static"><span class="row-main"><b><i class="dot ${sabor(pm.get(id))}"></i>${esc(pm.get(id)?.nombre || 'Producto')}</b><small>empacadas ${fmtNum(prod.get(id) || 0)}, salieron ${fmtNum(sal.get(id) || 0)}</small></span><span class="row-side"><b>${fmtNum(Math.max(0, n))}</b></span></li>`; }).join('')}</ul>
        <p class="muted small">Cuenta desde la primera horneada con empaque anotado (${esc(fmtFecha(inicio, { year: true }))}): lo empacado menos lo vendido, lo dejado en consignación, los pedidos listos y la merma.</p>`;
    } else inv.hidden = true;

    // --- insumos
    el.querySelector('#k-ins').innerHTML = htmlInsumos();
  },
};

const fmtCant = (n, u = '') => `${fmtNum(n, Math.abs(n) < 1 ? 3 : 2)}${u ? ` ${u}` : ''}`;
export function textoConsumo(recetaId, tandas) {
  const { insumos, receta } = consumoTandas(recetaId, tandas);
  if (!receta) return '<p class="muted small">Elige la receta.</p>';
  if (!(tandas > 0)) return '';
  const im = insMap();
  const falta = [];
  const partes = [...insumos].map(([id, c]) => {
    const i = im.get(id);
    if (i && (+i.cantidad || 0) < c - 1e-9) falta.push(`${i.nombre} (hay ${fmtCant(+i.cantidad || 0, i.unidad)})`);
    return `${esc(i?.nombre || 'insumo borrado')} ${esc(fmtCant(c, i?.unidad))}`;
  });
  return `<p class="consumo">Rinde unos ${kg(tandas * +receta.rindeGramos)}. Se restan ${partes.join(', ') || 'nada (la receta no tiene ingredientes)'}.</p>
    ${falta.length ? `<p class="det-linea alerta">${ic('alert')} No alcanza según el inventario: ${esc(falta.join(', '))}. Se guarda igual; luego cuenta lo que hay.</p>` : ''}`;
}

function abrirHorneada() {
  if (!S.recetas.length) { toast('Primero agrega una receta en Más, Productos y precios.', { tono: 'bad' }); return; }
  const pm = prodMap();
  const st = { recetaId: S.recetas[0].id, tandas: 1, empaque: {} };
  const s = openSheet({ title: 'Registrar horneada', cls: 'tall' });
  const productosDe = rid => S.productos.filter(p => p.activo !== false && p.recetaId === rid && +p.gramos > 0);
  function render() {
    const prods = productosDe(st.recetaId);
    const nec = necesidadPorReceta().get(st.recetaId);
    s.body.innerHTML = `<form class="form">
      <div class="fv-row"><span class="fv-label">Receta</span>${seg('receta', S.recetas.map(x => [x.id, esc(x.nombre)]), st.recetaId, 'wrap')}</div>
      <div class="fv-row tandas-row"><span class="fv-label">Tandas</span>
        <div class="stepper"><button type="button" data-act="t-" aria-label="Media tanda menos">${ic('minus')}</button><input type="number" name="tandas" inputmode="decimal" step="0.5" min="0.5" value="${st.tandas}" aria-label="Tandas"><button type="button" data-act="t+" aria-label="Media tanda más">${ic('plus')}</button></div></div>
      <div id="h-consumo">${textoConsumo(st.recetaId, st.tandas)}</div>
      <div class="sec-h"><span class="fv-label">Cómo se empacó <small class="muted">(opcional)</small></span>${nec ? '<button type="button" class="btn soft sm" data-act="segunPedidos">Según los pedidos</button>' : ''}</div>
      ${prods.length ? `<div class="empaque">${prods.map(p => `<div class="emp-r"><span><b>${esc(p.nombre)}</b><small>${fmtNum(p.gramos)} g</small></span>
        <div class="stepper sm"><button type="button" data-act="e-" data-id="${esc(p.id)}" aria-label="Quitar uno">${ic('minus')}</button><input type="number" inputmode="numeric" min="0" step="1" data-emp="${esc(p.id)}" value="${st.empaque[p.id] || ''}" placeholder="0" aria-label="Piezas de ${esc(p.nombre)}"><button type="button" data-act="e+" data-id="${esc(p.id)}" aria-label="Agregar uno">${ic('plus')}</button></div></div>`).join('')}</div>
` : '<p class="muted small">Ningún producto usa esta receta. Asígnala en Más, Productos y precios.</p>'}
      ${field('Fecha', `<input type="date" name="fecha" value="${todayIso()}">`)}
      ${field('Nota (opcional)', '<input name="nota" placeholder="Ej. salieron 2 quemadas">')}
    </form>`;
    s.setFoot('<p class="foot-info" id="h-emp" hidden></p><button class="btn primary block" data-act="ok">Guardar horneada</button>');
    pintarEmpaque();
  }
  function pintarEmpaque() {
    const r = recetaMap().get(st.recetaId);
    const p = s.el.querySelector('#h-emp');
    if (!p || !r) return;
    const rinde = st.tandas * +r.rindeGramos;
    const usado = Object.entries(st.empaque).reduce((a, [id, n]) => a + (+n || 0) * (+pm.get(id)?.gramos || 0), 0);
    p.hidden = !usado;
    p.classList.toggle('mal', usado > rinde * 1.1);
    p.textContent = !usado ? '' : usado <= rinde * 1.1 ? `Empacado ${kg(usado)} de unos ${kg(rinde)}${rinde - usado > 50 ? `; sobran unos ${kg(rinde - usado)}` : ''}.`
      : `Empacado ${kg(usado)}: es más de lo que rinde (${kg(rinde)}). Revisa las tandas.`;
  }
  const setTandas = v => { st.tandas = Math.max(0.5, Math.round(v * 2) / 2); s.body.querySelector('[name=tandas]').value = st.tandas; s.body.querySelector('#h-consumo').innerHTML = textoConsumo(st.recetaId, st.tandas); pintarEmpaque(); };
  bindSeg(s.el, (n, v) => { if (n === 'receta') { st.recetaId = v; st.empaque = {}; render(); } });
  s.el.addEventListener('input', e => {
    if (e.target.name === 'tandas') { st.tandas = Math.max(0, +e.target.value || 0); s.body.querySelector('#h-consumo').innerHTML = textoConsumo(st.recetaId, st.tandas); pintarEmpaque(); }
    if (e.target.dataset.emp) { st.empaque[e.target.dataset.emp] = Math.max(0, Math.floor(+e.target.value || 0)); pintarEmpaque(); }
  });
  const cambiarEmp = (id, d) => { st.empaque[id] = Math.max(0, (+st.empaque[id] || 0) + d); const inp = s.body.querySelector(`[data-emp="${id}"]`); if (inp) inp.value = st.empaque[id] || ''; pintarEmpaque(); };
  onAct(s.el, {
    't+': () => setTandas(st.tandas + 0.5),
    't-': () => setTandas(st.tandas - 0.5),
    'e+': d => cambiarEmp(d.id, 1),
    'e-': d => cambiarEmp(d.id, -1),
    segunPedidos: () => {
      const nec = necesidadPorReceta().get(st.recetaId);
      if (!nec) return;
      st.empaque = Object.fromEntries(nec.porProducto);
      st.tandas = tandasPara(nec.gramos, recetaMap().get(st.recetaId));
      render();
    },
    ok: () => {
      const f = s.body.querySelector('form');
      if (!(st.tandas > 0)) { toast('Escribe cuántas tandas hiciste.', { tono: 'bad' }); return; }
      const empaque = Object.entries(st.empaque).filter(([, n]) => n > 0).map(([productoId, cant]) => ({ productoId, cant }));
      const { usado } = guardarHorneada({ recetaId: st.recetaId, tandas: st.tandas, empaque, fecha: f.fecha.value || todayIso(), nota: f.nota.value.trim() });
      s.close();
      celebrar('¡Recién horneadas!', { quien: 'chiquita', sub: Object.keys(usado).length ? 'Ya se restaron los ingredientes.' : 'Horneada registrada.' });
    },
  });
  render();
}

// ---------------------------------------------------------------- insumos (también en Más)
export function htmlInsumos({ titulo = true } = {}) {
  const xs = S.insumos;
  const faltan = xs.filter(bajoMinimo);
  return `<div class="sec-h">${titulo ? '<h2>Insumos</h2>' : '<span></span>'}<button class="btn soft sm" data-act="insNuevo">${ic('plus')} Agregar</button></div>
    <p class="muted small">Suben solos con cada compra y bajan solos con cada horneada, según la receta. Si no cuadra con lo que ves en la cocina, toca el insumo y cuéntalo.</p>
    ${faltan.length ? `<button class="btn soft block lista-btn" data-act="insLista">${ic('cart')} Lista para comprar (${faltan.length})</button>` : ''}
    ${xs.length ? `<ul class="list compact">${xs.map(i => {
      const al = alcanza(i).map(x => `${x.tandas} ${x.tandas === 1 ? 'tanda' : 'tandas'} de ${x.receta.nombre.toLowerCase().replace(/^masa de /, '')}`);
      const info = [al.length ? `alcanza para ${al.join(', ')}` : '', +i.costoUnitario ? `${money(i.costoUnitario)} por ${i.unidad || 'unidad'}` : ''].filter(Boolean).join('; ');
      const aviso = bajoMinimo(i) ? pill('bad', 'Falta comprar') : alcanza(i).some(x => x.tandas === 0) ? pill('bad', 'No alcanza para una tanda') : '';
      return `<li><button class="row" data-act="insVer" data-id="${esc(i.id)}"><span class="row-main"><b>${esc(i.nombre)}</b><small>${aviso ? `${aviso} ` : ''}${esc(info || 'Sin receta ni precio todavía')}</small></span>
        <span class="row-side"><b>${esc(fmtCant(+i.cantidad || 0, i.unidad))}</b></span>${ic('next', 'chev')}</button></li>`;
    }).join('')}</ul>` : '<p class="muted">Agrega harina, manteca, canela… o registra una compra y se agregan solos.</p>'}`;
}
export const accionesInsumos = {
  insVer: d => abrirFichaInsumo(d.id),
  insNuevo: () => abrirInsumo({ unidad: 'kg' }),
  insLista: () => abrirListaCompras(),
};

const TIPOS_MOV = { compra: 'Compra', horneada: 'Horneada', ajuste: 'Conteo' };
export function abrirFichaInsumo(id) {
  let movs = null;
  let unsubMov = () => {};
  let unsub = () => {};
  const s = openSheet({ title: 'Insumo', cls: 'tall', onClose: () => { unsub(); unsubMov(); } });
  function render() {
    const i = insMap().get(id);
    if (!i) { s.body.innerHTML = empty('Este insumo ya no existe.'); s.setFoot(''); return; }
    s.setTitle(i.nombre);
    const al = alcanza(i);
    s.body.innerHTML = `<p class="hero-num">${esc(fmtCant(+i.cantidad || 0, i.unidad))}</p>
      <p class="hero-lbl">${bajoMinimo(i) ? `${pill('bad', 'Falta comprar')} ` : ''}${+i.minimo > 0 ? `avisa al llegar a ${esc(fmtCant(+i.minimo, i.unidad))}` : 'sin aviso de mínimo'}</p>
      <dl class="ficha">
        <div><dt>Último precio</dt><dd>${+i.costoUnitario ? `${money(i.costoUnitario)} por ${esc(i.unidad || 'unidad')}${i.ultimaCompra ? `, ${esc(fmtFecha(i.ultimaCompra, { year: true }))}` : ''}` : 'Sin compras registradas'}</dd></div>
        ${al.length ? `<div><dt>Alcanza para</dt><dd>${al.map(x => `${x.tandas} ${x.tandas === 1 ? 'tanda' : 'tandas'} de ${esc(x.receta.nombre)}`).join(', ')}</dd></div>` : ''}
        ${i.contadoEl ? `<div><dt>Último conteo</dt><dd>${esc(fmtFecha(i.contadoEl, { year: true }))}</dd></div>` : ''}
      </dl>
      <form class="contar" id="contar"><label class="field"><span class="field-label">¿Cuánto hay realmente?</span>
        <span class="geo-row"><input type="number" name="real" inputmode="decimal" step="0.01" min="0" placeholder="${esc(fmtNum(+i.cantidad || 0, 2))}">
        <button type="submit" class="btn soft">Guardar conteo</button></span>
        <span class="field-hint">Escribe lo que pesaste o contaste; la diferencia queda registrada como conteo.</span></label></form>
      <h3 class="sec-t">Movimientos</h3>
      ${movs == null ? '<p class="muted">Cargando…</p>' : movs.length ? `<ul class="list compact">${movs.slice(0, 40).map(m => `<li class="row-static"><span class="row-main"><b>${esc(TIPOS_MOV[m.tipo] || m.tipo)}</b><small>${esc(fmtFecha(m.fecha, { year: true }))}${m.nota ? `, ${esc(m.nota)}` : ''}</small></span>
        <span class="row-side"><b class="${m.cantidad < 0 ? 'neg-t' : 'pos-t'}">${m.cantidad > 0 ? '+' : ''}${esc(fmtCant(m.cantidad, i.unidad))}</b></span></li>`).join('')}</ul>` : '<p class="muted">Todavía sin movimientos. Aparecen al registrar compras, horneadas o conteos.</p>'}`;
    s.setFoot(`<div class="foot-row"><button class="btn soft" data-act="editar">${ic('edit')} Editar</button>${S.me.admin ? `<button class="btn soft danger-t" data-act="del" aria-label="Borrar insumo">${ic('trash')}</button>` : ''}</div>`);
    s.body.querySelector('#contar').addEventListener('submit', e => {
      e.preventDefault();
      const v = e.target.real.value;
      if (v === '' || !(+v >= 0)) { toast('Escribe cuánto hay.', { tono: 'bad' }); return; }
      const delta = contarInsumo(i, +v);
      toast(delta ? `Conteo guardado: ${delta > 0 ? '+' : ''}${fmtCant(delta, i.unidad)}.` : 'Coincide con lo registrado.');
    });
  }
  onAct(s.el, {
    editar: () => abrirInsumo(insMap().get(id)),
    del: async () => {
      const i = insMap().get(id);
      if (await confirmar({ titulo: `¿Borrar ${i.nombre}?`, texto: 'Las recetas que lo usan dejarán de restarlo.', ok: 'Borrar', peligro: true })) { borrar('insumos', id); s.close(); }
    },
  });
  unsub = subscribe(render);
  unsubMov = escucharMovimientos(id, docs => { movs = docs; render(); });
  render();
}

function abrirInsumo(i = {}) {
  const s = openSheet({
    title: i.id ? `Editar ${i.nombre}` : 'Nuevo insumo', cls: 'dialog',
    body: `<form class="form">
      ${field('Nombre', `<input name="nombre" value="${esc(i.nombre || '')}" required autofocus>`)}
      <div class="grid2">${field('Unidad', `<input name="unidad" value="${esc(i.unidad || 'kg')}" list="unidades"><datalist id="unidades"><option value="kg"><option value="g"><option value="litro"><option value="pza"><option value="paquete"></datalist>`)}
      ${i.id ? field('Precio por unidad', `<input type="number" name="costoUnitario" inputmode="decimal" step="0.01" min="0" value="${i.costoUnitario ?? ''}">`) : field('Cantidad que hay hoy', '<input type="number" name="cantidad" inputmode="decimal" step="0.01" min="0">')}</div>
      ${i.id ? '' : field('Precio por unidad', '<input type="number" name="costoUnitario" inputmode="decimal" step="0.01" min="0">', { hint: 'Si no lo sabes, se llena con tu siguiente compra.' })}
      ${field('Avisar cuando quede', `<input type="number" name="minimo" inputmode="decimal" step="0.01" min="0" value="${i.minimo || ''}">`, { hint: 'Deja vacío si no quieres aviso.' })}
    </form>`,
    foot: '<button class="btn ghost" data-close>Cancelar</button><button class="btn primary" data-ok>Guardar</button>',
  });
  const f = s.el.querySelector('form');
  f.addEventListener('submit', e => e.preventDefault());
  s.el.querySelector('[data-ok]').onclick = () => {
    if (!f.nombre.value.trim()) { toast('Escribe el nombre.', { tono: 'bad' }); return; }
    const data = { id: i.id, nombre: f.nombre.value.trim(), unidad: f.unidad.value.trim() || 'kg', minimo: +f.minimo.value || 0, costoUnitario: +f.costoUnitario.value || 0 };
    if (!i.id) data.cantidad = +f.cantidad.value || 0;
    guardarInsumo(data);
    s.close();
    toast('Insumo guardado.');
  };
}

function abrirListaCompras() {
  const faltan = S.insumos.filter(bajoMinimo);
  const texto = [`*Lista de compras ${S.config.negocio || 'La Morita'}*`, ...faltan.map(i => `• ${i.nombre} (quedan ${fmtCant(+i.cantidad || 0, i.unidad)})`)].join('\n');
  openSheet({
    title: 'Lista para comprar', cls: 'dialog',
    body: faltan.length ? `<ul class="list compact">${faltan.map(i => `<li class="row-static"><span class="row-main"><b>${esc(i.nombre)}</b><small>quedan ${esc(fmtCant(+i.cantidad || 0, i.unidad))}, mínimo ${esc(fmtCant(+i.minimo, i.unidad))}</small></span>${+i.costoUnitario ? `<span class="row-side">${money(i.costoUnitario)}/${esc(i.unidad || 'u')}</span>` : ''}</li>`).join('')}</ul>` : '<p class="muted">No falta nada.</p>',
    foot: faltan.length ? `<a class="btn primary block" href="${esc(waLink('', texto))}" target="_blank" rel="noopener">${ic('chat')} Mandar por WhatsApp</a>` : '',
  });
}
