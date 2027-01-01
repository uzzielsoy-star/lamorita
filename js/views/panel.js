// Cuentas (administración) y Mi pago (vendedores y cocina): ventas, reparto, comisiones, sueldos fijos y pagos.
import {
  S, semanas, reparto, sumaReparto, porPagar, cuentaSemana, deudasSemana, estadoPagoSemana, todosPedidos, aniosConVentas, prodMap,
  cliMap, nombreCliente, nombrePersona, nombreCocina, porCobrar, registrarPago, statsClientes, pctCocina, pctComisionDe, pctComisionGeneral, eqMap, COCINA, pctCocinaPV,
} from '../store.js';
import { onAct, openSheet, toast, field, pill, seg, bindSeg } from '../ui.js';
import { tarjetaHistoria } from './historias.js';
import { esc, money, money0, fmtNum, pct, semanaActual, fmtRango, semanasDelAnio, fmtFecha, hace, todayIso, diasDesde } from '../util.js';
import { ic } from '../icons.js';
import { abrirPedido } from './pedido.js';

let anio = new Date().getFullYear();
let sel = null;
let chart = null;

const SEG = [ // ¿a dónde va cada peso? (orden de los bloques = orden de la leyenda)
  ['costo', 'Costo de producto'], ['cocina', 'Cocina'], ['vendedores', 'Vendedores'], ['negocio', 'Negocio'],
];
// "1–4, 9, 17–24"
export function rangos(lista) {
  const out = [];
  [...lista].sort((a, b) => a - b).forEach(n => {
    const u = out[out.length - 1];
    if (u && n === u[1] + 1) u[1] = n; else out.push([n, n]);
  });
  return out.map(([a, b]) => (a === b ? `${a}` : b === a + 1 ? `${a}, ${b}` : `${a}–${b}`)).join(', ');
}
export function textoSemanas(sems) {
  const porAnio = {};
  sems.forEach(x => (porAnio[x.anio] ||= []).push(x.sem));
  const hoy = new Date().getFullYear();
  return Object.entries(porAnio).map(([y, l]) => `${rangos(l)}${+y !== hoy ? ` de ${y}` : ''}`).join('; ');
}
// "Semanas 18–20 y ajuste de la semana 51": lo que falta de semanas sin pagar y lo que cambió en semanas ya pagadas.
export function textoPendiente(sems) {
  const lista = l => `${l.length === 1 ? 'semana' : 'semanas'} ${textoSemanas(l)}`;
  const nuevas = sems.filter(x => !x.ajuste), aj = sems.filter(x => x.ajuste);
  const t = [nuevas.length ? lista(nuevas) : '', aj.length ? `${aj.length === 1 ? 'ajuste de la' : 'ajustes de las'} ${lista(aj)}` : ''].filter(Boolean).join(' y ');
  return t.charAt(0).toUpperCase() + t.slice(1);
}
const NOTA_AJUSTE = 'Un ajuste sale cuando se anota, se corrige o se borra una venta de una semana que ya se había pagado.';
const semanasCerradas = n => {
  const hoy = semanaActual();
  const out = [];
  let y = hoy.anio, s = hoy.sem - 1;
  while (out.length < n) {
    if (s < 1) { y--; s = semanasDelAnio(y); }
    out.push([y, s]);
    s--;
  }
  return out;
};
const ultimaSemana = y => { const hoy = semanaActual(); return y === hoy.anio ? hoy.sem : semanasDelAnio(y); };
const repartoAnio = y => sumaReparto(Array.from({ length: ultimaSemana(y) }, (_, i) => reparto(y, i + 1)));

function semanaPorDefecto(y) {
  const hoy = semanaActual();
  if (y === hoy.anio) return hoy.sem;
  const ws = [...semanas(y).keys()];
  return ws.length ? Math.max(...ws) : 1;
}

export const vistaPanel = {
  mount(el) {
    this.el = el;
    if (sel == null) sel = semanaPorDefecto(anio);
    el.innerHTML = `<div class="page panel">
      <div class="page-head"><h1>Cuentas</h1><div class="chips" id="p-anios" role="group" aria-label="Año"></div></div>
      ${tarjetaHistoria()}
      <div class="panel-grid">
        <section class="card hero-card" id="p-semana"></section>
        <section class="card" id="p-reparto"></section>
        <section class="card" id="p-pagar"></section>
        <section class="card" id="p-vend"></section>
        <section class="card span2" id="p-chart"><h2>Ventas por semana</h2><p class="muted small" id="p-chart-sub"></p>
          <div class="fig" id="p-fig"><svg role="img" aria-label="Ventas por semana"></svg><div class="tip" hidden></div></div></section>
        <section class="card" id="p-anio"></section>
        <section class="card" id="p-cobrar"></section>
        <section class="card" id="p-prod"></section>
        <section class="card" id="p-cli"></section>
        <section class="card span2" id="p-tabla"></section>
      </div>
    </div>`;
    chart = barras(el.querySelector('#p-fig'), sem => { sel = sem; this.update(); });
    onAct(el, {
      anio: d => { anio = +d.y; sel = semanaPorDefecto(anio); this.update(); },
      prev: () => { if (sel > 1) { sel--; this.update(); } },
      next: () => { if (sel < semanasDelAnio(anio)) { sel++; this.update(); } },
      pagar: d => abrirRegistrarPago({ persona: d.p || 'todos' }),
      pagarSem: () => {
        const montos = Object.fromEntries(deudasSemana(anio, sel).filter(x => x.falta > 0).map(x => [x.persona, x.falta]));
        registrarPago({ para: 'todos', filas: [{ anio, sem: sel, montos }] });
        toast(`Semana ${sel} marcada como pagada a todos.`);
      },
      ped: d => abrirPedido(d.id),
      sem: d => { sel = +d.s; this.update(); this.el.querySelector('#p-semana').scrollIntoView({ behavior: 'smooth', block: 'start' }); },
    });
    this.update();
  },
  update() {
    const el = this.el;
    const hoy = semanaActual();
    const cfg = S.config;
    const ws = semanas(anio);
    el.querySelector('#p-anios').innerHTML = aniosConVentas().map(y => `<button type="button" class="chip${y === anio ? ' on' : ''}" data-act="anio" data-y="${y}" aria-pressed="${y === anio}">${y}</button>`).join('');

    // --- semana seleccionada
    const r = reparto(anio, sel);
    const rp = sel > 1 ? reparto(anio, sel - 1) : reparto(anio - 1, semanasDelAnio(anio - 1));
    const delta = rp.venta ? (r.venta - rp.venta) / rp.venta : null;
    const enCurso = anio === hoy.anio && sel === hoy.sem;
    el.querySelector('#p-semana').innerHTML = `
      <div class="wk-nav"><button class="icon-btn" data-act="prev" aria-label="Semana anterior"${sel <= 1 ? ' disabled' : ''}>${ic('back')}</button>
        <div><b>Semana ${sel}</b><small>${esc(fmtRango(anio, sel))} ${anio}${enCurso ? ', en curso' : ''}</small></div>
        <button class="icon-btn" data-act="next" aria-label="Semana siguiente"${sel >= semanasDelAnio(anio) ? ' disabled' : ''}>${ic('next')}</button></div>
      <p class="hero-num">${money(r.venta)}</p>
      <p class="hero-lbl">${enCurso ? `vendido hasta hoy; la semana pasada fueron ${money0(rp.venta)}` : `vendido${delta != null ? ` <span class="delta ${delta >= 0 ? 'up' : 'down'}">${delta >= 0 ? '▲' : '▼'} ${pct(Math.abs(delta))} vs semana anterior</span>` : ''}`}</p>
      <div class="tiles t3">
        <div class="tile"><small>Ganancia</small><b>${money0(r.ganancia)}</b><span>${pct(r.margen)} de margen</span></div>
        <div class="tile"><small>Kilos</small><b>${fmtNum(r.kilos, 1)}</b><span>vendidos</span></div>
        <div class="tile"><small>Ventas</small><b>${r.pedidos}</b><span>notas vendidas</span></div>
      </div>`;

    // --- reparto de la semana
    const segVals = { costo: r.costo, cocina: r.cocina, vendedores: r.vendedores, negocio: Math.max(0, r.negocio) };
    const segTot = Object.values(segVals).reduce((a, b) => a + Math.max(0, b), 0);
    const personas = Object.values(r.personas).sort((a, b) => b.total - a.total);
    const pc = r.cfg; // los porcentajes que había esa semana
    const todosGeneral = personas.every(p => !p.venta || Math.abs(p.pct - pctComisionGeneral(pc)) < 1e-9);
    const deudas = deudasSemana(anio, sel);
    const pillPago = id => {
      if (anio < (+cfg.pagosDesde || 0)) return '';
      if (enCurso) return pill('mute', 'En curso');
      const c = deudas.find(x => x.persona === id);
      if (!c?.pagos.length) return pill('warn', 'Sin pagar');
      return !c.falta ? pill('ok', 'Pagado') : pill('warn', c.falta > 0 ? `Faltan ${money(c.falta)}` : `${money(-c.falta)} de más`);
    };
    // Lo que compró un vendedor a su precio no lleva comisión.
    const vendio = p => [Math.abs(p.ganancia - p.ganPV) > 0.004 ? `vendió ${money(p.venta)}; ${pct(p.pct, 1)} de su ganancia de ${money(p.ganancia - p.ganPV)}` : '', p.ganPV ? (Math.abs(p.ganancia - p.ganPV) > 0.004 ? 'lo de precio vendedor va sin comisión' : `${money(p.venta)} a precio vendedor, sin comisión`) : ''].filter(Boolean).join('; ') || `vendió ${money(p.venta)}`;
    const faltan = !enCurso && anio >= (+cfg.pagosDesde || 0) && deudas.some(x => x.falta > 0);
    el.querySelector('#p-reparto').innerHTML = `<h2>¿A dónde va lo de la semana ${sel}?</h2>
      ${segTot > 0 ? `<div class="segbar" role="img" aria-label="${SEG.map(([k, l]) => `${l} ${money(segVals[k])}`).join(', ')}">${SEG.map(([k, l]) => {
        const v = Math.max(0, segVals[k]); const share = v / segTot;
        return share > 0 ? `<span class="seg-${k}" style="flex:${share}" title="${esc(l)}: ${money(v)}">${share > 0.13 ? pct(share) : ''}</span>` : '';
      }).join('')}</div>
      <div class="segley">${SEG.map(([k, l]) => `<span><i class="seg-${k}"></i>${esc(k === 'cocina' ? nombreCocina() : l)}</span>`).join('')}</div>` : ''}
      <table class="t reparto"><tbody>
        <tr><td>Venta</td><td class="n">${money(r.venta)}</td></tr>
        <tr><td>Costo de producto</td><td class="n">− ${money(r.costo)}</td></tr>
        <tr class="strong"><td>Ganancia</td><td class="n">${money(r.ganancia)}</td></tr>
        <tr class="sub"><td>${esc(nombreCocina())} (${pct(1 - pc.pctVendedores)} del ${pct(pc.pctSueldos)})</td><td class="n">− ${money(r.cocina)}</td></tr>
        <tr class="sub"><td>Vendedores (${todosGeneral ? `${pct(pc.pctVendedores)} del ${pct(pc.pctSueldos)}` : 'comisiones'})</td><td class="n">− ${money(r.comisiones)}</td></tr>
        ${r.sueldosFijos ? `<tr class="sub"><td>Sueldos fijos de vendedores</td><td class="n">− ${money(r.sueldosFijos)}</td></tr>` : ''}
        <tr class="strong${r.negocio < 0 ? ' neg' : ''}"><td>Queda para el negocio${todosGeneral && !r.sueldosFijos && !r.ganPV ? ` (${pct(1 - pc.pctSueldos)})` : ''}</td><td class="n">${money(r.negocio)}</td></tr>
      </tbody></table>
      ${r.ganPV > 0 ? `<p class="muted small">Incluye ${money(r.ganPV)} de ganancia a precio vendedor: sin comisión, ${pct(pctCocinaPV(pc))} para cocina y el resto al negocio.</p>` : ''}
      ${r.negocio < 0 ? `<p class="det-linea alerta">${ic('alert')} Esta semana lo que se paga supera la ganancia por ${money(-r.negocio)}.</p>` : ''}
      <h3 class="sec-t">Lo que se paga esta semana</h3>
      ${personas.length || r.cocina > 0 ? `<ul class="list compact">${personas.map(p => {
        const partes = [p.venta ? vendio(p) : 'sin ventas', p.sueldo ? `sueldo ${money(p.sueldo)}` : ''].filter(Boolean).join('; ');
        return `<li class="row-static"><span class="row-main"><b>${esc(nombrePersona(p.id))}</b><small>${esc(partes)}</small></span><span class="row-side"><b>${money(p.total)}</b>${p.total || !p.ganPV ? pillPago(p.id) : ''}</span></li>`;
      }).join('')}${r.cocina > 0 ? `<li class="row-static"><span class="row-main"><b>${esc(nombreCocina())}</b><small>${pct(1 - pc.pctVendedores)} de los sueldos (${pct(pctCocina(pc))} de la ganancia)</small></span><span class="row-side"><b>${money(r.cocina)}</b>${pillPago(COCINA)}</span></li>` : ''}</ul>` : '<p class="muted">Nada que pagar esta semana.</p>'}
      ${faltan ? `<div class="pago-estado"><button class="btn soft sm" data-act="pagarSem">${ic('check')} Marcar todo pagado</button></div>` : ''}`;

    // --- por pagar, por persona
    const cuentas = Object.values(porPagar()).sort((a, b) => b.monto - a.monto);
    const pp = cuentas.filter(x => x.monto > 0), deMas = cuentas.filter(x => x.monto < 0);
    const totPend = pp.reduce((a, x) => a + x.monto, 0);
    const hayAjustes = cuentas.some(x => x.semanas.some(s => s.ajuste));
    const ultimoPago = [...S.pagos].filter(p => p.fecha).sort((a, b) => b.fecha.localeCompare(a.fecha))[0];
    el.querySelector('#p-pagar').innerHTML = `<h2>Sueldos por pagar</h2>
      ${pp.length ? `<p class="big-num">${money(totPend)}</p><p class="muted small">De semanas ya cerradas. La semana en curso se paga cuando termine.</p>
        <ul class="list compact">${pp.map(x => `<li class="row-static"><span class="row-main"><b>${esc(nombrePersona(x.persona))}</b><small>${esc(textoPendiente(x.semanas))}</small></span>
          <span class="row-side"><b>${money(x.monto)}</b><button class="btn soft sm" data-act="pagar" data-p="${esc(x.persona)}">Pagar</button></span></li>`).join('')}</ul>
        ${pp.length > 1 ? `<button class="btn primary block" data-act="pagar" data-p="todos">${ic('coins')} Pagar a todos</button>` : ''}`
        : `<p class="ok-line">${ic('check')} Todo pagado${ultimoPago ? `; el último pago fue el ${esc(fmtFecha(ultimoPago.fecha))}` : ''}.</p><p class="muted small">La semana en curso se paga cuando termine.</p>`}
      ${deMas.map(x => `<p class="det-linea">${ic('alert')} A ${esc(nombrePersona(x.persona))} se le pagaron ${money(-x.monto)} de más (${esc(textoPendiente(x.semanas).toLowerCase())}). Se descuentan solos de su siguiente pago.</p>`).join('')}
      ${hayAjustes ? `<p class="muted small">${NOTA_AJUSTE}</p>` : ''}`;

    // --- vendedores: cuánto deja cada uno (últimas 8 semanas cerradas)
    const ult = semanasCerradas(8);
    const t8 = sumaReparto(ult.map(([y, s]) => reparto(y, s)));
    const filasV = Object.values(t8.personas).sort((a, b) => b.venta - a.venta).map(p => {
      const ganancia = p.venta - p.costo;
      return { ...p, ganancia, deja: ganancia - p.total - p.cocina };
    });
    el.querySelector('#p-vend').innerHTML = `<h2>¿Cuánto deja cada vendedor?</h2><p class="muted small">Últimas 8 semanas: su venta menos el costo del producto, la parte de cocina y lo que se le paga.</p>
      ${filasV.length ? `<ul class="list compact">${filasV.map(p => `<li class="row-static"><span class="row-main"><b>${esc(nombrePersona(p.id))}</b>
        <small>vendió ${money0(p.venta)}${p.ganPV && !p.total ? ' (a precio vendedor, sin comisión)' : `; se le paga ${money0(p.total)}`}${p.sueldo ? ` (${money0(p.comision)} comisión + ${money0(p.sueldo)} sueldo)` : ''}</small></span>
        <span class="row-side"><b class="${p.deja < 0 ? 'neg-t' : ''}">${money0(p.deja)}</b><small class="muted">deja al negocio</small></span></li>`).join('')}</ul>` : '<p class="muted">Sin ventas en las últimas 8 semanas.</p>'}`;

    // --- gráfica
    const n = ultimaSemana(anio);
    const datos = Array.from({ length: n }, (_, i) => ({ sem: i + 1, v: ws.get(i + 1)?.venta || 0 }));
    const tAnio = repartoAnio(anio);
    const mejor = datos.reduce((a, b) => (b.v > a.v ? b : a), { v: 0 });
    el.querySelector('#p-chart-sub').textContent = `${anio}: ${money(tAnio.venta)} en ${n} semanas, promedio ${money0(tAnio.venta / Math.max(1, datos.filter(d => d.v > 0).length))} por semana con venta${mejor.v ? `. La mejor fue la ${mejor.sem} (${money0(mejor.v)})` : ''}. Toca una barra para ver su reparto.`;
    chart.pintar(datos, sel, anio);

    // --- año
    const dentro = p => p.fecha.startsWith(String(anio));
    const ytdCorte = anio === hoy.anio ? todayIso().slice(5) : '12-31';
    const prevYtd = todosPedidos().filter(p => p.estatus === 'VENDIDO' && p.fecha.startsWith(String(anio - 1)) && p.fecha.slice(5, 10) <= ytdCorte).reduce((a, p) => a + p.total, 0);
    const prevTot = semanas(anio - 1).size ? [...semanas(anio - 1).values()].reduce((a, w) => a + w.venta, 0) : 0;
    const compras = S.compras.filter(c => (c.fecha || '').startsWith(String(anio))).reduce((a, c) => a + (+c.total || 0), 0);
    const merma = todosPedidos().filter(p => dentro(p) && p.consignacion).reduce((a, p) => a + (p.consignacion.mermaCosto || 0), 0);
    const dAnio = prevYtd ? (tAnio.venta - prevYtd) / prevYtd : null;
    el.querySelector('#p-anio').innerHTML = `<h2>Año ${anio}</h2>
      <div class="tiles t2">
        <div class="tile"><small>Venta</small><b>${money0(tAnio.venta)}</b><span>${dAnio != null ? `<span class="delta ${dAnio >= 0 ? 'up' : 'down'}">${dAnio >= 0 ? '▲' : '▼'} ${pct(Math.abs(dAnio))}</span> vs ${anio - 1} a la misma fecha` : '&nbsp;'}</span></div>
        <div class="tile"><small>Ganancia</small><b>${money0(tAnio.ganancia)}</b><span>${pct(tAnio.margen)} de margen</span></div>
        <div class="tile"><small>Kilos vendidos</small><b>${fmtNum(tAnio.kilos, 1)}</b><span>${fmtNum(tAnio.pedidos)} notas</span></div>
        <div class="tile"><small>Nota promedio</small><b>${money0(tAnio.pedidos ? tAnio.venta / tAnio.pedidos : 0)}</b><span>&nbsp;</span></div>
        <div class="tile"><small>Sueldos y comisiones</small><b>${money0(tAnio.vendedores + tAnio.cocina)}</b><span>negocio ${money0(tAnio.negocio)}</span></div>
        <div class="tile"><small>Compras</small><b>${money0(compras)}</b><span>${merma ? `merma ${money0(merma)}` : 'registradas'}</span></div>
      </div>
      ${prevTot ? `<p class="muted small">Todo ${anio - 1}: ${money0(prevTot)}.</p>` : ''}`;

    // --- por cobrar
    const abiertos = todosPedidos().filter(porCobrar).sort((a, b) => a.fecha.localeCompare(b.fecha));
    el.querySelector('#p-cobrar').innerHTML = `<h2>Por cobrar</h2>
      ${abiertos.length ? `<p class="big-num">${money(abiertos.reduce((a, p) => a + p.total, 0))}</p><ul class="list compact">${abiertos.map(p => {
        const tarde = diasDesde(p.fecha) > (p.estatus === 'CONSIGNACIÓN' ? 14 : (+cfg.diasCredito || 15));
        return `<li><button class="row" data-act="ped" data-id="${esc(p.id)}"><span class="row-main"><b>${esc(nombreCliente(p.clienteId))}</b><small>${p.estatus === 'CONSIGNACIÓN' ? 'Consignación' : 'Crédito'} ${esc(hace(p.fecha))}${tarde ? ', atrasado' : ''}</small></span><span class="row-side">${money(p.total)}${tarde ? ic('alert', 'warn-ic') : ''}</span></button></li>`;
      }).join('')}</ul>` : `<p class="ok-line">${ic('check')} Nadie te debe.</p>`}`;

    // --- por producto
    const pm = prodMap();
    const porProd = new Map();
    for (const p of todosPedidos()) {
      if (p.estatus !== 'VENDIDO' || !dentro(p)) continue;
      for (const i of p.items) {
        const x = porProd.get(i.productoId) || { cant: 0, venta: 0, costo: 0, kilos: 0 };
        x.cant += i.cant; x.venta += i.cant * i.precio; x.costo += i.cant * i.costo; x.kilos += (i.cant * (pm.get(i.productoId)?.gramos || 0)) / 1000;
        porProd.set(i.productoId, x);
      }
    }
    const prods = [...porProd.entries()].sort((a, b) => b[1].venta - a[1].venta);
    const maxV = prods[0]?.[1].venta || 1;
    el.querySelector('#p-prod').innerHTML = `<h2>Por producto, ${anio}</h2>
      ${prods.length ? `<div class="hbars">${prods.map(([id, x]) => `<div class="hbar">
        <div class="hbar-t"><b>${esc(pm.get(id)?.nombre || 'Producto')}</b><span>${money0(x.venta)}</span></div>
        <div class="hbar-track"><i style="width:${Math.max(1, (x.venta / maxV) * 100)}%"></i></div>
        <small>${fmtNum(x.cant)} piezas${x.kilos ? `, ${fmtNum(x.kilos, 1)} kg` : ''}, margen ${pct(x.venta ? (x.venta - x.costo) / x.venta : 0)}</small></div>`).join('')}</div>` : '<p class="muted">Sin ventas este año.</p>'}`;

    // --- mejores clientes
    const porCli = new Map();
    for (const p of todosPedidos()) {
      if (p.estatus !== 'VENDIDO' || !dentro(p)) continue;
      const k = cliMap().get(p.clienteId)?.generico ? 'general' : p.clienteId; // las dos ventas sin nombre van juntas
      const x = porCli.get(k) || { venta: 0, n: 0, ult: '' };
      x.venta += p.total; x.n++;
      if (p.fecha > x.ult) x.ult = p.fecha;
      porCli.set(k, x);
    }
    const clis = [...porCli.entries()].sort((a, b) => b[1].venta - a[1].venta).slice(0, 8);
    const maxC = clis[0]?.[1].venta || 1;
    el.querySelector('#p-cli').innerHTML = `<h2>Mejores clientes, ${anio}</h2>
      ${clis.length ? `<div class="hbars">${clis.map(([id, x]) => `<div class="hbar">
        <div class="hbar-t"><b>${id === 'general' ? 'General (sin nombre)' : esc(nombreCliente(id))}</b><span>${money0(x.venta)}</span></div>
        <div class="hbar-track"><i style="width:${Math.max(1, (x.venta / maxC) * 100)}%"></i></div>
        <small>${x.n} ${x.n === 1 ? 'nota' : 'notas'}, última compra ${esc(hace(x.ult))}</small></div>`).join('')}</div>` : '<p class="muted">Sin ventas este año.</p>'}`;

    // --- tabla semanal (como tu hoja CALCULAR)
    const filas = Array.from({ length: n }, (_, i) => reparto(anio, n - i)).filter(q => q.venta > 0 || q.sueldosFijos > 0);
    const est = q => { const e = estadoPagoSemana(anio, q.sem); return anio < (+cfg.pagosDesde || 0) || (anio === hoy.anio && q.sem === hoy.sem) ? '' : e === 'pagada' ? ic('check', 'ok-ic') : e === 'parcial' || e === 'ajuste' ? `<span class="muted">${e}</span>` : e ? '<span class="muted">pend.</span>' : ''; };
    el.querySelector('#p-tabla').innerHTML = `<h2>Semana por semana, ${anio}</h2>
      ${filas.length ? `<div class="scroll"><table class="t semanal"><thead><tr><th>Sem.</th><th class="n">Venta</th><th class="n">Costo</th><th class="n">Ganancia</th><th class="n">Cocina</th><th class="n">Vendedores</th><th class="n">Negocio</th><th>Pago</th></tr></thead>
      <tbody>${filas.map(q => `<tr data-act="sem" data-s="${q.sem}" class="${q.sem === sel ? 'sel' : ''}"><td><b>${q.sem}</b></td><td class="n">${money0(q.venta)}</td><td class="n">${money0(q.costo)}</td><td class="n">${money0(q.ganancia)}</td><td class="n">${money0(q.cocina)}</td><td class="n">${money0(q.vendedores)}</td><td class="n${q.negocio < 0 ? ' neg-t' : ''}">${money0(q.negocio)}</td><td>${est(q)}</td></tr>`).join('')}</tbody>
      <tfoot><tr><td>Total</td><td class="n">${money0(tAnio.venta)}</td><td class="n">${money0(tAnio.costo)}</td><td class="n">${money0(tAnio.ganancia)}</td><td class="n">${money0(tAnio.cocina)}</td><td class="n">${money0(tAnio.vendedores)}</td><td class="n">${money0(tAnio.negocio)}</td><td></td></tr></tfoot></table></div>` : '<p class="muted">Sin ventas este año.</p>'}`;
  },
};

// ---------------------------------------------------------------- gráfica de barras semanales
function barras(fig, onSel) {
  const svg = fig.querySelector('svg');
  const tip = fig.querySelector('.tip');
  let datos = [], selSem = null, anioG = null;
  const nice = v => { const e = 10 ** Math.floor(Math.log10(v)); const f = v / e; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * e; };
  const fmtTick = v => (v >= 10000 ? `$${fmtNum(v / 1000)}K` : money0(v));
  function draw() {
    const W = svg.clientWidth, H = svg.clientHeight;
    if (!W || !H) return;
    const m = { l: W < 420 ? 44 : 54, r: 6, t: 14, b: 22 };
    const iw = W - m.l - m.r, ih = H - m.t - m.b;
    const maxV = Math.max(...datos.map(d => d.v), 1);
    const step = nice(maxV / 4), top = Math.ceil(maxV / step) * step;
    const y = v => m.t + ih - (v / top) * ih;
    const n = Math.max(datos.length, 1), band = iw / n, bw = Math.max(2, Math.min(24, band - 2)), rr = Math.min(4, bw / 2);
    let g = '';
    for (let v = 0; v <= top + 1e-6; v += step) g += `<line class="grid" x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}"/><text class="tick" x="${m.l - 6}" y="${y(v) + 4}" text-anchor="end">${fmtTick(v)}</text>`;
    const cadaX = n > 40 ? (W < 420 ? 8 : 4) : n > 20 ? 4 : 2;
    let bars = '', hits = '', xl = '';
    datos.forEach((d, i) => {
      const x = m.l + i * band + (band - bw) / 2, yt = y(d.v), h = m.t + ih - yt;
      if (d.v > 0) bars += `<path class="bar${d.sem === selSem ? ' on' : ''}" d="M${x},${m.t + ih}V${yt + rr}Q${x},${yt} ${x + rr},${yt}H${x + bw - rr}Q${x + bw},${yt} ${x + bw},${yt + rr}V${m.t + ih}Z"/>`;
      hits += `<rect class="hit" data-i="${i}" x="${m.l + i * band}" y="${m.t}" width="${band}" height="${ih}"/>`;
      if (d.sem === selSem || ((d.sem - 1) % cadaX === 0 && Math.abs(d.sem - selSem) >= Math.max(2, cadaX / 2))) xl += `<text class="tick${d.sem === selSem ? ' on' : ''}" x="${m.l + i * band + band / 2}" y="${H - 6}" text-anchor="middle">${d.sem}</text>`;
      if (d.sem === selSem && d.v > 0 && h >= 0) xl += `<text class="val" x="${Math.min(W - 30, Math.max(m.l + 30, x + bw / 2))}" y="${Math.max(11, yt - 5)}" text-anchor="middle">${money0(d.v)}</text>`;
    });
    svg.innerHTML = `${g}${bars}${xl}${hits}<line class="axis" x1="${m.l}" x2="${W - m.r}" y1="${m.t + ih}" y2="${m.t + ih}"/>`;
  }
  const ro = new ResizeObserver(draw);
  ro.observe(svg);
  const mostrar = (i, ev) => {
    const d = datos[i];
    if (!d) return;
    tip.hidden = false;
    tip.innerHTML = `<b>Semana ${d.sem}</b><span>${esc(fmtRango(anioG, d.sem))}</span><b>${money(d.v)}</b>`;
    const r = fig.getBoundingClientRect();
    const x = (ev.clientX ?? r.left) - r.left;
    tip.style.left = `${Math.min(r.width - 140, Math.max(4, x - 70))}px`;
  };
  svg.addEventListener('pointermove', e => { const h = e.target.closest('.hit'); if (h) mostrar(+h.dataset.i, e); else tip.hidden = true; });
  svg.addEventListener('pointerleave', () => { tip.hidden = true; });
  svg.addEventListener('click', e => { const h = e.target.closest('.hit'); if (h) { mostrar(+h.dataset.i, e); onSel(datos[+h.dataset.i].sem); } });
  return { pintar(d, s, y) { datos = d; selSem = s; anioG = y; draw(); } };
}

// ---------------------------------------------------------------- registrar pago de sueldos (por persona o a todos)
export function abrirRegistrarPago({ persona = 'todos' } = {}) {
  const pp = porPagar();
  if (!Object.keys(pp).length) { toast('No hay semanas pendientes de pago.'); return; }
  let quien = persona === 'todos' || pp[persona] ? persona : 'todos';
  let marcadas = new Set();
  const s = openSheet({ title: 'Registrar pago', cls: 'tall' });
  // renglones: por semana, lo que se le debe a quien(es) se está pagando
  const renglones = () => {
    // A quien se le pagó de más no se le paga nada ahora: su saldo se queda para descontarlo después.
    const personas = quien === 'todos' ? Object.keys(pp).filter(p => pp[p].monto > 0) : [quien];
    const m = new Map();
    for (const p of personas) for (const x of pp[p]?.semanas || []) {
      const k = `${x.anio}-${x.sem}`;
      const r = m.get(k) || { k, anio: x.anio, sem: x.sem, monto: 0, montos: {}, ajuste: true };
      r.monto += x.monto;
      r.montos[p] = x.monto;
      if (!x.ajuste) r.ajuste = false;
      m.set(k, r);
    }
    return [...m.values()].sort((a, b) => a.anio - b.anio || a.sem - b.sem);
  };
  const reset = () => { marcadas = new Set(renglones().map(x => x.k)); };
  function render() {
    const rs = renglones();
    const elegidas = rs.filter(x => marcadas.has(x.k));
    const tot = elegidas.reduce((a, x) => a + x.monto, 0);
    const opciones = [['todos', 'Todos'], ...Object.keys(pp).map(p => [p, esc(nombrePersona(p).replace(/^Cocina \((.*)\)$/, '$1 (cocina)'))])];
    s.body.innerHTML = `<div class="fv-row"><span class="fv-label">¿A quién le pagas?</span>${seg('quien', opciones, quien, 'wrap')}</div>
      <p class="muted">Marca las semanas que se pagan hoy.</p>
      <ul class="list">${rs.map(x => `<li><label class="check row-check"><input type="checkbox" data-k="${x.k}"${marcadas.has(x.k) ? ' checked' : ''}><span class="check-box">${ic('check')}</span>
        <span class="row-main"><b>Semana ${x.sem}${x.anio !== new Date().getFullYear() ? ` de ${x.anio}` : ''}${x.ajuste ? ', ajuste' : ''}</b><small>${esc(fmtRango(x.anio, x.sem))}${quien === 'todos' ? `, ${Object.keys(x.montos).length} ${Object.keys(x.montos).length === 1 ? 'persona' : 'personas'}` : ''}</small></span><span class="row-side">${money(x.monto)}</span></label></li>`).join('')}</ul>
      <dl class="resumen">${quien === 'todos' ? Object.keys(pp).map(p => { const v = elegidas.reduce((a, x) => a + (x.montos[p] || 0), 0); return v ? `<div><dt>${esc(nombrePersona(p))}</dt><dd>${money(v)}</dd></div>` : ''; }).join('') : ''}
        <div><dt>Total a pagar</dt><dd class="big">${money(tot)}</dd></div></dl>
      ${tot < 0 ? '<p class="det-linea">Se le pagó de más: no hay nada que pagarle. Se descuenta de su siguiente pago.</p>' : ''}
      ${rs.some(x => x.ajuste) ? `<p class="muted small">${NOTA_AJUSTE}</p>` : ''}
      ${field('Fecha del pago', `<input type="date" name="fecha" value="${todayIso()}">`)}
      ${field('Nota (opcional)', '<input name="nota" placeholder="Ej. en efectivo, transferencia">')}`;
    s.setFoot(`<button class="btn primary block" data-act="ok"${tot > 0 ? '' : ' disabled'}>Guardar pago de ${money(Math.max(0, tot))}</button>`);
  }
  bindSeg(s.el, (n, v) => { if (n === 'quien') { quien = v; reset(); render(); } });
  s.el.addEventListener('change', e => { const k = e.target.dataset.k; if (k) { if (e.target.checked) marcadas.add(k); else marcadas.delete(k); render(); } });
  onAct(s.el, {
    ok: () => {
      const fecha = s.body.querySelector('[name=fecha]').value || todayIso();
      const nota = s.body.querySelector('[name=nota]').value.trim();
      registrarPago({ para: quien, filas: renglones().filter(x => marcadas.has(x.k)), fecha, nota });
      s.close();
      toast(quien === 'todos' ? 'Pago registrado.' : `Pago a ${nombrePersona(quien)} registrado.`);
    },
  });
  reset();
  render();
}

// ---------------------------------------------------------------- Mi pago (vendedores y cocina)
export const vistaSemana = {
  mount(el) {
    this.el = el;
    el.innerHTML = `<div class="page ancha"><div class="page-head"><h1>Mi pago</h1><p class="sub" id="s-sub"></p></div>${tarjetaHistoria()}<div id="s-body" class="muro"></div></div>`;
    onAct(el, { ped: d => abrirPedido(d.id) });
    this.update();
  },
  update() {
    const me = S.me;
    const hoy = semanaActual();
    const yo = me.vende ? me.miembroId : null;
    const m = eqMap().get(yo);
    const r = reparto(hoy.anio, hoy.sem);
    const mio = (yo && r.personas[yo]) || { venta: 0, comision: 0, sueldo: 0, total: 0 };
    const pp = porPagar();
    const pend = [yo && pp[yo], me.cocina && pp[COCINA]].filter(Boolean);
    const pendTot = pend.reduce((a, x) => a + x.monto, 0);
    const pendSems = [...new Map(pend.flatMap(x => x.semanas).map(x => [`${x.anio}-${x.sem}-${x.ajuste}`, x])).values()];
    this.el.querySelector('#s-sub').textContent = `Semana ${hoy.sem}, ${fmtRango(hoy.anio, hoy.sem)}`;
    const ultimas = [[hoy.anio, hoy.sem], ...semanasCerradas(9)].map(([anio, sem], k) => {
      const venta = (yo && reparto(anio, sem).personas[yo]?.venta) || 0;
      const cs = [yo, me.cocina && COCINA].filter(Boolean).map(id => cuentaSemana(id, anio, sem)).filter(c => c.toca || c.pagado);
      const falta = cs.reduce((a, c) => a + c.falta, 0);
      return {
        anio, sem, venta, falta, monto: cs.reduce((a, c) => a + c.toca, 0),
        estado: !k ? 'curso' : !cs.length || anio < (+S.config.pagosDesde || 0) ? '' : cs.every(c => !c.falta) ? 'pagada' : cs.every(c => c.pagos.length) ? 'ajuste' : 'pendiente',
      };
    });
    this.el.querySelector('#s-body').innerHTML = `
      ${me.vende ? `<section class="card hero-card"><small class="muted">Tu pago de esta semana</small><p class="hero-num">${money(mio.total)}</p>
        <p class="hero-lbl">${pct(mio.pct ?? pctComisionDe(m), 1)} de la ganancia de lo que vendiste (${money(mio.venta)})${mio.sueldo ? `, más ${money(mio.sueldo)} de sueldo fijo` : ''}</p></section>` : ''}
      ${me.cocina ? `<section class="card"><small class="muted">Parte de cocina esta semana</small><p class="big-num">${money(r.cocina)}</p>
        <p class="muted small">${pct(1 - r.cfg.pctVendedores)} de los sueldos, que son el ${pct(r.cfg.pctSueldos)} de la ganancia de todas las ventas de la semana.</p></section>` : ''}
      <section class="card"><h2>Por cobrar de semanas pasadas</h2>
        ${pendTot > 0 ? `<p class="big-num">${money(pendTot)}</p><p class="muted">${esc(textoPendiente(pendSems))}</p>${pendSems.some(x => x.ajuste) ? `<p class="muted small">${NOTA_AJUSTE}</p>` : ''}`
          : pendTot < 0 ? `<p class="muted">Se te pagaron ${money(-pendTot)} de más; se descuentan de tu siguiente pago.</p>` : `<p class="ok-line">${ic('check')} Te han pagado todo hasta la semana pasada.</p>`}
      </section>
      <section class="card"><h2>Últimas semanas</h2><ul class="list compact">${ultimas.map(x => `<li class="row-static"><span class="row-main"><b>Semana ${x.sem}</b><small>${esc(fmtRango(x.anio, x.sem))}${x.anio !== hoy.anio ? ` ${x.anio}` : ''}${me.vende ? `, vendiste ${money(x.venta)}` : ''}</small></span>
        <span class="row-side"><b>${money(x.monto)}</b>${x.estado === 'curso' ? pill('mute', 'En curso') : x.estado === 'pagada' ? pill('ok', 'Pagada') : x.estado === 'pendiente' ? pill('warn', 'Pendiente') : x.estado === 'ajuste' ? pill('warn', x.falta > 0 ? `Faltan ${money(x.falta)}` : `${money(-x.falta)} de más`) : ''}</span></li>`).join('')}</ul></section>`;
  },
};
