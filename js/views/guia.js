// Guía de primeros pasos: sale la primera vez que cada persona entra (según lo que puede hacer) y se puede volver a ver en Más.
import { S, pctComisionGeneral, pctCocina } from '../store.js';
import { esc, lsGet, lsSet, pct } from '../util.js';
import { openSheet, onAct } from '../ui.js';
import { ic } from '../icons.js';
import { mascota } from '../mascota.js';

const claveGuia = me => `lm-guia-v2-${me.admin ? 'a' : ''}${me.vende ? 'v' : ''}${me.cocina ? 'c' : ''}-${me.email || ''}`;

function pasosDe(me) {
  const P = [];
  const nombre = (me.nombre || '').split(' ')[0];
  const cocinaSola = me.cocina && !me.admin;
  P.push({
    masc: ['abuela', { pose: 'plato', expr: 'platicando' }], ic: 'store', t: `¡Hola${nombre ? `, ${nombre}` : ''}!`,
    p: 'Esta es la app de La Morita para registrar ventas, visitar tiendas y llevar la cocina. Te enseñamos lo básico en un minuto.',
    l: ['Abajo están las secciones (a la izquierda, en tablet y computadora); toca una para cambiar.', 'La abuela, junto a tu nombre, te avisa lo que falta y te cuenta cómo les fue en la semana.', 'En "Más" (las tres rayitas) están tu cuenta, los productos, la impresora y esta guía.', 'Lo que guardas le llega al resto del equipo.'],
  });
  if (cocinaSola) {
    P.push({
      ic: 'chef', t: 'Tu cocina',
      p: 'En Cocina ves lo que hay que preparar y cuántas tandas hacer.',
      l: ['"Por preparar": los pedidos por entregar y los kilos que piden.', '"Plan de los próximos 7 días": cuántas tandas de canela y de nuez conviene hacer.', 'Cuando un pedido esté listo, márcalo para que quien lo entrega sepa.'],
    });
    P.push({
      ic: 'flame', t: 'Anota cada horneada',
      p: 'Toca "Registrar horneada": elige la receta (canela o nuez) y cuántas tandas hiciste.',
      l: ['Los ingredientes se restan solos del inventario.', 'Si quieres, anota cómo lo empacaste: bolsas, medios kilos o kilos.', '"Según los pedidos" lo llena por ti.'],
    });
    P.push({
      ic: 'cart', t: 'Compras e insumos',
      p: 'Cada vez que compres ingredientes, anótalo en Más > Compras. Así sabemos cuánto hay y cuánto cuesta.',
      l: ['En Insumos toca uno para ver cuánto queda.', 'Si no cuadra con lo que ves en la cocina, cuéntalo y corrígelo ahí.'],
    });
  }
  if (me.admin || me.vende) {
    P.push({
      ic: 'plus', t: 'Registrar una venta',
      p: 'Toca el botón morado "Vender". Todo está en una pantalla, con lo más común ya puesto.',
      l: ['Toca cuántas bolsas se llevan: 5, 10, 15, 20 o 30. Para otra cantidad o un precio especial, toca el número.', 'La tienda más cercana ya sale elegida. Si no es esa, toca "Cambiar".', 'Ya viene en efectivo. Toca "Efectivo" si es transferencia, a deber, pedido o consignación.'],
    });
    P.push({
      ic: 'receipt', t: 'Estatus y cobros',
      p: 'Abre una venta para ver su nota y sus botones.',
      l: ['Por entregar: cuando la entregues, toca "Marcar entregado".', 'Consignación: en la siguiente visita toca "Liquidar" y anota lo que quedó.', 'Crédito: cuenta para sueldos hasta que tocas "Marcar cobrado".', 'Manda la nota por WhatsApp o imprime el ticket.'],
    });
    if (!cocinaSola) P.push({
      ic: 'nav', t: 'A quién visitar',
      p: 'En Tiendas, "Resurtir" te dice qué tiendas ya tocan según cada cuánto compran.',
      l: ['"Ruta" las ordena para dar la vuelta más corta y la abre en Google Maps.', '"Avisar" manda un WhatsApp a la tienda antes de llegar.'],
    });
  }
  if (me.admin) {
    P.push({
      ic: 'chart', t: 'Tus cuentas',
      p: 'En Cuentas ves la venta de cada semana y a dónde va el dinero, igual que tu hoja CALCULAR.',
      l: [`Sueldos: ${pct(S.config.pctSueldos)} de la ganancia; cocina ${pct(pctCocina())} y vendedores ${pct(pctComisionGeneral())} de lo que vende cada uno.`, 'Cuando pagues, toca "Pagar" para que la semana quede saldada.', 'En Más (arriba): cocina, equipo, productos y precios, compras, impresora y respaldo.'],
    });
  } else if (me.vende || me.cocina) {
    P.push({
      ic: 'coins', t: 'Tu pago',
      p: 'En "Mi pago" ves cuánto te toca esta semana y lo que está pendiente de pagarte.',
      l: [me.vende ? 'Vendiendo: tu parte de la ganancia de lo que vendes.' : '', me.cocina ? 'Cocina: tu parte de la ganancia de todas las ventas.' : '', 'Se actualiza solo con cada venta.'].filter(Boolean),
    });
  }
  P.push({
    masc: ['nieta'], ic: 'cloud', t: 'Funciona sin señal',
    p: 'Si no hay internet, sigue registrando: la app guarda todo y lo sube cuando vuelve la señal.',
    l: ['Arriba verás "Sin señal" mientras tanto.', 'Esta guía la puedes volver a ver en Más > Guía de primeros pasos.'],
  });
  return P;
}

export function mostrarGuia({ forzar = false } = {}) {
  const me = S.me;
  if (!me) return;
  const key = claveGuia(me);
  if (!forzar && lsGet(key)) return false;
  const pasos = pasosDe(me);
  let i = 0;
  const s = openSheet({ title: 'Primeros pasos', cls: 'guia', onClose: () => lsSet(key, true) });
  function render() {
    const x = pasos[i];
    s.body.innerHTML = `<div class="guia-paso">
      ${x.masc ? mascota(x.masc[0], { ...(x.masc[1] || {}), cls: 'guia-masc pop' }) : `<div class="guia-ic" aria-hidden="true">${ic(x.ic)}</div>`}
      <p class="guia-n">${i + 1} de ${pasos.length}</p>
      <h2>${esc(x.t)}</h2>
      <p class="guia-p">${esc(x.p)}</p>
      ${x.l?.length ? `<ul class="guia-l">${x.l.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
      <div class="guia-dots" aria-hidden="true">${pasos.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</div>
    </div>`;
    const ult = i === pasos.length - 1;
    s.setFoot(`<div class="guia-foot">${i ? '<button class="btn soft" data-act="atras">Atrás</button>' : '<button class="btn ghost" data-act="saltar">Saltar</button>'}
      <button class="btn primary" data-act="sig">${ult ? 'Empezar' : 'Siguiente'}</button></div>`);
  }
  onAct(s.el, {
    sig: () => { if (i < pasos.length - 1) { i++; render(); } else { lsSet(key, true); s.close(); } },
    atras: () => { if (i) { i--; render(); } },
    saltar: () => { lsSet(key, true); s.close(); },
  });
  render();
  return true;
}
