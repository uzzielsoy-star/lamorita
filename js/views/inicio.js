// Inicio (Hoy para quien administra): botón para vender, cómo va el día, tiendas que tocan y lo pendiente.
import { S, todosPedidos, listaResurtir, resumenItems, porCobrar, porPagar, bajoMinimo } from '../store.js';
import { onAct } from '../ui.js';
import { esc, money, money0, semanaActual, semanaDe, semanasDelAnio, todayIso, toLocalIso, diasDesde, distancia, fmtDist, tieneGeo, ubicacionActual, DIAS_LARGO, MESES_LARGO } from '../util.js';
import { ic } from '../icons.js';
import { abrirPedido, htmlNuevaVenta, accionesVenta } from './pedido.js';
import { abrirCliente } from './clientes.js';
import { filaVenta } from './ventas.js';
import { tarjetaHistoria } from './historias.js';

const manana = () => { const d = new Date(); d.setDate(d.getDate() + 1); return toLocalIso(d).slice(0, 10); };
const atrasada = p => (p.estatus === 'CONSIGNACIÓN' ? diasDesde(p.fecha) > 14 : diasDesde(p.fecha) > (+S.config.diasCredito || 15));

export const vistaInicio = {
  mount(el) {
    this.el = el;
    const d = new Date(), nombre = (S.me.nombre || '').split(' ')[0];
    el.innerHTML = `<div class="page"><div class="page-head"><h1>${nombre ? `Hola, ${esc(nombre)}` : 'Hola'}</h1><p class="sub">${DIAS_LARGO[d.getDay()]} ${d.getDate()} de ${MESES_LARGO[d.getMonth()]}</p></div>
      <div id="i-venta"></div><div id="i-dia"></div><div id="i-avisos"></div><div id="i-tiendas"></div><div id="i-pend"></div>${tarjetaHistoria()}</div>`;
    onAct(el, {
      ...accionesVenta(() => this.update()),
      tienda: x => abrirCliente(x.id),
      ver: x => abrirPedido(x.id),
    });
    this.update();
    // Si ya se dio permiso, se busca la ubicación desde aquí: al tocar Nueva venta la tienda más cercana ya está lista.
    navigator.permissions?.query({ name: 'geolocation' }).then(r => (r.state === 'granted' ? ubicacionActual() : null)).then(pos => { if (pos) S.miUbicacion = pos; }).catch(() => { /* sin ubicación */ });
  },
  update() {
    const el = this.el, me = S.me, hoy = todayIso(), w = semanaActual();
    const venta = htmlNuevaVenta();
    if (this.venta !== venta || !el.querySelector('#i-venta').firstChild) { this.venta = venta; el.querySelector('#i-venta').innerHTML = venta; }

    const mias = todosPedidos().filter(p => me.admin || p.vendedorId === me.miembroId);
    const vendidas = mias.filter(p => p.estatus === 'VENDIDO');
    const deHoy = vendidas.filter(p => p.fecha.slice(0, 10) === hoy);
    const suma = xs => xs.reduce((a, p) => a + (+p.total || 0), 0);
    const pas = w.sem > 1 ? w.key - 1 : (w.anio - 1) * 100 + semanasDelAnio(w.anio - 1);
    const sem = suma(vendidas.filter(p => semanaDe(p.fecha).key === w.key)), semPas = suma(vendidas.filter(p => semanaDe(p.fecha).key === pas));
    el.querySelector('#i-dia').innerHTML = `<section class="card dia"><div class="fila"><span>${me.admin ? 'Hoy se ha vendido' : 'Hoy has vendido'}</span><b class="big-num">${money(suma(deHoy))}</b></div>
      <p class="muted">Esta semana ${money0(sem)}. La pasada fueron ${money0(semPas)}.</p></section>`;

    const avisos = [];
    if (me.admin) {
      const debo = Object.values(porPagar()).filter(x => x.monto > 0).reduce((a, x) => a + x.monto, 0);
      if (debo > 0) avisos.push(['panel', 'Sueldos por pagar', 'De semanas ya cerradas', money(debo)]);
      const prep = todosPedidos().filter(p => p.estatus === 'POR ENTREGAR' && !p.preparado).length, faltan = S.insumos.filter(bajoMinimo).length;
      avisos.push(['cocina', 'Cocina', [prep ? `${prep} ${prep === 1 ? 'pedido' : 'pedidos'} por preparar` : 'Sin pedidos por preparar', faltan ? `${faltan === 1 ? 'falta 1 insumo' : `faltan ${faltan} insumos`}` : ''].filter(Boolean).join(', '), '']);
    }
    el.querySelector('#i-avisos').innerHTML = avisos.length ? `<div class="opciones">${avisos.map(([h, t, sub, n]) => `<a class="opcion" href="#${h}"><span><b>${t}</b><small>${esc(sub)}</small></span>${n ? `<b class="m">${n}</b>` : ''}${ic('next', 'chev')}</a>`).join('')}</div>` : '';

    const yaHoy = new Set(mias.filter(p => p.fecha.slice(0, 10) === hoy && p.estatus !== 'CANCELADO').map(p => p.clienteId));
    const toca = listaResurtir().filter(x => x.estado === 'toca' && !yaHoy.has(x.c.id));
    el.querySelector('#i-tiendas').innerHTML = `<div class="fila tit"><h2>${toca.length ? (toca.length === 1 ? 'Toca visitar 1 tienda' : `Toca visitar ${toca.length} tiendas`) : 'Hoy no toca visitar tiendas'}</h2><a class="linkbtn" href="#clientes">Ver todas</a></div>
      ${toca.length ? `<div class="opciones">${toca.slice(0, 3).map(({ c, s }) => `<button type="button" class="opcion" data-act="tienda" data-id="${esc(c.id)}"><span><b>${esc(c.nombre)}</b><small>${S.miUbicacion && tieneGeo(c) ? `A ${fmtDist(distancia(S.miUbicacion, c))}. ` : ''}Última vez: ${esc(resumenItems(s.ultimo.items, 2))}, hace ${s.diasDesde} ${s.diasDesde === 1 ? 'día' : 'días'}</small></span>${ic('next', 'chev')}</button>`).join('')}</div>` : ''}`;

    const lim = manana();
    const pend = mias.filter(p => (p.estatus === 'POR ENTREGAR' && (!p.entrega || p.entrega <= lim)) || (porCobrar(p) && atrasada(p)));
    el.querySelector('#i-pend').innerHTML = pend.length ? `<div class="fila tit"><h2>Pendiente</h2>${pend.length > 4 ? '<a class="linkbtn" href="#ventas">Ver ventas</a>' : ''}</div><ul class="list">${pend.slice(0, 4).map(filaVenta).join('')}</ul>` : '';
  },
};
