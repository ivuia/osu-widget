// ============================================================
// osu! WIDGET 3.2  —  iPadOS 26 / Scriptable
// Tamanhos reais por família + layout responsivo
// ============================================================
//
// Versão de transição até o widget com backend ficar pronto.
// Mudanças em relação à 3.1 (layouts idênticos):
//  - Client ID / Client Secret NÃO ficam mais no código. Na primeira
//    execução dentro do app o script pede os dois e guarda no Keychain
//    deste aparelho.
//  - Se o osu! recusar o token (secret trocado/revogado), o token em
//    cache é descartado e um novo é pedido automaticamente.
//  - Se o osu! recusar as credenciais, o script pede novas ao rodar no app.
//
// Instalação: cole este arquivo num script do Scriptable, troque
// CONFIG.username e toque em ▶︎ uma vez dentro do app para salvar as
// credenciais. Depois adicione o widget normalmente.

const CONFIG = {
  username: "SEU_USUARIO",

  // true = pede Client ID/Secret de novo na próxima execução dentro do app
  // (volte para false depois de salvar).
  resetCredentials: false,

  mode: "osu", // osu | taiko | fruits | mania
  refreshMinutes: 30,

  // Só para preview dentro do Scriptable: small, medium, large, extraLarge
  previewFamily: "medium",

  // Se os tamanhos ainda ficarem errados no seu iPad, force aqui, ex: { w: 329, h: 155 }
  // (cada família aceita o seu override)
  sizeOverride: {
    small: null,
    medium: null,
    large: null,
    extraLarge: null
  },

  colors: {
    bg1: "#211C2B",
    bg2: "#15131C",
    pink: "#ED4B9B",
    white: "#FFFFFF",
    muted: "#AAA5B5",
    line: "#393342"
  }
};

const C = CONFIG.colors;

// ---------------- STORAGE ------------------------------------

const fm = FileManager.local();
const root = fm.joinPath(fm.documentsDirectory(), "osu-widget");
if (!fm.fileExists(root)) fm.createDirectory(root);

// Chaves novas: o token antigo (osu_v3_*) foi emitido com o secret revogado.
const TOKEN = "osu_v32_token";
const EXPIRY = "osu_v32_expiry";
const CRED_ID = "osu_widget_client_id";
const CRED_SECRET = "osu_widget_client_secret";

["osu_v3_token", "osu_v3_expiry"].forEach(k => { // gitleaks:allow (key names, not secrets)
  if (Keychain.contains(k)) Keychain.remove(k);
});

// ---------------- TAMANHOS (pontos) ---------------------------
// Tamanhos aproximados dos widgets no iPad, por tamanho da tela.

const IPAD_SIZES = {
  large: {   // iPad Pro 12.9" / 13"
    small:      { w: 170, h: 170 },
    medium:     { w: 364, h: 170 },
    large:      { w: 364, h: 382 },
    extraLarge: { w: 764, h: 382 }
  },
  medium: {  // iPad Pro 11", Air, iPad 10.x
    small:      { w: 155, h: 155 },
    medium:     { w: 329, h: 155 },
    large:      { w: 329, h: 345 },
    extraLarge: { w: 691, h: 345 }
  },
  compact: { // iPad mini, iPad 9.7"
    small:      { w: 141, h: 141 },
    medium:     { w: 305, h: 141 },
    large:      { w: 305, h: 313 },
    extraLarge: { w: 634, h: 313 }
  }
};

function getFamily() {
  const f = config.runsInWidget ? config.widgetFamily : CONFIG.previewFamily;
  return ["small", "medium", "large", "extraLarge"].includes(f) ? f : "medium";
}

function getWidgetSize(family) {
  const ov = CONFIG.sizeOverride[family];
  if (ov) return ov;

  const s = Device.screenSize();
  const short = Math.min(s.width, s.height);
  const bucket = short >= 1000 ? "large" : short >= 800 ? "medium" : "compact";
  return IPAD_SIZES[bucket][family];
}

// ---------------- UTILITIES ----------------------------------

const col = (hex, a = 1) => new Color(hex, a);

function fmt(v) {
  if (v === null || v === undefined) return "—";
  return Number(v).toLocaleString("en-US");
}

function fmtPP(v) {
  if (v === null || v === undefined) return "—";
  return Number(v).toLocaleString("en-US", { maximumFractionDigits: 0 });
}

function fmtAcc(v) {
  if (v === null || v === undefined) return "—";
  return Number(v).toFixed(2) + "%"; // a API já devolve em %, ex: 98.45
}

function addText(parent, value, size, tint = C.white, bold = false) {
  const t = parent.addText(String(value));
  t.font = bold ? Font.boldSystemFont(size) : Font.systemFont(size);
  t.textColor = col(tint);
  t.lineLimit = 1;
  t.minimumScaleFactor = 0.6;
  return t;
}

function baseWidget(pad) {
  const w = new ListWidget();
  const g = new LinearGradient();
  g.colors = [col(C.bg1), col(C.bg2)];
  g.locations = [0, 1];
  g.startPoint = new Point(0, 0);
  g.endPoint = new Point(1, 1);
  w.backgroundGradient = g;
  w.setPadding(pad, pad, pad, pad);
  return w;
}

// Container com tamanho fixo (impede o conteúdo de estourar o widget)
function frame(widget, pad, size) {
  const iw = size.w - pad * 2;
  const ih = size.h - pad * 2;
  const box = widget.addStack();
  box.size = new Size(iw, ih);
  return { box, iw, ih };
}

// ---------------- API ----------------------------------------

async function api(url, headers = {}, method = "GET", body = null) {
  const req = new Request(url);
  req.method = method;
  req.headers = { Accept: "application/json", ...headers };

  if (body !== null) {
    req.headers["Content-Type"] = "application/x-www-form-urlencoded";
    req.body = body;
  }

  const result = await req.loadString();
  const status = req.response.statusCode;
  if (status >= 400) {
    const err = new Error("API " + status + ": " + result.slice(0, 180));
    err.status = status;
    throw err;
  }
  return JSON.parse(result);
}

// ---------------- CREDENCIAIS (Keychain) ----------------------

function readCredentials() {
  if (!Keychain.contains(CRED_ID) || !Keychain.contains(CRED_SECRET)) return null;
  const id = Keychain.get(CRED_ID);
  const secret = Keychain.get(CRED_SECRET);
  return id && secret ? { id, secret } : null;
}

function clearToken() {
  if (Keychain.contains(TOKEN)) Keychain.remove(TOKEN);
  if (Keychain.contains(EXPIRY)) Keychain.remove(EXPIRY);
}

async function askCredentials(reason) {
  const a = new Alert();
  a.title = "osu! API";
  a.message =
    (reason ? reason + "\n\n" : "") +
    "Cole o Client ID e o Client Secret da sua aplicação OAuth " +
    "(osu.ppy.sh → Settings → OAuth). Eles ficam guardados só no " +
    "Keychain deste aparelho.";
  const saved = readCredentials();
  a.addTextField("Client ID", saved ? saved.id : "");
  a.addSecureTextField("Client Secret", "");
  a.addAction("Salvar");
  a.addCancelAction("Cancelar");

  const choice = await a.presentAlert();
  if (choice === -1) throw new Error("Configuração das credenciais cancelada.");

  const id = a.textFieldValue(0).trim();
  const secret = a.textFieldValue(1).trim();
  if (!/^\d+$/.test(id)) throw new Error("Client ID inválido (deve ser um número).");
  if (!secret) throw new Error("Client Secret vazio.");

  Keychain.set(CRED_ID, id);
  Keychain.set(CRED_SECRET, secret);
  clearToken();
  return { id, secret };
}

// Widgets não podem mostrar alertas: lá só dá para ler o Keychain.
async function getCredentials(forceAsk, reason) {
  const saved = readCredentials();
  if (saved && !forceAsk) return saved;
  if (config.runsInWidget) {
    throw new Error(
      (reason || "Credenciais não configuradas.") +
      " Abra o script no app Scriptable e toque em ▶︎."
    );
  }
  return askCredentials(reason);
}

async function requestToken(cred) {
  const body = [
    "client_id=" + encodeURIComponent(cred.id),
    "client_secret=" + encodeURIComponent(cred.secret),
    "grant_type=client_credentials",
    "scope=public"
  ].join("&");

  const now = Date.now();
  const result = await api("https://osu.ppy.sh/oauth/token", {}, "POST", body);
  Keychain.set(TOKEN, result.access_token);
  Keychain.set(EXPIRY, String(now + result.expires_in * 1000));
  return result.access_token;
}

let credentialsChecked = false;

async function getToken(forceNew = false) {
  const now = Date.now();
  const forceAsk = CONFIG.resetCredentials && !config.runsInWidget && !credentialsChecked;

  if (
    !forceNew &&
    !forceAsk &&
    Keychain.contains(TOKEN) &&
    Keychain.contains(EXPIRY) &&
    now < Number(Keychain.get(EXPIRY)) - 60000
  ) {
    return Keychain.get(TOKEN);
  }

  credentialsChecked = true;
  let cred = await getCredentials(forceAsk);
  try {
    return await requestToken(cred);
  } catch (e) {
    // 400/401 no /oauth/token = credenciais recusadas (ex.: secret resetado)
    if (e.status !== 400 && e.status !== 401) throw e;
    clearToken();
    cred = await getCredentials(true, "O osu! recusou as credenciais salvas.");
    return requestToken(cred);
  }
}

async function getProfile() {
  const url =
    "https://osu.ppy.sh/api/v2/users/@" +
    encodeURIComponent(CONFIG.username) + "/" + CONFIG.mode;
  const auth = token => ({ Authorization: "Bearer " + token });

  try {
    try {
      return await api(url, auth(await getToken()));
    } catch (e) {
      if (e.status !== 401) throw e;
      // Token em cache revogado/expirado antes da hora: pede outro uma vez.
      clearToken();
      return await api(url, auth(await getToken(true)));
    }
  } catch (e) {
    if (e.status === 404) {
      throw new Error('Usuário "' + CONFIG.username + '" não encontrado (' + CONFIG.mode + ").");
    }
    throw e;
  }
}

// ---------------- AVATAR -------------------------------------

async function getAvatar(profile) {
  const path = fm.joinPath(root, "avatar.png");
  try {
    const img = await new Request(profile.avatar_url).loadImage();
    fm.writeImage(path, img);
    return img;
  } catch (e) {
    console.error("Avatar: " + e);
    return fm.fileExists(path) ? fm.readImage(path) : null;
  }
}

function avatar(parent, img, size) {
  if (img) {
    const el = parent.addImage(img);
    el.imageSize = new Size(size, size);
    el.cornerRadius = size / 2;
    return el;
  }
  const fb = parent.addStack();
  fb.size = new Size(size, size);
  fb.cornerRadius = size / 2;
  fb.backgroundColor = col(C.pink);
  fb.centerAlignContent();
  addText(fb, "osu!", size * 0.28, C.white, true);
  return fb;
}

// ---------------- GRÁFICO ------------------------------------

function graphData(profile) {
  const history = profile.rank_history && profile.rank_history.data;

  if (Array.isArray(history)) {
    const ranks = history.map(Number).filter(n => Number.isFinite(n) && n > 0);
    if (ranks.length >= 2) {
      return { values: ranks.slice(-45), label: "RANK HISTORY", reverse: true };
    }
  }

  const plays = (profile.monthly_playcounts || [])
    .slice(-12)
    .map(m => Number(m.count || 0));

  if (plays.length >= 2) {
    return { values: plays, label: "MONTHLY PLAYS", reverse: false };
  }
  return null;
}

function drawGraph(data, width, height) {
  const ctx = new DrawContext();
  ctx.size = new Size(width, height);
  ctx.opaque = false;
  ctx.respectScreenScale = true;

  const v = data.values;
  const min = Math.min(...v);
  const max = Math.max(...v);
  const range = Math.max(max - min, 1);
  const padY = 4;

  const pts = v.map((val, i) => {
    const x = 1 + (i / (v.length - 1)) * (width - 2);
    let n = (val - min) / range;
    if (data.reverse) n = 1 - n;
    return new Point(x, height - padY - n * (height - padY * 2));
  });

  const area = new Path();
  area.move(new Point(pts[0].x, height));
  pts.forEach(p => area.addLine(p));
  area.addLine(new Point(pts[pts.length - 1].x, height));
  area.closeSubpath();
  ctx.addPath(area);
  ctx.setFillColor(col(C.pink, 0.14));
  ctx.fillPath();

  const line = new Path();
  line.move(pts[0]);
  for (let i = 1; i < pts.length; i++) line.addLine(pts[i]);
  ctx.addPath(line);
  ctx.setStrokeColor(col(C.pink));
  ctx.setLineWidth(2);
  ctx.strokePath();

  return ctx.getImage();
}

function addChart(parent, graph, width, height, showLabel = true) {
  if (!graph) {
    addText(parent, "History unavailable", 10, C.muted);
    return;
  }
  if (showLabel) {
    addText(parent, graph.label, 9, C.muted, true);
    parent.addSpacer(4);
  }
  const img = parent.addImage(drawGraph(graph, width, height));
  img.imageSize = new Size(width, height);
}

// ---------------- COMPONENTES --------------------------------

function metric(parent, label, value, valueSize) {
  const g = parent.addStack();
  g.layoutVertically();
  g.spacing = 2;
  addText(g, label.toUpperCase(), 9, C.muted, true);
  addText(g, value, valueSize, C.white, true);
  return g;
}

function header(parent, profile, img, avatarSize, nameSize = 22) {
  const row = parent.addStack();
  row.centerAlignContent();
  row.spacing = 10;

  avatar(row, img, avatarSize);

  const d = row.addStack();
  d.layoutVertically();
  d.spacing = 2;
  addText(d, profile.username, nameSize, C.white, true);
  return row;
}

function ranksRow(parent, stats, size, width) {
  const row = parent.addStack();
  row.size = new Size(width, 0);
  row.centerAlignContent();
  metric(row, "Global", "#" + fmt(stats.global_rank), size);
  row.addSpacer();
  metric(row, "Country", "#" + fmt(stats.country_rank), size);
  return row;
}

function ppBlock(parent, stats, size) {
  const g = parent.addStack();
  g.layoutVertically();
  g.spacing = 0;
  addText(g, fmtPP(stats.pp) + " pp", size, C.pink, true);
  addText(g, "PERFORMANCE", 9, C.muted, true);
  return g;
}

// ---------------- SMALL --------------------------------------

function smallLayout(profile, img, size) {
  const pad = 12;
  const w = baseWidget(pad);
  const { box, iw } = frame(w, pad, size);
  const stats = profile.statistics || {};

  box.layoutVertically();

  const top = box.addStack();
  top.centerAlignContent();
  top.spacing = 10;
  avatar(top, img, 52);
  addText(top, profile.username, 19, C.white, true);

  box.addSpacer(10);

  ppBlock(box, stats, 26);

  box.addSpacer();

  const row = box.addStack();
  row.size = new Size(iw, 0);
  row.centerAlignContent();
  addText(row, "#" + fmt(stats.global_rank), 14, C.white, true);
  row.addSpacer();
  addText(row, fmtAcc(stats.hit_accuracy), 11, C.muted);

  return w;
}

// ---------------- MEDIUM -------------------------------------
// Duas colunas: perfil + pp | ranks + gráfico

function mediumLayout(profile, img, size) {
  const pad = 14;
  const w = baseWidget(pad);
  const { box, iw, ih } = frame(w, pad, size);
  const stats = profile.statistics || {};
  const graph = graphData(profile);

  box.layoutHorizontally();
  box.spacing = 14;

  const leftW = Math.round(iw * 0.36);
  const rightW = iw - leftW - 14;

  // esquerda
  const left = box.addStack();
  left.size = new Size(leftW, ih);
  left.layoutVertically();

  avatar(left, img, 54);
  left.addSpacer(6);
  addText(left, profile.username, 20, C.white, true);
  left.addSpacer(8);
  ppBlock(left, stats, 24);
  left.addSpacer();


  // direita
  const right = box.addStack();
  right.size = new Size(rightW, ih);
  right.layoutVertically();

  ranksRow(right, stats, 17, rightW);
  right.addSpacer(8);

  const chartH = Math.max(36, ih - 74);
  addChart(right, graph, rightW, chartH, true);

  right.addSpacer();

  const acc = right.addStack();
  acc.size = new Size(rightW, 0);
  acc.centerAlignContent();
  addText(acc, "ACC " + fmtAcc(stats.hit_accuracy), 10, C.muted, true);
  acc.addSpacer();
  addText(acc, fmt(stats.play_count) + " plays", 10, C.muted);

  return w;
}

// ---------------- LARGE --------------------------------------

function largeLayout(profile, img, size) {
  const pad = 16;
  const w = baseWidget(pad);
  const { box, iw, ih } = frame(w, pad, size);
  const stats = profile.statistics || {};
  const graph = graphData(profile);

  box.layoutVertically();

  header(box, profile, img, 64);

  box.addSpacer(14);

  ppBlock(box, stats, 30);

  box.addSpacer(12);
  ranksRow(box, stats, 20, iw);

  box.addSpacer(14);

  const chartH = Math.max(40, ih - 262);
  addChart(box, graph, iw, chartH, true);

  box.addSpacer(10);

  const row = box.addStack();
  row.size = new Size(iw, 0);
  row.centerAlignContent();
  metric(row, "Accuracy", fmtAcc(stats.hit_accuracy), 16);
  row.addSpacer();
  metric(row, "Playcount", fmt(stats.play_count), 16);


  return w;
}

// ---------------- EXTRA LARGE --------------------------------

const GRADE_COLORS = {
  ssh: "#D9DDE8",
  ss: "#F5C84B",
  sh: "#C4CCD8",
  s: "#F2A33A",
  a: "#6BCB77"
};

function monthlySeries(profile) {
  const v = (profile.monthly_playcounts || [])
    .slice(-12)
    .map(m => Number(m.count || 0));
  return v.length >= 2 ? { values: v, label: "MONTHLY PLAYS", reverse: false } : null;
}

function drawBars(items, width, height) {
  const ctx = new DrawContext();
  ctx.size = new Size(width, height);
  ctx.opaque = false;
  ctx.respectScreenScale = true;

  const top = 12, bottom = 12;
  const max = Math.max(...items.map(i => i.value), 1);
  const slot = width / items.length;
  const bw = Math.min(slot * 0.55, 28);

  ctx.setFont(Font.boldSystemFont(9));
  ctx.setTextAlignedCenter();

  items.forEach((it, idx) => {
    const h = Math.max(2, (it.value / max) * (height - top - bottom));
    const x = idx * slot + (slot - bw) / 2;
    const y = height - bottom - h;

    const p = new Path();
    p.addRoundedRect(new Rect(x, y, bw, h), 2, 2);
    ctx.addPath(p);
    ctx.setFillColor(col(it.color, 0.9));
    ctx.fillPath();

    ctx.setTextColor(col(C.white));
    ctx.drawTextInRect(fmt(it.value), new Rect(idx * slot, y - 12, slot, 12));
    ctx.setTextColor(col(C.muted));
    ctx.drawTextInRect(it.label, new Rect(idx * slot, height - 11, slot, 11));
  });

  return ctx.getImage();
}

function addGradeChart(parent, stats, width, height) {
  const g = stats.grade_counts || {};
  const items = [
    { label: "SS+", value: g.ssh || 0, color: GRADE_COLORS.ssh },
    { label: "SS",  value: g.ss  || 0, color: GRADE_COLORS.ss },
    { label: "S+",  value: g.sh  || 0, color: GRADE_COLORS.sh },
    { label: "S",   value: g.s   || 0, color: GRADE_COLORS.s },
    { label: "A",   value: g.a   || 0, color: GRADE_COLORS.a }
  ];
  addText(parent, "GRADES", 9, C.muted, true);
  parent.addSpacer(4);
  const img = parent.addImage(drawBars(items, width, height));
  img.imageSize = new Size(width, height);
}

function progressBar(parent, width, frac) {
  const f = Math.max(0, Math.min(1, frac));
  const track = parent.addStack();
  track.size = new Size(width, 4);
  track.cornerRadius = 2;
  track.backgroundColor = col(C.line);
  const fill = track.addStack();
  fill.size = new Size(Math.max(2, width * f), 4);
  fill.cornerRadius = 2;
  fill.backgroundColor = col(C.pink);
}

function labeledBar(parent, width, label, valueText, frac) {
  const g = parent.addStack();
  g.layoutVertically();
  g.spacing = 5;
  const top = g.addStack();
  top.size = new Size(width, 0);
  top.centerAlignContent();
  addText(top, label.toUpperCase(), 9, C.muted, true);
  top.addSpacer();
  addText(top, valueText, 11, C.white, true);
  progressBar(g, width, frac);
}

function extraLargeLayout(profile, img, size) {
  const pad = 20;
  const gap = 20;
  const w = baseWidget(pad);
  const { box, iw, ih } = frame(w, pad, size);
  const stats = profile.statistics || {};
  const rankGraph = graphData(profile);
  const monthly = monthlySeries(profile);

  box.layoutHorizontally();
  box.spacing = gap;

  const leftW = Math.round(iw * 0.34);
  const rightW = iw - leftW - gap;

  // ---------- ESQUERDA: perfil, pp, ranks, rank history ----------
  const left = box.addStack();
  left.size = new Size(leftW, ih);
  left.layoutVertically();

  header(left, profile, img, 80, 28);
  left.addSpacer(10);
  ppBlock(left, stats, 36);
  left.addSpacer(14);
  ranksRow(left, stats, 22, leftW);
  left.addSpacer(16);
  addChart(left, rankGraph, leftW, Math.max(40, ih - 228), true);


  // ---------- DIREITA: stats + gráficos ----------
  const right = box.addStack();
  right.size = new Size(rightW, ih);
  right.layoutVertically();

  const hours = stats.play_time ? Math.round(stats.play_time / 3600) : null;

  const row = right.addStack();
  row.size = new Size(rightW, 0);
  row.centerAlignContent();
  metric(row, "Accuracy", fmtAcc(stats.hit_accuracy), 18);
  row.addSpacer();
  metric(row, "Playcount", fmt(stats.play_count), 18);
  row.addSpacer();
  metric(row, "Max combo", fmt(stats.maximum_combo), 18);
  row.addSpacer();
  metric(row, "Play time", hours === null ? "—" : fmt(hours) + "h", 18);

  right.addSpacer(12);
  right.addSpacer(12);

  const half = Math.floor((rightW - 16) / 2);
  const chartH = Math.max(36, ih - 150);

  const charts = right.addStack();
  charts.size = new Size(rightW, 0);
  charts.spacing = 16;

  const c1 = charts.addStack();
  c1.layoutVertically();
  addChart(c1, monthly, half, chartH, true);

  const c2 = charts.addStack();
  c2.layoutVertically();
  addGradeChart(c2, stats, half, chartH);

  right.addSpacer();
  right.addSpacer(12);

  const bars = right.addStack();
  bars.size = new Size(rightW, 0);
  bars.spacing = 16;

  const lvl = stats.level || {};
  labeledBar(bars, half, "Accuracy", fmtAcc(stats.hit_accuracy), Number(stats.hit_accuracy || 0) / 100);
  labeledBar(bars, half, "Level " + (lvl.current ?? "—"), (lvl.progress ?? 0) + "%", Number(lvl.progress || 0) / 100);

  return w;
}

// ---------------- ERRO ---------------------------------------

function errorLayout(message) {
  const w = baseWidget(16);
  addText(w, "osu!", 24, C.pink, true);
  w.addSpacer(10);
  addText(w, "Unable to load profile", 14, C.white, true);
  w.addSpacer(6);
  const t = addText(w, message, 11, C.muted);
  t.lineLimit = 4;
  return w;
}

// ---------------- MAIN ---------------------------------------

async function build() {
  if (!CONFIG.username || CONFIG.username === "SEU_USUARIO") {
    throw new Error("Defina CONFIG.username no topo do script.");
  }

  const profile = await getProfile();
  const img = await getAvatar(profile);
  const family = getFamily();
  const size = getWidgetSize(family);

  let widget;
  switch (family) {
    case "small":      widget = smallLayout(profile, img, size); break;
    case "large":      widget = largeLayout(profile, img, size); break;
    case "extraLarge": widget = extraLargeLayout(profile, img, size); break;
    default:           widget = mediumLayout(profile, img, size);
  }

  widget.refreshAfterDate = new Date(Date.now() + CONFIG.refreshMinutes * 60000);
  return widget;
}

let widget;
try {
  widget = await build();
} catch (error) {
  console.error(error);
  widget = errorLayout(error.message || "Unknown error");
}

Script.setWidget(widget);

if (!config.runsInWidget) {
  const f = getFamily();
  if (f === "small") await widget.presentSmall();
  else if (f === "large") await widget.presentLarge();
  else if (f === "extraLarge") await widget.presentExtraLarge();
  else await widget.presentMedium();
}

Script.complete();
