// bot.js — Lógica del "Agente de Pedidos por WhatsApp" ANDALIÉN (A10 Distribución Nacional)
// Funciones puras, sin dependencias. SAP SD, Data Lake y Teams están simulados en memoria.

export const CLIENTS = ['Ferretería El Constructor', 'Barraca Sur', 'Constructora Andalién'];

export const CATALOG = {
  101: { name: 'Tablero MDF 15mm', kw: [/\bmdf\b/] },
  102: { name: 'Terciado Estructural 18mm', kw: [/terciado/, /contrachapado/] },
  103: { name: 'Pino Aserrado 2x4', kw: [/\bpino/, /aserrado/] },
  104: { name: 'Moldura Guardapolvo', kw: [/moldura/, /guardapolvo/, /guarda polvo/] },
};

export const INITIAL_STOCK = { 101: 200, 102: 50, 103: 500, 104: 0 };

export const GREETING =
  '👋 Hola, soy el *Agente de Pedidos ANDALIÉN* (Distribución Nacional).\nEnvíame tu pedido por texto o audio transcrito: cliente, productos y cantidades.';

export const SUCCESS_MSG =
  '✅ Pedido confirmado y creado exitosamente en SAP SD. Su orden ha sido liberada para preparación en el Centro de Distribución. El registro se ha guardado en nuestro Data Lake.';

export function initialBotState() {
  return { stage: 'idle', pending: null, stock: { ...INITIAL_STOCK }, orders: [], backoffice: [], seq: 1 };
}

/* ---------- utilidades de texto ---------- */

const norm = (s) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\n+/g, ' , ')
    .replace(/\s+/g, ' ')
    .trim();

const dict = (o) => Object.assign(Object.create(null), o);
const UNITS = dict({
  dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10,
  once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17,
  dieciocho: 18, diecinueve: 19, veinte: 20, veintiuno: 21, veintidos: 22, veintitres: 23,
  veinticuatro: 24, veinticinco: 25, veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29,
});
const TENS = dict({ treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90 });
const HUNDS = dict({
  cien: 100, ciento: 100, doscientos: 200, trescientos: 300, cuatrocientos: 400, quinientos: 500,
  seiscientos: 600, setecientos: 700, ochocientos: 800, novecientos: 900,
});
const isNumWord = (w) => UNITS[w] !== undefined || TENS[w] !== undefined || HUNDS[w] !== undefined;

// "treinta y cinco" -> "35", "doscientos" -> "200"
function wordsToDigits(t) {
  const w = t.split(' ');
  const out = [];
  for (let i = 0; i < w.length; i++) {
    if (!isNumWord(w[i])) { out.push(w[i]); continue; }
    let total = 0, j = i, prevTens = false;
    while (j < w.length) {
      const x = w[j];
      if (HUNDS[x] !== undefined) { total += HUNDS[x]; prevTens = false; }
      else if (TENS[x] !== undefined) { total += TENS[x]; prevTens = true; }
      else if (UNITS[x] !== undefined) { total += UNITS[x]; prevTens = false; }
      else if (x === 'y' && prevTens && UNITS[w[j + 1]] !== undefined) { prevTens = false; }
      else break;
      j++;
    }
    out.push(String(total));
    i = j - 1;
  }
  return out.join(' ');
}

const CLIENT_PATTERNS = [
  { name: 'Constructora Andalién', re: /andalien/ },
  { name: 'Barraca Sur', re: /barraca sur/ },
  { name: 'Ferretería El Constructor', re: /el constructor\b/ },
];

const FILLER = new RegExp(
  '\\b(necesito|necesitamos|quiero|queremos|quisiera|requiero|favor|por|porfa|porfavor|me|mandas|mandar|manda|mandame|envia|enviar|enviame|pedido|pedir|un|una|uno|unos|unas|de|del|la|el|los|las|para|hola|buenas|buenos|dias|tardes|noches|soy|somos|unidades|unidad|und|unds|u|pieza|piezas|gracias|y|mas|con|ayer|hoy|manana|agregar|agrega|ponme|pon|ingresar|ingresa|cliente|ok|ya|dale|oye|ferreteria|constructora|barraca)\\b',
  'g'
);

const hasProduct = (s) => Object.values(CATALOG).some((p) => p.kw.some((k) => k.test(s)));

function findProductId(seg) {
  for (const [id, p] of Object.entries(CATALOG)) {
    if (p.kw.some((k) => k.test(seg))) return Number(id);
  }
  return null;
}

/* ---------- extracción del pedido ---------- */

function itemsFromChunk(seg) {
  const qtyMatch = seg.match(/\b\d+\b/);
  const qty = qtyMatch ? parseInt(qtyMatch[0], 10) : null;
  const id = findProductId(seg);
  if (id) {
    let q = qty;
    if (q === null && /\b(un|una|uno)\b/.test(seg)) q = 1;
    return [{ id, name: CATALOG[id].name, qty: q }];
  }
  if (qty !== null) {
    const name = seg.replace(/\b\d+\b/g, ' ').replace(FILLER, ' ').replace(/\s+/g, ' ').trim();
    return [{ id: null, name: name || 'producto no especificado', qty }];
  }
  return [];
}

function itemsFromSegment(seg) {
  const nums = seg.match(/\b\d+\b/g) || [];
  if (nums.length <= 1) return itemsFromChunk(seg);
  // varios números en un mismo segmento: "50 mdf 20 terciado"
  const chunks = [];
  const re = /(\d+)([^\d]*)/g;
  let m;
  while ((m = re.exec(seg))) chunks.push(`${m[1]} ${m[2]}`);
  return chunks.flatMap(itemsFromChunk);
}

export function parseOrder(raw) {
  let t = norm(raw);
  t = t.replace(/\b2\s*[x×]\s*4\b/g, ' pino ');
  t = t.replace(/\b\d+\s*mm\b/g, ' ');
  t = t.replace(/([,;.!?])/g, ' , ').replace(/\s+/g, ' ');
  t = wordsToDigits(t);

  let client = null;
  for (const c of CLIENT_PATTERNS) {
    if (c.re.test(t)) { client = c.name; t = t.replace(c.re, ' '); break; }
  }

  let unregistered = null;
  if (!client) {
    const m = t.match(
      /(?:cliente|de parte de|soy de|somos de|pedido para|para la|para el|para)\s+((?:[a-z]+ ?){1,4}?)(?=,|\bnecesito|\bquiero|\brequiero|\bfavor|\bme\b|\d|$)/
    );
    if (m) {
      const cand = m[1].trim();
      if (cand.length >= 3 && !hasProduct(cand) && !/^(manana|hoy|ayer|la|el|mi|nosotros)$/.test(cand)) {
        unregistered = cand.replace(/\b\w/g, (c) => c.toUpperCase());
        t = t.replace(m[0], ' ');
      }
    }
  }

  const segments = t.split(/\s*,\s*|\s+y\s+|\s+\+\s+|\s+mas\s+/).map((s) => s.trim()).filter(Boolean);
  const raws = segments.flatMap(itemsFromSegment);

  // unir productos repetidos
  const items = [];
  for (const it of raws) {
    const prev = it.id && items.find((x) => x.id === it.id);
    if (prev && prev.qty !== null && it.qty !== null) prev.qty += it.qty;
    else items.push({ ...it });
  }

  return { client, unregistered, items };
}

/* ---------- flujo conversacional ---------- */

const YES = /^(si+|sip|yes|confirmo|confirmado|correcto|ok|okey|dale|listo|claro|afirmativo|esta bien|todo ok|todo bien|perfecto|exacto)\b/;
const NO = /^(no|nop|nope|cancela|cancelar|incorrecto|mal|corrige|corregir)\b/;
const GREET = /^(hola|holi|buenas|buenos dias|buenas tardes|buenas noches|hey|buen dia|que tal)[ !.,]*$/;

const exception = (reason) =>
  `⚠️ No he podido procesar este pedido automáticamente debido a ${reason}. He dejado el pedido en espera y he notificado al equipo de Backoffice por Microsoft Teams para que lo resuelvan a la brevedad.`;

const stamp = () => new Date().toLocaleString('es-CL', { dateStyle: 'short', timeStyle: 'short' });

function summary(p) {
  const clientLine = p.client
    ? p.client
    : p.unregistered
    ? `${p.unregistered} ⚠️ (no figura entre clientes autorizados)`
    : '⚠️ No identificado';
  const lines = p.items.map((it) => {
    const q = it.qty === null ? '¿?' : it.qty;
    const flag = it.id ? '' : ' ⚠️ (no figura en catálogo)';
    return `• ${q} × ${it.name}${flag}`;
  });
  return `📋 *Resumen del pedido*\n\n👤 *Cliente:* ${clientLine}\n📦 *Productos:*\n${lines.join('\n')}\n\n¿Confirmas que estos son los datos correctos para ingresar el pedido a SAP?`;
}

function toBackoffice(state, pending, reason, raw) {
  const entry = {
    id: `BO-${String(state.seq).padStart(3, '0')}`,
    at: stamp(),
    client: pending?.client || pending?.unregistered || 'No identificado',
    items: pending?.items || [],
    reason,
    raw,
  };
  return { ...state, stage: 'idle', pending: null, seq: state.seq + 1, backoffice: [entry, ...state.backoffice] };
}

function confirmOrder(state) {
  const p = state.pending;
  const reasons = [];
  if (!p.client) reasons.push('cliente no registrado');
  for (const it of p.items) {
    if (!it.id) reasons.push(`producto fuera de catálogo («${it.name}»)`);
    else if (it.qty === null || it.qty <= 0) reasons.push(`datos confusos (cantidad no indicada para ${it.name})`);
    else if (it.qty > state.stock[it.id])
      reasons.push(`falta de stock (${it.name}: solicitado ${it.qty}, disponible ${state.stock[it.id]})`);
  }
  if (reasons.length) {
    return { state: toBackoffice(state, p, reasons.join('; '), p.raw), replies: [exception(reasons.join('; '))] };
  }
  const stock = { ...state.stock };
  p.items.forEach((it) => { stock[it.id] -= it.qty; });
  const order = {
    number: `450000${String(1000 + state.seq)}`,
    at: stamp(),
    client: p.client,
    items: p.items,
    status: 'Liberado a Centro de Distribución',
  };
  return {
    state: { ...state, stage: 'idle', pending: null, stock, seq: state.seq + 1, orders: [order, ...state.orders] },
    replies: [SUCCESS_MSG],
  };
}

export function processMessage(text, state) {
  const t = norm(text);

  if (state.stage === 'confirm' && !/\d/.test(t)) {
    if (YES.test(t)) return confirmOrder(state);
    if (NO.test(t)) {
      return {
        state: { ...state, stage: 'idle', pending: null },
        replies: ['Entendido, no ingresé el pedido. Envíame nuevamente los datos corregidos cuando quieras.'],
      };
    }
  }

  if (GREET.test(t)) {
    return { state: { ...state, stage: 'idle', pending: null }, replies: ['Hola 👋 Cuando quieras, envíame tu pedido: cliente, productos y cantidades.'] };
  }

  const parsed = parseOrder(text);

  // mensaje incomprensible: sin productos ni cantidades
  if (parsed.items.length === 0) {
    return {
      state: toBackoffice(state, { client: parsed.client, unregistered: parsed.unregistered, items: [] }, 'datos confusos', text),
      replies: [exception('datos confusos')],
    };
  }

  const pending = { ...parsed, raw: text };
  return { state: { ...state, stage: 'confirm', pending }, replies: [summary(pending)] };
}
