import { readFileSync, writeFileSync, renameSync, existsSync } from 'fs';
import { homedir } from 'os';
import { join } from 'path';

// ─────────────────────────────────────────
// Sección: Config
// ─────────────────────────────────────────

const DEFAULTS = { usageColor: '#B3B9F4', ctxColor: '#CA7C5E' };
const BAR_WIDTH = 10;

function loadConfig() {
  const configPath = join(homedir(), '.claude', 'claude-usage-bars.json');
  if (!existsSync(configPath)) return DEFAULTS;
  try { return { ...DEFAULTS, ...JSON.parse(readFileSync(configPath, 'utf8')) }; }
  catch { return DEFAULTS; }
}

// ─────────────────────────────────────────
// Sección: ANSI colors
// ─────────────────────────────────────────

function hexToRgb(hex) {
  const c = hex.replace('#', '');
  return [parseInt(c.slice(0, 2), 16), parseInt(c.slice(2, 4), 16), parseInt(c.slice(4, 6), 16)];
}

const RESET = '\x1b[0m';
const DIM = '\x1b[38;2;128;128;128m';

function fg(hex) {
  const [r, g, b] = hexToRgb(hex);
  return `\x1b[38;2;${r};${g};${b}m`;
}

// ─────────────────────────────────────────
// Sección: Bar rendering
// ─────────────────────────────────────────

function renderBar(pct, color) {
  const filled = Math.round(Math.min(100, Math.max(0, pct)) / 100 * BAR_WIDTH);
  return `${fg(color)}${'█'.repeat(filled)}${'░'.repeat(BAR_WIDTH - filled)}${RESET}`;
}

// Claude Code sends resets_at as Unix epoch seconds (not ISO datetime)
function hoursUntil(epochSeconds) {
  if (!epochSeconds) return null;
  const diff = epochSeconds * 1000 - Date.now();
  return diff > 0 ? Math.ceil(diff / 3_600_000) : null;
}

// ─────────────────────────────────────────
// Sección: Stdin → parse → render
// ─────────────────────────────────────────

// ─────────────────────────────────────────
// Sección: Estado compartido entre pestañas
// ─────────────────────────────────────────

// Cada sesión recibe rate_limits por separado y solo después de su primera
// respuesta de API; por eso las pestañas se desfasaban y las nuevas mostraban 0%.
// Guardamos la última lectura en disco y todas las sesiones la mezclan.
const STATE_PATH = join(homedir(), '.claude', 'claude-usage-bars-state.json');

function readState() {
  try { return JSON.parse(readFileSync(STATE_PATH, 'utf8')); } catch { return null; }
}

function writeState(state) {
  // Escritura atómica para que otra pestaña nunca lea un JSON a medias.
  const tmp = `${STATE_PATH}.${process.pid}.tmp`;
  try {
    writeFileSync(tmp, JSON.stringify(state));
    renameSync(tmp, STATE_PATH);
  } catch { }
}

// Dentro de una misma ventana de 5h el uso solo sube, así que gana el mayor.
// Si resets_at difiere, gana la ventana más nueva (la otra ya expiró).
function mergeWindow(a, b) {
  if (!a) return b;
  if (!b) return a;
  if (a.resets_at !== b.resets_at) return (a.resets_at ?? 0) > (b.resets_at ?? 0) ? a : b;
  return b.pct > a.pct ? b : a;
}

// ─────────────────────────────────────────
// Sección: Stdin → merge → render
// ─────────────────────────────────────────

const chunks = [];
for await (const chunk of process.stdin) chunks.push(chunk);
let input = {};
try { input = JSON.parse(Buffer.concat(chunks).toString()); } catch { }

const live = input.rate_limits?.five_hour;
const liveWindow = typeof live?.used_percentage === 'number'
  ? { pct: live.used_percentage, resets_at: live.resets_at ?? null }
  : null;

const cached = readState()?.five_hour ?? null;
// Una ventana cuyo reset ya pasó no es válida: el uso real ya volvió a empezar.
const cachedValid = cached && (!cached.resets_at || cached.resets_at * 1000 > Date.now()) ? cached : null;

const merged = mergeWindow(cachedValid, liveWindow);
if (merged && (!cachedValid || merged.pct !== cachedValid.pct || merged.resets_at !== cachedValid.resets_at)) {
  writeState({ five_hour: merged, updated: Date.now() });
}

// Sin dato alguno mostramos "--" en lugar de un 0% falso.
const hasUsage = merged !== null;
const usagePct = merged?.pct ?? 0;
const hours = hoursUntil(merged?.resets_at ?? null);
const ctxPct = input.context_window?.used_percentage ?? 0;
const modelName = input.model?.display_name ?? '';

const config = loadConfig();

const usgLabel = `${DIM}usg${RESET} `;
const ctxLabel = `  ${DIM}ctx${RESET} `;
const usgStats = ` ${DIM}${hasUsage ? `${Math.round(usagePct)}%` : '--'}${hours ? `·${hours}h` : ''}${RESET}`;
const ctxStats = ` ${DIM}${Math.round(ctxPct)}%${RESET}`;
const modelPart = modelName ? `  ${fg(config.ctxColor)}${modelName}${RESET}` : '';

const output =
  usgLabel + renderBar(usagePct, config.usageColor) + usgStats +
  ctxLabel + renderBar(ctxPct, config.ctxColor) + ctxStats +
  modelPart;

process.stdout.write(output);
