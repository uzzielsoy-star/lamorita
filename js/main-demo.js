// Entrada de la vista previa: usa tus datos convertidos de AppSheet y guarda los cambios solo en este navegador.
import { createLocalBackend } from './backend-local.js';
import { startApp, PRESETS, cambiarRol } from './app.js';
import { S, setBackend, importar } from './store.js';
import { lsGet } from './util.js';
import { toast } from './ui.js';

const backend = createLocalBackend();
const rol = PRESETS[lsGet('lm-demo-rol', 'admin')] ? lsGet('lm-demo-rol', 'admin') : 'admin';
S.rolDemo = rol;
let datos = null;
const cargarDatos = async () => {
  if (datos) return datos;
  const r = await fetch('datos.json');
  if (!r.ok) throw new Error('No se encontró datos.json');
  datos = await r.json();
  return datos;
};

(async () => {
  setBackend(backend);
  if (!backend.tieneDatos()) {
    document.getElementById('view').innerHTML = '<div class="boot"><span class="spinner" aria-hidden="true"></span><p>Cargando tus datos de AppSheet…</p></div>';
    S.me = { ...PRESETS.admin.me };
    await importar(await cargarDatos());
  }
  S.reiniciarDemo = async () => {
    backend.vaciar();
    S.me = { ...PRESETS.admin.me };
    await importar(await cargarDatos());
    cambiarRol(S.rolDemo || 'admin');
    toast('Vista previa reiniciada con tus datos originales.');
  };
  startApp(backend, { demoMe: { ...PRESETS[rol].me } });
})().catch(e => {
  document.getElementById('view').innerHTML = `<div class="boot"><p>No se pudo abrir la vista previa: ${String(e.message).replace(/</g, '&lt;')}</p></div>`;
});
