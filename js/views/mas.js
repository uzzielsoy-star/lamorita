// Más: cuenta, productos, recetas y precios, compras, insumos, equipo, pagos de sueldos, ajustes y respaldos.
import {
  S, SABORES, ESQUEMAS, CATEGORIAS, guardarProducto, guardarReceta, guardarCompra, borrarCompra, guardarTicket, leerTicket, borrar,
  guardarMiembro, guardarConfig, importar, respaldo, csvVentas, archivarAnio, deudasSemana, nombrePersona, insMap, costoTanda,
  productosActivos, precioVendedor, compraParaVender, idClienteDe, cliMap, costoCalculado, lineasDe, categoriaDe, guardarInsumo, pctCocina, condiciones, condicionEn, pctDeCondicion, pctComisionGeneral, reparto, sumaReparto,
  historialCon, sePuedeCerrar, abierta,
} from '../store.js';
import { abrirImpresora } from './impresora.js';
import { abrirFormPedido } from './pedido.js';
import { mostrarGuia } from './guia.js';
import { onAct, openSheet, toast, field, check, seg, bindSeg, segVal, pill, empty, confirmar } from '../ui.js';
import { esc, money, money0, fmtNum, pct, fmtFecha, todayIso, toLocalIso, MESES_LARGO, semanaActual } from '../util.js';
import { ic } from '../icons.js';
import { htmlInsumos, accionesInsumos } from './cocina.js';
import { abrirRegistrarPago, textoSemanas } from './panel.js';
import { cambiarRol, cerrarSesion, tabsDe, temaActual, ponerTema } from '../app.js';
import { VERSION, FECHA_VERSION } from '../version.js';

const sabor = p => (p?.sabor === 'nuez' ? 'nuez' : p?.sabor === 'canela' ? 'canela' : 'otro');
const head = (titulo, sub = '', extra = '', volver = true) => `<div class="page-head${volver ? ' with-back' : ''}">${volver ? `<a class="icon-btn" href="#mas" aria-label="Volver a Más">${ic('back')}</a>` : ''}<div><h1>${esc(titulo)}</h1>${sub ? `<p class="sub">${sub}</p>` : ''}</div>${extra}</div>`;
const fmtCant = (n, u = '') => `${fmtNum(n, Math.abs(n) < 1 ? 3 : 2)}${u ? ` ${u}` : ''}`;
// "1/70" o "0.5"
const num = v => { const t = String(v ?? '').trim().replace(',', '.'); const m = t.match(/^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/); return m ? +m[1] / +m[2] : t === '' ? NaN : +t; };

function descargar(nombre, contenido, tipo) {
  if (S.mode === 'demo') { toast('En la vista previa no se pueden descargar archivos; en la app publicada sí.'); return; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([contenido], { type: tipo }));
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}
// Foto del ticket: se achica a ~1100 px en JPEG para que quepa en la base de datos del plan gratis.
function comprimirImagen(file, max = 1100, calidad = 0.6) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      res(c.toDataURL('image/jpeg', calidad));
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('No se pudo leer la foto.')); };
    img.src = url;
  });
}

// ---------------------------------------------------------------- menú
export const vistaMas = {
  mount(el) {
    this.el = el;
    el.innerHTML = '<div class="page ancha"><div class="page-head"><h1>Más</h1></div><div id="m-body"></div></div>';
    bindSeg(el, (n, v) => { if (n === 'tema') ponerTema(v); });
    onAct(el, {
      salir: () => cerrarSesion(),
      impresora: () => abrirImpresora(),
      guia: () => mostrarGuia({ forzar: true }),
      rol: d => cambiarRol(d.rol),
      reiniciar: async () => {
        if (await confirmar({ titulo: 'Reiniciar la vista previa', texto: 'Se borran los cambios que hiciste aquí y se vuelven a cargar los datos de ejemplo.', ok: 'Reiniciar', peligro: true })) {
          S.reiniciarDemo?.();
        }
      },
    });
    this.update();
  },
  update() {
    const me = S.me;
    const roles = [me.admin && 'Administra', me.vende && 'Vende', me.cocina && 'Cocina'].filter(Boolean);
    const enBarra = new Set(tabsDe(me).map(t => t[0])); // lo que ya está abajo no se repite aquí
    const items = [
      (me.admin || me.vende) && !enBarra.has('ventas') && ['ventas', 'receipt', 'Ventas', 'Lo que has vendido'],
      (me.admin || me.vende) && !enBarra.has('clientes') && ['clientes', 'store', 'Tiendas', 'A quién toca visitar, ruta y mapa'],
      me.admin && ['cocina', 'chef', 'Cocina', 'Pedidos por preparar, horneadas e insumos'],
      ['productos', 'tag', 'Productos, recetas y precios', me.admin ? 'Costos, recetas, menudeo y mayoreo' : 'Lista de precios'],
      (me.admin || me.cocina) && ['compras', 'cart', 'Compras', 'Ingredientes, empaque y otros gastos'],
      (me.admin || me.cocina) && !enBarra.has('insumos') && ['insumos', 'box', 'Insumos', 'Lo que hay en la cocina'],
      me.admin && ['equipo', 'users', 'Equipo', 'Quién entra, qué ve y cómo se le paga'],
      me.admin && ['pagos', 'coins', 'Pagos de sueldos', 'Historial de pagos'],
      me.admin && ['ajustes', 'gear', 'Ajustes y respaldo', 'Porcentajes, importar y exportar'],
    ].filter(Boolean);
    this.el.querySelector('#m-body').innerHTML = `
      <section class="card cuenta">
        <span class="avatar">${esc((me.nombre || me.email || '?').slice(0, 1).toUpperCase())}</span>
        <span class="row-main"><b>${esc(me.nombre || 'Sin nombre')}</b><small>${esc(me.email || '')}</small><span class="roles">${roles.map(r => pill('mute', r)).join('')}</span></span>
        ${S.mode !== 'demo' ? `<button class="btn soft sm" data-act="salir">${ic('logout')} Salir</button>` : ''}
      </section>
      ${S.mode === 'demo' ? `<section class="card demo-card"><h2>Ver la app como</h2>
        <p class="muted small">Así la ve cada persona según su permiso. Las tiendas, ventas y personas de aquí son inventadas.</p>
        <div class="chips">${Object.entries(S.rolesDemo || {}).map(([k, p]) => `<button type="button" class="chip${S.rolDemo === k ? ' on' : ''}" data-act="rol" data-rol="${k}" aria-pressed="${S.rolDemo === k}">${esc(p.etiqueta)}</button>`).join('')}</div>
        <button class="btn ghost sm" data-act="reiniciar">${ic('refresh')} Reiniciar vista previa</button></section>` : ''}
      <ul class="menu">${items.map(([href, icon, t, sub]) => `<li><a href="#${href}" class="row">${ic(icon, 'menu-ic')}<span class="row-main"><b>${esc(t)}</b><small>${esc(sub)}</small></span>${ic('next', 'chev')}</a></li>`).join('')}
        <li><button type="button" class="row" data-act="guia">${ic('flag', 'menu-ic')}<span class="row-main"><b>Guía de primeros pasos</b><small>Lo básico de la app, en un minuto</small></span>${ic('next', 'chev')}</button></li>
        <li><button type="button" class="row" data-act="impresora">${ic('print', 'menu-ic')}<span class="row-main"><b>Impresora de tickets</b><small>Conectar e imprimir notas para la tienda</small></span>${ic('next', 'chev')}</button></li></ul>
      <section class="card"><div class="fv-row"><span class="fv-label">Colores de la app</span>${seg('tema', [['auto', 'Automático'], ['light', 'Claro'], ['dark', 'Oscuro']], temaActual(), 'lleno')}</div></section>
      <p class="muted small center">La Morita, galletas caseras. Versión ${VERSION}, ${FECHA_VERSION}.</p>`;
  },
};

// ---------------------------------------------------------------- productos y recetas
export const vistaProductos = {
  mount(el) {
    this.el = el;
    el.innerHTML = `<div class="page ancha">${head('Productos y precios', '', S.me.admin ? `<button class="btn primary sm" data-act="nuevo">${ic('plus')} Nuevo</button>` : '')}
      <div id="pr-body"></div>${S.me.admin ? '<section class="card" id="pr-rec"></section>' : ''}</div>`;
    onAct(el, {
      nuevo: () => abrirProducto({}),
      ver: d => S.me.admin && abrirProducto(S.productos.find(p => p.id === d.id)),
      receta: d => abrirReceta(S.recetas.find(r => r.id === d.id) || {}),
      nuevaReceta: () => abrirReceta({}),
    });
    this.update();
  },
  update() {
    const admin = S.me.admin;
    const xs = S.productos;
    this.el.querySelector('#pr-body').innerHTML = xs.length ? `<ul class="list prods">${xs.map(p => {
      const mm = p.precios?.MENUDEO || 0, my = p.precios?.MAYOREO || 0;
      const calc = admin ? costoCalculado(p) : null;
      const difiere = calc && Math.abs(calc.total - (+p.costo || 0)) > Math.max(0.05, (+p.costo || 0) * 0.03);
      return `<li><button class="row${p.activo === false ? ' off' : ''}" data-act="ver" data-id="${esc(p.id)}"${admin ? '' : ' tabindex="-1"'}>
        <span class="row-main"><b><i class="dot ${sabor(p)}"></i>${esc(p.nombre)}</b>
        <small>Menudeo ${money(mm)}, mayoreo ${money(my)}${admin ? `, vendedor ${money(precioVendedor(p))}` : ''}${p.gramos ? `, ${fmtNum(p.gramos)} g` : ''}${p.activo === false ? ', inactivo' : ''}</small>
        ${admin ? `<small>Costo ${money(p.costo)}${calc ? `; con tus compras ${difiere ? '<b class="warn-t">' : ''}${money(calc.total)}${difiere ? '</b>' : ''}` : ''}, margen ${pct(mm ? (mm - p.costo) / mm : 0)} menudeo, ${pct(my ? (my - p.costo) / my : 0)} mayoreo</small>` : ''}</span>
        ${admin ? ic('next', 'chev') : ''}</button></li>`;
    }).join('')}</ul>` : empty('Aún no hay productos.');
    const rec = this.el.querySelector('#pr-rec');
    if (rec) {
      rec.innerHTML = `<div class="sec-h"><h2>Recetas</h2><button class="btn soft sm" data-act="nuevaReceta">${ic('plus')} Nueva</button></div>
        <p class="muted small">Con la receta, cada horneada resta sus ingredientes del inventario y el costo de cada producto se calcula con tus últimas compras.</p>
        ${S.recetas.length ? `<ul class="list compact">${S.recetas.map(r => {
          const c = costoTanda(r);
          return `<li><button class="row" data-act="receta" data-id="${esc(r.id)}"><span class="row-main"><b>${esc(r.nombre)}</b><small>Rinde ${fmtNum((+r.rindeGramos || 0) / 1000, 2)} kg de galleta; la tanda cuesta ${money(c)}${+r.rindeGramos ? ` (${money((c * 100) / r.rindeGramos)} cada 100 g)` : ''}</small></span>${ic('next', 'chev')}</button></li>`;
        }).join('')}</ul>` : '<p class="muted">Aún no hay recetas.</p>'}`;
    }
  },
};

function abrirProducto(p = {}) {
  const s = openSheet({
    title: p.id ? 'Editar producto' : 'Nuevo producto', cls: 'tall',
    body: `<form class="form">
      ${field('Nombre', `<input name="nombre" value="${esc(p.nombre || '')}" required autofocus>`)}
      <div class="fv-row"><span class="fv-label">Sabor</span>${seg('sabor', Object.entries(SABORES), p.sabor || 'canela')}</div>
      <div class="grid2">${field('Peso (gramos)', `<input type="number" name="gramos" inputmode="numeric" min="0" value="${p.gramos ?? ''}">`, { hint: 'Para kilos vendidos y la receta.' })}
      ${field('Receta', `<select name="recetaId"><option value="">Sin receta</option>${S.recetas.map(r => `<option value="${esc(r.id)}"${r.id === p.recetaId ? ' selected' : ''}>${esc(r.nombre)}</option>`).join('')}</select>`)}</div>
      <div class="grid2">${field('Empaque y etiqueta', `<span class="suffix"><input type="number" name="empaque" inputmode="decimal" step="0.01" min="0" value="${p.empaque ?? ''}"><i>c/u</i></span>`, { hint: 'Bolsa, etiqueta, caja.' })}
      ${field('Costo por pieza', `<input type="number" name="costo" inputmode="decimal" step="0.01" min="0" value="${p.costo ?? ''}">`, { hint: 'El que se guarda en cada venta.' })}</div>
      <div id="pr-calc"></div>
      <div class="grid2">${field('Precio menudeo', `<input type="number" name="MENUDEO" inputmode="decimal" step="0.5" min="0" value="${p.precios?.MENUDEO ?? ''}">`)}
      ${field('Precio mayoreo', `<input type="number" name="MAYOREO" inputmode="decimal" step="0.5" min="0" value="${p.precios?.MAYOREO ?? ''}">`)}</div>
      ${field('Precio vendedor', `<input type="number" name="VENDEDOR" inputmode="decimal" step="0.5" min="0" value="${p.precios?.VENDEDOR || ''}">`, { hint: '<span id="pr-vend"></span>' })}
      <p class="muted small" id="pr-margen"></p>
      ${field('Descripción', `<input name="descripcion" value="${esc(p.descripcion || '')}">`)}
      ${field('Orden en la lista', `<input type="number" name="orden" inputmode="numeric" value="${p.orden ?? (S.productos.length + 1)}">`)}
      ${check('activo', 'Se vende actualmente', p.activo !== false, 'Si lo apagas deja de salir en la venta, pero se conserva en el historial.')}
    </form>`,
    foot: '<button class="btn primary block" data-act="ok">Guardar producto</button>',
  });
  const f = s.el.querySelector('form');
  bindSeg(f);
  const pintar = () => {
    const c = +f.costo.value || 0, a = +f.MENUDEO.value || 0, b = +f.MAYOREO.value || 0;
    const sug = precioVendedor({ costo: c, precios: { MENUDEO: a, MAYOREO: b } }), v = +f.VENDEDOR.value || sug;
    f.VENDEDOR.placeholder = sug || '';
    s.el.querySelector('#pr-vend').textContent = v && (a || b) ? `Para quien compra y revende. Vacío, se usa ${money(sug)}. Con ${money(v)}, él gana ${money(b - v)} en tienda o ${money(a - v)} directo, y a ustedes les quedan ${money(v - c)}.` : 'Para quien compra y revende.';
    s.el.querySelector('#pr-margen').textContent = c && (a || b) ? `Ganas ${money(a - c)} por pieza en menudeo (${pct(a ? (a - c) / a : 0)}) y ${money(b - c)} en mayoreo (${pct(b ? (b - c) / b : 0)}).` : '';
    const calc = costoCalculado({ recetaId: f.recetaId.value, gramos: +f.gramos.value, empaque: +f.empaque.value });
    s.el.querySelector('#pr-calc').innerHTML = calc ? `<p class="calc">Con tus últimas compras cuesta <b>${money(calc.total)}</b>: ${money(calc.ingredientes)} de ingredientes${calc.empaque ? ` y ${money(calc.empaque)} de empaque` : ''}.
      ${Math.abs(calc.total - c) >= 0.01 ? `<button type="button" class="btn soft sm" data-act="usarCalc">Usar ${money(calc.total)}</button>` : ''}</p>` : '';
  };
  f.addEventListener('input', pintar);
  f.addEventListener('change', pintar);
  f.addEventListener('submit', e => e.preventDefault());
  pintar();
  onAct(s.el, {
    usarCalc: () => { const calc = costoCalculado({ recetaId: f.recetaId.value, gramos: +f.gramos.value, empaque: +f.empaque.value }); if (calc) { f.costo.value = calc.total; pintar(); } },
    ok: () => {
      if (!f.nombre.value.trim()) { toast('Escribe el nombre del producto.', { tono: 'bad' }); return; }
      const ven = +f.VENDEDOR.value || 0;
      if (ven && ven < (+f.costo.value || 0)) { toast('El precio vendedor es menor que lo que cuesta hacerlo.', { tono: 'bad' }); return; }
      guardarProducto({
        ...p, nombre: f.nombre.value.trim(), sabor: segVal(f, 'sabor') || 'canela', gramos: f.gramos.value === '' ? null : +f.gramos.value,
        recetaId: f.recetaId.value || null, empaque: f.empaque.value === '' ? null : +f.empaque.value,
        costo: +f.costo.value || 0, precios: { MENUDEO: +f.MENUDEO.value || 0, MAYOREO: +f.MAYOREO.value || +f.MENUDEO.value || 0, ...(ven ? { VENDEDOR: ven } : {}) },
        descripcion: f.descripcion.value.trim(), orden: +f.orden.value || 99, activo: f.activo.checked,
      });
      s.close();
      toast('Producto guardado.');
    },
  });
}

function abrirReceta(r = {}) {
  const ing = (r.ingredientes || []).map(g => ({ ...g }));
  if (!ing.length) ing.push({ insumoId: '', cantidad: '' });
  const s = openSheet({ title: r.id ? r.nombre : 'Nueva receta', cls: 'tall' });
  const opciones = sel => `<option value="">Elige insumo</option>${S.insumos.map(i => `<option value="${esc(i.id)}"${i.id === sel ? ' selected' : ''}>${esc(i.nombre)}${i.unidad ? ` (${esc(i.unidad)})` : ''}</option>`).join('')}`;
  function render() {
    s.body.innerHTML = `<form class="form">
      ${field('Nombre', `<input name="nombre" value="${esc(r.nombre || '')}" placeholder="Masa de canela" required>`)}
      ${field('Rinde por tanda (gramos de galleta)', `<input type="number" name="rindeGramos" inputmode="numeric" min="1" value="${r.rindeGramos ?? ''}">`, { hint: 'Ej. si una tanda alcanza para 17 bolsas de 100 g, rinde 1700.' })}
      <span class="field-label">Ingredientes por tanda</span><span class="field-hint">Cantidad en la unidad de cada insumo; puedes escribir fracciones como 1/70.</span>
      <div class="ings">${ing.map((g, k) => { const i = insMap().get(g.insumoId); return `<div class="ing" data-k="${k}">
        <select data-k="${k}" data-f="insumoId" aria-label="Insumo">${opciones(g.insumoId)}</select>
        <input data-k="${k}" data-f="cantidad" inputmode="decimal" value="${g.cantidad === '' ? '' : esc(String(+g.cantidad))}" placeholder="0" aria-label="Cantidad${i?.unidad ? ` en ${esc(i.unidad)}` : ''}">
        <button type="button" class="icon-btn" data-act="quitarIng" data-k="${k}" aria-label="Quitar ingrediente">${ic('trash')}</button></div>`; }).join('')}</div>
      <button type="button" class="btn ghost sm" data-act="masIng">${ic('plus')} Agregar ingrediente</button>
      ${field('Otros costos por tanda', `<span class="suffix"><input type="number" name="otrosPorTanda" inputmode="decimal" step="0.5" min="0" value="${r.otrosPorTanda ?? ''}"><i>$</i></span>`, { hint: 'Gas, luz… (en tu hoja, gas $5 por tanda).' })}
      <p class="calc" id="rc-calc"></p>
    </form>`;
    calc();
  }
  const leer = () => {
    const f = s.body.querySelector('form');
    return { ...r, nombre: f.nombre.value.trim(), rindeGramos: +f.rindeGramos.value || 0, otrosPorTanda: +f.otrosPorTanda.value || 0, ingredientes: ing.filter(g => g.insumoId && num(g.cantidad) > 0).map(g => ({ insumoId: g.insumoId, cantidad: Math.round(num(g.cantidad) * 1e5) / 1e5 })) };
  };
  function calc() {
    const x = leer();
    const c = costoTanda(x);
    s.body.querySelector('#rc-calc').textContent = c ? `La tanda cuesta ${money(c)}${x.rindeGramos ? `: ${money((c * 100) / x.rindeGramos)} cada 100 g, ${money((c * 1000) / x.rindeGramos)} el kilo, sin empaque` : ''}.` : '';
  }
  s.el.addEventListener('input', e => {
    const k = e.target.dataset.k;
    if (k != null && e.target.dataset.f) { ing[k][e.target.dataset.f] = e.target.value; if (e.target.dataset.f === 'insumoId') render(); }
    calc();
  });
  s.el.addEventListener('change', e => { if (e.target.dataset.f === 'insumoId') { ing[e.target.dataset.k].insumoId = e.target.value; render(); } });
  s.setFoot(`${r.id ? `<button class="btn ghost danger-t" data-act="del">${ic('trash')} Borrar</button>` : ''}<button class="btn primary" data-act="ok">Guardar receta</button>`);
  onAct(s.el, {
    masIng: () => { ing.push({ insumoId: '', cantidad: '' }); render(); },
    quitarIng: d => { ing.splice(+d.k, 1); if (!ing.length) ing.push({ insumoId: '', cantidad: '' }); render(); },
    ok: () => {
      const x = leer();
      if (!x.nombre) { toast('Ponle nombre a la receta.', { tono: 'bad' }); return; }
      if (!(x.rindeGramos > 0)) { toast('Escribe cuántos gramos rinde una tanda.', { tono: 'bad' }); return; }
      guardarReceta(x);
      s.close();
      toast('Receta guardada.');
    },
    del: async () => {
      const usan = S.productos.filter(p => p.recetaId === r.id).map(p => p.nombre);
      if (await confirmar({ titulo: `¿Borrar ${r.nombre}?`, texto: usan.length ? `La usan: ${usan.join(', ')}. Sus horneadas dejarán de restar insumos.` : '', ok: 'Borrar', peligro: true })) { borrar('recetas', r.id); s.close(); }
    },
  });
  render();
}

// ---------------------------------------------------------------- compras
export const vistaCompras = {
  mount(el) {
    this.el = el;
    el.innerHTML = `<div class="page">${head('Compras', 'Los ingredientes que compras suben solos al inventario.', `<button class="btn primary sm" data-act="nueva">${ic('plus')} Nueva</button>`)}
      <section class="card" id="co-mes"></section><div id="co-body"></div></div>`;
    onAct(el, { nueva: () => abrirCompra({}), ver: d => abrirCompra(S.compras.find(c => c.id === d.id)) });
    this.update();
  },
  update() {
    const xs = [...S.compras].sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''));
    const mes = todayIso().slice(0, 7);
    const d = new Date();
    const mesAnt = toLocalIso(new Date(d.getFullYear(), d.getMonth() - 1, 1)).slice(0, 7);
    const porCat = {};
    let tot = 0;
    xs.filter(c => (c.fecha || '').startsWith(mes)).forEach(c => lineasDe(c).forEach(l => { const k = categoriaDe(l); porCat[k] = (porCat[k] || 0) + (+l.total || 0); tot += +l.total || 0; }));
    const totAnt = xs.filter(c => (c.fecha || '').startsWith(mesAnt)).reduce((a, c) => a + (+c.total || 0), 0);
    const cats = Object.entries(porCat).sort((a, b) => b[1] - a[1]);
    const max = cats[0]?.[1] || 1;
    this.el.querySelector('#co-mes').innerHTML = `<h2>Gasto de ${esc(MESES_LARGO[d.getMonth()])}</h2><p class="big-num">${money(tot)}</p><p class="muted small">El mes pasado: ${money(totAnt)}.</p>
      ${cats.length ? `<div class="hbars">${cats.map(([k, v]) => `<div class="hbar"><div class="hbar-t"><b>${esc(CATEGORIAS[k] || 'Sin clasificar')}</b><span>${money0(v)}</span></div><div class="hbar-track"><i style="width:${Math.max(1, (v / max) * 100)}%"></i></div></div>`).join('')}</div>` : ''}`;
    const grupos = [];
    xs.forEach(c => { const k = (c.fecha || '').slice(0, 7); let g = grupos[grupos.length - 1]; if (!g || g.k !== k) grupos.push(g = { k, xs: [] }); g.xs.push(c); });
    this.el.querySelector('#co-body').innerHTML = xs.length ? grupos.map(g => {
      const [y, m] = g.k.split('-');
      return `<section class="semana"><header class="semana-h"><span><b>${esc(MESES_LARGO[+m - 1] || 'Sin fecha')} ${esc(y || '')}</b></span><span class="semana-tot">${money(g.xs.reduce((a, c) => a + (+c.total || 0), 0))}</span></header>
        <ul class="list">${g.xs.map(c => {
          const ings = lineasDe(c).filter(l => l.insumoId).map(l => `+${fmtCant(+l.cantidad, insMap().get(l.insumoId)?.unidad)} ${insMap().get(l.insumoId)?.nombre || ''}`);
          return `<li><button class="row" data-act="ver" data-id="${esc(c.id)}"><span class="row-main"><b>${esc(c.concepto || 'Compra')}</b><small>${esc(fmtFecha(c.fecha))}${c.proveedor ? `, ${esc(c.proveedor)}` : ''}${ings.length ? `; ${esc(ings.join(', '))}` : ''}${c.conFoto ? ', con foto' : ''}</small></span><span class="row-side">${money(c.total)}</span></button></li>`;
        }).join('')}</ul></section>`;
    }).join('') : empty('Sin compras registradas.', 'Anota lo que compras: los ingredientes suben al inventario y su precio actualiza el costo de tus galletas.');
  },
};

function abrirCompra(c = {}) {
  const anterior = c.id ? c : null;
  const legado = c.id && !(Array.isArray(c.lineas) && c.lineas.length);
  const lineas = legado ? [{ tipo: 'gasto', concepto: c.concepto || '', categoria: 'otro', total: c.total || '' }]
    : (c.lineas || []).map(l => ({ ...l, tipo: l.insumoId ? 'ing' : 'gasto' }));
  if (!lineas.length) lineas.push({ tipo: 'ing', insumoId: '', cantidad: '', total: '' });
  const nuevosIns = {};
  let foto = null;
  let fotoGuardada = null;
  const provs = [...new Set(S.compras.map(x => x.proveedor).filter(Boolean))].sort();
  const s = openSheet({ title: c.id ? 'Editar compra' : 'Nueva compra', cls: 'tall' });
  const ins = id => insMap().get(id) || nuevosIns[id];
  function render() {
    const f0 = s.body.querySelector('form');
    const fecha = f0?.fecha.value || c.fecha || todayIso(), proveedor = f0?.proveedor.value ?? c.proveedor ?? '', nota = f0?.nota.value ?? c.nota ?? c.notas ?? '';
    s.body.innerHTML = `<form class="form">
      <div class="grid2">${field('Fecha', `<input type="date" name="fecha" value="${esc(fecha)}">`)}
      ${field('Dónde', `<input name="proveedor" value="${esc(proveedor)}" list="provs" placeholder="Proveedor o tienda"><datalist id="provs">${provs.map(p => `<option value="${esc(p)}">`).join('')}</datalist>`)}</div>
      <span class="field-label">Qué compraste</span>
      ${lineas.map((l, k) => {
        const i = ins(l.insumoId);
        const pu = l.tipo === 'ing' && +l.cantidad > 0 && +l.total > 0 ? +l.total / +l.cantidad : null;
        return `<div class="renglon" data-k="${k}">
          <div class="renglon-h">${seg(`tipo-${k}`, [['ing', 'Ingrediente'], ['gasto', 'Otro gasto']], l.tipo)}<button type="button" class="icon-btn" data-act="quitar" data-k="${k}" aria-label="Quitar renglón">${ic('trash')}</button></div>
          ${l.tipo === 'ing' ? `<div class="grid2">
            ${field('Insumo', `<select data-k="${k}" data-f="insumoId"><option value="">Elige</option>${[...S.insumos, ...Object.values(nuevosIns)].map(x => `<option value="${esc(x.id)}"${x.id === l.insumoId ? ' selected' : ''}>${esc(x.nombre)}</option>`).join('')}<option value="__nuevo">+ Insumo nuevo</option></select>`)}
            ${field(`Cantidad${i?.unidad ? ` (${i.unidad})` : ''}`, `<input type="number" data-k="${k}" data-f="cantidad" inputmode="decimal" step="0.01" min="0" value="${esc(l.cantidad ?? '')}">`)}</div>`
            : `<div class="grid2">${field('Concepto', `<input data-k="${k}" data-f="concepto" value="${esc(l.concepto || '')}" placeholder="Bolsas, gas, gasolina…">`)}
            ${field('Categoría', `<select data-k="${k}" data-f="categoria">${Object.entries(CATEGORIAS).filter(([x]) => x !== 'ingredientes').map(([x, t]) => `<option value="${x}"${x === l.categoria ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`)}</div>`}
          ${field('Total pagado', `<span class="suffix"><input type="number" data-k="${k}" data-f="total" inputmode="decimal" step="0.01" min="0" value="${esc(l.total ?? '')}"><i>$</i></span>`)}
          ${l.tipo === 'ing' ? `<p class="muted small pu" data-pu="${k}">${pu ? `= ${money(pu)} por ${esc(i?.unidad || 'unidad')}${+i?.costoUnitario ? ` (antes ${money(i.costoUnitario)})` : ''}` : ''}</p>` : ''}
        </div>`;
      }).join('')}
      <button type="button" class="btn ghost sm" data-act="mas">${ic('plus')} Agregar renglón</button>
      ${field('Nota', `<input name="nota" value="${esc(nota)}">`)}
      <div class="field"><span class="field-label">Foto del ticket</span>
        <div class="foto-row">${foto || fotoGuardada ? `<button type="button" class="foto-mini" data-act="verFoto"><img src="${esc(foto || fotoGuardada)}" alt="Ticket"></button>` : ''}
        <label class="btn soft file-btn">${ic('upload')} ${foto || fotoGuardada ? 'Cambiar foto' : 'Tomar o subir foto'}<input type="file" id="co-foto" accept="image/*" capture="environment"></label></div></div>
    </form>`;
    s.setFoot(`${c.id ? `<button class="btn ghost danger-t" data-act="del">${ic('trash')} Borrar</button>` : ''}<button class="btn primary" data-act="ok">Guardar compra <b class="co-tot"></b></button>`);
    total();
  }
  function total() {
    const t = lineas.reduce((a, l) => a + (+l.total || 0), 0);
    const b = s.foot.querySelector('.co-tot');
    if (b) b.textContent = t ? money(t) : '';
    lineas.forEach((l, k) => {
      const p = s.body.querySelector(`[data-pu="${k}"]`);
      if (!p) return;
      const i = ins(l.insumoId);
      const pu = +l.cantidad > 0 && +l.total > 0 ? +l.total / +l.cantidad : null;
      p.textContent = pu ? `= ${money(pu)} por ${i?.unidad || 'unidad'}${+i?.costoUnitario ? ` (antes ${money(i.costoUnitario)})` : ''}` : '';
    });
  }
  bindSeg(s.el, (n, v) => { if (n.startsWith('tipo-')) { const k = +n.slice(5); lineas[k].tipo = v; render(); } });
  s.el.addEventListener('input', e => { const { k, f } = e.target.dataset; if (k != null && f && f !== 'insumoId') { lineas[k][f] = e.target.value; total(); } });
  s.el.addEventListener('change', async e => {
    const { k, f } = e.target.dataset;
    if (f === 'insumoId') {
      if (e.target.value === '__nuevo') { nuevoInsumo(+k); return; }
      lineas[k].insumoId = e.target.value;
      render();
    } else if (f === 'categoria') lineas[k].categoria = e.target.value;
    if (e.target.id === 'co-foto' && e.target.files?.[0]) {
      try { foto = await comprimirImagen(e.target.files[0]); render(); } catch (err) { toast(err.message, { tono: 'bad' }); }
    }
  });
  function nuevoInsumo(k) {
    const d = openSheet({
      title: 'Insumo nuevo', cls: 'dialog',
      body: `<form class="form">${field('Nombre', '<input name="nombre" required autofocus placeholder="Ej. Bolsas 100 g">')}${field('Unidad', '<input name="unidad" value="kg" list="unid2"><datalist id="unid2"><option value="kg"><option value="g"><option value="litro"><option value="pza"><option value="paquete"></datalist>')}</form>`,
      foot: '<button class="btn ghost" data-close>Cancelar</button><button class="btn primary" data-ok>Agregar</button>',
      onClose: () => render(),
    });
    d.el.querySelector('[data-ok]').onclick = () => {
      const f = d.el.querySelector('form');
      const nombre = f.nombre.value.trim();
      if (!nombre) { toast('Escribe el nombre.', { tono: 'bad' }); return; }
      const unidad = f.unidad.value.trim() || 'kg';
      const id = guardarInsumo({ nombre, unidad, cantidad: 0, minimo: 0, costoUnitario: 0 });
      nuevosIns[id] = { id, nombre, unidad };
      lineas[k].insumoId = id;
      d.close();
    };
  }
  onAct(s.el, {
    mas: () => { lineas.push({ tipo: lineas[lineas.length - 1]?.tipo || 'ing', insumoId: '', cantidad: '', total: '', categoria: 'empaque' }); render(); },
    quitar: d => { lineas.splice(+d.k, 1); if (!lineas.length) lineas.push({ tipo: 'ing', insumoId: '', cantidad: '', total: '' }); render(); },
    verFoto: () => openSheet({ title: 'Ticket', cls: 'tall', body: `<img class="foto-grande" src="${esc(foto || fotoGuardada)}" alt="Foto del ticket">` }),
    del: async () => {
      if (await confirmar({ titulo: '¿Borrar esta compra?', texto: 'Si tenía ingredientes, se restan otra vez del inventario.', ok: 'Borrar', peligro: true })) { borrarCompra(c); s.close(); toast('Compra borrada.'); }
    },
    ok: () => {
      const f = s.body.querySelector('form');
      const malas = lineas.filter(l => l.tipo === 'ing' && (l.insumoId || +l.cantidad || +l.total) && (!l.insumoId || !(+l.cantidad > 0)));
      if (malas.length) { toast('En los ingredientes elige el insumo y escribe la cantidad.', { tono: 'bad' }); return; }
      const ls = lineas.filter(l => (l.tipo === 'ing' ? l.insumoId && +l.cantidad > 0 : (l.concepto || '').trim() || +l.total > 0))
        .map(l => (l.tipo === 'ing' ? { insumoId: l.insumoId, cantidad: +l.cantidad, total: +l.total || 0 } : { concepto: (l.concepto || '').trim() || 'Gasto', categoria: l.categoria || 'otro', total: +l.total || 0 }));
      if (!ls.length) { toast('Agrega al menos un renglón.', { tono: 'bad' }); return; }
      const datos = { ...c, fecha: f.fecha.value || todayIso(), proveedor: f.proveedor.value.trim(), nota: f.nota.value.trim(), lineas: ls, conFoto: !!(foto || fotoGuardada || c.conFoto) };
      delete datos.notas;
      const id = guardarCompra(datos, anterior);
      if (foto) guardarTicket(id, foto);
      s.close();
      toast(ls.some(l => l.insumoId) ? 'Compra guardada; el inventario ya subió.' : 'Compra guardada.');
    },
  });
  render();
  if (c.conFoto && c.id) leerTicket(c.id).then(t => { if (t?.img && s.el.isConnected) { fotoGuardada = t.img; render(); } }).catch(() => {});
}

// ---------------------------------------------------------------- insumos
export const vistaInsumos = {
  mount(el) {
    this.el = el;
    el.innerHTML = `<div class="page">${head('Insumos', '', '', S.me.admin || !S.me.cocina)}<section class="card" id="in-body"></section></div>`;
    onAct(el, accionesInsumos);
    this.update();
  },
  update() { this.el.querySelector('#in-body').innerHTML = htmlInsumos({ titulo: false }); },
};

// ---------------------------------------------------------------- equipo
const textoCondicion = c => (c.esquema === 'precio' ? 'compra a precio vendedor y revende, sin comisión' : c.esquema === 'sueldo' ? `sueldo ${money0(c.sueldoSemanal)} a la semana + ${pct(pctDeCondicion(c), 1)} de la ganancia` : `comisión ${pct(pctDeCondicion(c), 1)} de la ganancia de lo que vende`);
const textoPago = m => { const t = textoCondicion(condicionEn(m)); return t.charAt(0).toUpperCase() + t.slice(1); };
export const vistaEquipo = {
  mount(el) {
    this.el = el;
    el.innerHTML = `<div class="page">${head('Equipo', 'Cada quien entra con su cuenta de Google.', `<button class="btn primary sm" data-act="nuevo">${ic('plus')} Agregar</button>`)}<div id="eq-body"></div></div>`;
    onAct(el, { nuevo: () => abrirMiembro({ vende: true, activo: true }), ver: d => abrirMiembro(S.equipo.find(m => m.id === d.id)) });
    this.update();
  },
  update() {
    this.el.querySelector('#eq-body').innerHTML = S.equipo.length ? `<ul class="list">${S.equipo.map(m => `<li><button class="row${m.activo === false ? ' off' : ''}" data-act="ver" data-id="${esc(m.id)}">
      <span class="avatar sm">${esc(m.nombre.slice(0, 1))}</span><span class="row-main"><b>${esc(m.nombre)}</b><small>${esc(compraParaVender(m) && !m.cocina && !m.admin ? 'No entra a la app' : m.correo || 'Sin correo: no puede entrar')}</small>
      ${m.vende ? `<small>${esc(textoPago(m))}</small>` : ''}
      <span class="roles">${[m.admin && 'Administra', m.vende && (compraParaVender(m) ? 'Revende' : 'Vende'), m.cocina && 'Cocina', m.activo === false && 'Inactivo'].filter(Boolean).map(r => pill('mute', r)).join('')}</span></span>${ic('next', 'chev')}</button></li>`).join('')}</ul>`
      : empty('Aún no hay equipo.', 'Agrega a las personas que venden o cocinan.');
  },
};
function abrirMiembro(m = {}) {
  const general = pctComisionGeneral();
  // margen real de las últimas semanas, para el ejemplo
  const hoyS = semanaActual();
  const ult = sumaReparto(Array.from({ length: 8 }, (_, i) => hoyS.sem - 1 - i).filter(x => x >= 1).map(x => reparto(hoyS.anio, x)));
  const margen = ult.venta ? ult.ganancia / ult.venta : 0.69;
  const hoy = todayIso();
  const actual = condicionEn(m, hoy);
  const futuras = condiciones(m).filter(c => String(c.desde) > hoy);
  const vigente = futuras[futuras.length - 1] || actual; // si ya hay un cambio programado, se edita ese
  const historia = m.id ? condiciones(m).filter(c => c.desde !== '0000-01-01' || condiciones(m).length > 1) : [];
  const s = openSheet({
    title: m.id ? m.nombre : 'Agregar al equipo', cls: 'tall',
    body: `<form class="form">
      ${field('Nombre', `<input name="nombre" value="${esc(m.nombre || '')}" required autofocus>`)}
      ${field('Correo de Google', `<input name="correo" type="email" value="${esc(m.correo || '')}" placeholder="nombre@gmail.com">`, { hint: 'Con este correo entra a la app.' })}
      ${check('vende', 'Vende', !!m.vende, 'Registra ventas a su nombre y solo ve las suyas.')}
      <div class="esquema" id="esq"${m.vende ? '' : ' hidden'}>
        <div class="fv-row"><span class="fv-label">Cómo se le paga</span>${seg('esquema', Object.entries(ESQUEMAS), vigente.esquema || 'comision')}</div>
        <div id="precio-box"${vigente.esquema === 'precio' ? '' : ' hidden'}><p class="calc">Le vendes las galletas más baratas y se queda con lo que gane al revenderlas. No hay comisión ni sueldo que calcular. No entra a la app: cuando se lleve galletas, anótalo en Vender, Cambiar, y elige su nombre.</p></div>
        <div id="com-box"${vigente.esquema === 'precio' ? ' hidden' : ''}>${field('Comisión, de la ganancia de lo que vende', `<span class="suffix"><input type="number" name="comision" inputmode="decimal" step="0.1" min="0" max="100" value="${+(pctDeCondicion(vigente) * 100).toFixed(2)}"><i>%</i></span>`, { hint: `La general es ${pct(general, 1)}: el ${pct(S.config.pctVendedores)} del ${pct(S.config.pctSueldos)} de la ganancia, como en tu hoja. Aquí puedes darle otra.` })}</div>
        <div id="sueldo-box"${vigente.esquema === 'sueldo' ? '' : ' hidden'}>
          ${field('Sueldo fijo por semana', `<span class="suffix"><input type="number" name="sueldoSemanal" inputmode="decimal" step="50" min="0" value="${vigente.sueldoSemanal || ''}"><i>$</i></span>`, { hint: 'Se le paga cada semana aunque no venda.' })}</div>
        ${field('A partir de', `<input type="date" name="desde" value="${esc(futuras.length ? vigente.desde : hoy)}">`, { hint: 'Si cambias su comisión o su sueldo, las semanas de antes se quedan como estaban. Cuenta completa la semana de esta fecha.' })}
        ${historia.length ? `<p class="muted small">Historial: ${historia.map(c => `${c.desde === '0000-01-01' ? 'al inicio' : `desde ${esc(fmtFecha(c.desde, { year: true }))}`}, ${esc(textoCondicion(c))}`).join('; ')}.</p>` : ''}
        <p class="calc" id="esq-ej"></p>
      </div>
      ${check('cocina', 'Cocina', !!m.cocina, `Ve los pedidos por preparar, horneadas, compras e insumos. Cobra la parte de cocina (${pct(1 - S.config.pctVendedores)} de los sueldos, ${pct(pctCocina())} de la ganancia).`)}
      ${check('admin', 'Administra', !!m.admin, 'Ve todo: panel, costos, compras, pagos y ajustes.')}
      ${m.id ? check('activo', 'Activo', m.activo !== false, 'Si lo apagas ya no puede entrar y su sueldo fijo deja de contar.') : ''}
    </form>`,
    foot: `${m.id && compraParaVender(m) && cliMap().has(idClienteDe(m.id)) && m.activo !== false ? `<button class="btn soft" data-act="lleva">${ic('plus')} Se lleva galletas</button>` : ''}<button class="btn primary block" data-act="ok">Guardar</button>`,
  });
  const f = s.el.querySelector('form');
  f.addEventListener('submit', e => e.preventDefault());
  const ejemplo = () => {
    const esq = segVal(f, 'esquema') || 'comision';
    if (esq === 'precio') { const b = productosActivos().find(x => +x.gramos === 100) || productosActivos()[0], v = precioVendedor(b), may = +b?.precios?.MAYOREO || 0, men = +b?.precios?.MENUDEO || 0; s.el.querySelector('#esq-ej').textContent = b ? `Ejemplo: 20 de ${b.nombre} te las paga a ${money(v)}, ${money0(v * 20)}. Si las deja en tiendas a ${money(may)} gana ${money0((may - v) * 20)}; si las vende a ${money(men)}, ${money0((men - v) * 20)}.` : ''; return; }
    const p = (+f.comision.value || 0) / 100, sueldo = esq === 'sueldo' ? +f.sueldoSemanal.value || 0 : 0;
    const venta = 3000, gan = venta * margen;
    s.el.querySelector('#esq-ej').textContent = `Ejemplo: si vende ${money0(venta)} en la semana (unos ${money0(gan)} de ganancia, con tu margen de ${pct(margen)}), cobra ${money0(gan * p + sueldo)}${sueldo ? `: ${money0(gan * p)} de comisión + ${money0(sueldo)} de sueldo` : ''}.`;
  };
  bindSeg(f, (n, v) => { if (n === 'esquema') { s.el.querySelector('#sueldo-box').hidden = v !== 'sueldo'; s.el.querySelector('#com-box').hidden = v === 'precio'; s.el.querySelector('#precio-box').hidden = v !== 'precio'; f.desde.closest('.field').hidden = v === 'precio'; ejemplo(); } });
  f.addEventListener('change', e => { if (e.target.name === 'vende') s.el.querySelector('#esq').hidden = !e.target.checked; });
  f.addEventListener('input', ejemplo);
  f.desde.closest('.field').hidden = vigente.esquema === 'precio';
  ejemplo();
  onAct(s.el, {
    lleva: () => { s.close(); setTimeout(() => abrirFormPedido({ clienteId: idClienteDe(m.id) }), 240); },
    ok: () => {
      if (!f.nombre.value.trim()) { toast('Escribe el nombre.', { tono: 'bad' }); return; }
      const correo = f.correo.value.trim().toLowerCase();
      if (correo && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(correo)) { toast('Ese correo no se ve bien.', { tono: 'bad' }); return; }
      const esquema = segVal(f, 'esquema') || 'comision';
      if (f.vende.checked && esquema === 'sueldo' && !(+f.sueldoSemanal.value > 0)) { toast('Escribe el sueldo fijo por semana.', { tono: 'bad' }); return; }
      const com = f.comision.value === '' ? null : Math.round(+f.comision.value * 100) / 10000;
      const nueva = {
        desde: (f.vende.checked && esquema !== 'precio' && f.desde.value) || hoy, esquema: f.vende.checked ? esquema : 'comision',
        comision: com == null || Math.abs(com - general) < 1e-6 ? null : com,
        sueldoSemanal: f.vende.checked && esquema === 'sueldo' ? +f.sueldoSemanal.value || 0 : 0,
      };
      // Solo se agrega una condición nueva si cambió algo respecto a la que había en esa fecha.
      const previa = condicionEn(m, nueva.desde);
      const igual = previa.esquema === nueva.esquema && pctDeCondicion(previa) === pctDeCondicion(nueva) && (+previa.sueldoSemanal || 0) === nueva.sueldoSemanal;
      let conds = condiciones(m);
      if (!igual) conds = [...conds.filter(c => c.desde !== nueva.desde && !(esquema === 'precio' && c.desde > hoy)), nueva].sort((a, b) => String(a.desde).localeCompare(String(b.desde)));
      guardarMiembro({
        ...m, nombre: f.nombre.value.trim(), correo, vende: f.vende.checked, cocina: f.cocina.checked, admin: f.admin.checked, activo: f.activo ? f.activo.checked : true,
        condiciones: conds, esquema: undefined, comision: undefined, sueldoSemanal: undefined, sueldoDesde: undefined,
      }, m.correo || '');
      s.close();
      toast(igual ? 'Guardado.' : `Guardado. Sus nuevas condiciones cuentan desde el ${fmtFecha(nueva.desde, { year: true })}.`);
    },
  });
}

// ---------------------------------------------------------------- pagos de sueldos
export const vistaPagos = {
  mount(el) {
    this.el = el;
    el.innerHTML = `<div class="page">${head('Pagos de sueldos', '', `<button class="btn primary sm" data-act="pagar">${ic('coins')} Registrar</button>`)}<div id="pa-body"></div></div>`;
    onAct(el, {
      pagar: () => abrirRegistrarPago({ persona: 'todos' }),
      del: async d => { if (await confirmar({ titulo: '¿Quitar este pago?', texto: 'Esas semanas vuelven a quedar pendientes.', ok: 'Quitar', peligro: true })) borrar('pagos', d.id); },
    });
    this.update();
  },
  update() {
    const xs = [...S.pagos].sort((a, b) => (b.fecha || `${b.anio}`).localeCompare(a.fecha || `${a.anio}`));
    this.el.querySelector('#pa-body').innerHTML = xs.length ? `<ul class="list">${xs.map(p => {
      const para = !p.para || p.para === 'todos' ? null : p.para;
      const total = p.montos ? Object.values(p.montos).reduce((a, b) => a + (+b || 0), 0)
        : (p.semanas || []).reduce((a, sem) => a + deudasSemana(p.anio, +sem).filter(x => !para || x.persona === para).reduce((b, x) => b + x.monto, 0), 0);
      return `<li class="row-static"><span class="row-main"><b>${p.fecha ? esc(fmtFecha(p.fecha, { year: true })) : 'Sin fecha'}, ${esc(para ? nombrePersona(para) : 'todos')}</b><small>${(p.semanas || []).length === 1 ? 'Semana' : 'Semanas'} ${esc(textoSemanas((p.semanas || []).map(sem => ({ anio: +p.anio, sem: +sem }))))}${p.nota ? `. ${esc(p.nota)}` : ''}</small></span>
        <span class="row-side"><b>${money(total)}</b></span><button class="icon-btn" data-act="del" data-id="${esc(p.id)}" aria-label="Quitar pago">${ic('trash')}</button></li>`;
    }).join('')}</ul>` : empty('Aún no hay pagos registrados.');
  },
};

// ---------------------------------------------------------------- ajustes y respaldo
// Lo que resulta de los dos porcentajes, mientras se escriben.
function pintarCalc(form) {
  const p = n => Math.min(100, Math.max(0, +form[n].value || 0)) / 100;
  const c = { pctSueldos: p('pctSueldos'), pctVendedores: p('pctVendedores') };
  form.querySelector('#aj-calc').textContent = `Con esto, a cada vendedor le toca el ${pct(pctComisionGeneral(c), 1)} de la ganancia de lo que vende, a cocina el ${pct(pctCocina(c), 1)} de toda la ganancia y al negocio el ${pct(1 - c.pctSueldos, 1)}, menos los sueldos fijos que tengas.`;
}
export const vistaAjustes = {
  mount(el) {
    this.el = el;
    el.innerHTML = `<div class="page">${head('Ajustes y respaldo')}
      <section class="card"><h2>Sueldos y comisiones</h2><form class="form" id="aj-form"></form>
        <button class="btn primary block" data-act="guardar">Guardar ajustes</button></section>
      <section class="card"><h2>Importar datos</h2>
        <p class="muted">Para pasar tus datos de AppSheet usa el archivo <b>lamorita-datos.json</b> que te pasé. También sirve para restaurar un respaldo. Lo que tenga el mismo ID se reemplaza, nada se duplica.</p>
        <label class="btn soft block file-btn">${ic('upload')} Elegir archivo .json<input type="file" id="aj-file" accept=".json,application/json"></label>
        <p class="muted small" id="aj-imp" role="status"></p>
      </section>
      <section class="card"><h2>Respaldo</h2>
        <p class="muted">Descarga todo cada mes y guárdalo en tu Drive. El archivo de ventas se abre en Excel o Google Sheets.</p>
        <div class="foot-row"><button class="btn soft" data-act="respaldo">${ic('download')} Respaldo completo</button><button class="btn soft" data-act="csv">${ic('download')} Ventas para Excel</button></div>
      </section>
      <div id="aj-arch"></div></div>`;
    onAct(el, {
      guardar: () => {
        const f = el.querySelector('#aj-form');
        const p = n => Math.min(100, Math.max(0, +f[n].value || 0)) / 100;
        const pcts = { pctSueldos: p('pctSueldos'), pctVendedores: p('pctVendedores') };
        guardarConfig({
          negocio: f.negocio.value.trim() || 'La Morita', ...pcts, historialPct: historialCon(pcts), pctCocina: null, pctComision: null,
          diasResurtir: Math.max(1, +f.diasResurtir.value || 7), diasCredito: Math.max(1, +f.diasCredito.value || 15), pagosDesde: +f.pagosDesde.value || new Date().getFullYear(),
        });
        toast('Ajustes guardados.');
      },
      respaldo: () => descargar(`lamorita-respaldo-${todayIso()}.json`, JSON.stringify(respaldo()), 'application/json'),
      csv: () => descargar(`lamorita-ventas-${todayIso()}.csv`, csvVentas(), 'text/csv;charset=utf-8'),
      archivar: async d => {
        const y = +d.y;
        const faltan = S.pedidos.filter(p => p.fecha.startsWith(String(y)) && abierta(p)).length;
        if (!(await confirmar({ titulo: `Cerrar el año ${y}`, texto: `Las ventas de ${y} se guardan juntas y ya no se editan. Tú las sigues viendo; el resto del equipo deja de verlas.${faltan ? ` ${faltan === 1 ? 'Una venta que sigue pendiente se queda abierta' : `${faltan} ventas que siguen pendientes se quedan abiertas`}.` : ''}`, ok: `Cerrar ${y}` }))) return;
        try { const r = await archivarAnio(y); toast(`${y} cerrado: ${r.cerradas} ventas guardadas${r.abiertas ? `; ${r.abiertas} pendientes siguen abiertas` : ''}.`, { ms: 6000 }); } catch (e) { toast(e.message, { tono: 'bad' }); }
      },
    });
    el.addEventListener('change', async e => {
      if (e.target.id !== 'aj-file') return;
      const file = e.target.files?.[0];
      if (!file) return;
      const out = el.querySelector('#aj-imp');
      try {
        const json = JSON.parse(await file.text());
        if (!(await confirmar({ titulo: 'Importar datos', texto: `${(json.pedidos || []).length} ventas, ${(json.clientes || []).length} clientes y ${(json.productos || []).length} productos. Lo que tenga el mismo ID se reemplaza.`, ok: 'Importar' }))) { e.target.value = ''; return; }
        out.textContent = 'Importando…';
        const r = await importar(json, (a, b) => { out.textContent = `Importando… ${Math.round((a / b) * 100)}%`; });
        out.textContent = `Listo: ${r.pedidos} ventas y ${r.clientes} clientes.${r.archivados.length ? ` Los años ${r.archivados.join(', ')} quedaron cerrados (solo lectura).` : ''}`;
        toast(S.mode === 'demo' ? 'Datos importados.' : 'Datos importados. Recargando la app…');
        if (S.mode !== 'demo') setTimeout(() => location.reload(), 1800);
      } catch (err) {
        out.textContent = `No se pudo importar: ${err.message}`;
      }
      e.target.value = '';
    });
    el.querySelector('#aj-form').addEventListener('input', e => { if (/^pct/.test(e.target.name)) pintarCalc(e.currentTarget); });
    this.cfgV = null;
    this.update();
  },
  update() {
    const c = S.config;
    const firma = JSON.stringify(c);
    const form = this.el.querySelector('#aj-form');
    if (firma !== this.cfgV && !form.contains(document.activeElement)) {
      this.cfgV = firma;
      const pctIn = (n, v, label, hint) => field(label, `<span class="suffix"><input type="number" name="${n}" inputmode="decimal" step="0.01" min="0" max="100" value="${+(v * 100).toFixed(2)}"><i>%</i></span>`, { hint });
      form.innerHTML = `${field('Nombre del negocio', `<input name="negocio" value="${esc(c.negocio || 'La Morita')}">`)}
        <div class="grid2">${pctIn('pctSueldos', c.pctSueldos, 'Sueldos, de la ganancia', 'El resto queda para el negocio.')}
        ${pctIn('pctVendedores', c.pctVendedores, 'Vendedores, de los sueldos', 'El resto es para cocina.')}</div>
        <p class="calc" id="aj-calc"></p>
        <p class="field-hint">Si los cambias, cuentan desde la semana en curso; las semanas de antes se quedan como estaban.</p>
        <div class="grid2">${field('Días para resurtir', `<input type="number" name="diasResurtir" inputmode="numeric" min="1" value="${c.diasResurtir}">`, { hint: 'Si una tienda aún no tiene historial.' })}
        ${field('Días para cobrar crédito', `<input type="number" name="diasCredito" inputmode="numeric" min="1" value="${c.diasCredito}">`, { hint: 'Después avisa que está atrasado.' })}</div>
        ${field('Controlar pagos de sueldos desde', `<input type="number" name="pagosDesde" inputmode="numeric" min="2020" max="2100" value="${c.pagosDesde}">`, { hint: 'Las semanas de años anteriores no salen como pendientes.' })}`;
      pintarCalc(form);
    }
    const viejos = [...new Set(S.pedidos.filter(p => !abierta(p)).map(p => +p.fecha.slice(0, 4)))].filter(sePuedeCerrar).sort();
    this.el.querySelector('#aj-arch').innerHTML = viejos.length ? `<section class="card"><h2>Cerrar años pasados</h2><p class="muted">Junta las ventas de un año viejo en un solo archivo: siguen en tu panel pero ya no se editan. El año pasado se queda abierto, porque de ahí salen Resurtir, el plan de cocina y los sueldos.</p>
      <div class="foot-row">${viejos.map(y => `<button class="btn soft" data-act="archivar" data-y="${y}">Cerrar ${y}</button>`).join('')}</div></section>` : '';
  },
};

