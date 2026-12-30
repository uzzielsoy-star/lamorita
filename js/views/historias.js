// "¿Cómo nos fue?": la semana contada por la abuela lamorita, en pantallas tipo historia (una por dato, se pasan tocando).
import {
  S, reparto, semanas, todosPedidos, fechaCuenta, prodMap, nombreCliente, nombreMiembro, porCobrar, porPagar,
  listaResurtir, planSemana, recetaMap, tandasPara, COCINA, nombreCocina,
} from '../store.js';
import { esc, money, money0, fmtNum, pct, semanaDe, semanaActual, fmtRango, semanasDelAnio, lsGet, lsSet, waLink } from '../util.js';
import { mascota } from '../mascota.js';
import { contarTodo, confeti, sinMovimiento } from '../animaciones.js';
import { ic } from '../icons.js';

const DUR = 6500;
const claveVista = (me, w) => `lm-hist-${w.anio}-${w.sem}-${me.email || ''}`;
const kg = g => `${fmtNum(g / 1000, g < 10000 ? 1 : 0)} kg`;
const plural = (n, a, b) => `${fmtNum(n)} ${n === 1 ? a : b}`;
const anterior = ({ anio, sem }) => (sem > 1 ? { anio, sem: sem - 1 } : { anio: anio - 1, sem: semanasDelAnio(anio - 1) });

// La semana que se cuenta: la pasada; si no hubo nada, la última con ventas.
export function semanaHistoria() {
  let w = anterior(semanaActual());
  for (let i = 0; i < 60; i++) {
    if (reparto(w.anio, w.sem).pedidos > 0 || horneadasDe(w).length) return w;
    w = anterior(w);
  }
  return anterior(semanaActual());
}
const horneadasDe = w => S.produccion.filter(h => h.fecha && h.recetaId && (({ anio, sem }) => anio === w.anio && sem === w.sem)(semanaDe(h.fecha)));
const pedidosDe = w => todosPedidos().filter(p => {
  const f = p.estatus === 'VENDIDO' ? fechaCuenta(p) : null;
  if (!f) return false;
  const x = semanaDe(f);
  return x.anio === w.anio && x.sem === w.sem;
});
function estrella(ps) {
  const pm = prodMap(), m = new Map();
  for (const p of ps) for (const i of p.items) {
    const pr = pm.get(i.productoId);
    if (pr) m.set(pr.nombre, (m.get(pr.nombre) || 0) + (+i.cant || 0));
  }
  return [...m].sort((a, b) => b[1] - a[1])[0] || null;
}
const esRecord = (w, valor, campo) => {
  if (!(valor > 0)) return false;
  for (const [sem] of semanas(w.anio)) if (sem !== w.sem && reparto(w.anio, sem)[campo] >= valor) return false;
  return [...semanas(w.anio).keys()].length >= 4;
};
const flecha = (a, b) => (b > 0 ? `${a >= b ? '▲' : '▼'} ${pct(Math.abs(a - b) / b)} ${a >= b ? 'más' : 'menos'} que la semana anterior` : '');

function pantallas(me, w) {
  const r = reparto(w.anio, w.sem), wp = anterior(w), rp = reparto(wp.anio, wp.sem);
  const ps = pedidosDe(w);
  const nombre = (me.nombre || '').split(' ')[0];
  const out = [];
  const add = x => out.push(x);
  add({ fondo: 'crema', quien: 'abuela', pose: 'plato', expr: 'platicando', dice: `¡Hola, ${esc(nombre || 'corazón')}! Vente, siéntate. Te cuento cómo nos fue en la semana.`, num: `Semana ${w.sem}`, lbl: fmtRango(w.anio, w.sem) });

  if (me.admin) {
    const rec = esRecord(w, r.venta, 'venta');
    add({
      fondo: rec ? 'morado' : 'crema', quien: rec ? 'nieta' : 'abuela', pose: 'abrazo', expr: r.venta >= rp.venta ? 'sonrisa' : 'consejo', fiesta: rec,
      dice: rec ? '¡Ay, mijo! ¡La mejor semana del año!' : r.venta >= rp.venta ? 'Se vendió bonito, ¿eh?' : 'Estuvo más tranquila, pero ahí vamos.',
      num: money(r.venta), lbl: `${plural(r.pedidos, 'venta', 'ventas')}, ${kg(r.kilos * 1000)} de galleta`, extra: flecha(r.venta, rp.venta),
    });
    add({
      fondo: 'crema', quien: 'abuela', pose: 'cabeza', expr: 'consejo', dice: 'Y así se repartió lo que ganamos:', num: money(r.ganancia), lbl: `de ganancia (${pct(r.margen)} de lo vendido)`,
      barras: [['Cocina', r.cocina], ['Vendedores', r.vendedores], ['Negocio', Math.max(0, r.negocio)]],
    });
    const vend = Object.values(r.personas).filter(p => p.venta > 0).sort((a, b) => b.venta - a.venta);
    const est = estrella(ps);
    if (vend.length > 1 || est) add({
      fondo: 'morado', quien: 'nieto', dice: vend.length > 1 ? `Esta semana se lució ${esc(nombreMiembro(vend[0].id).split(' ')[0])}.` : 'La que más pidieron:',
      num: vend.length > 1 ? money(vend[0].venta) : esc(est[0]), lbl: vend.length > 1 ? `vendió ${plural(vend[0].pedidos, 'venta', 'ventas')}${est ? `. La más pedida: ${esc(est[0])}` : ''}` : `${fmtNum(est[1])} vendidas`,
    });
    const cobrar = todosPedidos().filter(porCobrar).reduce((a, p) => a + (+p.total || 0), 0);
    const pagar = Object.values(porPagar()).reduce((a, x) => a + Math.max(0, x.monto), 0);
    if (cobrar > 0 || pagar > 0) add({
      fondo: 'crema', quien: 'abuela', pose: 'ay', expr: 'sorpresa', dice: '¡Ay, mijo! No se te olvide lo pendiente.',
      num: money(cobrar), lbl: 'por cobrar en consignaciones y créditos', extra: pagar > 0 ? `y ${money(pagar)} de sueldos por pagar` : '',
    });
  }

  if (me.vende && !me.admin) {
    const mio = r.personas[me.miembroId] || { venta: 0, total: 0, pedidos: 0 };
    const mioAnt = rp.personas[me.miembroId] || { venta: 0 };
    const mias = ps.filter(p => p.vendedorId === me.miembroId);
    if (mio.venta > 0) {
      const sube = mio.venta >= mioAnt.venta;
      add({
        fondo: sube ? 'morado' : 'crema', quien: sube ? 'nieta' : 'abuela', pose: 'abrazo', expr: 'consejo', fiesta: sube && mioAnt.venta > 0,
        dice: sube ? '¡Eso, corazón! Vendiste más que la semana pasada.' : 'No te apures, la otra semana sale mejor.',
        num: money(mio.venta), lbl: `en ${plural(mio.pedidos, 'venta', 'ventas')}`, extra: flecha(mio.venta, mioAnt.venta),
      });
      const tiendas = new Map();
      for (const p of mias) tiendas.set(p.clienteId, (tiendas.get(p.clienteId) || 0) + (+p.total || 0));
      const top = [...tiendas].sort((a, b) => b[1] - a[1])[0];
      if (top) add({ fondo: 'crema', quien: 'nieto', dice: `Tu mejor tienda fue ${esc(nombreCliente(top[0]))}.`, num: money(top[1]), lbl: `visitaste ${plural(tiendas.size, 'tienda', 'tiendas')} en total` });
      add({ fondo: 'morado', quien: 'abuela', pose: 'abrazo', expr: 'sonrisa', dice: 'Y esto es lo que te ganaste, mijo. ¡Bien merecido!', num: money(mio.total), lbl: mio.sueldo ? `${money(mio.comision)} de tu parte más ${money(mio.sueldo)} de sueldo` : 'tu parte de la ganancia de lo que vendiste' });
    } else if (!me.cocina) {
      add({ fondo: 'crema', quien: 'abuela', pose: 'cabeza', expr: 'consejo', dice: 'Esta semana no hubo ventas tuyas. ¡A darle, que las tiendas te esperan!', num: money0(0), lbl: 'vendido' });
    }
    const extranan = listaResurtir().filter(x => x.estado === 'toca').slice(0, 3);
    if (extranan.length && !me.cocina) add({ fondo: 'crema', quien: 'chiquita', dice: `Estas tiendas ya te extrañan: ${esc(extranan.map(x => x.c.nombre).join(', '))}.`, num: plural(listaResurtir().filter(x => x.estado === 'toca').length, 'tienda', 'tiendas'), lbl: 'tocan resurtir' });
  }

  if (me.cocina) {
    const hs = horneadasDe(w);
    const porReceta = new Map();
    let gramos = 0;
    for (const h of hs) {
      porReceta.set(h.recetaId, (porReceta.get(h.recetaId) || 0) + (+h.tandas || 0));
      gramos += (+h.tandas || 0) * (+h.rindeGramos || +recetaMap().get(h.recetaId)?.rindeGramos || 0);
    }
    const tandas = [...porReceta.values()].reduce((a, b) => a + b, 0);
    if (tandas > 0) add({
      fondo: 'crema', quien: 'chiquita', dice: '¡Qué rico olía la cocina! Mira todo lo que horneaste:',
      num: `${fmtNum(tandas, 1)} ${tandas === 1 ? 'tanda' : 'tandas'}`, lbl: `unos ${kg(gramos)}: ${esc([...porReceta].map(([id, t]) => `${fmtNum(t, 1)} de ${recetaMap().get(id)?.nombre || 'receta'}`).join(', '))}`,
    });
    else add({ fondo: 'crema', quien: 'abuela', pose: 'cabeza', expr: 'consejo', dice: 'Esta semana no anotaste horneadas, mija. Anótalas en Cocina para que cuadren los ingredientes.', num: '0 tandas', lbl: 'registradas' });
    const est = estrella(ps);
    add({ fondo: 'morado', quien: 'nieta', dice: 'Y así se fueron tus galletas:', num: kg(r.kilos * 1000), lbl: `vendidos en ${plural(r.pedidos, 'venta', 'ventas')}${est ? `. La más pedida: ${esc(est[0])}` : ''}` });
    add({ fondo: 'crema', quien: 'abuela', pose: 'abrazo', expr: 'sonrisa', dice: 'Esto te toca por tu cocina. ¡Gracias, mija!', num: money(r.cocina), lbl: `${pct(1 - r.cfg.pctVendedores)} de los sueldos de la semana` });
    const plan = planSemana(7).map(f => ({ ...f, r: recetaMap().get(f.recetaId) })).filter(f => f.r && f.gramos > 0);
    if (plan.length) add({
      fondo: 'morado', quien: 'abuela', pose: 'plato', expr: 'platicando', dice: 'Para estos días ve preparando:',
      num: plan.map(f => `${tandasPara(f.gramos, f.r)}`).join(' + ') + ' tandas', lbl: esc(plan.map(f => `${tandasPara(f.gramos, f.r)} de ${f.r.nombre}`).join(', ')),
    });
  }

  add({ fondo: 'morado', fin: true, dice: me.cocina && !me.vende ? '¡A seguir horneando con cariño!' : '¡A seguir con cariño, que las galletas no se venden solas!', num: '', lbl: '' });
  return { lista: out, r, w };
}

function textoCompartir(me, w, lista) {
  const lin = lista.filter(x => x.num && !x.fin).slice(1).map(x => `• ${x.num.replace(/<[^>]+>/g, '')} ${x.lbl.replace(/<[^>]+>/g, '')}`);
  return `lamorita, semana ${w.sem} (${fmtRango(w.anio, w.sem)})\n${lin.join('\n')}`;
}

export function abrirHistoria({ w = semanaHistoria() } = {}) {
  const me = S.me;
  if (!me) return;
  lsSet(claveVista(me, w), true);
  const { lista } = pantallas(me, w);
  let i = 0, t0 = 0, pausa = false, quedan = DUR, raf = 0, cerrada = false;
  const el = document.createElement('div');
  el.className = 'historia';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-label', `Cómo nos fue en la semana ${w.sem}`);
  el.innerHTML = `<div class="h-caja"><div class="h-barras">${lista.map(() => '<i><b></b></i>').join('')}</div>
    <div class="h-top"><span>lamorita · semana ${w.sem}</span><button class="h-x" type="button" aria-label="Cerrar">${ic('x')}</button></div>
    <div class="h-pant" aria-live="polite"></div>
    <button class="h-zona h-atras" type="button" aria-label="Anterior"></button><button class="h-zona h-sig" type="button" aria-label="Siguiente"></button></div>`;
  document.body.appendChild(el);
  document.body.classList.add('con-historia');
  const pant = el.querySelector('.h-pant');
  const barras = [...el.querySelectorAll('.h-barras b')];

  function pintar() {
    const x = lista[i];
    el.dataset.fondo = x.fondo;
    barras.forEach((b, k) => { b.style.width = k < i ? '100%' : '0%'; });
    const fig = x.fin
      ? `<div class="h-familia">${mascota('nieto', { cls: 'f1' })}${mascota('abuela', { pose: 'abrazo', expr: 'sonrisa', cls: 'f2' })}${mascota('nieta', { cls: 'f3' })}</div>`
      : mascota(x.quien, { pose: x.pose, expr: x.expr, cls: 'h-masc' });
    const max = x.barras ? Math.max(...x.barras.map(b => b[1]), 1) : 1;
    pant.innerHTML = `<div class="h-globo">${x.dice}</div>${fig}
      ${x.num ? `<p class="h-num" data-contar>${x.num}</p>` : ''}${x.lbl ? `<p class="h-lbl">${x.lbl}</p>` : ''}${x.extra ? `<p class="h-extra">${esc(x.extra)}</p>` : ''}
      ${x.barras ? `<div class="h-rep">${x.barras.map(([n, v]) => `<div><span>${esc(n)}</span><i><b style="--w:${(v / max) * 100}%"></b></i><strong>${money0(v)}</strong></div>`).join('')}</div>` : ''}
      ${x.fin ? `<div class="h-acc"><a class="btn soft" href="${waLink('', textoCompartir(me, w, lista))}" target="_blank" rel="noopener">${ic('chat')} Compartir por WhatsApp</a><button class="btn primary" type="button" data-cerrar>Listo</button></div>` : ''}`;
    pant.classList.remove('entra'); void pant.offsetWidth; pant.classList.add('entra');
    contarTodo(pant);
    if (x.fiesta) setTimeout(() => confeti({ dentro: el }), 350);
    pant.querySelector('[data-cerrar]')?.addEventListener('click', cerrar);
    quedan = DUR; t0 = performance.now();
  }
  function tick(t) {
    if (cerrada) return;
    if (!pausa) {
      const k = Math.min(1, 1 - (quedan - (t - t0)) / DUR);
      barras[i].style.width = `${k * 100}%`;
      if (k >= 1) { if (i < lista.length - 1) { i++; pintar(); } else { barras[i].style.width = '100%'; pausa = true; } }
    }
    raf = requestAnimationFrame(tick);
  }
  const ir = d => { const n = i + d; if (n < 0) { pintar(); return; } if (n >= lista.length) { cerrar(); return; } i = n; pausa = false; pintar(); };
  function cerrar() {
    if (cerrada) return;
    cerrada = true;
    cancelAnimationFrame(raf);
    el.classList.add('sale');
    document.body.classList.remove('con-historia');
    document.removeEventListener('keydown', teclas);
    setTimeout(() => el.remove(), sinMovimiento() ? 0 : 220);
  }
  const teclas = e => { if (e.key === 'Escape') cerrar(); else if (e.key === 'ArrowRight') ir(1); else if (e.key === 'ArrowLeft') ir(-1); };
  document.addEventListener('keydown', teclas);
  el.querySelector('.h-x').onclick = cerrar;
  // Mantener presionado pausa; un toque normal avanza o regresa.
  let apretado = 0;
  const zonas = el.querySelectorAll('.h-zona');
  zonas.forEach(z => {
    z.addEventListener('pointerdown', () => { apretado = performance.now(); if (!pausa) { quedan -= performance.now() - t0; pausa = true; el.classList.add('pausa'); } });
    z.addEventListener('pointerup', () => {
      const largo = performance.now() - apretado > 300;
      el.classList.remove('pausa');
      if (largo) { if (i < lista.length - 1) { pausa = false; t0 = performance.now(); } return; }
      ir(z.classList.contains('h-atras') ? -1 : 1);
    });
  });
  pintar();
  raf = requestAnimationFrame(tick);
}

// Lo que la abuela dice de la semana en sus avisos. Es nuevo mientras no se haya abierto.
export function resumenSemana() {
  const me = S.me, w = semanaHistoria(), r = reparto(w.anio, w.sem), p = anterior(semanaActual());
  const num = me.admin ? r.venta : me.vende ? r.personas[me.miembroId]?.venta || 0 : 0;
  const rec = me.admin && esRecord(w, r.venta, 'venta');
  return {
    id: `sem-${w.anio}-${w.sem}`, nuevo: w.anio === p.anio && w.sem === p.sem && !lsGet(claveVista(me, w)),
    num: num > 0 ? money0(num) : '', txt: `${fmtRango(w.anio, w.sem)}.${rec ? ' Es la mejor semana del año.' : num > 0 && !me.admin ? ' Es lo que vendiste tú.' : ''}`,
  };
}

// Tarjeta para abrirla cuando quieran (Cuentas y Mi pago). En el inicio la da la abuela en sus avisos.
export function tarjetaHistoria() {
  const w = semanaHistoria();
  const vista = S.me && lsGet(claveVista(S.me, w));
  return `<button type="button" class="card h-tarjeta${vista ? ' vista' : ''}" data-historia>
    <span class="h-anillo">${mascota('abuela', { pose: 'cabeza', expr: 'platicando' })}</span>
    <span class="h-t"><b>¿Cómo nos fue?</b><small>La abuela te cuenta la semana ${w.sem} (${fmtRango(w.anio, w.sem)})</small></span>${ic('next')}</button>`;
}
document.addEventListener('click', e => { if (e.target.closest('[data-historia]')) abrirHistoria(); });
