// Entrada de la app publicada (GitHub Pages + Firebase).
import { LOGO } from './logo.js';
import { firebaseConfig } from './config.js';
import { createFirebaseBackend } from './backend-firebase.js';
import { startApp } from './app.js';

const local = ['localhost', '127.0.0.1'].includes(location.hostname);
const emulador = local && new URLSearchParams(location.search).has('emulador')
  ? { host: location.hostname, authPort: 9099, firestorePort: 8080 } : null;

if (!emulador && (!firebaseConfig.apiKey || firebaseConfig.apiKey.startsWith('PEGA'))) {
  document.getElementById('view').innerHTML = `<div class="login"><div class="login-card"><p class="wm big">${LOGO}</p>
    <h1>Falta conectar Firebase</h1><p>Abre <b>js/config.js</b> y pega la configuración de tu proyecto de Firebase. Los pasos están en LEEME.md.</p></div></div>`;
} else {
  startApp(createFirebaseBackend(emulador ? { apiKey: 'demo-key', authDomain: 'localhost', projectId: 'demo-lamorita', appId: 'demo' } : firebaseConfig, { emulador }));
}

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => { /* sin modo sin señal para la app */ });
}
