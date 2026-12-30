// Avisos: la abuela lamorita, junto al nombre, cuenta lo que hace falta. Uno de ellos es el resumen de la semana.
// Solo habla cuando hay algo útil: el número son avisos sin ver y el globo sale hasta que se abren ese día.
import {
  S, todosPedidos, listaResurtir, nombreCliente, porCobrar, porPagar, bajoMinimo,
} from '../store.js';
import { esc, money, lsGet, lsSet, todayIso, toLocalIso, diasDesde, DIAS_LARGO, MESES_LARGO } from '../util.js';
import { openSheet, onAct } from '../ui.js';
import { ic } from '../icons.js';
import { mascota } from '../mascota.js';
import { abrirPedido } from './pedido.js';
import { abrirCliente } from './clientes.js';
import { abrirHistoria, resumenSemana } from './historias.js';

export const manana = () => { const d = new Date(); d.setDate(d.getDate() + 1); return toLocalIso(d).slice(0, 10); };
export const atrasada = p => (p.estatus === 'CONSIGNACIÓN' ? diasDesde(p.fecha) > 14 : diasDesde(p.fecha) > (+S.config.diasCredito || 15));
const dias = n => `${n} ${n === 1 ? 'día' : 'días'}`;
const clave = () => `lm-avisos-${S.me?.email || ''}`;
const corto = c => String(c.nombre || '').replace(/^tienda\s+/i, '') || c.nombre;

// Tiendas que tocan y a las que hoy no se les ha vendido.
export function tiendasQueTocan() {
  const hoy = todayIso();
  const yaHoy = new Set(todosPedidos().filter(p => p.fecha.slice(0, 10) === hoy && p.estatus !== 'CANCELADO').map(p => p.clienteId));
  return listaResurtir().filter(x => x.estado === 'toca' && !yaHoy.has(x.c.id));
}

// Cada aviso: id (cambia cuando cambia lo que avisa), texto, lo que hace al tocarlo y, si va en el globo, cómo lo dice.
export function avisosDe(me = S.me) {
  const hacer = [], saber = [], hoy = todayIso(), man = manana();
  const vende = me.admin || me.vende;
  const mias = todosPedidos().filter(p => me.admin || p.vendedorId === me.miembroId);
  const entregas = vende ? mias.filter(p => p.estatus === 'POR ENTREGAR' && p.entrega && p.entrega <= man).sort((a, b) => a.entrega.localeCompare(b.entrega)) : [];
  entregas.slice(0, 3).forEach(p => {
    const c = nombreCliente(p.clienteId), cuando = p.entrega < hoy ? 'ya se pasó' : p.entrega === hoy ? 'es para hoy' : 'es para mañana';
    hacer.push({ id: `ent-${p.id}-${p.entrega}`, ic: 'box', t: `Pedido de ${c}`, sub: cuando.replace(/^./, x => x.toUpperCase()), acc: 'Ver', ped: p.id, dice: `El pedido de <b>${esc(c)}</b> ${cuando}.` });
  });
  if (me.cocina || me.admin) {
    const prep = todosPedidos().filter(p => p.estatus === 'POR ENTREGAR' && !p.preparado);
    if (prep.length) hacer.push({ id: `prep-${prep.map(p => p.id).sort().join()}`, ic: 'chef', t: `${prep.length === 1 ? '1 pedido' : `${prep.length} pedidos`} por preparar`, sub: 'En Cocina', acc: 'Ver', href: '#cocina', dice: `Hay <b>${prep.length === 1 ? '1 pedido' : `${prep.length} pedidos`}</b> por preparar.` });
  }
  if (vende) {
    const deben = mias.filter(p => porCobrar(p) && atrasada(p)), debe = deben.reduce((a, p) => a + (+p.total || 0), 0);
    if (deben.length === 1) hacer.push({ id: `deb-${deben[0].id}`, ic: 'coins', t: `Falta cobrar a ${nombreCliente(deben[0].clienteId)}`, sub: `${money(debe)}, desde hace ${dias(diasDesde(deben[0].fecha))}`, acc: 'Ver', ped: deben[0].id, dice: `<b>${esc(nombreCliente(deben[0].clienteId))}</b> tiene ${money(debe)} por cobrar.` });
    else if (deben.length) hacer.push({ id: `deb-${deben.map(p => p.id).sort().join()}`, ic: 'coins', t: `${deben.length} notas por cobrar`, sub: `${money(debe)} en total`, acc: 'Ver', href: '#ventas', dice: `Hay <b>${deben.length} notas</b> atrasadas por cobrar.` });
    const toca = tiendasQueTocan();
    toca.slice(0, 2).forEach(({ c, s }) => hacer.push({ id: `toca-${c.id}-${s.ultimo.fecha.slice(0, 10)}`, ic: 'store', t: `${corto(c)} te extraña`, sub: `${dias(s.diasDesde)} sin galletas`, acc: 'Ver', tienda: c.id, dice: `<b>${esc(c.nombre)}</b> lleva ${dias(s.diasDesde)} sin galletas. ¿Le llevas?` }));
    if (toca.length > 2) hacer.push({ id: 'toca-mas', cuenta: false, ic: 'nav', t: `Otras ${toca.length - 2} tiendas tocan`.replace('Otras 1 tiendas tocan', 'Otra tienda toca'), sub: 'Te armo la ruta más corta', acc: 'Ruta', href: '#clientes', ruta: true });
  }
  if (me.cocina || me.admin) {
    const faltan = S.insumos.filter(bajoMinimo), n1 = faltan[0]?.nombre;
    if (faltan.length) hacer.push({ id: `ins-${faltan.map(i => i.id).sort().join()}`, ic: 'cart', t: faltan.length === 1 ? `Se está acabando: ${n1}` : `Se están acabando ${faltan.length} insumos`, sub: faltan.length === 1 ? 'Ya está en el mínimo' : faltan.slice(0, 3).map(i => i.nombre).join(', '), acc: 'Ver', href: '#insumos', dice: faltan.length === 1 ? `Se está acabando: <b>${esc(n1)}</b>.` : `Se están acabando <b>${faltan.length} insumos</b>.` });
  }
  const pagar = porPagar();
  if (me.admin) {
    const debo = Object.values(pagar).filter(x => x.monto > 0).reduce((a, x) => a + x.monto, 0);
    if (debo > 0) hacer.push({ id: `sue-${Math.round(debo)}`, ic: 'coins', t: 'Sueldos por pagar', sub: `${money(debo)} de semanas ya cerradas`, acc: 'Pagar', href: '#panel', dice: `Hay <b>${money(debo)}</b> de sueldos por pagar.` });
    else saber.push({ id: 'sue-0', ic: 'check', t: 'Sueldos al corriente', sub: 'No debes ninguna semana', acc: 'Ver', href: '#panel' });
  } else {
    const mio = pagar[me.miembroId]?.monto || 0;
    if (mio > 0) saber.push({ id: `mio-${Math.round(mio)}`, ic: 'coins', t: `Tienes ${money(mio)} por cobrar`, sub: 'De semanas ya cerradas', acc: 'Ver', href: '#semana' });
  }
  return { resumen: resumenSemana(), hacer, saber };
}

const vistos = () => lsGet(clave(), { dia: '', ids: [] });
const contables = a => [...(a.resumen.nuevo ? [{ id: a.resumen.id }] : []), ...a.hacer.filter(x => x.cuenta !== false)];

export function htmlAbuela(sub = '') {
  const me = S.me, a = avisosDe(me), v = vistos(), ids = new Set(v.ids);
  const nuevos = contables(a).filter(x => !ids.has(x.id)).length;
  const nombre = (me.nombre || '').split(' ')[0], d = new Date();
  const globo = v.dia === todayIso() && !nuevos ? '' : a.hacer.find(x => x.dice && !ids.has(x.id))?.dice || (a.resumen.nuevo && !ids.has(a.resumen.id) ? 'Ya está el resumen de la semana. <b>¿Te cuento cómo nos fue?</b>' : a.hacer.find(x => x.dice)?.dice || '');
  return `<header class="saludo"><button type="button" class="abue${nuevos ? ' nuevos' : ''}" data-act="avisos" aria-label="${nuevos ? `La abuela tiene ${nuevos} ${nuevos === 1 ? 'aviso nuevo' : 'avisos nuevos'}` : 'Avisos de la abuela'}">${mascota('abuela', { pose: 'cabeza', expr: nuevos ? 'platicando' : 'sonrisa' })}${nuevos ? `<i>${nuevos}</i>` : ''}</button>
      <div><h1>${nombre ? `Hola, ${esc(nombre)}` : 'Hola'}</h1><p>${sub ? esc(sub) : `${DIAS_LARGO[d.getDay()].replace(/^./, x => x.toUpperCase())} ${d.getDate()} de ${MESES_LARGO[d.getMonth()]}`}</p></div></header>
    ${globo ? `<button type="button" class="globo" data-act="avisos">${globo}</button>` : ''}`;
}

export function abrirAvisos(alCambiar) {
  const fila = (x, k) => {
    const dentro = `<span class="av-ic">${ic(x.ic)}</span><span class="av-t"><b>${esc(x.t)}</b><small>${esc(x.sub)}</small></span><u>${esc(x.acc)}</u>`;
    return `<li><button type="button" class="aviso" data-act="ir" data-k="${k}">${dentro}</button></li>`;
  };
  let todos = [];
  const html = () => {
    const a = avisosDe(), r = a.resumen;
    todos = [...a.hacer, ...a.saber];
    lsSet(clave(), { dia: todayIso(), ids: contables(a).map(x => x.id) });
    return `<button type="button" class="av-sem" data-act="semana"><span><b>¿Cómo nos fue?</b>${r.num ? `<strong>${esc(r.num)}</strong>` : ''}<small>${esc(r.txt)}</small><em>Ver el resumen</em></span>${mascota('abuela', { pose: 'cabeza', expr: 'guiño' })}</button>
      ${a.hacer.length ? `<h2>Por hacer</h2><ul class="avs">${a.hacer.map((x, k) => fila(x, k)).join('')}</ul>` : '<h2>No hay nada pendiente</h2><p class="muted">Todo va al día. Yo te aviso si sale algo.</p>'}
      ${a.saber.length ? `<h2>Para que sepas</h2><ul class="avs">${a.saber.map((x, k) => fila(x, a.hacer.length + k)).join('')}</ul>` : ''}`;
  };
  const s = openSheet({ title: 'Avisos de la abuela', cls: 'avisos', body: html(), onClose: () => alCambiar?.() });
  s.el.querySelector('.sheet-head').insertAdjacentHTML('afterbegin', mascota('abuela', { pose: 'cabeza', expr: 'platicando' }));
  s.el.querySelector('.sheet-head h2').textContent = 'Te cuento';
  const luego = fn => { s.close(); setTimeout(fn, 260); };
  onAct(s.el, {
    semana: () => luego(() => abrirHistoria()),
    ir: d => {
      const x = todos[+d.k];
      if (!x) return;
      if (x.ped) luego(() => abrirPedido(x.ped));
      else if (x.tienda) luego(() => abrirCliente(x.tienda));
      else { if (x.ruta) window.dispatchEvent(new Event('lm-ruta')); luego(() => { location.hash = x.href; }); }
    },
  });
}
