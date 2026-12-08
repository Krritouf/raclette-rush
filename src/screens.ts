// The screens over the world, in CSS pixels, in the look of src/render/art.ts: the title, the
// HUD, the pause, the end of a run, the shop, the missions and the settings. Each screen draws its
// buttons through Ui and wires them to the Actions; it never changes the game's state itself.

import type { Actions, App } from './app';
import { ACCESSORIES, CHEESES, LEVELS, MISSIONS, cheeseById } from './config';
import { isUnlocked, totalStars } from './game/levels';
import { describe, missionDef, progressWith } from './game/missions';
import type { PowerType } from './game/types';
import { getLang, tr } from './i18n';
import { INK, artAccessory, artGearIcon, artLock, artLogo, artPauseIcon, artPill, artPotato, artPowerIcon, artStar, artWheel, roundRect } from './render/art';
import { NAVY, font, text } from './ui';

type Ctx = CanvasRenderingContext2D;

const CREAM = '#fff6e2', GREEN = '#4f9a2e', BROWN = '#a0521c';

/** Draws the screen of the current scene. */
export function drawScreen(ctx: Ctx, app: App, act: Actions): void {
  switch (app.scene) {
    case 'title': title(ctx, app, act); break;
    case 'play': hud(ctx, app, act); break;
    case 'pause': hud(ctx, app, act, false); pause(ctx, app, act); break;
    case 'over': over(ctx, app, act); break;
    case 'shop': shop(ctx, app, act); break;
    case 'missions': missions(ctx, app, act); break;
    case 'settings': settings(ctx, app, act); break;
    case 'levels': levels(ctx, app, act); break;
    case 'homescreen': title(ctx, app, act); homescreen(ctx, app, act); break;
  }
  toasts(ctx, app);
}

// ---------- shared pieces ----------
function pad(app: App): { l: number; r: number; t: number; b: number } {
  const p = 14 * app.view.u, i = app.view.inset;
  return { l: p + i.l, r: p + i.r, t: p + i.t, b: p + i.b };
}

function dim(ctx: Ctx, app: App, a = 0.5): void {
  ctx.fillStyle = `rgba(15,30,50,${a})`; ctx.fillRect(0, 0, app.view.W, app.view.H);
}

/** A potato centred on (cx, cy), about 2.4 × s wide. */
function potato(ctx: Ctx, cx: number, cy: number, s: number): void {
  ctx.save(); ctx.translate(cx, cy); ctx.scale(s / 9, s / 9); artPotato(ctx); ctx.restore();
}
const potatoIcon = (ctx: Ctx, cx: number, cy: number, s: number): void => potato(ctx, cx, cy, s * 0.85);

/** A dark pill with a potato and a number: the bank. x is its left edge, or its right edge. */
function bank(ctx: Ctx, app: App, x: number, cy: number, n: number, align: 'left' | 'right' = 'right'): void {
  const u = app.view.u, s = String(n), h = 34 * u;
  ctx.font = font(21 * u, true);
  const w = ctx.measureText(s).width + 52 * u;
  const x0 = align === 'right' ? x - w : x;
  artPill(ctx, x0, cy, w, h);
  potato(ctx, x0 + 20 * u, cy, 9 * u);
  text(ctx, s, x0 + 38 * u, cy + 1, 21 * u, { display: true, align: 'left', color: '#fff', raw: true });
}

/** A screen's top bar: the back button, the title and the bank. */
function header(ctx: Ctx, app: App, act: Actions, label: string): number {
  const { W, u } = app.view, p = pad(app), h = 46 * u;
  app.ui.button(ctx, { id: 'back', x: p.l, y: p.t, w: h, h, label: '', style: 'ghost', action: () => act.back(),
    icon: (c, cx, cy, s) => { c.strokeStyle = NAVY; c.lineWidth = s * 0.32; c.lineCap = 'round'; c.lineJoin = 'round';
      c.beginPath(); c.moveTo(cx + s * 0.35, cy - s * 0.7); c.lineTo(cx - s * 0.4, cy); c.lineTo(cx + s * 0.35, cy + s * 0.7); c.stroke(); } });
  text(ctx, label, W / 2, p.t + h / 2, 34 * u, { display: true, color: '#fff', outline: INK, outlineW: 7 * u, maxW: W - 2 * (p.l + h + 90 * u) });
  bank(ctx, app, W - p.r, p.t + h / 2, app.save.bank);
  return p.t + h + 18 * u;
}

function bar(ctx: Ctx, x: number, y: number, w: number, h: number, k: number, col: string): void {
  roundRect(ctx, x, y, w, h, h / 2); ctx.fillStyle = 'rgba(42,59,82,0.15)'; ctx.fill();
  if (k > 0) {
    roundRect(ctx, x, y, Math.max(h, w * Math.min(1, k)), h, h / 2); ctx.fillStyle = col; ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.3)'; roundRect(ctx, x + h * 0.3, y + h * 0.15, Math.max(0, w * Math.min(1, k) - h * 0.6), h * 0.3, h * 0.15); ctx.fill();
  }
  roundRect(ctx, x, y, w, h, h / 2); ctx.strokeStyle = INK; ctx.lineWidth = Math.max(1.5, h * 0.14); ctx.stroke();
}

/** A cream card with a dark outline and a shadow under it. */
function panel(ctx: Ctx, x: number, y: number, w: number, h: number, u: number): void {
  roundRect(ctx, x, y + 6 * u, w, h, 20 * u); ctx.fillStyle = 'rgba(15,30,50,0.35)'; ctx.fill();
  roundRect(ctx, x, y, w, h, 20 * u); ctx.fillStyle = CREAM; ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = Math.max(2, 2.6 * u); ctx.stroke();
}

/** One slice of cheese (a quarter of a wheel) for counting portions. */
function slice(ctx: Ctx, x: number, y: number, r: number, full: boolean): void {
  ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, r, -Math.PI / 2, 0); ctx.closePath();
  ctx.fillStyle = full ? '#f7d46a' : 'rgba(42,59,82,0.15)'; ctx.fill();
  if (full) { ctx.lineJoin = 'round'; ctx.strokeStyle = INK; ctx.lineWidth = Math.max(1.4, r * 0.16); ctx.stroke(); }
}

// ---------- the title ----------
function title(ctx: Ctx, app: App, act: Actions): void {
  const { W, H, u } = app.view, p = pad(app), ui = app.ui;
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, 'rgba(15,30,50,0.3)'); g.addColorStop(1, 'rgba(15,30,50,0.05)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

  const logo = Math.min(62 * u, (W - 40) / 4.6);
  const bw = Math.min(470 * u, W - p.l - p.r), playH = 64 * u, rowH = 50 * u, gap = 14 * u;
  const total = logo * 2.3 + gap * 2 + playH + rowH;
  let y = Math.max(p.t + 44 * u, (H - total) / 2);
  ctx.save(); ctx.translate(W / 2 + logo * 0.45, y + logo * 1.05); artLogo(ctx, logo, app.t); ctx.restore();
  y += logo * 2.3 + gap;
  const aw = (bw - gap) * 0.54;
  ui.button(ctx, { id: 'adventure', x: W / 2 - bw / 2, y, w: aw, h: playH, label: 'AVENTURE', style: 'primary', action: () => act.goto('levels'),
    icon: (c, cx, cy, s) => { c.save(); c.translate(cx, cy + s * 0.15); artStar(c, s * 0.85, true); c.restore(); } });
  ui.button(ctx, { id: 'quick', x: W / 2 - bw / 2 + aw + gap, y, w: bw - aw - gap, h: playH, label: 'PARTIE RAPIDE', action: () => act.quick(),
    icon: (c, cx, cy, s) => { c.fillStyle = NAVY; c.beginPath(); c.moveTo(cx - s * 0.5, cy - s * 0.7); c.lineTo(cx + s * 0.65, cy); c.lineTo(cx - s * 0.5, cy + s * 0.7); c.closePath(); c.fill(); } });
  y += playH + gap;
  const tw3 = (bw - 2 * gap) / 3;
  ui.button(ctx, { id: 'shop', x: W / 2 - bw / 2, y, w: tw3, h: rowH, label: 'BOUTIQUE', action: () => act.goto('shop'), icon: potatoIcon });
  ui.button(ctx, { id: 'daily', x: W / 2 - bw / 2 + tw3 + gap, y, w: tw3, h: rowH, label: 'DÉFI DU JOUR', action: () => act.daily(), icon: calendarIcon });
  ui.button(ctx, { id: 'missions', x: W / 2 + bw / 2 - tw3, y, w: tw3, h: rowH, label: 'MISSIONS', action: () => act.goto('missions'),
    icon: (c, cx, cy, s) => { c.strokeStyle = '#d52b1e'; c.lineWidth = s * 0.34; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); c.moveTo(cx - s * 0.6, cy); c.lineTo(cx - s * 0.1, cy + s * 0.5); c.lineTo(cx + s * 0.7, cy - s * 0.6); c.stroke(); } });

  const gs = 48 * u;
  ui.button(ctx, { id: 'settings', x: W - p.r - gs, y: p.t, w: gs, h: gs, label: '', style: 'ghost', action: () => act.goto('settings'), icon: artGearIcon });
  if (app.fullscreen.way !== 'none') {
    const on = app.fullscreen.on;
    ui.button(ctx, { id: 'fullscreen', x: W - p.r - 2 * gs - 12 * u, y: p.t, w: gs, h: gs, label: '', style: 'ghost',
      action: () => act.fullscreen(), icon: (c, cx, cy, s) => fullscreenIcon(c, cx, cy, s, on) });
  }
  bank(ctx, app, p.l, p.t + gs / 2, app.save.bank, 'left');
  if (app.save.best > 0) {
    const s = tr(`Record : ${app.save.best} m`);
    ctx.font = font(18 * u, true);
    const w = ctx.measureText(s).width + 32 * u, cy = H - p.b - 18 * u;
    artPill(ctx, p.l, cy, w, 34 * u);
    text(ctx, s, p.l + w / 2, cy + 1, 18 * u, { display: true, color: '#fff', raw: true });
  }
}

/** A little calendar page with today's date on it. */
function calendarIcon(ctx: Ctx, cx: number, cy: number, s: number): void {
  const w = s * 1.5, h = s * 1.5, x = cx - w / 2, y = cy - h / 2;
  roundRect(ctx, x, y, w, h, s * 0.2); ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.strokeStyle = NAVY; ctx.lineWidth = s * 0.16; ctx.stroke();
  ctx.fillStyle = '#d52b1e'; ctx.fillRect(x + ctx.lineWidth / 2, y + ctx.lineWidth / 2, w - ctx.lineWidth, h * 0.3);
  text(ctx, String(new Date().getDate()), cx, cy + h * 0.16, s * 0.85, { display: true, color: NAVY, raw: true });
}

/** Four corners pointing out (go full screen) or in (leave it). */
function fullscreenIcon(ctx: Ctx, cx: number, cy: number, s: number, on: boolean): void {
  ctx.strokeStyle = NAVY; ctx.lineWidth = s * 0.26; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const a = s * 0.85, b = s * 0.35;
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const x = cx + sx * (on ? b : a), y = cy + sy * (on ? b : a), d = on ? 1 : -1; // the corner's elbow, its arms pointing in or out
    ctx.beginPath(); ctx.moveTo(x + sx * d * (a - b), y); ctx.lineTo(x, y); ctx.lineTo(x, y + sy * d * (a - b)); ctx.stroke();
  }
}

/** Safari's share button: a box with an arrow going up out of it. */
function shareIcon(ctx: Ctx, cx: number, cy: number, s: number): void {
  ctx.strokeStyle = '#1a73e8'; ctx.lineWidth = s * 0.16; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(cx - s * 0.35, cy - s * 0.15); ctx.lineTo(cx - s * 0.6, cy - s * 0.15); ctx.lineTo(cx - s * 0.6, cy + s * 0.85);
  ctx.lineTo(cx + s * 0.6, cy + s * 0.85); ctx.lineTo(cx + s * 0.6, cy - s * 0.15); ctx.lineTo(cx + s * 0.35, cy - s * 0.15); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx, cy + s * 0.35); ctx.lineTo(cx, cy - s * 0.9); ctx.moveTo(cx - s * 0.32, cy - s * 0.6); ctx.lineTo(cx, cy - s * 0.92); ctx.lineTo(cx + s * 0.32, cy - s * 0.6); ctx.stroke();
}

/** On an iPhone: how to get the game full screen (Safari does not allow it): add it to the home screen. */
function homescreen(ctx: Ctx, app: App, act: Actions): void {
  const { W, H, u } = app.view;
  dim(ctx, app, 0.6);
  const pw = Math.min(520 * u, W - 24), ph = Math.min(H - 20, 300 * u);
  const px = W / 2 - pw / 2, py = H / 2 - ph / 2;
  panel(ctx, px, py, pw, ph, u);
  let y = py + 32 * u;
  text(ctx, 'JOUER EN PLEIN ÉCRAN', W / 2, y, 26 * u, { display: true, maxW: pw - 30 * u });
  y += 30 * u;
  text(ctx, "Sur iPhone, Safari ne permet pas le plein écran : ajoute le jeu à ton écran d’accueil.", W / 2, y, 14 * u,
    { weight: 600, color: 'rgba(42,59,82,0.8)', maxW: pw - 30 * u });
  const steps: [string, ((c: Ctx, cx: number, cy: number, s: number) => void) | null][] = [
    ['Touche le bouton Partager de Safari', shareIcon],
    ["Choisis « Sur l’écran d’accueil »", null],
    ['Lance Raclette Rush depuis son icône', null],
  ];
  y += 36 * u;
  steps.forEach(([s, icon], i) => {
    const x = px + 34 * u;
    ctx.beginPath(); ctx.arc(x, y, 13 * u, 0, Math.PI * 2); ctx.fillStyle = '#ffd257'; ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 2 * u; ctx.stroke();
    text(ctx, String(i + 1), x, y + 1, 16 * u, { display: true, raw: true });
    const tw = text(ctx, s, x + 24 * u, y, 17 * u, { weight: 700, align: 'left', maxW: pw - 110 * u });
    if (icon) icon(ctx, x + 24 * u + tw + 22 * u, y, 13 * u);
    y += 36 * u;
  });
  const bw = Math.min(200 * u, pw - 40 * u), bh = 48 * u;
  app.ui.button(ctx, { id: 'ok', x: W / 2 - bw / 2, y: py + ph - bh - 18 * u, w: bw, h: bh, label: 'COMPRIS', style: 'primary', action: () => act.back() });
}

// ---------- in play ----------
const POWER_COL: Record<PowerType, string> = { shield: '#ffd35a', magnet: '#ff6a5a', turbo: '#8fe05a', heal: '#ff8fb0' };

function hud(ctx: Ctx, app: App, act: Actions, buttons = true): void {
  const { W, H, u } = app.view, p = pad(app), run = app.run, m = run.m;
  // the distance (the level in the Adventure) and the potatoes, on dark pills
  const dist = run.level ? tr(`NIVEAU ${(app.level ?? 0) + 1}`) : `${run.meters} m`;
  if (run.level) progressBar(ctx, app);
  ctx.font = font(24 * u, true);
  const dw = Math.max(110 * u, ctx.measureText(dist).width + 36 * u);
  artPill(ctx, p.l, p.t + 18 * u, dw, 38 * u);
  text(ctx, dist, p.l + dw / 2, p.t + 19 * u, 24 * u, { display: true, color: '#fff', raw: true });
  bank(ctx, app, p.l, p.t + 62 * u, run.stats.potatoes, 'left');
  // the wheel's slices left, as a little wheel
  ctx.save(); ctx.translate(p.l + 20 * u, p.t + 108 * u);
  artWheel(ctx, run.cheese.id, 17 * u, m.portions, m.maxPortions, -Math.PI / 2);
  ctx.restore();

  const bs = 48 * u;
  if (buttons) app.ui.button(ctx, { id: 'pause', x: W - p.r - bs, y: p.t, w: bs, h: bs, label: '', style: 'ghost', action: () => act.pause(), icon: artPauseIcon });
  // the bonuses in use, a ring for the time left
  const T = run.tune.powers;
  const active: [PowerType, number][] = [];
  if (run.shield) active.push(['shield', 1]);
  if (run.magnet > 0) active.push(['magnet', run.magnet / T.magnetTime]);
  if (run.turbo > 0) active.push(['turbo', run.turbo / T.turboTime]);
  active.forEach(([t, k], i) => {
    const x = W - p.r - bs / 2, y = p.t + bs + 34 * u + i * 48 * u, r = 19 * u;
    ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 2 * u; ctx.stroke();
    ctx.strokeStyle = POWER_COL[t]; ctx.lineWidth = 4.5 * u; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(x, y, r - 4 * u, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k); ctx.stroke();
    ctx.save(); ctx.translate(x, y); ctx.scale(0.62 * u, 0.62 * u); artPowerIcon(ctx, t); ctx.restore();
  });

  if (run.hint) {
    const pulse = 1 + Math.sin(app.t * 10) * 0.06;
    const big = run.hint === 'tap' ? 'TOUCHE !' : 'RESTE APPUYÉ !';
    const sub = run.hint === 'tap' ? 'pour sauter' : 'pour un grand saut';
    text(ctx, big, W / 2, H * 0.3, 46 * u * pulse, { display: true, color: '#ffe68a', outline: INK, outlineW: 8 * u });
    text(ctx, sub, W / 2, H * 0.3 + 42 * u, 22 * u, { weight: 700, color: '#fff', outline: INK, outlineW: 5 * u });
    const k = (app.t * 1.5) % 1;
    ctx.strokeStyle = `rgba(255,255,255,${1 - k})`; ctx.lineWidth = 4 * u;
    ctx.beginPath(); ctx.arc(W / 2, H * 0.3 + 100 * u, 14 * u + k * 30 * u, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.95)'; ctx.beginPath(); ctx.arc(W / 2, H * 0.3 + 100 * u, 12 * u, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 2 * u; ctx.stroke();
  }
}

/** The way to the finish line, top centre: the wheel moving along, the flag at the end. */
function progressBar(ctx: Ctx, app: App): void {
  const { W, u } = app.view, p = pad(app), run = app.run;
  const w = Math.min(360 * u, W * 0.36), x = W / 2 - w / 2, y = p.t + 18 * u, h = 12 * u;
  roundRect(ctx, x, y - h / 2, w, h, h / 2); ctx.fillStyle = 'rgba(25,40,60,0.55)'; ctx.fill();
  roundRect(ctx, x, y - h / 2, Math.max(h, w * run.progress), h, h / 2); ctx.fillStyle = '#ffd257'; ctx.fill();
  roundRect(ctx, x, y - h / 2, w, h, h / 2); ctx.strokeStyle = INK; ctx.lineWidth = 2 * u; ctx.stroke();
  // the flag at the end
  ctx.strokeStyle = INK; ctx.lineWidth = 2.2 * u; ctx.beginPath(); ctx.moveTo(x + w, y + h); ctx.lineTo(x + w, y - 18 * u); ctx.stroke();
  for (let c = 0; c < 3; c++) for (let r = 0; r < 2; r++) { ctx.fillStyle = (c + r) % 2 ? '#ffffff' : INK; ctx.fillRect(x + w + c * 4 * u, y - 18 * u + r * 4 * u, 4 * u, 4 * u); }
  ctx.save(); ctx.translate(x + w * run.progress, y); artWheel(ctx, run.cheese.id, 10 * u, run.m.portions, run.m.maxPortions, run.m.a); ctx.restore();
}

// ---------- pause ----------
function column(ctx: Ctx, app: App, items: { id: string; label: string; action: () => void; style?: 'primary' | 'secondary' }[], top: number): void {
  const { W, u } = app.view, bw = Math.min(290 * u, W - 40), bh = 52 * u, gap = 14 * u;
  items.forEach((it, i) => app.ui.button(ctx, { ...it, x: W / 2 - bw / 2, y: top + i * (bh + gap), w: bw, h: bh }));
}

function pause(ctx: Ctx, app: App, act: Actions): void {
  const { W, H, u } = app.view;
  dim(ctx, app, 0.55);
  const h = 64 * u + 4 * 66 * u, top = Math.max(10, (H - h) / 2);
  text(ctx, 'PAUSE', W / 2, top + 22 * u, 44 * u, { display: true, color: '#fff', outline: INK, outlineW: 8 * u });
  column(ctx, app, [
    { id: 'resume', label: 'REPRENDRE', action: () => act.resume(), style: 'primary' },
    { id: 'restart', label: 'RECOMMENCER', action: () => act.restart() },
    { id: 'settings', label: 'RÉGLAGES', action: () => act.goto('settings') },
    { id: 'menu', label: 'MENU', action: () => act.menu() },
  ], top + 62 * u);
}

// ---------- the end of a run ----------
function over(ctx: Ctx, app: App, act: Actions): void {
  const { W, H, u } = app.view, s = app.summary, ui = app.ui;
  if (s?.level?.won) { levelWon(ctx, app, act); return; }
  dim(ctx, app, Math.min(0.55, app.sceneT * 2));
  if (!s) return;
  if (s.level) { levelOver(ctx, app, act); return; }
  const lines = s.completed.length;
  const pw = Math.min(470 * u, W - 24), ph = Math.min(H - 20, (262 + lines * 26 + (s.affordable ? 26 : 0) + (s.daily ? 24 : 0)) * u);
  const px = W / 2 - pw / 2, py = H / 2 - ph / 2;
  panel(ctx, px, py, pw, ph, u);
  let y = py + 32 * u;
  text(ctx, s.reason, W / 2, y, 24 * u, { display: true, maxW: pw - 30 * u });
  y += 48 * u;
  text(ctx, `${s.meters} m`, W / 2, y, 54 * u, { display: true, color: '#ffd257', outline: INK, outlineW: 8 * u, raw: true });
  y += 40 * u;
  if (s.daily) {
    // the daily challenge: the day's best, to compare with friends
    const day = new Date().toLocaleDateString(getLang(), { day: 'numeric', month: 'long' });
    const pulse = s.daily.record ? 1 + Math.sin(app.t * 8) * 0.05 : 1;
    text(ctx, `${tr('DÉFI DU JOUR')} · ${day}`, W / 2, y - 6 * u, 15 * u, { weight: 700, color: BROWN, raw: true });
    text(ctx, s.daily.record ? 'MEILLEUR DU JOUR !' : tr(`Meilleur du jour : ${s.daily.best} m`), W / 2, y + 16 * u, (s.daily.record ? 20 : 17) * u * pulse,
      { display: !!s.daily.record, weight: 700, color: s.daily.record ? '#e8432f' : 'rgba(42,59,82,0.7)', raw: !s.daily.record });
    y += 24 * u;
  } else if (s.record) {
    const pulse = 1 + Math.sin(app.t * 8) * 0.05;
    text(ctx, 'NOUVEAU RECORD !', W / 2, y, 22 * u * pulse, { display: true, color: '#e8432f' });
  } else text(ctx, `Record : ${s.best} m`, W / 2, y, 18 * u, { color: 'rgba(42,59,82,0.7)' });
  y += 34 * u;
  const pt = `+${s.potatoes}`;
  ctx.font = font(26 * u, true);
  const tw = ctx.measureText(pt).width;
  potato(ctx, W / 2 - tw / 2 - 16 * u, y, 11 * u);
  text(ctx, pt, W / 2 + 8 * u, y + 1, 26 * u, { display: true, raw: true });
  y += 30 * u;
  for (const c of s.completed) {
    text(ctx, `✓ ${tr(describe(c.def))}  +${c.def.reward}`, W / 2, y, 16 * u, { weight: 700, color: GREEN, maxW: pw - 30 * u, raw: true });
    y += 26 * u;
  }
  if (s.affordable) { text(ctx, `Tu peux acheter : ${s.affordable.name} !`, W / 2, y, 16 * u, { weight: 700, color: BROWN, maxW: pw - 30 * u }); y += 26 * u; }
  const bh = 52 * u, by = py + ph - bh - 22 * u, gap = 12 * u;
  const n = s.affordable ? 3 : 2, bw = (pw - 40 * u - gap * (n - 1)) / n;
  ui.button(ctx, { id: 'again', x: px + 20 * u, y: by, w: bw, h: bh, label: 'REJOUER', style: 'primary', action: () => act.restart() });
  ui.button(ctx, { id: 'menu', x: px + 20 * u + bw + gap, y: by, w: bw, h: bh, label: 'MENU', action: () => act.menu() });
  if (s.affordable) ui.button(ctx, { id: 'shop', x: px + 20 * u + 2 * (bw + gap), y: by, w: bw, h: bh, label: 'BOUTIQUE', action: () => { act.menu(); act.goto('shop'); }, icon: potatoIcon });
}

/** The potatoes of the run, centred on (cx, y): "+12", or "+12 / 40" in a level. */
function potatoesLine(ctx: Ctx, u: number, cx: number, y: number, n: number, total = 0): void {
  const pt = total ? `+${n} / ${total}` : `+${n}`;
  ctx.font = font(26 * u, true);
  const tw = ctx.measureText(pt).width;
  potato(ctx, cx - tw / 2 - 16 * u, y, 11 * u);
  text(ctx, pt, cx + 8 * u, y + 1, 26 * u, { display: true, raw: true });
}

/**
 * A level won: a compact panel at the top of the screen, so the friends at the table stay in view
 * below it (the camera moves the feast down, src/render/world.ts).
 */
function levelWon(ctx: Ctx, app: App, act: Actions): void {
  const { W, H, u } = app.view, s = app.summary!, lv = s.level!, ui = app.ui, p = pad(app);
  // a light shade behind the panel only, fading out before the guests
  const shade = ctx.createLinearGradient(0, 0, 0, H * 0.6);
  shade.addColorStop(0, `rgba(15,30,50,${Math.min(0.4, app.sceneT)})`); shade.addColorStop(1, 'rgba(15,30,50,0)');
  ctx.fillStyle = shade; ctx.fillRect(0, 0, W, H * 0.6);
  const lines = s.completed.length;
  const pw = Math.min(560 * u, W - 24), ph = (232 + lines * 18) * u;
  const px = W / 2 - pw / 2, py = p.t;
  panel(ctx, px, py, pw, ph, u);
  let y = py + 26 * u;
  text(ctx, 'BON APPÉTIT !', W / 2, y, 32 * u, { display: true, color: '#ffd257', outline: INK, outlineW: 6 * u });
  y += 30 * u;
  text(ctx, `${tr(`NIVEAU ${lv.index + 1}`)} — ${tr(lv.name)}`, W / 2, y, 15 * u, { weight: 700, color: 'rgba(42,59,82,0.75)', maxW: pw - 30 * u, raw: true });
  y += 34 * u;
  // the stars, one after the other
  const labels = ['Arrivé au repas', 'La moitié des patates', 'Sans perdre une part'];
  for (let k = 0; k < 3; k++) {
    const sx = W / 2 + (k - 1) * pw * 0.28, t = Math.max(0, Math.min(1, (app.sceneT - 0.3 - k * 0.35) * 4));
    const pop = lv.stars[k] ? 1 + Math.sin(t * Math.PI) * 0.35 : 1;
    ctx.save(); ctx.translate(sx, y); ctx.scale(pop, pop); artStar(ctx, 20 * u, lv.stars[k] && t > 0); ctx.restore();
    text(ctx, labels[k], sx, y + 31 * u, 12 * u, { weight: 700, color: lv.stars[k] ? NAVY : 'rgba(42,59,82,0.45)', maxW: pw * 0.28 - 6 * u });
  }
  y += 56 * u;
  potatoesLine(ctx, u * 0.85, W / 2, y, s.potatoes, lv.total);
  y += 22 * u;
  for (const c of s.completed) {
    text(ctx, `✓ ${tr(describe(c.def))}  +${c.def.reward}`, W / 2, y, 13 * u, { weight: 700, color: GREEN, maxW: pw - 30 * u, raw: true });
    y += 18 * u;
  }
  const bh = 44 * u, by = py + ph - bh - 16 * u, gap = 10 * u;
  const buttons: { id: string; label: string; action: () => void; primary?: boolean }[] = [
    ...(lv.next ? [{ id: 'next', label: 'SUIVANT', action: () => act.nextLevel(), primary: true }] : []),
    { id: 'again', label: 'REJOUER', action: () => act.restart(), primary: !lv.next },
    { id: 'levels', label: 'NIVEAUX', action: () => act.back() },
  ];
  const bw = (pw - 40 * u - gap * (buttons.length - 1)) / buttons.length;
  buttons.forEach((b, i) => ui.button(ctx, { id: b.id, x: px + 20 * u + i * (bw + gap), y: by, w: bw, h: bh, label: b.label,
    style: b.primary ? 'primary' : 'secondary', action: b.action }));
}

/** The end of an Adventure level lost: how far the wheel got. */
function levelOver(ctx: Ctx, app: App, act: Actions): void {
  const { W, H, u } = app.view, s = app.summary!, lv = s.level!, ui = app.ui;
  const lines = s.completed.length;
  const pw = Math.min(480 * u, W - 24), ph = Math.min(H - 16, (250 + lines * 24) * u);
  const px = W / 2 - pw / 2, py = H / 2 - ph / 2;
  panel(ctx, px, py, pw, ph, u);
  let y = py + 34 * u;
  text(ctx, s.reason, W / 2, y, 26 * u, { display: true, maxW: pw - 30 * u });
  y += 36 * u;
  text(ctx, `${tr(`NIVEAU ${lv.index + 1}`)} — ${tr(lv.name)}`, W / 2, y, 17 * u, { weight: 700, color: 'rgba(42,59,82,0.75)', maxW: pw - 30 * u, raw: true });
  y += 22 * u;
  const trackW = pw - 80 * u;
  bar(ctx, W / 2 - trackW / 2, y + 10 * u, trackW, 16 * u, lv.progress, '#ffd257');
  text(ctx, `Arrivée à ${Math.round(lv.progress * 100)} %`, W / 2, y + 44 * u, 17 * u, { weight: 700 });
  y += 72 * u;
  potatoesLine(ctx, u, W / 2, y, s.potatoes, lv.total);
  y += 30 * u;
  for (const c of s.completed) {
    text(ctx, `✓ ${tr(describe(c.def))}  +${c.def.reward}`, W / 2, y, 15 * u, { weight: 700, color: GREEN, maxW: pw - 30 * u, raw: true });
    y += 24 * u;
  }
  const bh = 52 * u, by = py + ph - bh - 20 * u, gap = 12 * u;
  const buttons: { id: string; label: string; action: () => void; primary?: boolean }[] = [
    { id: 'again', label: 'RECOMMENCER', action: () => act.restart(), primary: true },
    { id: 'levels', label: 'NIVEAUX', action: () => act.back() },
  ];
  const bw = (pw - 40 * u - gap * (buttons.length - 1)) / buttons.length;
  buttons.forEach((b, i) => ui.button(ctx, { id: b.id, x: px + 20 * u + i * (bw + gap), y: by, w: bw, h: bh, label: b.label,
    style: b.primary ? 'primary' : 'secondary', action: b.action }));
}

// ---------- the Adventure's levels ----------
function levels(ctx: Ctx, app: App, act: Actions): void {
  const { W, H, u } = app.view, p = pad(app), save = app.save, ui = app.ui;
  dim(ctx, app, 0.35);
  const top = header(ctx, app, act, 'AVENTURE');
  const secretOpen = (i: number): boolean => !LEVELS[i].secret || isUnlocked(save.stars, i, true);
  const got = totalStars(save.stars), all = LEVELS.filter((_, i) => secretOpen(i)).length * 3;
  const tw = text(ctx, tr(`${got} étoiles sur ${all}`), W / 2 + 12 * u, top - 1 * u, 17 * u, { weight: 700, color: '#fff', outline: 'rgba(15,30,50,0.7)', outlineW: 4 * u, raw: true });
  ctx.save(); ctx.translate(W / 2 + 12 * u - tw / 2 - 16 * u, top - 2 * u); artStar(ctx, 11 * u, true); ctx.restore();
  const cols = W > H * 1.15 ? 5 : 2, rows = Math.ceil(LEVELS.length / cols);
  const gap = 12 * u, gridTop = top + 22 * u;
  const cw = Math.min(150 * u, (W - p.l - p.r - gap * (cols - 1)) / cols);
  const ch = Math.min(118 * u, (H - gridTop - p.b - gap * (rows - 1)) / rows);
  const x0 = W / 2 - (cols * cw + (cols - 1) * gap) / 2;
  // the level to play next: the first one open and not done
  const nextUp = LEVELS.findIndex((lv, i) => isUnlocked(save.stars, i, lv.secret) && !(save.stars[i] > 0));
  LEVELS.forEach((lv, i) => {
    const x = x0 + (i % cols) * (cw + gap), y = gridTop + Math.floor(i / cols) * (ch + gap);
    const open = isUnlocked(save.stars, i, lv.secret), stars = save.stars[i] ?? 0;
    // the secret level: a night card, its name hidden until it opens
    if (lv.secret) {
      roundRect(ctx, x - 3 * u, y - 3 * u, cw + 6 * u, ch + 10 * u, 20 * u); ctx.fillStyle = open ? 'rgba(255,215,120,0.55)' : 'rgba(10,18,48,0.45)'; ctx.fill();
    }
    ui.button(ctx, { id: `level${i}`, x, y, w: cw, h: ch, label: ' ', style: i === nextUp ? 'primary' : 'secondary', disabled: !open,
      action: () => act.playLevel(i) });
    const cx = x + cw / 2;
    if (!open && lv.secret) text(ctx, '?', cx, y + ch * 0.34, 40 * u, { display: true, color: 'rgba(42,59,82,0.6)', raw: true });
    else if (!open) { ctx.save(); ctx.translate(cx, y + ch * 0.4); artLock(ctx, 14 * u); ctx.restore(); }
    else if (lv.secret) { ctx.save(); ctx.translate(cx, y + ch * 0.3); artStar(ctx, 17 * u, true); ctx.restore(); }
    else text(ctx, String(i + 1), cx, y + ch * 0.3, 34 * u, { display: true, color: i === nextUp ? '#5a3510' : NAVY, raw: true });
    text(ctx, lv.secret && !open ? 'Trois étoiles partout' : lv.name, cx, y + ch * 0.6, 13 * u, { weight: 700, color: open ? NAVY : 'rgba(42,59,82,0.6)', maxW: cw - 12 * u });
    for (let k = 0; k < 3; k++) { ctx.save(); ctx.translate(cx + (k - 1) * 20 * u, y + ch * 0.82); artStar(ctx, 8 * u, k < stars); ctx.restore(); }
  });
}

// ---------- the shop ----------
function shop(ctx: Ctx, app: App, act: Actions): void {
  const { W, H, u } = app.view, p = pad(app), ui = app.ui, save = app.save;
  dim(ctx, app, 0.35);
  const top = shopTabs(ctx, app, act, header(ctx, app, act, 'BOUTIQUE'));
  if (app.shopTab === 'hat') { hatShop(ctx, app, act, top); return; }
  const c = CHEESES[app.shopIdx], owned = save.owned.includes(c.id), chosen = save.cheese === c.id;
  const wide = W > H * 1.15;
  const areaH = H - top - p.b;
  // the wheel, turning slowly, with arrows either side
  const wx = wide ? p.l + (W - p.l - p.r) * 0.27 : W / 2;
  const wy = wide ? top + areaH * 0.42 : top + Math.min(areaH * 0.2, 100 * u);
  const wr = Math.min(wide ? areaH * 0.3 : areaH * 0.15, 95 * u);
  ctx.fillStyle = 'rgba(15,30,50,0.25)'; ctx.beginPath(); ctx.ellipse(wx, wy + wr * 1.12, wr * 0.85, wr * 0.13, 0, 0, Math.PI * 2); ctx.fill();
  ctx.save(); ctx.translate(wx, wy); artWheel(ctx, c.id, wr, c.portions, c.portions, app.t * 0.6); ctx.restore();
  const as = 46 * u, ax = wr + 20 * u;
  const arrow = (dir: number) => (g: Ctx, cx: number, cy: number, s: number) => {
    g.fillStyle = NAVY; g.beginPath(); g.moveTo(cx - dir * s * 0.45, cy - s * 0.65); g.lineTo(cx + dir * s * 0.55, cy); g.lineTo(cx - dir * s * 0.45, cy + s * 0.65); g.closePath(); g.fill();
  };
  ui.button(ctx, { id: 'prev', x: wx - ax - as, y: wy - as / 2, w: as, h: as, label: '', style: 'ghost', action: () => act.shopMove(-1), icon: arrow(-1) });
  ui.button(ctx, { id: 'next', x: wx + ax, y: wy - as / 2, w: as, h: as, label: '', style: 'ghost', action: () => act.shopMove(1), icon: arrow(1) });
  CHEESES.forEach((_, i) => {
    const dx = wx + (i - (CHEESES.length - 1) / 2) * 18 * u, dy = wy + wr + 30 * u;
    ctx.beginPath(); ctx.arc(dx, dy, 5 * u, 0, Math.PI * 2);
    ctx.fillStyle = i === app.shopIdx ? '#ffd257' : 'rgba(255,255,255,0.6)'; ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 1.6 * u; ctx.stroke();
  });

  // the card
  const cx = wide ? W / 2 + 10 * u : p.l, cw = wide ? W - p.r - cx : W - p.l - p.r;
  const cyTop = wide ? top : wy + wr + 50 * u, ch = wide ? H - p.b - cyTop : Math.min(H - p.b - cyTop, 300 * u);
  panel(ctx, cx, cyTop, cw, ch, u);
  const ix = cx + 20 * u, iw = cw - 40 * u;
  let y = cyTop + 32 * u;
  text(ctx, c.name, ix, y, 30 * u, { display: true, align: 'left', maxW: iw });
  y += 30 * u;
  text(ctx, c.desc, ix, y, 16 * u, { align: 'left', color: 'rgba(42,59,82,0.75)', maxW: iw });
  y += 32 * u;
  const rowH = Math.min(30 * u, (ch - 180 * u) / 4);
  const label = (s: string, yy: number): void => { text(ctx, s, ix, yy, 17 * u, { weight: 700, align: 'left', maxW: iw * 0.35 }); };
  const bx = ix + iw * 0.38, bwid = iw * 0.62;
  label('Portions', y);
  for (let i = 0; i < c.portions; i++) slice(ctx, bx + i * 24 * u, y + 6 * u, 12 * u, true);
  y += rowH;
  label('Saut', y); bar(ctx, bx, y - 7 * u, bwid, 14 * u, (c.jump - 0.85) / 0.3, '#7cc04a'); y += rowH;
  label('Aimant', y); bar(ctx, bx, y - 7 * u, bwid, 14 * u, c.magnet / 100, '#ff6a5a'); y += rowH;
  label('Taille', y); bar(ctx, bx, y - 7 * u, bwid, 14 * u, (c.radius - 16) / 10, '#e2a03c');

  const bh = 56 * u, by = cyTop + ch - bh - 22 * u;
  if (owned) {
    ui.button(ctx, { id: 'buy', x: ix, y: by, w: iw, h: bh, label: chosen ? 'EN JEU' : 'CHOISIR', style: chosen ? 'secondary' : 'primary',
      disabled: chosen, action: () => act.shopAction() });
  } else {
    const short = c.price - save.bank;
    ui.button(ctx, { id: 'buy', x: ix, y: by, w: iw, h: bh, label: `ACHETER ${c.price}`, style: short > 0 ? 'secondary' : 'primary',
      sub: short > 0 ? `Il te manque ${short}` : undefined, icon: potatoIcon, action: () => act.shopAction() });
  }
}

/** The shop's two tabs, the cheeses and the accessories; returns where the content starts. */
function shopTabs(ctx: Ctx, app: App, act: Actions, top: number): number {
  const { W, u } = app.view, p = pad(app), gap = 10 * u, h = 36 * u;
  const w = Math.min(200 * u, (W - p.l - p.r - gap) / 2);
  const tabs: ['cheese' | 'hat', string][] = [['cheese', 'FROMAGES'], ['hat', 'ACCESSOIRES']];
  tabs.forEach(([t, label], i) => app.ui.button(ctx, { id: `tab-${t}`, x: W / 2 - w - gap / 2 + i * (w + gap), y: top - 8 * u, w, h, label,
    style: app.shopTab === t ? 'primary' : 'secondary', action: () => act.shopTab(t) }));
  return top + h + 4 * u;
}

/** The accessories: the wheel in play wearing the one shown, and a card to buy it, put it on or take it off. */
function hatShop(ctx: Ctx, app: App, act: Actions, top: number): void {
  const { W, H, u } = app.view, p = pad(app), ui = app.ui, save = app.save;
  const a = ACCESSORIES[app.hatIdx], owned = save.hats.includes(a.id), worn = save.hat === a.id;
  const c = cheeseById(save.cheese), wide = W > H * 1.15, areaH = H - top - p.b;
  const wx = wide ? p.l + (W - p.l - p.r) * 0.27 : W / 2;
  const wy = wide ? top + areaH * 0.5 : top + Math.min(areaH * 0.24, 110 * u);
  const wr = Math.min(wide ? areaH * 0.26 : areaH * 0.13, 80 * u);
  ctx.fillStyle = 'rgba(15,30,50,0.25)'; ctx.beginPath(); ctx.ellipse(wx, wy + wr * 1.12, wr * 0.85, wr * 0.13, 0, 0, Math.PI * 2); ctx.fill();
  ctx.save(); ctx.translate(wx, wy); ctx.rotate(Math.sin(app.t * 1.5) * 0.06);
  artWheel(ctx, c.id, wr, c.portions, c.portions, 0); artAccessory(ctx, a.id, wr);
  ctx.restore();
  const as = 46 * u, ax = wr + 20 * u;
  const arrow = (dir: number) => (g: Ctx, cx: number, cy: number, s: number) => {
    g.fillStyle = NAVY; g.beginPath(); g.moveTo(cx - dir * s * 0.45, cy - s * 0.65); g.lineTo(cx + dir * s * 0.55, cy); g.lineTo(cx - dir * s * 0.45, cy + s * 0.65); g.closePath(); g.fill();
  };
  ui.button(ctx, { id: 'prev', x: wx - ax - as, y: wy - as / 2, w: as, h: as, label: '', style: 'ghost', action: () => act.shopMove(-1), icon: arrow(-1) });
  ui.button(ctx, { id: 'next', x: wx + ax, y: wy - as / 2, w: as, h: as, label: '', style: 'ghost', action: () => act.shopMove(1), icon: arrow(1) });
  ACCESSORIES.forEach((_, i) => {
    const dx = wx + (i - (ACCESSORIES.length - 1) / 2) * 18 * u, dy = wy + wr + 30 * u;
    ctx.beginPath(); ctx.arc(dx, dy, 5 * u, 0, Math.PI * 2);
    ctx.fillStyle = i === app.hatIdx ? '#ffd257' : 'rgba(255,255,255,0.6)'; ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 1.6 * u; ctx.stroke();
  });
  // the card
  const cx = wide ? W / 2 + 10 * u : p.l, cw = wide ? W - p.r - cx : W - p.l - p.r;
  const cyTop = wide ? top : wy + wr + 50 * u, ch = wide ? H - p.b - cyTop : Math.min(H - p.b - cyTop, 260 * u);
  panel(ctx, cx, cyTop, cw, ch, u);
  const ix = cx + 20 * u, iw = cw - 40 * u;
  let y = cyTop + 32 * u;
  text(ctx, a.name, ix, y, 30 * u, { display: true, align: 'left', maxW: iw });
  y += 30 * u;
  text(ctx, a.desc, ix, y, 16 * u, { align: 'left', color: 'rgba(42,59,82,0.75)', maxW: iw });
  y += 28 * u;
  text(ctx, 'Pour le style : la course reste la même', ix, y, 14 * u, { weight: 700, align: 'left', color: GREEN, maxW: iw });
  const bh = 56 * u, by = cyTop + ch - bh - 22 * u;
  if (owned) {
    ui.button(ctx, { id: 'buy', x: ix, y: by, w: iw, h: bh, label: worn ? 'RETIRER' : 'PORTER', style: worn ? 'secondary' : 'primary', action: () => act.shopAction() });
  } else {
    const short = a.price - save.bank;
    ui.button(ctx, { id: 'buy', x: ix, y: by, w: iw, h: bh, label: `ACHETER ${a.price}`, style: short > 0 ? 'secondary' : 'primary',
      sub: short > 0 ? `Il te manque ${short}` : undefined, icon: potatoIcon, action: () => act.shopAction() });
  }
}

// ---------- the missions ----------
function missions(ctx: Ctx, app: App, act: Actions): void {
  const { W, H, u } = app.view, p = pad(app);
  dim(ctx, app, 0.35);
  const top = header(ctx, app, act, 'MISSIONS');
  const cw = Math.min(580 * u, W - p.l - p.r), x = W / 2 - cw / 2;
  const gap = 14 * u, avail = H - top - p.b - 30 * u, ch = Math.min(84 * u, (avail - 2 * gap) / 3);
  const empty = { meters: 0, potatoes: 0, jumps: 0, hits: 0, powerups: 0, noHit: 0, airTime: 0, airCombo: 0, cleared: { rock: 0, fence: 0, tree: 0, cow: 0, herd: 0, marmot: 0 } };
  app.save.missions.slots.forEach((slot, i) => {
    const def = missionDef(MISSIONS, slot.idx), y = top + i * (ch + gap);
    panel(ctx, x, y, cw, ch, u);
    const prog = progressWith(def, slot, empty);
    text(ctx, describe(def), x + 18 * u, y + ch * 0.32, 18 * u, { weight: 700, align: 'left', maxW: cw - 130 * u });
    bar(ctx, x + 18 * u, y + ch * 0.6, cw - 160 * u, 14 * u, prog / def.target, '#7cc04a');
    text(ctx, `${prog} / ${def.target}`, x + cw - 132 * u, y + ch * 0.6 + 7 * u, 15 * u, { weight: 700, align: 'left', raw: true });
    potato(ctx, x + cw - 70 * u, y + ch * 0.32, 10 * u);
    text(ctx, `+${def.reward}`, x + cw - 54 * u, y + ch * 0.32 + 1, 21 * u, { display: true, align: 'left', color: BROWN, raw: true });
  });
  text(ctx, 'Les missions accomplies rapportent des pommes de terre à la fin de la descente', W / 2, top + 3 * (ch + gap) + 10 * u, 15 * u,
    { weight: 700, color: '#fff', outline: 'rgba(15,30,50,0.7)', outlineW: 4 * u, maxW: W - p.l - p.r });
}

// ---------- the settings ----------
function settings(ctx: Ctx, app: App, act: Actions): void {
  const { W, H, u } = app.view, p = pad(app), st = app.save.settings;
  dim(ctx, app, app.settingsFrom === 'pause' ? 0.6 : 0.35);
  const top = header(ctx, app, act, 'RÉGLAGES');
  const rows: { id: string; label: string; value: string; on: boolean; action: () => void }[] = [
    { id: 'sound', label: 'Sons', value: st.sound ? 'Activés' : 'Désactivés', on: st.sound, action: () => act.toggle('sound') },
    { id: 'music', label: 'Musique', value: st.music ? 'Activée' : 'Désactivée', on: st.music, action: () => act.toggle('music') },
    { id: 'vibrate', label: 'Vibrations', value: st.vibrate ? 'Activées' : 'Désactivées', on: st.vibrate, action: () => act.toggle('vibrate') },
    { id: 'lang', label: 'Langue', value: st.lang === 'fr' ? 'Français' : 'English', on: true, action: () => act.toggle('lang') },
    { id: 'tuto', label: 'Revoir le tutoriel', value: '', on: true, action: () => act.replayTutorial() },
  ];
  const bw = Math.min(470 * u, W - p.l - p.r), gap = 12 * u;
  const bh = Math.min(54 * u, (H - top - p.b - gap * (rows.length - 1)) / rows.length - 4 * u);
  rows.forEach((r, i) => {
    const x = W / 2 - bw / 2, y = top + i * (bh + gap);
    app.ui.button(ctx, { id: r.id, x, y, w: bw, h: bh, label: ' ', action: r.action });
    text(ctx, r.label, x + 20 * u, y + bh / 2, 20 * u, { display: true, align: 'left', maxW: bw * 0.55 });
    if (r.value) text(ctx, r.value, x + bw - 20 * u, y + bh / 2, 18 * u, { weight: 700, align: 'right', color: r.on ? GREEN : '#c0392b', maxW: bw * 0.4 });
  });
}

// ---------- banners ----------
function toasts(ctx: Ctx, app: App): void {
  const { W, u } = app.view, p = pad(app);
  // in a level, under the progress bar and its flag
  let y = p.t + (app.scene === 'play' ? (app.run.level ? 44 : 4) : 66) * u;
  for (const t of app.toasts) {
    const a = Math.min(1, t.life * 3, (2.6 - t.life) * 6);
    const w = Math.min(450 * u, W - 2 * (p.l + 130 * u)), h = (t.sub ? 60 : 42) * u;
    ctx.save(); ctx.globalAlpha = a;
    ctx.translate(0, (1 - Math.min(1, (2.6 - t.life) * 6)) * -20 * u);
    roundRect(ctx, W / 2 - w / 2, y, w, h, 16 * u); ctx.fillStyle = 'rgba(25,40,60,0.92)'; ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 2.4 * u; ctx.stroke();
    text(ctx, t.title, W / 2, y + (t.sub ? 20 : 21) * u, 21 * u, { display: true, color: '#ffd257', maxW: w - 90 * u });
    if (t.sub) text(ctx, t.sub, W / 2, y + 43 * u, 15 * u, { color: '#fff', maxW: w - 24 * u });
    if (t.reward) {
      potato(ctx, W / 2 + w / 2 - 56 * u, y + 20 * u, 8 * u);
      text(ctx, `+${t.reward}`, W / 2 + w / 2 - 42 * u, y + 21 * u, 17 * u, { display: true, align: 'left', color: '#ffd257', raw: true });
    }
    ctx.restore();
    y += h + 8 * u;
  }
}
