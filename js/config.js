// Cole aqui o config do app Web do Firebase (Console → Configurações do projeto → Seus apps).
// Enquanto apiKey estiver vazio, o app roda em MODO DEMO (dados só neste aparelho).
export const firebaseConfig = {
  apiKey: 'AIzaSyA-BW1MOy8jdb-QP4gQFeTSwZ1JhSPKYgg',
  authDomain: 'remedio-ray.firebaseapp.com',
  projectId: 'remedio-ray',
  storageBucket: 'remedio-ray.firebasestorage.app',
  messagingSenderId: '580141860911',
  appId: '1:580141860911:web:1538259ce98ccb67a79eda',
};

// Chave PÚBLICA VAPID para os lembretes push (gerada com: npx web-push generate-vapid-keys).
export const VAPID_PUBLIC_KEY = 'BDCNwD0dEF0Gk9ofWTVzVzzIDsAXdYdrqhz_tVZIokZKk1scidfGGVEh8gPpZs5yU2wtO0IobcJAkW14YfYFnVE';
