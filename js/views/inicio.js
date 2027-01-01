// Inicio (Hoy para quien administra): la abuela con sus avisos, cómo va el día, tiendas que tocan y lo pendiente.
import { S, todosPedidos, prodMap, porCobrar } from '../store.js';
import { onAct } from '../ui.js';
import { esc, money, money0, fmtNum, semanaActual, semanaDe, semanasDelAnio, todayIso, distancia, fmtDist, tieneGeo, ubicacionActual } from '../util.js';
import { ic } from '../icons.js';
import { abrirPedido, htmlAMedias, accionesVenta } from './pedido.js';
import { abrirCliente } from './clientes.js';
import { filaVenta } from './ventas.js';
import { htmlAbuela, abrirAvisos, tiendasQueTocan, manana, atrasada } from './avisos.js';

// Lo que llevó la última vez, en corto: "7 bolsas", "2 kilos" o "5 piezas" si fue de varios.
function llevo(items) {
  const pm = prodMap(), xs = items.filter(i => +i.cant > 0), n = xs.reduce((a, i) => a + +i.cant, 0);
  const g = new Set(xs.map(i => +pm.get(i.productoId)?.gramos || 0));
  const [uno, varios] = [...g].every(x => x > 0 && x <= 100) ? ['bolsa', 'bolsas'] : g.size === 1 && g.has(1000) ? ['kilo', 'kilos'] : ['pieza', 'piezas'];
  return `${fmtNum(n)} ${n === 1 ? uno : varios}`;
}

export const vistaInicio = {
  mount(el) {
    this.el = el;
    el.innerHTML = '<div class="page ancha"><div id="i-abue"></div><div class="cols"><div><div id="i-venta"></div><div id="i-dia"></div><div id="i-tiendas"></div></div><div><div id="i-pend"></div><div id="i-ult"></div><div id="i-cocina"></div></div></div></div>';
    this.abue = this.venta = null;
    onAct(el, {
      ...accionesVenta(() => this.update()),
      avisos: () => abrirAvisos(() => this.update()),
      tienda: x => abrirCliente(x.id),
      ver: x => abrirPedido(x.id),
      ruta: () => { window.dispatchEvent(new Event('lm-ruta')); location.hash = '#clientes'; },
    });
    this.update();
    // Si ya se dio permiso, se busca la ubicación desde aquí: al tocar Vender la tienda más cercana ya está lista.
    navigator.permissions?.query({ name: 'geolocation' }).then(r => (r.state === 'granted' ? ubicacionActual() : null)).then(pos => { if (pos) S.miUbicacion = pos; }).catch(() => { /* sin ubicación */ });
  },
  update() {
    const el = this.el, me = S.me, hoy = todayIso(), w = semanaActual();
    // Solo se vuelve a dibujar si cambió, para que la abuela no repita su saludo.
    const poner = (k, id, html) => { if (this[k] !== html) { this[k] = html; el.querySelector(id).innerHTML = html; } };
    const abue = htmlAbuela(), firma = abue.replace(/(id="|url\(#)[^")]+/g, '');
    if (this.abue !== firma) { this.abue = firma; el.querySelector('#i-abue').innerHTML = abue; }
    poner('venta', '#i-venta', htmlAMedias());

    const mias = todosPedidos().filter(p => me.admin || p.vendedorId === me.miembroId);
    const vendidas = mias.filter(p => p.estatus === 'VENDIDO');
    const deHoy = vendidas.filter(p => p.fecha.slice(0, 10) === hoy);
    const suma = xs => xs.reduce((a, p) => a + (+p.total || 0), 0);
    const pas = w.sem > 1 ? w.key - 1 : (w.anio - 1) * 100 + semanasDelAnio(w.anio - 1);
    const sem = suma(vendidas.filter(p => semanaDe(p.fecha).key === w.key)), semPas = suma(vendidas.filter(p => semanaDe(p.fecha).key === pas));
    const pc = semPas > 0 ? Math.min(100, (sem / semPas) * 100) : sem > 0 ? 100 : 0;
    el.querySelector('#i-dia').innerHTML = `<section class="hoy"><div class="fila"><span>${me.admin ? 'Vendido hoy' : 'Vendiste hoy'}</span><b class="big-num">${(Number.isInteger(suma(deHoy)) ? money0 : money)(suma(deHoy))}</b></div>
      <div class="hoy-barra" aria-hidden="true"><i style="width:${pc.toFixed(1)}%"></i></div>
      <p class="fila"><span>Esta semana ${money0(sem)}</span><span>La pasada ${money0(semPas)}</span></p></section>`;

    const toca = tiendasQueTocan();
    el.querySelector('#i-tiendas').innerHTML = `<div class="fila tit"><h2>${toca.length ? 'Toca visitar' : 'Hoy no toca visitar tiendas'}</h2>${toca.length ? '<button type="button" class="linkbtn mora" data-act="ruta">Hacer la ruta</button>' : '<a class="linkbtn mora" href="#clientes">Ver todas</a>'}</div>
      ${toca.length ? `<div class="visitas">${toca.slice(0, 3).map(({ c, s }) => `<button type="button" data-act="tienda" data-id="${esc(c.id)}"><span><b>${esc(c.nombre)}</b><small>Hace ${s.diasDesde} ${s.diasDesde === 1 ? 'día' : 'días'}${S.miUbicacion && tieneGeo(c) ? `, a ${fmtDist(distancia(S.miUbicacion, c))}` : ''}</small></span><em>${llevo(s.ultimo.items)}</em></button>`).join('')}${toca.length > 3 ? `<a href="#clientes"><span>${toca.length === 4 ? 'Ver la otra' : `Ver las otras ${toca.length - 3}`}</span>${ic('next', 'chev')}</a>` : ''}</div>` : ''}`;

    const lim = manana();
    const pend = mias.filter(p => (p.estatus === 'POR ENTREGAR' && (!p.entrega || p.entrega <= lim)) || (porCobrar(p) && atrasada(p)));
    el.querySelector('#i-pend').innerHTML = pend.length ? `<div class="fila tit"><h2>Pendiente</h2>${pend.length > 4 ? '<a class="linkbtn mora" href="#ventas">Ver ventas</a>' : ''}</div><ul class="list">${pend.slice(0, 4).map(filaVenta).join('')}</ul>` : '';

    // Solo se ve en pantallas grandes, donde hay lugar.
    const ya = new Set(pend.slice(0, 4).map(p => p.id)), ult = mias.filter(p => p.estatus !== 'CANCELADO' && !ya.has(p.id)).slice(0, 5);
    el.querySelector('#i-ult').innerHTML = ult.length ? `<div class="fila tit"><h2>Últimas ventas</h2><a class="linkbtn mora" href="#ventas">Ver todas</a></div><ul class="list">${ult.map(filaVenta).join('')}</ul>` : '';

    const prep = todosPedidos().filter(p => p.estatus === 'POR ENTREGAR' && !p.preparado).length;
    el.querySelector('#i-cocina').innerHTML = me.admin ? `<a class="fila-link" href="#cocina"><span><b>Cocina</b> ${prep ? `${prep} ${prep === 1 ? 'pedido' : 'pedidos'} por preparar` : 'sin pedidos por preparar'}</span>${ic('next', 'chev')}</a>` : '';
  },
};
