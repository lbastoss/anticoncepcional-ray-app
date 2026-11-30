// Lógica da cartela (estilo Yumi): N comprimidos ativos + M dias de pausa, em ciclo.
// Funções puras — usadas pelo app e pelo script de lembretes.

export const PRESETS = [
  { id: '28-0', label: '28 contínuo', activeDays: 28, pauseDays: 0 },
  { id: '21-7', label: '21 + 7 pausa', activeDays: 21, pauseDays: 7 },
  { id: '24-4', label: '24 + 4 pausa', activeDays: 24, pauseDays: 4 },
];

export const DEFAULT_SETTINGS = {
  name: 'Raiany',
  time: '20:30',
  activeDays: 28, // contínuo: cartelas emendadas, sem pausa
  pauseDays: 0,
  packStart: null, // 'YYYY-MM-DD' do 1º comprimido da cartela de referência
  since: null, // 'YYYY-MM-DD' em que começou a usar o app (antes disso nada conta como esquecido)
};

const pad = (n) => String(n).padStart(2, '0');

/** Date (local) -> 'YYYY-MM-DD' */
export function toKey(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** 'YYYY-MM-DD' -> dia em UTC (evita erro de horário de verão nas contas) */
function keyToUTC(k) {
  const [y, m, d] = k.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

export function keyToDate(k) {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function diffDays(aKey, bKey) {
  return Math.round((keyToUTC(aKey) - keyToUTC(bKey)) / 86400000);
}

export function addDays(k, n) {
  const d = new Date(keyToUTC(k) + n * 86400000);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/** Em que ponto da cartela está um dia. */
export function dayInfo(k, s) {
  if (!s.packStart) return { type: 'active', pill: null };
  const diff = diffDays(k, s.packStart);
  const cycle = s.activeDays + s.pauseDays;
  const pos = ((diff % cycle) + cycle) % cycle; // vale também para cartelas anteriores
  const before = diff < 0; // antes de começar a usar o app
  const packStart = addDays(k, -pos);
  if (pos < s.activeDays) return { type: 'active', pill: pos + 1, packStart, before };
  return { type: 'pause', pauseDay: pos - s.activeDays + 1, packStart, before };
}

/** packStart a partir de "hoje é o comprimido n" */
export function packStartFromPill(todayKey, n) {
  return addDays(todayKey, -(n - 1));
}

/** 'HH:MM' -> minutos */
export function toMinutes(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

/**
 * Status de um dia para exibição.
 * taken | missed | pending | late | pause | future | before
 */
export function dayStatus(k, s, logs, todayKey, nowMinutes) {
  const info = dayInfo(k, s);
  if (logs[k]) return 'taken';
  if (info.type === 'pause') return 'pause';
  if (info.before || (s.since && diffDays(k, s.since) < 0)) return 'before';
  const d = diffDays(k, todayKey);
  if (d > 0) return 'future';
  if (d < 0) return 'missed';
  return nowMinutes >= toMinutes(s.time) ? 'late' : 'pending';
}

/** Deve lembrar agora? (usado no app e no script) */
export function shouldRemind(s, logs, todayKey, nowMinutes) {
  return dayStatus(todayKey, s, logs, todayKey, nowMinutes) === 'late';
}

/** Resumo do mês (até ontem + hoje se já marcado): tomados / esquecidos */
export function monthSummary(year, month, s, logs, todayKey) {
  const days = new Date(year, month + 1, 0).getDate();
  let taken = 0, missed = 0;
  for (let d = 1; d <= days; d++) {
    const k = `${year}-${pad(month + 1)}-${pad(d)}`;
    if (diffDays(k, todayKey) > 0) break;
    const st = dayStatus(k, s, logs, todayKey, 0);
    if (st === 'taken') taken++;
    else if (st === 'missed') missed++;
  }
  return { active: taken + missed, taken, missed };
}
