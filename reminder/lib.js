// Funções puras do lembrete (testáveis sem Firebase).
const TZ = 'America/Sao_Paulo';

/** Data e minuto do dia no fuso de Brasília. */
export function brNow(date = new Date()) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(date).map((x) => [x.type, x.value]),
  );
  return { key: `${p.year}-${p.month}-${p.day}`, min: Number(p.hour) * 60 + Number(p.minute) };
}

export function message(name, lateMin) {
  if (lateMin < 15) return { title: `${name}, hora da pílula 💊`, body: 'Toque para marcar que tomou.' };
  const t = lateMin < 60 ? `${lateMin} min` : `${Math.floor(lateMin / 60)}h${String(lateMin % 60).padStart(2, '0')}`;
  return { title: `${name}, ainda falta marcar a pílula`, body: `Já são ${t} de atraso. Tomou? Marca no app.` };
}
