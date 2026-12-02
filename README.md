# Ray · pílula

App web (PWA) para a Raiany controlar o anticoncepcional: marca o comprimido do dia, vê a cartela e o calendário do mês, e recebe lembrete às 20:30 repetindo a cada 15 min até marcar.

- JS puro + Firebase via CDN (sem build)
- Login Google + Firestore (cada usuária só vê os próprios dados)
- Cartela configurável: padrão **28 contínuo** (cartelas emendadas, sem pausa); também aceita 21+7, 24+4 ou personalizada
- Sem `apiKey` em `js/config.js` → roda em **modo demo** (localStorage)

## Rodar local

```bash
python3 -m http.server 5173   # ou: npm run dev
# abrir http://localhost:5173
npm test                      # testes da lógica da cartela e do lembrete
```

## Configurar (uma vez)

### 1. Firebase
1. [console.firebase.google.com](https://console.firebase.google.com) → **Novo projeto** (ex.: `pilula-ray`).
2. **Authentication** → Começar → **Google** → ativar.
3. **Firestore Database** → Criar (modo produção, região `southamerica-east1`).
4. Configurações do projeto → **Seus apps** → Web `</>` → copie o `firebaseConfig` para `js/config.js`.

### 2. Hospedar (Firebase Hosting)
```bash
npm i -g firebase-tools
firebase login
firebase use --add            # escolha o projeto
firebase deploy               # sobe o site + regras do Firestore
```
Endereço: `https://SEU-PROJETO.web.app`. Em Authentication → Configurações → **Domínios autorizados**, confira se ele está lá.

### 3. Lembretes push
1. Gere as chaves: `npx web-push generate-vapid-keys`
2. Cole a **pública** em `VAPID_PUBLIC_KEY` no `js/config.js` e faça `firebase deploy` de novo.
3. Firebase → Configurações do projeto → **Contas de serviço** → *Gerar nova chave privada* (baixa um JSON).
4. GitHub → repo → Settings → Secrets and variables → **Actions** → criar:
   - `FIREBASE_SERVICE_ACCOUNT` = conteúdo inteiro do JSON
   - `VAPID_PUBLIC_KEY` = chave pública
   - `VAPID_PRIVATE_KEY` = chave privada
5. Aba **Actions** → *Lembrete da pílula* → **Run workflow** para testar.

6. **Disparo pontual (cron-job.org):** o agendamento do próprio GitHub atrasa horas, então quem dispara é o [cron-job.org](https://cron-job.org) (grátis):
   - GitHub → Settings → Developer settings → **Fine-grained tokens** → só este repositório, permissão **Actions: Read and write**.
   - cron-job.org → novo job: `POST https://api.github.com/repos/lbastoss/anticoncepcional-ray-app/actions/workflows/lembrete.yml/dispatches`
     com headers `Accept: application/vnd.github+json`, `Authorization: Bearer <token>`, corpo `{"ref":"main"}`,
     a cada 15 min das 18h às 23h, fuso `America/Sao_Paulo`. Resposta esperada: **204**.

O script só envia se já passou do horário configurado no app e o dia não foi marcado.

### 4. No iPhone da Raiany
1. Abrir o site no **Safari** → Compartilhar → **Adicionar à Tela de Início**.
2. Abrir pelo ícone **Ray**, entrar com Google.
3. Ajustes → Lembretes → **Ativar** (o iPhone só permite notificação de site pelo app da tela de início, iOS 16.4+).

## Estrutura

```
index.html, styles.css      interface
js/cycle.js                 lógica da cartela (usada pelo app e pelo lembrete)
js/store.js                 Firebase / modo demo
js/config.js                config do Firebase + chave VAPID pública
sw.js, manifest.webmanifest PWA (offline + push)
reminder/                   script do lembrete (GitHub Actions)
firestore.rules             regras de segurança
```

Dados no Firestore: `users/{uid}` (settings, pushSubs) e `users/{uid}/days/{AAAA-MM-DD}` (dia tomado).
