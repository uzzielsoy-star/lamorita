// Entrada de la app publicada (GitHub Pages + Firebase).
import { LOGO } from './logo.js';
import { firebaseConfig } from './config.js';
import { createFirebaseBackend } from './backend-firebase.js';
import { startApp } from './app.js';
import { toast } from './ui.js';
import { VERSION } from './version.js';

const local = ['localhost', '127.0.0.1'].includes(location.hostname);
const emulador = local && new URLSearchParams(location.search).has('emulador')
  ? { host: location.hostname, authPort: 9099, firestorePort: 8080 } : null;

if (!emulador && (!firebaseConfig.apiKey || firebaseConfig.apiKey.startsWith('PEGA'))) {
  document.getElementById('view').innerHTML = `<div class="login"><div class="login-card"><p class="wm big">${LOGO}</p>
    <h1>Falta conectar Firebase</h1><p>Abre <b>js/config.js</b> y pega la configuración de tu proyecto de Firebase. Los pasos están en LEEME.md.</p></div></div>`;
} else {
  startApp(createFirebaseBackend(emulador ? { apiKey: 'demo-key', authDomain: 'localhost', projectId: 'demo-lamorita', appId: 'demo' } : firebaseConfig, { emulador }));
}

// La app siempre abre con la copia guardada en el teléfono. Si mientras tanto llegó una versión nueva, se avisa.
if ('serviceWorker' in navigator && (location.protocol === 'https:' || local)) {
  const sw = navigator.serviceWorker;
  sw.register('sw.js').then(reg => {
    let ultima = Date.now();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible' || Date.now() - ultima < 36e5) return; // al volver a la app, cada hora como mucho
      ultima = Date.now();
      reg.update().catch(() => {});
    });
  }).catch(() => { /* sin modo sin señal para la app */ });
  sw.addEventListener('controllerchange', async () => {
    const versiones = (await caches.keys()).map(k => +(/^lamorita-v(\d+)$/.exec(k)?.[1] || 0));
    if (!versiones.some(v => v > VERSION)) return; // es la misma que ya está abierta
    toast('Hay una versión nueva de la app.', { ms: 15000, accion: 'Actualizar', onAccion: () => location.reload() });
  });
}
