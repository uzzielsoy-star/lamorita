// Armazón de la app: acceso por rol, pestañas, rutas (#inicio, #ventas, #clientes…) y estado de sincronización.
import { LOGO } from './logo.js';
import { S, setBackend, startSync, stopSync, subscribe, listo, pendientes, onError, getBackend, ponerAlDia } from './store.js';
import { mostrarGuia } from './views/guia.js';
import { contarTodo } from './animaciones.js';
import { mascota } from './mascota.js';
import { closeAllSheets, toast } from './ui.js';
import { esc, lsGet, lsSet, lsDel, $ } from './util.js';
import { ic } from './icons.js';
import { vistaInicio } from './views/inicio.js';
import { vistaVentas } from './views/ventas.js';
import { vistaClientes } from './views/clientes.js';
import { vistaPanel, vistaSemana } from './views/panel.js';
import { vistaCocina } from './views/cocina.js';
import { vistaMas, vistaProductos, vistaCompras, vistaInsumos, vistaEquipo, vistaPagos, vistaAjustes } from './views/mas.js';
import { abrirFormPedido } from './views/pedido.js';

const VISTAS = {
  inicio: { v: vistaInicio, tab: 'inicio' },
  ventas: { v: vistaVentas, tab: 'ventas' },
  clientes: { v: vistaClientes, tab: 'clientes' },
  panel: { v: vistaPanel, tab: 'panel' },
  semana: { v: vistaSemana, tab: 'semana' },
  cocina: { v: vistaCocina, tab: 'cocina' },
  mas: { v: vistaMas, tab: 'mas' },
  productos: { v: vistaProductos, tab: 'mas' },
  compras: { v: vistaCompras, tab: 'mas' },
  insumos: { v: vistaInsumos, tab: 'insumos' },
  equipo: { v: vistaEquipo, tab: 'mas' },
  pagos: { v: vistaPagos, tab: 'mas' },
  ajustes: { v: vistaAjustes, tab: 'mas' },
};

// Barra de abajo según lo que hace cada quien. "Vender" es un botón que empieza una venta, no una pantalla.
// Lo demás (cuenta, productos, compras, ajustes…) está en Más, que se abre con el nombre de arriba.
export function tabsDe(me) {
  const vende = me.admin || me.vende, soloCocina = me.cocina && !me.admin, t = [];
  if (soloCocina) t.push(['cocina', 'Cocina', 'chef'], ['insumos', 'Insumos', 'box']);
  else t.push(['inicio', me.admin ? 'Hoy' : 'Inicio', 'home']);
  if (vende && !soloCocina) t.push(['clientes', 'Tiendas', 'store']);
  if (vende) t.push(['vender', 'Vender', 'plus'], ['ventas', 'Ventas', 'receipt']);
  t.push(me.admin ? ['panel', 'Cuentas', 'chart'] : ['semana', 'Mi pago', 'coins']);
  return t;
}
function permitidas(me) {
  const s = new Set(tabsDe(me).map(t => t[0]));
  s.delete('vender');
  s.add('productos').add('mas');
  if (me.admin || me.vende) s.add('clientes');
  if (me.admin) ['cocina', 'compras', 'insumos', 'equipo', 'pagos', 'ajustes'].forEach(x => s.add(x));
  if (me.cocina) { s.add('insumos'); s.add('compras'); }
  return s;
}

let actual = null;
let montada = null;
let esperando = false;
const view = () => $('#view');

function route() {
  if (!S.me) return;
  const tabs = tabsDe(S.me);
  let r = location.hash.slice(1);
  if (!permitidas(S.me).has(r)) r = tabs[0][0];
  actual = r;
  document.body.dataset.inicio = r === tabs[0][0] ? 'si' : 'no'; // ahí el saludo de la abuela ocupa el lugar del logo
  pintarTabs();
  const def = VISTAS[r];
  if (!listo()) {
    esperando = true;
    montada = null;
    view().innerHTML = '<div class="boot"><span class="spinner" aria-hidden="true"></span><p>Cargando tus datos…</p></div>';
    return;
  }
  esperando = false;
  montada = def;
  // Contenedor nuevo en cada pantalla: así los eventos de la pantalla anterior se van con ella.
  const cont = document.createElement('div');
  view().replaceChildren(cont);
  def.v.mount(cont);
  window.scrollTo(0, 0);
  contarTodo(cont);
  if (!guiaVista) { guiaVista = true; setTimeout(mostrarGuia, 450); }
}
let guiaVista = false;

function pintarTabs() {
  const nav = $('#tabs');
  if (!S.me) { nav.hidden = true; delete document.body.dataset.menu; return; }
  document.body.dataset.menu = 'si'; // en tablet y computadora las secciones van a la izquierda
  const tab = VISTAS[actual]?.tab;
  nav.hidden = false;
  nav.innerHTML = tabsDe(S.me).map(([k, l, i]) => (k === 'vender'
    ? `<button type="button" class="tab vende" data-vender><i>${ic(i)}</i><span>${esc(l)}</span></button>`
    : `<a href="#${k}" class="tab${k === tab ? ' on' : ''}"${k === tab ? ' aria-current="page"' : ''}>${ic(i)}<span>${esc(l)}</span></a>`)).join('');
  const yo = $('#yo'), nombre = (S.me.nombre || S.me.email || '').split(' ')[0];
  yo.hidden = false;
  yo.classList.toggle('on', tab === 'mas');
  yo.innerHTML = `${ic('menu')}<i>${esc(nombre.slice(0, 1).toUpperCase())}</i><span>Más</span>`;
  yo.setAttribute('aria-label', `Más: cuenta de ${nombre}, productos, compras y ajustes`);
}

function pintarSync() {
  const el = $('#sync');
  if (!el) return;
  if (S.mode === 'demo') { el.hidden = true; return; }
  const n = pendientes();
  const off = !navigator.onLine;
  el.hidden = !(n || off);
  el.className = `sync${off ? ' off' : ''}`;
  el.innerHTML = off ? `${ic('offline')}<span>Sin señal${n ? `, ${n} por subir` : ''}</span>` : `${ic('cloud')}<span>Subiendo ${n}…</span>`;
}

function mensajeError(accion, e) {
  const code = e?.code || '';
  if (code.includes('permission-denied')) return `No tienes permiso para ${accion}. Pídele al administrador que lo revise en Equipo.`;
  if (code.includes('unavailable')) return 'Sin conexión: se guarda en tu teléfono y se sube cuando haya señal.';
  return `No se pudo ${accion}. ${e?.message || ''}`.trim();
}

function pantalla(html) {
  closeAllSheets({ history: false });
  document.querySelector('.toast')?.remove();
  S.me = null;
  stopSync();
  $('#tabs').hidden = true;
  delete document.body.dataset.menu;
  $('#yo').hidden = true;
  view().innerHTML = `<div class="login"><div class="login-card">${mascota('abuela', { pose: 'plato', expr: 'sonrisa', cls: 'login-masc', alt: 'La abuela lamorita' })}<p class="wm big">${LOGO}</p>${html}</div></div>`;
}
function pantallaLogin() {
  pantalla(`<h1>Ventas, tiendas y cocina en un solo lugar</h1>
    <button class="btn primary big block" id="btn-login">Entrar con Google</button>
    <p class="muted small">Entra con el correo de Google que el administrador agregó en Equipo.</p>`);
  $('#btn-login').addEventListener('click', async () => {
    try { await getBackend().signIn(); } catch (e) { toast(`No se pudo entrar: ${e.message}`, { tono: 'bad' }); }
  });
}
function pantallaSinAcceso(user, inactivo = false) {
  pantalla(`<h1>${inactivo ? 'Tu acceso está desactivado' : 'Todavía no tienes acceso'}</h1>
    <p>Entraste como <b>${esc(user.email)}</b>. Pídele al administrador que te agregue en Más, Equipo, con este correo.</p>
    <button class="btn soft block" id="btn-salir">${ic('logout')} Entrar con otra cuenta</button>`);
  $('#btn-salir').addEventListener('click', () => getBackend().signOut());
}

// Colores: como el teléfono, o siempre claros u oscuros.
export const temaActual = () => lsGet('lm-tema', 'auto');
export function ponerTema(t = temaActual()) {
  lsSet('lm-tema', t);
  const h = document.documentElement;
  if (t === 'auto') delete h.dataset.theme; else h.dataset.theme = t;
  document.querySelectorAll('meta[name=theme-color]').forEach(m => { m.content = (t === 'auto' ? m.media.includes('dark') : t === 'dark') ? '#131313' : '#FFFFFF'; });
}

const permisos = a => JSON.stringify([a?.nombre || '', !!a?.admin, !!a?.vende, !!a?.cocina, a?.miembroId || null, a?.activo !== false]);
const entrarCon = (user, acc) => entrar({ email: user.email, nombre: acc.nombre || user.nombre, admin: !!acc.admin, vende: !!acc.vende, cocina: !!acc.cocina, miembroId: acc.miembroId || null });
// Si este teléfono ya había entrado, abre de una vez con el acceso guardado y lo confirma por detrás: con mala señal no hay
// que esperar. Si el administrador lo cambió o lo apagó, se aplica en cuanto llega la respuesta.
async function abrirConGuardado(user) {
  const key = `lm-acc-${user.email}`;
  const guardado = lsGet(key);
  if (!guardado || guardado.activo === false) { resolverAcceso(user); return; }
  entrarCon(user, guardado);
  let acc;
  try { acc = await getBackend().get('acceso', user.email); } catch { return; } // sin señal: se queda con lo guardado
  if (S.me?.email !== user.email) return; // mientras tanto salió o entró otra persona
  if (!acc) { if (navigator.onLine) { lsDel(key); resolverAcceso(user); } return; }
  if (acc.activo === false) { lsSet(key, acc); pantallaSinAcceso(user, true); return; }
  lsSet(key, acc);
  if (permisos(acc) !== permisos(guardado)) entrarCon(user, acc);
}
async function resolverAcceso(user) {
  view().innerHTML = '<div class="boot"><span class="spinner" aria-hidden="true"></span><p>Revisando tu acceso…</p></div>';
  const backend = getBackend();
  const key = `lm-acc-${user.email}`;
  let acc = null;
  try {
    acc = await backend.get('acceso', user.email);
  } catch (e) {
    acc = lsGet(key);
    if (!acc) { pantalla('<h1>Sin conexión</h1><p>La primera vez necesitas internet para entrar. Después la app funciona sin señal.</p>'); return; }
  }
  if (!acc) {
    // ¿Es la cuenta dueña? Las reglas de Firebase solo dejan crear este permiso a los correos de dueño.
    if (!navigator.onLine) { pantalla('<h1>Sin conexión</h1><p>Conéctate a internet para entrar por primera vez.</p>'); return; }
    const nuevo = { miembroId: null, nombre: user.nombre || user.email, admin: true, vende: false, cocina: false, activo: true };
    try {
      await Promise.race([backend.set('acceso', user.email, nuevo), new Promise((_, rej) => setTimeout(() => rej(new Error('tiempo')), 10000))]);
      acc = nuevo;
    } catch { pantallaSinAcceso(user); return; }
  }
  if (acc.activo === false) { pantallaSinAcceso(user, true); return; }
  lsSet(key, acc);
  entrarCon(user, acc);
}

function entrar(me) {
  S.me = me;
  startSync();
  route();
}

// Solo en la vista previa: S.rolesDemo son personas inventadas (js/main-demo.js).
export function cambiarRol(k) {
  const rol = S.rolesDemo?.[k];
  if (!rol) return;
  S.rolDemo = k;
  lsSet('lm-demo-rol', k);
  closeAllSheets({ history: false });
  S.me = { ...rol.me };
  guiaVista = false;
  startSync();
  if (location.hash.slice(1) !== tabsDe(S.me)[0][0]) location.hash = tabsDe(S.me)[0][0];
  route();
  toast(`Ahora ves la app como ${rol.etiqueta}.`);
}
export function cerrarSesion() { stopSync(); S.me = null; getBackend().signOut(); }

export function startApp(backend, { demoMe = null } = {}) {
  ponerTema();
  setBackend(backend);
  document.documentElement.classList.toggle('demo', backend.mode === 'demo');
  $('#demo-chip').hidden = backend.mode !== 'demo';
  onError((accion, e) => toast(mensajeError(accion, e), { tono: 'bad', ms: 7000 }));
  subscribe(() => {
    pintarSync();
    if (!S.me) return;
    ponerAlDia();
    if (esperando && listo()) { route(); return; }
    montada?.v.update?.();
  });
  window.addEventListener('hashchange', () => { closeAllSheets({ history: false }); route(); });
  window.addEventListener('online', pintarSync);
  window.addEventListener('offline', pintarSync);
  $('#tabs').addEventListener('click', e => { if (e.target.closest('[data-vender]')) abrirFormPedido(); });
  window.addEventListener('lm-borrador', () => { if (S.me && !esperando) montada?.v.update?.(); }); // el inicio ofrece seguir la venta que quedó a medias
  backend.onAuth(user => {
    if (demoMe) { entrar({ ...demoMe }); return; }
    if (!user) { pantallaLogin(); return; }
    abrirConGuardado(user);
  });
}
