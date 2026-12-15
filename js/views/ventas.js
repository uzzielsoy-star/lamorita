// Ventas: lista por semana (como en AppSheet), con filtros, búsqueda y años anteriores.
import { S, ESTATUS, todosPedidos, nombreCliente, primerNombre, buscarPedidos, porCobrar, aniosConVentas } from '../store.js';
import { onAct, pill, empty } from '../ui.js';
import { esc, money, semanaDe, semanaActual, fmtRango, fmtFecha, fmtHora, parseIso, debounce, diasDesde } from '../util.js';
import { ic } from '../icons.js';
import { abrirPedido, abrirFormPedido } from './pedido.js';

let filtro = 'todas';
let q = '';
let anio = new Date().getFullYear();
let limite = 10;

const FILTROS = [
  ['todas', 'Todas', () => true],
  ['entregar', 'Por entregar', p => p.estatus === 'POR ENTREGAR'],
  ['consigna', 'Consignación', p => p.estatus === 'CONSIGNACIÓN'],
  ['cobrar', 'Por cobrar', p => porCobrar(p)],
];

export const vistaVentas = {
  mount(el) {
    this.el = el;
    limite = 10;
    el.innerHTML = `<div class="page">
      <div class="page-head"><h1>Ventas</h1><p class="sub" id="v-sub"></p></div>
      <label class="search">${ic('search')}<input id="v-q" type="search" placeholder="Buscar cliente, comentario o folio" value="${esc(q)}" autocomplete="off"></label>
      <div class="chips" id="v-filtros" role="group" aria-label="Filtrar ventas"></div>
      <div id="v-lista"></div>
    </div>`;
    el.querySelector('#v-q').addEventListener('input', debounce(e => { q = e.target.value; limite = 10; this.update(); }, 150));
    onAct(el, {
      filtro: d => { filtro = d.f; limite = 10; this.update(); },
      anio: d => { anio = +d.y; limite = 10; this.update(); },
      ver: d => abrirPedido(d.id),
      mas: () => { limite += 12; this.update(); },
      nueva: () => abrirFormPedido(),
    });
    this.update();
  },
  update() {
    const el = this.el;
    const hoy = semanaActual();
    const mias = todosPedidos().filter(p => p.estatus === 'VENDIDO' && semanaDe(p.fecha).key === hoy.key && (S.me.admin || p.vendedorId === S.me.miembroId));
    const tot = mias.reduce((a, p) => a + p.total, 0);
    el.querySelector('#v-sub').textContent = `${S.me.admin ? 'Esta semana' : 'Tus ventas esta semana'}: ${money(tot)} en ${mias.length} ${mias.length === 1 ? 'venta' : 'ventas'}`;

    const todas = todosPedidos();
    const abiertos = f => todas.filter(FILTROS.find(x => x[0] === f)[2]).length;
    const anios = aniosConVentas();
    el.querySelector('#v-filtros').innerHTML = FILTROS.map(([k, label]) => {
      const n = k === 'todas' ? 0 : abiertos(k);
      return `<button type="button" class="chip${filtro === k ? ' on' : ''}" data-act="filtro" data-f="${k}" aria-pressed="${filtro === k}">${label}${n ? ` <span class="badge">${n}</span>` : ''}</button>`;
    }).join('') + (filtro === 'todas' && anios.length > 1 ? `<span class="chips-sep"></span>${anios.map(y => `<button type="button" class="chip${y === anio ? ' on' : ''}" data-act="anio" data-y="${y}" aria-pressed="${y === anio}">${y}</button>`).join('')}` : '');

    const fn = FILTROS.find(x => x[0] === filtro)[2];
    let lista = todas.filter(fn);
    if (filtro === 'todas' && !q.trim()) lista = lista.filter(p => p.fecha.startsWith(String(anio)));
    lista = buscarPedidos(lista, q);
    const cont = el.querySelector('#v-lista');
    if (!lista.length) {
      cont.innerHTML = q.trim() ? empty('Sin resultados.', 'Prueba con otro nombre o quita el filtro.')
        : filtro !== 'todas' ? empty('Nada pendiente aquí.', 'Cuando haya ventas en este estado aparecerán en esta lista.')
          : empty(`Sin ventas en ${anio}.`, 'Registra la primera con el botón +.', `<button class="btn primary" data-act="nueva">${ic('plus')} Nueva venta</button>`);
      return;
    }
    // agrupar por semana
    const grupos = [];
    for (const p of lista) {
      const s = semanaDe(p.fecha);
      let g = grupos[grupos.length - 1];
      if (!g || g.key !== s.key) grupos.push(g = { ...s, items: [] });
      g.items.push(p);
    }
    const visibles = grupos.slice(0, limite);
    cont.innerHTML = visibles.map(g => {
      const vendido = g.items.filter(p => filtro !== 'todas' || p.estatus === 'VENDIDO').reduce((a, p) => a + p.total, 0);
      const actual = g.key === hoy.key;
      return `<section class="semana${actual ? ' actual' : ''}">
        <header class="semana-h"><span><b>Semana ${g.sem}</b><small>${esc(fmtRango(g.anio, g.sem))}${g.anio !== hoy.anio ? ` ${g.anio}` : ''}${actual ? ', en curso' : ''}</small></span><span class="semana-tot">${money(vendido)}</span></header>
        <ul class="list">${g.items.map(filaVenta).join('')}</ul>
      </section>`;
    }).join('') + (grupos.length > limite ? `<button class="btn soft block" data-act="mas">Ver más semanas</button>` : '');
  },
};

export function filaVenta(p) {
  const e = ESTATUS[p.estatus] || { tono: 'mute', label: p.estatus };
  const d = parseIso(p.fecha);
  const credito = p.estatus === 'VENDIDO' && p.pago === 'CRÉDITO' && !p.cobrado;
  const tarde = (p.estatus === 'CONSIGNACIÓN' && diasDesde(p.fecha) > 14) || (credito && diasDesde(p.fecha) > (+S.config.diasCredito || 15));
  return `<li><button class="row venta" data-act="ver" data-id="${esc(p.id)}">
    <span class="row-main"><b>${esc(nombreCliente(p.clienteId))}</b>
      <small>${pill(credito ? 'warn' : e.tono, credito ? 'Crédito' : e.label)}${tarde ? `<span class="tarde">${ic('alert')}${p.estatus === 'CONSIGNACIÓN' ? 'más de 2 semanas' : 'pago atrasado'}</span>` : ''}<span>${esc(primerNombre(p.vendedorId))}, ${esc(fmtFecha(p.fecha, { dow: true }))} ${esc(fmtHora(d))}</span></small></span>
    <span class="row-side"><b>${money(p.total)}</b></span></button></li>`;
}
