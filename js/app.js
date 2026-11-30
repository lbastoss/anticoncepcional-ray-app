import { getStore, DEMO } from './store.js';
import { VAPID_PUBLIC_KEY } from './config.js';
import {
  PRESETS, toKey, keyToDate, addDays, diffDays, dayInfo, dayStatus,
  monthSummary, packStartFromPill, toMinutes,
} from './cycle.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const RING = 339.3;

const state = { user: null, settings: null, logs: {}, view: 'today', cal: null, unsub: null, just: null };
let store;

const now = () => {
  const d = new Date();
  return { key: toKey(d), min: d.getHours() * 60 + d.getMinutes(), d };
};
const hhmm = (d) => d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const ddmm = (k) => keyToDate(k).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
const logTime = (log) => {
  const at = log?.at;
  if (!at) return new Date();
  return typeof at === 'number' ? new Date(at) : at.toDate();
};
const fmtDelay = (m) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`);
const buzz = () => navigator.vibrate?.(12);

// ---------- Boot ----------
async function init() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  store = await getStore();
  if (DEMO) $$('.js-demo').forEach((e) => (e.hidden = false));
  bind();

  store.onAuth(async (user) => {
    state.user = user;
    state.unsub?.();
    if (!user) {
      $('#main').hidden = true;
      $('#login').hidden = false;
      return;
    }
    state.settings = await store.loadSettings();
    $('#login').hidden = true;
    $('#main').hidden = false;
    state.unsub = store.watchLogs((logs) => { state.logs = logs; render(); });
    render();
    if (!state.settings.packStart) openOnboarding();
    resyncPush();
  });

  setInterval(() => state.settings && render(), 30_000);
  document.addEventListener('visibilitychange', () => !document.hidden && state.settings && render());
}

// ---------- Render ----------
function render() {
  const s = state.settings;
  $$('.js-name').forEach((e) => (e.textContent = s.name || 'Raiany'));
  const h = new Date().getHours();
  $('.js-greet').textContent = h >= 5 && h < 12 ? 'Bom dia' : h >= 12 && h < 18 ? 'Boa tarde' : 'Boa noite';
  renderToday();
  if (state.view === 'calendar') renderCalendar();
  if (state.view === 'settings') renderSettings();
  state.just = null;
}

function renderToday() {
  const s = state.settings;
  const { key, min } = now();
  const info = dayInfo(key, s);
  const st = dayStatus(key, s, state.logs, key, min);
  const btn = $('#btnTake');
  const chip = $('.js-chip');
  const hint = $('.js-hint');

  chip.className = 'chip js-chip' + (info.type === 'pause' ? ' pause' : st === 'late' ? ' late' : '');
  chip.textContent =
    info.type === 'pause' ? `Pausa · dia ${info.pauseDay} de ${s.pauseDays}`
    : info.pill ? `Comprimido ${info.pill} de ${s.activeDays}`
    : 'Cartela não configurada';

  btn.classList.toggle('done', st === 'taken');
  btn.classList.toggle('late', st === 'late');
  btn.classList.toggle('pause', st === 'pause');
  btn.disabled = st === 'pause';
  $('.js-take-label').textContent = st === 'taken' ? 'Tomado' : st === 'pause' ? 'Pausa' : 'Tomei';

  hint.classList.toggle('late', st === 'late');
  if (st === 'taken') hint.textContent = `Tomado às ${hhmm(logTime(state.logs[key]))} ✓`;
  else if (st === 'pause') {
    const left = s.pauseDays - info.pauseDay + 1;
    hint.textContent = left === 1 ? 'Nova cartela amanhã' : `Nova cartela em ${left} dias`;
  } else if (st === 'late') hint.textContent = `Atrasado há ${fmtDelay(min - toMinutes(s.time))}`;
  else hint.textContent = `Lembrete às ${s.time}`;
  $('.js-undo').hidden = st !== 'taken';

  // Cartela
  const blister = $('.js-blister');
  const pack = info.packStart;
  let taken = 0;
  if (!pack) { blister.innerHTML = ''; $('.js-pack-count').textContent = ''; }
  else {
    const html = [];
    for (let i = 0; i < s.activeDays + s.pauseDays; i++) {
      const k = addDays(pack, i);
      const isToday = k === key;
      if (i >= s.activeDays) { html.push(`<i class="bp pause${isToday ? ' today' : ''}"></i>`); continue; }
      const ds = dayStatus(k, s, state.logs, key, min);
      if (ds === 'taken') taken++;
      const cls = ['bp', ds, isToday && 'today', isToday && state.just === k && 'just'].filter(Boolean).join(' ');
      html.push(`<i class="${cls}" style="animation-delay:${i * 15}ms">${i + 1}</i>`);
    }
    blister.innerHTML = html.join('');
    $('.js-pack-count').textContent = `${taken}/${s.activeDays}`;
  }
  const frac = s.activeDays ? taken / s.activeDays : 0;
  $('.ring-fg').style.strokeDashoffset = st === 'taken' ? '' : String(RING * (1 - frac));
}

function renderCalendar(dir) {
  const s = state.settings;
  const { key, min } = now();
  if (!state.cal) { const d = new Date(); state.cal = { y: d.getFullYear(), m: d.getMonth() }; }
  const { y, m } = state.cal;
  const month = new Date(y, m, 1).toLocaleDateString('pt-BR', { month: 'long' });
  $('.js-month').textContent = `${month[0].toUpperCase()}${month.slice(1)} ${y}`;

  $('.js-lg-pause').hidden = !s.pauseDays;
  const sum = monthSummary(y, m, s, state.logs, key);
  $('.js-summary').innerHTML = sum.active
    ? `<b>${sum.taken}</b> de ${sum.active} tomados` + (sum.missed ? ` · ${sum.missed} esquecido${sum.missed > 1 ? 's' : ''}` : '')
    : diffDays(`${y}-${String(m + 1).padStart(2, '0')}-01`, key) > 0 ? 'Mês futuro' : 'Sem comprimidos neste mês';

  const first = new Date(y, m, 1).getDay();
  const days = new Date(y, m + 1, 0).getDate();
  const html = Array.from({ length: first }, () => '<div></div>');
  for (let d = 1; d <= days; d++) {
    const k = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const st = dayStatus(k, s, state.logs, key, min);
    const tappable = diffDays(k, key) <= 0 && (st !== 'pause' || state.logs[k]);
    const cls = ['cd', st, k === key && 'today', tappable && 'tap', state.just === k && 'just'].filter(Boolean).join(' ');
    html.push(`<div class="${cls}" data-key="${k}"><span>${d}</span></div>`);
  }
  const grid = $('.js-cal');
  grid.innerHTML = html.join('');
  grid.classList.remove('slide-l', 'slide-r');
  if (dir) { void grid.offsetWidth; grid.classList.add(dir > 0 ? 'slide-l' : 'slide-r'); }
}

function renderSettings() {
  const s = state.settings;
  const { key } = now();
  const setVal = (sel, v) => { const el = $(sel); if (document.activeElement !== el) el.value = v; };
  setVal('.js-in-name', s.name);
  setVal('.js-in-time', s.time);
  setVal('.js-in-active', s.activeDays);
  setVal('.js-in-pause', s.pauseDays);
  const info = dayInfo(key, s);
  setVal('.js-in-pill', info.type === 'active' && info.pill ? info.pill : '');
  $('.js-in-pill').placeholder = info.type === 'pause' ? 'pausa' : '—';
  $('.js-in-pill').max = s.activeDays;

  const match = PRESETS.find((p) => p.activeDays === s.activeDays && p.pauseDays === s.pauseDays);
  renderPresets($('.js-presets'), match?.id ?? 'custom');
  $('.js-custom').hidden = !!match;
  renderPush();
}

function renderPresets(el, selected) {
  el.innerHTML = [...PRESETS, { id: 'custom', label: 'Outro' }]
    .map((p) => `<button data-preset="${p.id}" class="${p.id === selected ? 'on' : ''}">${p.label}</button>`)
    .join('');
}

// ---------- Ações ----------
async function save(partial, msg = 'Salvo') {
  state.settings = { ...state.settings, ...partial };
  render();
  await store.saveSettings(state.settings);
  toast(msg);
}

async function takeToday() {
  const { key } = now();
  if (dayInfo(key, state.settings).type === 'pause' || state.logs[key]) return;
  buzz();
  const btn = $('#btnTake');
  btn.classList.remove('pop'); void btn.offsetWidth; btn.classList.add('pop');
  state.just = key;
  await store.setTaken(key, true);
  toast(`Boa, ${state.settings.name}! Marcado ✓`);
}

async function toggleDay(k) {
  const was = !!state.logs[k];
  state.just = was ? null : k;
  buzz();
  await store.setTaken(k, !was);
  toast(`${was ? 'Desmarcado' : 'Marcado'} ${ddmm(k)}`, 'Desfazer', () => store.setTaken(k, was));
}

// ---------- Lembretes (Web Push) ----------
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

function renderPush() {
  const status = $('.js-push-status');
  const btn = $('.js-push');
  const help = $('.js-push-help');
  btn.disabled = false;
  help.textContent = `Avisamos às ${state.settings.time} e a cada 15 min até você marcar.` + (state.settings.pauseDays ? ' Nos dias de pausa, nada.' : '');
  if (isIOS && !standalone()) {
    status.textContent = 'Indisponível no Safari';
    btn.textContent = 'Ativar'; btn.disabled = true;
    help.textContent = 'No iPhone: toque em Compartilhar → "Adicionar à Tela de Início", abra o app por lá e ative aqui.';
  } else if (!pushSupported()) {
    status.textContent = 'Não suportado'; btn.disabled = true;
  } else if (!VAPID_PUBLIC_KEY) {
    status.textContent = 'Falta configurar'; btn.textContent = 'Ativar'; btn.disabled = true;
    help.textContent = 'Falta a chave VAPID em js/config.js (ver README).';
  } else if (Notification.permission === 'granted') {
    status.textContent = 'Ativados ✓'; btn.textContent = 'Testar';
  } else if (Notification.permission === 'denied') {
    status.textContent = 'Bloqueados'; btn.disabled = true;
    help.textContent = 'Libere em Ajustes do iPhone → Notificações → Ray.';
  } else {
    status.textContent = 'Desativados'; btn.textContent = 'Ativar';
  }
}

function urlB64ToUint8(b64) {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function subscribePush() {
  const reg = await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription())
    ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64ToUint8(VAPID_PUBLIC_KEY) }));
  await store.savePushSub(sub.toJSON());
}

async function onPushButton() {
  if (Notification.permission === 'granted') {
    const reg = await navigator.serviceWorker.ready;
    reg.showNotification(`${state.settings.name}, teste ok 💊`, { body: 'É assim que o lembrete vai aparecer.', icon: 'icons/icon-192.png' });
    return;
  }
  const perm = await Notification.requestPermission();
  if (perm === 'granted') {
    try { await subscribePush(); toast('Lembretes ativados'); }
    catch (e) { console.error(e); toast('Não consegui ativar'); }
  }
  renderPush();
}

async function resyncPush() {
  if (DEMO || !VAPID_PUBLIC_KEY || !pushSupported() || Notification.permission !== 'granted') return;
  try { await subscribePush(); } catch (e) { console.warn('push resync', e); }
}

// ---------- Onboarding ----------
const ob = { active: 28, pause: 0, pill: 1, preset: '28-0' };

function openOnboarding() {
  $('#onboard').hidden = false;
  renderOnboarding();
}

function renderOnboarding() {
  renderPresets($('.js-ob-presets'), ob.preset);
  $('.js-ob-custom').hidden = ob.preset !== 'custom';
  const total = ob.active + ob.pause;
  ob.pill = Math.min(Math.max(ob.pill, 1), total);
  $('.js-ob-pill').textContent = ob.pill <= ob.active ? ob.pill : `Pausa ${ob.pill - ob.active}`;
}

async function saveOnboarding() {
  const { key } = now();
  $('#onboard').hidden = true;
  await save({
    activeDays: ob.active, pauseDays: ob.pause,
    packStart: packStartFromPill(key, ob.pill),
    since: key,
    time: $('.js-ob-time').value || '20:30',
  }, 'Tudo pronto ✨');
}

// ---------- Toast ----------
let toastTimer;
function toast(text, action, fn) {
  const t = $('#toast');
  $('.js-toast-text').textContent = text;
  const b = $('.js-toast-action');
  b.hidden = !action;
  b.textContent = action || '';
  b.onclick = () => { t.classList.remove('show'); fn?.(); };
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), action ? 4000 : 2200);
}

// ---------- Eventos ----------
function go(view) {
  state.view = view;
  $$('.view').forEach((v) => (v.hidden = v.dataset.view !== view));
  $$('.tab').forEach((t) => t.classList.toggle('active', t.dataset.go === view));
  window.scrollTo({ top: 0 });
  render();
}

function bind() {
  $('#btnLogin').onclick = () => store.signIn().catch((e) => toast(e.message));
  $('#btnTake').onclick = takeToday;
  $('.js-undo').onclick = () => store.setTaken(now().key, false);
  $$('.tab').forEach((t) => (t.onclick = () => go(t.dataset.go)));

  // Calendário
  const shift = (n) => {
    const d = new Date(state.cal.y, state.cal.m + n, 1);
    state.cal = { y: d.getFullYear(), m: d.getMonth() };
    renderCalendar(n);
  };
  $('.js-prev').onclick = () => shift(-1);
  $('.js-next').onclick = () => shift(1);
  $('.js-cal').onclick = (e) => {
    const cell = e.target.closest('.cd.tap');
    if (cell) toggleDay(cell.dataset.key);
  };
  let x0 = null; // swipe entre meses
  $('.js-cal').addEventListener('touchstart', (e) => (x0 = e.touches[0].clientX), { passive: true });
  $('.js-cal').addEventListener('touchend', (e) => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0;
    if (Math.abs(dx) > 60) shift(dx < 0 ? 1 : -1);
    x0 = null;
  });

  // Ajustes
  $('.js-in-name').onchange = (e) => e.target.value.trim() && save({ name: e.target.value.trim() });
  $('.js-in-time').onchange = (e) => e.target.value && save({ time: e.target.value });
  $('.js-presets').onclick = (e) => {
    const id = e.target.dataset.preset;
    if (!id) return;
    if (id === 'custom') { renderPresets($('.js-presets'), 'custom'); $('.js-custom').hidden = false; return; }
    const p = PRESETS.find((x) => x.id === id);
    save({ activeDays: p.activeDays, pauseDays: p.pauseDays });
  };
  const saveCustom = () => {
    const a = +$('.js-in-active').value, p = +$('.js-in-pause').value;
    if (a >= 1 && p >= 0) save({ activeDays: a, pauseDays: p });
  };
  $('.js-in-active').onchange = saveCustom;
  $('.js-in-pause').onchange = saveCustom;
  $('.js-in-pill').onchange = (e) => {
    const n = +e.target.value;
    if (n >= 1 && n <= state.settings.activeDays) save({ packStart: packStartFromPill(now().key, n) });
  };
  $('.js-push').onclick = onPushButton;
  $('.js-logout').onclick = () => store.signOut();

  // Onboarding
  $('.js-ob-presets').onclick = (e) => {
    const id = e.target.dataset.preset;
    if (!id) return;
    ob.preset = id;
    const p = PRESETS.find((x) => x.id === id);
    if (p) { ob.active = p.activeDays; ob.pause = p.pauseDays; }
    renderOnboarding();
  };
  $('.js-ob-active').onchange = (e) => { ob.active = Math.max(1, +e.target.value || 21); renderOnboarding(); };
  $('.js-ob-pause').onchange = (e) => { ob.pause = Math.max(0, +e.target.value || 0); renderOnboarding(); };
  $('.js-ob-minus').onclick = () => { ob.pill--; buzz(); renderOnboarding(); };
  $('.js-ob-plus').onclick = () => { ob.pill++; buzz(); renderOnboarding(); };
  $('.js-ob-save').onclick = saveOnboarding;
}

init();
