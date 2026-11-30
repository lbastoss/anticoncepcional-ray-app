// Cole aqui o config do app Web do Firebase (Console → Configurações do projeto → Seus apps).
// Enquanto apiKey estiver vazio, o app roda em MODO DEMO (dados só neste aparelho).
export const firebaseConfig = {
  apiKey: '',
  authDomain: '',
  projectId: '',
  storageBucket: '',
  messagingSenderId: '',
  appId: '',
};

// Chave PÚBLICA VAPID para os lembretes push (gerada com: npx web-push generate-vapid-keys).
export const VAPID_PUBLIC_KEY = '';
