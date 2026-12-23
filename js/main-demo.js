// Entrada de la vista previa: usa datos inventados (js/datos-demo.js) y guarda los cambios solo en este navegador.
import { createLocalBackend } from './backend-local.js';
import { startApp, cambiarRol } from './app.js';
import { S, setBackend, importar } from './store.js';
import { datosDemo, ROLES_DEMO } from './datos-demo.js';
import { lsGet, lsDel } from './util.js';
import { toast } from './ui.js';

lsDel('lamorita-vista-previa-v3'); // lo que guardó una vista previa anterior
const backend = createLocalBackend({ storageKey: 'lamorita-vista-previa-v4' });
const rol = ROLES_DEMO[lsGet('lm-demo-rol')] ? lsGet('lm-demo-rol') : 'admin';
S.rolesDemo = ROLES_DEMO;
S.rolDemo = rol;
const cargarDatos = () => {
  S.me = { ...ROLES_DEMO.admin.me };
  ['config', 'clientes', 'pedidos', 'archivo'].forEach(c => S.loaded.add(c));
  return importar(datosDemo());
};

(async () => {
  setBackend(backend);
  if (!backend.tieneDatos()) await cargarDatos();
  S.reiniciarDemo = async () => {
    backend.vaciar();
    Object.assign(S, { pedidos: [], clientes: [], archivo: {} });
    await cargarDatos();
    cambiarRol(S.rolDemo || 'admin');
    toast('Vista previa reiniciada con los datos de ejemplo.');
  };
  startApp(backend, { demoMe: { ...ROLES_DEMO[rol].me } });
})().catch(e => {
  document.getElementById('view').innerHTML = `<div class="boot"><p>No se pudo abrir la vista previa: ${String(e.message).replace(/</g, '&lt;')}</p></div>`;
});
