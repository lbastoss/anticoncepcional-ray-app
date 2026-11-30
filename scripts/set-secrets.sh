#!/bin/zsh
# Cadastra no GitHub os 3 secrets do lembrete push, lendo direto dos arquivos (nada aparece na tela).
set -e
cd "$(dirname "$0")/.."
KEY=$(ls -t ~/Downloads/remedio-ray-firebase-adminsdk-*.json 2>/dev/null | head -1)
[ -z "$KEY" ] && KEY=$(ls -t .secrets/remedio-ray-firebase-adminsdk-*.json 2>/dev/null | head -1)
[ -z "$KEY" ] && { echo "Não achei a chave da conta de serviço em ~/Downloads. Gere em Firebase → Configurações → Contas de serviço."; exit 1; }
gh secret set FIREBASE_SERVICE_ACCOUNT < "$KEY"
node -e "process.stdout.write(require('./.secrets/vapid.json').publicKey)"  | gh secret set VAPID_PUBLIC_KEY
node -e "process.stdout.write(require('./.secrets/vapid.json').privateKey)" | gh secret set VAPID_PRIVATE_KEY
mkdir -p .secrets && [[ "$KEY" == ~/Downloads/* ]] && mv "$KEY" .secrets/ && chmod 600 .secrets/*.json
echo "✓ Secrets cadastrados. A chave foi guardada em .secrets/ (fora do git)."
gh secret list
