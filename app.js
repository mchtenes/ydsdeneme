'use strict';

/* =========================================================
   YDS Master
   - Leitner kutuları ile aralıklı tekrar (ilerleme tarayıcıda saklanır)
   - Kelime, phrasal verb, bağlaç ve zaman soruları
   ========================================================= */

const STORE_KEY = 'ydsmaster.v1';
const DAY = 86400000;
// Doğru cevaptan sonra kutuya göre bir sonraki tekrar (gün). Kutu 5 = öğrenildi.
const INTERVAL_DAYS = [0, 1, 2, 4, 8, 16];
const LEARNED_BOX = 5;

// inLibrary: Sözlük ekranında listelenir. Soru bankaları (edat, zaman soruları) listelenmez.
const DECKS = {
  words:      { name: 'Kelimeler',      short: 'Kelime',        inLibrary: true },
  phrasal:    { name: 'Phrasal verbs',  short: 'Phrasal verb',  inLibrary: true },
  connectors: { name: 'Bağlaçlar',      short: 'Bağlaç',        inLibrary: true },
  tenses:     { name: 'Zaman yapıları', short: 'Zaman yapısı',  inLibrary: true },
  preps:      { name: 'At / in / on',   short: 'Edat' },
  grammar:    { name: 'Zaman soruları', short: 'Zaman sorusu' },
  completion: { name: 'Cümle tamamlama', short: 'Cümle tamamlama' },
  translation:{ name: 'Çeviri',          short: 'Çeviri' },
  irrelevant: { name: 'Anlamı bozan cümle', short: 'Anlamı bozan cümle' },
  synonyms:   { name: 'Eş anlamlılar',   short: 'Eş anlamlı' },
  families:   { name: 'Kelime aileleri', short: 'Kelime ailesi' },
};

// Kendi şıkları olan soru bankaları: [deste, dosya, anahtar öneki]
const BANKS = [
  ['preps', 'prepositions.json', 'e:'], ['grammar', 'tense-questions.json', 'g:'],
  ['completion', 'completion.json', 'k:'], ['translation', 'translation.json', 'x:'],
  ['irrelevant', 'irrelevant.json', 'i:'], ['synonyms', 'synonyms.json', 's:'], ['families', 'families.json', 'f:'],
];
const ROMAN = ['I', 'II', 'III', 'IV', 'V'];
const LETTERS = ['A', 'B', 'C', 'D', 'E'];

const MODES = {
  mix:       { title: 'Günün karışığı', deck: null },
  'w-en':    { title: 'Kelime anlamı',  deck: 'words',      desc: 'İngilizce → Türkçe' },
  'w-tr':    { title: 'Ters çeviri',    deck: 'words',      desc: 'Türkçe → İngilizce' },
  grammar:   { title: 'Zaman soruları', deck: 'grammar',    desc: 'Doğru fiil kipini seç' },
  prep:      { title: 'At / in / on',   deck: 'preps',      desc: 'Edat boşluk doldurma' },
  connector: { title: 'Bağlaçlar',      deck: 'connectors', desc: 'Cümlede boşluk doldur' },
  phrasal:   { title: 'Phrasal verbs',  deck: 'phrasal',    desc: 'Anlam ve kullanım' },
  tense:     { title: 'Zaman yapıları', deck: 'tenses',     desc: 'Cümlenin zamanını bul' },
  completion:  { title: 'Cümle tamamlama', deck: 'completion',  desc: 'Yarım cümleyi tamamla' },
  translation: { title: 'Çeviri',          deck: 'translation', desc: 'En doğru çeviriyi seç' },
  irrelevant:  { title: 'Anlamı bozan cümle', deck: 'irrelevant', desc: 'Akışı bozanı bul' },
  synonyms:    { title: 'Eş anlamlılar',   deck: 'synonyms',    desc: 'En yakın anlamı seç' },
  families:    { title: 'Kelime aileleri', deck: 'families',    desc: 'İsim, fiil, sıfat, zarf' },
  mistakes:  { title: 'Yanlışlarım',    deck: null,         desc: 'Takıldığın sorular' },
};

const MODE_GROUPS = [
  ['Sınav soruları', ['completion', 'translation', 'irrelevant']],
  ['Kelime', ['w-en', 'w-tr', 'synonyms', 'families', 'phrasal']],
  ['Dilbilgisi', ['grammar', 'prep', 'connector', 'tense']],
];

// Mini deneme: YDS'deki soru tiplerinin oranına yakın 20 soru
const EXAM_PLAN = [['words', 1], ['synonyms', 2], ['families', 1], ['phrasal', 1], ['grammar', 3], ['preps', 2],
  ['connectors', 2], ['completion', 3], ['translation', 3], ['irrelevant', 2]];
const EXAM_MINUTES = 25;

const PREP_TOPICS = { time: 'Zaman', place: 'Yer', expression: 'Kalıp', dependent: 'Edat alan kelime' };
const TYPE_TR = {
  contrast: 'zıtlık', concession: 'karşıtlık (-e rağmen)', cause: 'sebep', result: 'sonuç', purpose: 'amaç',
  condition: 'koşul', time: 'zaman', addition: 'ekleme', example: 'örnek', similarity: 'benzerlik',
  alternative: 'seçenek', explanation: 'açıklama', exception: 'istisna',
};
const FORM_TR = {
  clause: 'ardından tam cümle gelir', phrase: 'ardından isim / -ing gelir', adverb: 'cümle başında, virgülle',
  infinitive: 'ardından yalın fiil gelir', correlative: 'iki parçalı',
};
const POS_TR = { n: 'isim', v: 'fiil', adj: 'sıfat', adv: 'zarf', phr: 'kalıp', conj: 'bağlaç', prep: 'edat' };
const TOPIC_TR = {
  completion: { ...TYPE_TR, relative: 'sıfat cümleciği', comparison: 'karşılaştırma', reference: 'gönderim (this, they…)', tense: 'zaman uyumu' },
  families: { noun: 'isim', verb: 'fiil', adjective: 'sıfat', adverb: 'zarf', participle: '-ing / -ed hâli', negative: 'olumsuz ön ek' },
  translation: { 'en-tr': 'İngilizce → Türkçe', 'tr-en': 'Türkçe → İngilizce' },
  synonyms: POS_TR,
  words: POS_TR,
  connectors: TYPE_TR,
  tenses: { present: 'present zamanlar', past: 'past zamanlar', future: 'future zamanlar' },
};

// Anlamca aynı işi gören bağlaçlar birbirine çeldirici olmasın.
const CONNECTOR_GROUPS = [
  ['although', 'even though', 'though'],
  ['despite', 'in spite of'],
  ['because', 'since', 'as'],
  ['therefore', 'thus', 'hence', 'so'],
  ['so that', 'in order that'],
  ['moreover', 'furthermore', 'besides', 'in addition'],
  ['as long as', 'so long as'],
  ['as if', 'as though'],
  ['whereas', 'while', 'on the other hand', 'but', 'however'],
  ['when', 'as soon as', 'while'],
  ['unless', 'otherwise'],
  ['even if', 'whether...or'],
  // farklı tür ya da yapıda olsa da aynı boşluğa uyabilenler
  ['and', 'so'],
  ['so', 'so that'],
  ['otherwise', 'or else'],
  ['apart from', 'besides', 'in addition to', 'along with', 'except for'],
];

// Şık seçiminde aynı aile sayılan türler: "-e rağmen" bağlaçları zıtlık bağlaçlarının yerine de geçebilir.
const TYPE_FAMILY = { concession: 'contrast' };
const typeFamily = (t) => TYPE_FAMILY[t] || t;

/* ---------------- Yardımcılar ---------------- */

const $ = (sel, root = document) => root.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fold = (s) => String(s ?? '')
  .replace(/İ/g, 'i').replace(/I/g, 'i').toLowerCase().replace(/ı/g, 'i')
  .normalize('NFD').replace(/[̀-ͯ]/g, '');
const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const tidy = (s) => String(s ?? '').replace(/\s+/g, ' ').replace(/,(?=\S)/g, ', ').trim();
const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function sample(arr, n) { return shuffle(arr).slice(0, n); }
function startOfDay(t) { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); }
function dayKey(t = Date.now()) {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

let toastTimer;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

/* ---------------- Kayıt ---------------- */

const DEFAULT_SETTINGS = { dailyGoal: 30, sessionSize: 10, autoSpeak: false, theme: 'system' };

function loadState() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY));
    if (raw && typeof raw === 'object') {
      return { items: raw.items || {}, days: raw.days || {}, exams: raw.exams || [], flags: raw.flags || {}, settings: { ...DEFAULT_SETTINGS, ...(raw.settings || {}) } };
    }
  } catch (e) { /* bozuk kayıt: sıfırdan başla */ }
  return { items: {}, days: {}, exams: [], flags: {}, settings: { ...DEFAULT_SETTINGS } };
}
const S = loadState();
function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); }
  catch (e) { toast('İlerleme kaydedilemedi: tarayıcı depolaması dolu olabilir.'); }
}

const rec = (key) => S.items[key];

/* ---------------- Hatalı soru bildirimi ---------------- */

const FLAG_REASONS = [
  ['two', 'İki şık da doğru'],
  ['wrong', 'İşaretli cevap yanlış'],
  ['lang', 'Yazım ya da dil hatası'],
  ['explain', 'Açıklama ya da çeviri yanlış'],
  ['other', 'Başka bir sorun'],
];
const isFlagged = (key) => !!S.flags[key];

function flagQuestion(q, reason) {
  const item = q.item;
  const text = item.sentences ? item.sentences.map((t, i) => `(${ROMAN[i]}) ${t}`).join(' ')
    : item.q || (item.deck === 'connectors' ? item.ex : item.en);
  S.flags[item.key] = {
    t: Date.now(), reason, deck: item.deck, text,
    answer: q.options.find((o) => o.correct)?.label || '',
    options: q.options.map((o) => o.label),
  };
  save();
}

function flagsReport() {
  const reasons = Object.fromEntries(FLAG_REASONS);
  return Object.entries(S.flags).map(([key, f]) => [
    `[${key}] ${reasons[f.reason] || f.reason}`,
    `Soru: ${f.text}`,
    `Şıklar: ${(f.options || []).join(' / ')}`,
    `İşaretli cevap: ${f.answer}`,
  ].join('\n')).join('\n\n');
}

function status(key) {
  const r = rec(key);
  if (!r || !r.b) return 'new';
  if (r.b >= LEARNED_BOX) return 'learned';
  if (r.bad >= 2 && r.b <= 2) return 'hard';
  return 'learning';
}

function grade(key, correct) {
  const now = Date.now();
  const r = S.items[key] || (S.items[key] = { b: 0, due: 0, ok: 0, bad: 0, last: 0 });
  if (correct) {
    // İlk görüşte doğru bilinen kelime 2. kutudan başlar.
    r.b = r.b === 0 ? 2 : Math.min(r.b + 1, LEARNED_BOX);
    r.ok++;
  } else {
    r.b = 1;
    r.bad++;
  }
  // Yanlış bilinen 1. kutuya döner ve ertesi gün sorulur; tekrarlar günün başına yuvarlanır.
  r.due = startOfDay(now + INTERVAL_DAYS[r.b] * DAY);
  r.last = now;

  const d = S.days[dayKey()] || (S.days[dayKey()] = { n: 0, ok: 0 });
  d.n++;
  if (correct) d.ok++;
  save();
}

function setBox(key, box) {
  const r = S.items[key] || (S.items[key] = { b: 0, due: 0, ok: 0, bad: 0, last: 0 });
  r.b = box;
  r.due = Date.now() + (box >= LEARNED_BOX ? 30 : 0) * DAY;
  save();
}

function todayCount() { return (S.days[dayKey()] || { n: 0 }).n; }

function streak() {
  let t = Date.now();
  if (!S.days[dayKey(t)]?.n) t -= DAY; // bugün henüz çalışılmadıysa seri dünden sayılır
  let n = 0;
  while (S.days[dayKey(t)]?.n) { n++; t -= DAY; }
  return n;
}

/* ---------------- Veri ---------------- */

const D = { words: [], phrasal: [], connectors: [], tenses: [], preps: [], grammar: [], completion: [], translation: [], irrelevant: [], synonyms: [], families: [] };
const POS_CLASS = { n: 'noun', v: 'verb', adj: 'adj', adv: 'adv', phr: 'phrase', conj: 'conj', prep: 'prep' };
const BY_KEY = new Map();

function wordClass(en) {
  const w = en.toLowerCase();
  if (/\s/.test(w)) return 'phrase';
  if (/(tion|sion|ment|ness|ity|ance|ence|ship|ism|ure|ery|acy|hood|dom)$/.test(w)) return 'noun';
  if (/ly$/.test(w)) return 'adv';
  if (/(ous|ive|ful|less|able|ible|ical|ic|ant|ent|ary|ory|al|ish)$/.test(w)) return 'adj';
  if (/(ize|ise|ate|ify|en)$/.test(w)) return 'verb';
  return 'x';
}

async function fetchJSON(url) {
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) throw new Error(url);
  return res.json();
}

async function loadData() {
  const [words, phrasal, connectors, tenses, ...banks] = await Promise.allSettled([
    fetchJSON('words.json'), fetchJSON('phrasal-verbs.json'), fetchJSON('connectors.json'), fetchJSON('tenses.json'),
    ...BANKS.map(([, file]) => fetchJSON(file)),
  ]);
  if (words.status !== 'fulfilled') throw new Error('words');

  const seen = new Set();
  D.words = words.value
    .filter((w) => w && w.en && (w.tr || w.anlam))
    .map((w) => ({
      deck: 'words', key: 'w:' + w.en.trim().toLowerCase(), en: tidy(w.en), tr: tidy(w.tr || w.anlam),
      pos: w.pos || '', ex: tidy(w.ex || w.cumle), exTr: tidy(w.ex_tr),
    }))
    .filter((w) => (seen.has(w.key) ? false : seen.add(w.key)))
    .map((w) => ({ ...w, cls: POS_CLASS[w.pos] || wordClass(w.en) }));

  // Kendi şıkları olan soru bankaları
  const bank = (arr, deck, prefix) => (Array.isArray(arr) ? arr : []).map((x) => {
    if (!x || !x.id) return null;
    if (Array.isArray(x.sentences)) {
      // anlamı bozan cümle: cevap 1 tabanlı sıra
      if (x.sentences.length !== 5 || !(x.answer >= 1 && x.answer <= 5)) return null;
      return {
        deck, key: prefix + x.id, sentences: x.sentences.map(tidy), choices: ROMAN.slice(), answer: ROMAN[x.answer - 1],
        en: tidy(x.tr) || x.sentences[0], tr: tidy(x.tr), why: tidy(x.why), topic: 'all', subject: x.topic || '',
      };
    }
    if (!x.q || !Array.isArray(x.options) || !x.options.includes(x.answer)) return null;
    const blank = x.q.includes('___');
    return {
      deck, key: prefix + x.id, q: x.q, blank, answer: x.answer, choices: x.options, focus: x.focus || '', word: x.word || '',
      en: blank ? x.q.replace('___', x.answer) : x.q, tr: tidy(x.tr), why: tidy(x.why), topic: x.topic || x.tense || '',
    };
  }).filter(Boolean);
  BANKS.forEach(([deck, , prefix], i) => { D[deck] = bank(banks[i].value, deck, prefix); });

  D.phrasal = (phrasal.value || []).map((p) => ({
    deck: 'phrasal', key: 'p:' + p.phrasal_verb.toLowerCase(), en: p.phrasal_verb, tr: tidy(p.meaning_tr),
    ex: cap(tidy(p.example_en)), exTr: tidy(p.example_tr),
  }));

  D.connectors = (connectors.value || []).map((c) => ({
    deck: 'connectors', key: 'c:' + c.connector.toLowerCase(), en: c.connector, tr: tidy(c.turkishMeaning),
    ex: tidy(c.englishSentence), exTr: tidy(c.turkishSentence),
    type: c.type || '', form: c.form || '', note: tidy(c.note),
  }));

  D.tenses = (tenses.value || []).map((t) => ({
    deck: 'tenses', key: 't:' + t.name.toLowerCase(), en: t.name, tr: t.turkishName, structure: t.structure,
    ex: t.example, exTr: t.turkishMeaning, hint: t.timeIndicators, cat: t.category,
  }));

  for (const deck of Object.values(D)) for (const it of deck) BY_KEY.set(it.key, it);
}

/* ---------------- Seslendirme ---------------- */

let enVoice = null;
function pickVoice() {
  if (!('speechSynthesis' in window)) return;
  const voices = speechSynthesis.getVoices();
  enVoice = voices.find((v) => /en[-_]US/i.test(v.lang) && /google|samantha|natural/i.test(v.name))
    || voices.find((v) => /en[-_](US|GB)/i.test(v.lang)) || voices.find((v) => /^en/i.test(v.lang)) || null;
}
if ('speechSynthesis' in window) {
  pickVoice();
  speechSynthesis.addEventListener?.('voiceschanged', pickVoice);
}
function speak(text) {
  if (!('speechSynthesis' in window) || !text) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text.replace(/\.\.\./g, ' … '));
  u.lang = 'en-US';
  if (enVoice) u.voice = enVoice;
  u.rate = 0.92;
  speechSynthesis.speak(u);
}
const SPEAKER = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4zM16 8.5a5 5 0 0 1 0 7l-1.2-1.2a3.3 3.3 0 0 0 0-4.6zM18.4 6a8.5 8.5 0 0 1 0 12l-1.2-1.2a6.8 6.8 0 0 0 0-9.6z"/></svg>';
const CLOSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.4 5 12 10.6 17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6L6.4 19 5 17.6l5.6-5.6L5 6.4z"/></svg>';

/* ---------------- Soru üretimi ---------------- */

function pickDistractors(item, pool, n, same = () => false, textOf = (x) => x.tr) {
  const used = new Set([fold(textOf(item))]);
  const out = [];
  const ok = (x) => {
    if (x.key === item.key || same(x)) return false;
    const t = fold(textOf(x));
    if (!t || used.has(t)) return false;
    used.add(t);
    return true;
  };
  // önce aynı türden (ör. -tion ile biten isimler), sonra herhangi biri
  if (item.cls && item.cls !== 'x') {
    for (const x of shuffle(pool.filter((p) => p.cls === item.cls))) {
      if (out.length >= n) break;
      if (ok(x)) out.push(x);
    }
  }
  for (const x of shuffle(pool)) {
    if (out.length >= n) break;
    if (!out.includes(x) && ok(x)) out.push(x);
  }
  return out;
}

const connectorLabel = (en) => en.replace(/\s*\(.*?\)\s*/g, '').trim();
function connectorGroup(en) {
  const label = connectorLabel(en).toLowerCase();
  return CONNECTOR_GROUPS.filter((g) => g.includes(label)).flat();
}

function blankConnector(item) {
  const parts = connectorLabel(item.en).split('...').map((p) => p.trim()).filter(Boolean);
  let s = item.ex;
  let from = 0;
  for (const part of parts) {
    const re = new RegExp(`(?<![A-Za-z])${reEsc(part)}(?![A-Za-z])`, 'i');
    const m = re.exec(s.slice(from));
    if (!m) return null;
    const at = from + m.index;
    s = s.slice(0, at) + '\u0001' + s.slice(at + m[0].length);
    from = at + 1;
  }
  return s;
}

const BLANK = '<span class="blank" aria-label="boşluk"></span>';
// '\u0001' işaretli metni boşluklu ve (cevaptan sonra) doldurulmuş HTML'e çevirir
function blankHTML(marked) { return esc(marked).replace(/\u0001/g, BLANK); }
function filledHTML(marked, fills) {
  let i = 0;
  return esc(marked).replace(/\u0001/g, () => `<mark>${esc(fills[Math.min(i++, fills.length - 1)])}</mark>`);
}

function connectorExplain(item) {
  const meta = [TYPE_TR[item.type], FORM_TR[item.form]].filter(Boolean).join(' · ');
  return `<p><b>${esc(connectorLabel(item.en))}: ${esc(item.tr)}</b></p>`
    + (meta ? `<p class="small muted">${esc(meta)}</p>` : '')
    + (item.note ? `<p>${esc(item.note)}</p>` : '')
    + `<p class="muted">${esc(item.exTr)}</p>`;
}

const BANK_ASK = {
  preps: 'Boşluğa hangi edat gelir?',
  grammar: 'Boşluğa hangisi gelir?',
  completion: 'Cümleyi en uygun şekilde tamamlayan hangisi?',
  families: 'Boşluğa kelimenin hangi hâli gelir?',
  synonyms: 'İşaretli kelimeye anlamca en yakın hangisi?',
  irrelevant: 'Parçanın anlam bütünlüğünü bozan cümle hangisi?',
};

function bankQuestion(item, q) {
  const d = item.deck;
  q.ask = BANK_ASK[d] || '';
  if (d === 'irrelevant') {
    const list = (odd) => `<ol class="para">${item.sentences.map((t, i) => `<li${odd && ROMAN[i] === item.answer ? ' class="odd"' : ''}><span class="rn">(${ROMAN[i]})</span> ${esc(t)}</li>`).join('')}</ol>`;
    q.prompt = list(false);
    q.filled = list(true);
    q.compact = true;
  } else if (d === 'translation') {
    const toTr = item.topic === 'en-tr';
    q.ask = toTr ? 'Bu cümlenin en doğru Türkçesi hangisi?' : 'Bu cümlenin en doğru İngilizcesi hangisi?';
    q.prompt = `<p class="sentence">${esc(item.q)}</p>`;
    q.speakAfter = toTr ? item.q : item.answer;
  } else if (item.blank) {
    const marked = item.q.replace('___', '\u0001');
    q.prompt = `<p class="sentence">${blankHTML(marked)}</p>`;
    q.filled = `<p class="sentence">${filledHTML(marked, [item.answer])}</p>`;
    q.speakAfter = item.en;
  } else {
    // eş anlamlı: hedef kelime cümlede işaretlenir
    let html = esc(item.q);
    if (item.focus) {
      const re = new RegExp(`(?<![A-Za-z])${reEsc(esc(item.focus))}(?![A-Za-z])`, 'i');
      html = html.replace(re, (m) => `<mark>${m}</mark>`);
    }
    q.prompt = `<p class="sentence">${html}</p>`;
    q.speakAfter = item.q;
  }
  if (['translation', 'completion'].includes(d)) q.compact = true;
  const label = topicLabel(item);
  q.explain = `${label ? `<p><b>${esc(label)}</b></p>` : ''}<p>${esc(item.why)}</p>${item.tr && d !== 'irrelevant' ? `<p class="muted">${esc(item.tr)}</p>` : ''}`;
  q.long = item.choices.some((c) => c.length > 28);
  q.options = shuffle(item.choices.map((c) => ({ key: item.key, label: c, reveal: '', correct: c === item.answer })));
  if (d === 'irrelevant') q.options = item.choices.map((c) => ({ key: item.key, label: c, reveal: '', correct: c === item.answer }));
  return q;
}

// Zayıf konu analizi için her öğenin konusu
function topicOf(item) {
  switch (item.deck) {
    case 'words': case 'synonyms': return item.deck === 'words' ? (item.pos || 'all') : (item.topic || 'all');
    case 'connectors': return item.type || 'all';
    case 'tenses': return item.cat || 'all';
    case 'phrasal': case 'irrelevant': return 'all';
    default: return item.topic || 'all';
  }
}
function topicLabel(item, topic = topicOf(item)) {
  if (topic === 'all') return '';
  if (item.deck === 'preps') return PREP_TOPICS[topic] || topic;
  if (item.deck === 'grammar') return topic;
  return TOPIC_TR[item.deck]?.[topic] || topic;
}

function makeQuestion(item, variant) {
  const pool = D[item.deck];
  const q = { item, variant, options: [], speak: null };

  const opt = (x, label, reveal) => ({ key: x.key, label, reveal, correct: x.key === item.key });
  const finish = (opts) => { q.options = shuffle(opts); return q; };

  if (item.deck === 'words') {
    const long = item.en.length > 14 ? ' long' : '';
    if (variant === 'tr2en') {
      q.ask = 'İngilizcesi hangisi?';
      q.prompt = `<div class="word tr${item.tr.length > 22 ? ' long' : ''}"><mark>${esc(item.tr)}</mark></div>`;
      const ds = pickDistractors(item, pool, 3, () => false, (x) => x.en);
      return finish([item, ...ds].map((x) => opt(x, x.en, x.tr)));
    }
    q.ask = 'Bu kelimenin anlamı ne?';
    q.prompt = `<div class="word${long}"><mark>${esc(item.en)}</mark></div>${item.ex ? `<p class="sub">${esc(item.ex)}</p>` : ''}`;
    q.speak = item.en;
    const ds = pickDistractors(item, pool, 3);
    return finish([item, ...ds].map((x) => opt(x, x.tr, x.en)));
  }

  if (item.deck === 'phrasal') {
    if (variant === 'reverse') {
      q.ask = 'Hangi phrasal verb bu anlama gelir?';
      q.prompt = `<div class="word tr long"><mark>${esc(item.tr)}</mark></div>`;
      const ds = pickDistractors(item, pool, 3, () => false, (x) => x.en);
      q.explain = `<p class="ex">${esc(item.ex)}</p>${item.exTr ? `<p class="muted">${esc(item.exTr)}</p>` : ''}`;
      return finish([item, ...ds].map((x) => opt(x, x.en, x.tr)));
    }
    q.ask = 'Bu phrasal verb ne anlama gelir?';
    q.prompt = `<div class="word"><mark>${esc(item.en)}</mark></div><p class="sub">${esc(item.ex)}</p>`;
    q.speak = item.en;
    const ds = pickDistractors(item, pool, 3);
    return finish([item, ...ds].map((x) => opt(x, x.tr, x.en)));
  }

  if (item.deck === 'connectors') {
    const group = connectorGroup(item.en);
    const typed = item.type && item.form;
    const twoPart = (x) => connectorLabel(x.en).includes('...');
    // aynı yazılışlı ama farklı türde kayıtlar (so that / so that (result)) da doğru cevap gibi okunabilir
    const blockedLabels = new Set(pool.filter((y) => typed && y.type && typeFamily(y.type) === typeFamily(item.type) && y.form === item.form)
      .map((y) => connectorLabel(y.en).toLowerCase()));
    const same = (x) => group.includes(connectorLabel(x.en).toLowerCase()) || blockedLabels.has(connectorLabel(x.en).toLowerCase()) || (typed && x.type
      ? typeFamily(x.type) === typeFamily(item.type) && (x.form === item.form || !marked)
      : false);
    const marked = variant === 'blank' ? blankConnector(item) : null;
    if (marked) {
      q.ask = 'Boşluğa hangi bağlaç gelir?';
      q.prompt = `<p class="sentence">${blankHTML(marked)}</p>`;
      const parts = connectorLabel(item.en).split('...').map((p) => p.trim()).filter(Boolean);
      // orijinal büyük/küçük harfi korumak için cümledeki gerçek metni kullan
      const fills = parts.map((p) => { const m = new RegExp(reEsc(p), 'i').exec(item.ex); return m ? m[0] : p; });
      q.filled = `<p class="sentence">${filledHTML(marked, fills)}</p>`;
      q.explain = connectorExplain(item);
      q.speakAfter = item.ex;
      // tek boşluğa iki parçalı bağlaç (ya da tersi) konmaz
      const fits = pool.filter((x) => twoPart(x) === twoPart(item));
      let ds;
      if (typed) {
        // YDS tuzağı: aynı anlamda ama farklı yapıda bir şık (although ↔ despite) + aynı yapıda farklı anlamlar
        const trap = shuffle(fits.filter((x) => x.key !== item.key && typeFamily(x.type) === typeFamily(item.type) && x.form !== item.form && !group.includes(connectorLabel(x.en).toLowerCase()))).slice(0, Math.random() < 0.6 ? 1 : 0);
        const sameForm = fits.filter((x) => x.form === item.form && !trap.includes(x));
        ds = [...trap, ...pickDistractors(item, sameForm, 3 - trap.length, (x) => same(x) || trap.includes(x), (x) => connectorLabel(x.en))];
        if (ds.length < 3) ds.push(...pickDistractors(item, fits, 3 - ds.length, (x) => same(x) || ds.includes(x), (x) => connectorLabel(x.en)));
      } else {
        ds = pickDistractors(item, fits, 3, same, (x) => connectorLabel(x.en));
      }
      return finish([item, ...ds].map((x) => opt(x, connectorLabel(x.en), x.tr)));
    }
    q.variant = 'meaning';
    q.ask = 'Bu bağlaç ne anlama gelir?';
    q.prompt = `<div class="word"><mark>${esc(connectorLabel(item.en))}</mark></div><p class="sub">${esc(item.ex)}</p>`;
    q.speak = connectorLabel(item.en);
    q.explain = connectorExplain(item);
    const ds = pickDistractors(item, pool, 3, same);
    return finish([item, ...ds].map((x) => opt(x, x.tr, connectorLabel(x.en))));
  }

  if (item.choices) return bankQuestion(item, q);

  // zamanlar: aynı gruptaki (present/past/future) zamanlar çeldirici olur, böylece soru gerçekten ayırt ettirir
  const sameCat = pool.filter((x) => x.cat === item.cat && x.key !== item.key);
  const ds = sample(sameCat.length >= 3 ? sameCat : pool.filter((x) => x.key !== item.key), 3);
  if (variant === 'structure') {
    q.ask = 'Bu yapı hangi zamana ait?';
    q.prompt = `<div class="word long">${esc(item.structure)}</div>`;
  } else {
    q.ask = 'Bu cümle hangi zamanda?';
    q.prompt = `<p class="sentence">${esc(item.ex)}</p>`;
    q.speak = item.ex;
  }
  q.explain = `<p><b>${esc(item.en)}: ${esc(item.structure)}</b></p><p>${esc(item.ex)} · <span class="muted">${esc(item.exTr)}</span></p><p class="muted">${esc(item.hint)}</p>`;
  return finish([item, ...ds].map((x) => opt(x, x.en, x.tr)));
}

function variantFor(item, mode) {
  const r = Math.random();
  switch (item.deck) {
    case 'words': return mode === 'w-tr' ? 'tr2en' : mode === 'w-en' ? 'en2tr' : (r < 0.75 ? 'en2tr' : 'tr2en');
    case 'phrasal': return r < 0.65 ? 'meaning' : 'reverse';
    case 'connectors': return r < 0.8 ? 'blank' : 'meaning';
    case 'tenses': return r < 0.7 ? 'example' : 'structure';
    default: return 'bank';
  }
}

/* ---------------- Oturum kurma ---------------- */

function poolFor(mode) {
  return rawPool(mode).filter((it) => !isFlagged(it.key));
}
function rawPool(mode) {
  if (mode === 'mix' || mode === 'mistakes') return Object.values(D).flat();
  if (mode.startsWith('topic:')) {
    const [, deck, topic] = mode.split(':');
    return (D[deck] || []).filter((it) => topicOf(it) === topic);
  }
  return D[MODES[mode].deck];
}

function dueItems(pool, now = Date.now()) {
  return pool.filter((it) => { const r = rec(it.key); return r && r.b > 0 && r.due <= now; })
    .sort((a, b) => rec(a.key).due - rec(b.key).due);
}
function newItems(pool) { return pool.filter((it) => !rec(it.key) || !rec(it.key).b); }
function mistakeItems() {
  return poolFor('mistakes')
    .filter((it) => { const r = rec(it.key); return r && r.bad > 0 && r.b < LEARNED_BOX; })
    .sort((a, b) => (rec(b.key).bad - rec(b.key).ok * 0.5) - (rec(a.key).bad - rec(a.key).ok * 0.5));
}

function buildQueue(mode) {
  const size = S.settings.sessionSize;
  let picked;
  if (mode === 'mistakes') {
    picked = mistakeItems().slice(0, size);
  } else {
    const pool = poolFor(mode);
    const due = dueItems(pool).slice(0, size);
    let fresh;
    if (mode === 'mix') {
      // yeni öğeleri desteler arasında dengeli dağıt
      const weights = [['words', 0.3], ['grammar', 0.1], ['preps', 0.07], ['connectors', 0.08], ['phrasal', 0.07], ['tenses', 0.03],
        ['completion', 0.1], ['translation', 0.07], ['irrelevant', 0.05], ['synonyms', 0.08], ['families', 0.05]];
      const buckets = Object.fromEntries(weights.map(([d]) => [d, shuffle(newItems(D[d]))]));
      fresh = [];
      let guard = 0;
      while (fresh.length < size - due.length && guard++ < 500) {
        let r = Math.random(), deck = 'words';
        for (const [d, w] of weights) { if ((r -= w) <= 0) { deck = d; break; } }
        const next = buckets[deck].pop() || buckets.words.pop();
        if (!next) break;
        fresh.push(next);
      }
    } else if (mode.startsWith('topic:')) {
      // zayıf konu: önce yanlış yapılanlar, sonra yeniler
      const missed = pool.filter((it) => !due.includes(it) && rec(it.key)?.bad).sort((a, b) => rec(b.key).bad - rec(a.key).bad);
      fresh = [...missed, ...shuffle(newItems(pool))].slice(0, size - due.length);
    } else {
      fresh = shuffle(newItems(pool)).slice(0, size - due.length);
    }
    picked = [...due, ...fresh];
    if (picked.length < size) {
      // her şey güncel: en yakında tekrarı gelecek olanlarla tamamla
      const rest = pool.filter((it) => !picked.includes(it))
        .sort((a, b) => (rec(a.key)?.due || 0) - (rec(b.key)?.due || 0));
      picked.push(...rest.slice(0, size - picked.length));
    }
  }
  return shuffle(picked).map((item) => ({ item, variant: variantFor(item, mode), retry: false }));
}

/* ---------------- Yönlendirme ---------------- */

let session = null;
const lib = { deck: 'words', q: '', filter: 'all', limit: 80, open: null };

function route() { return (location.hash || '#today').slice(1); }

function go(name) {
  if (route() === name) render();
  else location.hash = name;
}

window.addEventListener('hashchange', () => {
  if (route() !== 'session') session = null;
  render();
});

function render() {
  if (!D.words.length) return;
  let r = route();
  if (r === 'session' && !session) { history.replaceState(null, '', '#today'); r = 'today'; }
  $('.dock')?.remove();
  document.body.classList.toggle('in-session', r === 'session');
  document.querySelectorAll('.tab').forEach((t) => {
    if (t.dataset.route === r) t.setAttribute('aria-current', 'page');
    else t.removeAttribute('aria-current');
  });
  const view = $('#view');
  if (r === 'library') renderLibrary(view);
  else if (r === 'progress') renderProgress(view);
  else if (r === 'session') renderSession(view);
  else renderToday(view);
}

document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => {
  go(t.dataset.route);
  window.scrollTo(0, 0);
}));

/* ---------------- Bugün ---------------- */

function greeting() {
  const h = new Date().getHours();
  if (h < 5) return 'İyi geceler';
  if (h < 12) return 'Günaydın';
  if (h < 18) return 'İyi çalışmalar';
  return 'İyi akşamlar';
}

function renderToday(view) {
  const all = poolFor('mix');
  const due = dueItems(all).length;
  const fresh = newItems(all).length;
  const done = todayCount();
  const goal = S.settings.dailyGoal;
  const pct = Math.min(100, Math.round((done / goal) * 100));
  const st = streak();

  const goalText = done >= goal
    ? 'Bugünkü hedefini tamamladın. Devam etmek istersen kutular hazır.'
    : `Hedefe ${goal - done} soru kaldı.`;
  const mainSub = due ? `${due} tekrar bekliyor` : (fresh ? 'Tekrarın yok, yeni kelimelerle başla' : 'Her şey güncel');

  const boxes = [0, 1, 2, 3, 4, 5].map((b) => all.filter((it) => (rec(it.key)?.b || 0) === b).length);
  const maxBox = Math.max(...boxes.slice(1), 1);
  const boxLabels = ['Yeni', '1. kutu', '2. kutu', '3. kutu', '4. kutu', 'Öğrenildi'];

  const modeCard = (m, extra = '') => {
    const pool = m === 'mistakes' ? mistakeItems() : poolFor(m);
    const d = m === 'mistakes' ? pool.length : dueItems(pool).length;
    const info = m === 'mistakes'
      ? (d ? `<span class="due">${d} soru</span>` : '<span>Henüz yok</span>')
      : (d ? `<span class="due">${d} tekrar</span>` : `<span>${esc(MODES[m].desc)}</span>`);
    return `<button class="mode${extra}" data-mode="${m}" ${m === 'mistakes' && !d ? 'disabled' : ''}><b>${esc(MODES[m].title)}</b>${info}</button>`;
  };

  view.innerHTML = `
    <div class="today-head">
      <div>
        <p class="muted">${greeting()}</p>
        <h1>Bugün ne çalışalım?</h1>
      </div>
      <div class="streak" title="Üst üste çalıştığın gün sayısı"><b>${st}</b>gün seri</div>
    </div>

    <section class="goal" aria-label="Günlük hedef">
      <div class="goal-row"><span class="muted">Bugün</span><span><b>${done}</b> <span class="muted">/ ${goal} soru</span></span></div>
      <div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="${goal}" aria-valuenow="${done}"><i style="width:${pct}%"></i></div>
      <p class="small muted" style="margin-top:8px">${goalText}</p>
      <button class="btn btn-primary" data-mode="mix">Çalışmaya başla</button>
      <p class="small muted" style="margin-top:8px;text-align:center">${S.settings.sessionSize} soru · ${mainSub}</p>
    </section>

    <button class="exam-card" id="exam">
      <span><b>Mini deneme</b><span>20 soru · ${EXAM_MINUTES} dakika · tüm soru tipleri</span></span>
      <span class="exam-last">${S.exams.length ? `Son: ${S.exams[S.exams.length - 1].ok}/${S.exams[S.exams.length - 1].n}` : 'Başla'}</span>
    </button>

    ${MODE_GROUPS.map(([title, modes]) => {
      const list = modes.filter((m) => D[MODES[m].deck]?.length);
      if (!list.length) return '';
      return `<h2>${esc(title)}</h2><div class="modes">${list.map((m, i) => modeCard(m, list.length % 2 && i === list.length - 1 ? ' wide' : '')).join('')}</div>`;
    }).join('')}
    <div class="modes" style="margin-top:10px">${modeCard('mistakes', ' wide')}</div>

    <h2>Kutuların</h2>
    <div class="shelf" role="img" aria-label="${boxes.map((n, i) => `${boxLabels[i]}: ${n}`).join(', ')}">
      ${boxes.map((n, i) => `
        <div class="box">
          <b>${n}</b>
          <div class="box-fill">${i === 0 ? '' : `<i style="height:${Math.round((n / maxBox) * 100)}%"></i>`}</div>
          <span>${boxLabels[i]}</span>
        </div>`).join('')}
    </div>
    <p class="shelf-note">Doğru bildiğin her soru bir sonraki kutuya geçer ve daha seyrek sorulur. Yanlış bildiğin soru 1. kutuya döner.</p>
  `;

  view.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => startSession(b.dataset.mode)));
  $('#exam').addEventListener('click', startExam);
}

/* ---------------- Oturum ---------------- */

function startSession(mode, queue = buildQueue(mode), exam = null) {
  if (!queue.length) { toast('Bu bölümde sorulacak bir şey kalmadı.'); return; }
  clearInterval(examTimer);
  session = { mode, queue, i: 0, answered: null, correct: 0, firstTry: 0, misses: [], q: null, exam, log: [] };
  if (exam) examTimer = setInterval(tickExam, 1000);
  session.q = makeQuestion(queue[0].item, queue[0].variant);
  if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
  go('session');
  window.scrollTo(0, 0);
}

let examTimer = null;

function startExam() {
  const queue = [];
  for (const [deck, n] of EXAM_PLAN) {
    // önce hiç görülmemiş sorular, yetmezse herhangileri
    const pool = D[deck].filter((it) => !isFlagged(it.key));
    const pick = [...shuffle(newItems(pool)), ...shuffle(pool)].filter((it, i, a) => a.indexOf(it) === i).slice(0, n);
    for (const item of pick) queue.push({ item, variant: deck === 'connectors' ? 'blank' : variantFor(item, 'w-en'), retry: false });
  }
  if (queue.length < 5) { toast('Deneme için yeterli soru yüklenemedi.'); return; }
  // YDS sırasına yakın: kelime ve dilbilgisi önce, sınav tipleri sonra
  startSession('exam', queue, { start: Date.now(), limit: EXAM_MINUTES * 60000 });
}

function examLeft() { return session?.exam ? session.exam.limit - (Date.now() - session.exam.start) : 0; }
function fmtTime(ms) { const t = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; }
function tickExam() {
  if (!session?.exam || route() !== 'session') { clearInterval(examTimer); return; }
  const left = examLeft();
  const el = $('#timer');
  if (el) { el.textContent = fmtTime(left); el.classList.toggle('low', left < 120000); }
  if (left <= 0 && session.i < session.queue.length) {
    clearInterval(examTimer);
    session.exam.timeUp = true;
    session.i = session.queue.length;
    toast('Süre doldu.');
    renderSession($('#view'));
  }
}

function renderSession(view) {
  const s = session;
  if (s.i >= s.queue.length) return renderSummary(view);
  const q = s.q;
  const total = s.queue.length;
  const pct = Math.round((s.i / total) * 100);
  const deckTag = ['mix', 'mistakes', 'exam'].includes(s.mode) || s.mode.startsWith('topic:') ? `<span class="tag">${esc(DECKS[q.item.deck].short)}</span>` : '';
  const retryTag = s.queue[s.i].retry ? '<span class="tag">Tekrar</span> ' : '';

  view.innerHTML = `
    <div class="session-top">
      <button class="icon-btn" id="quit" aria-label="Oturumu bitir">${CLOSE}</button>
      <div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${s.i}"><i style="width:${pct}%"></i></div>
      <span class="count">${s.i + 1} / ${total}</span>
      ${s.exam ? `<span class="timer" id="timer">${fmtTime(examLeft())}</span>` : ''}
    </div>

    <section class="card${q.compact ? ' compact' : ''}">
      <p class="ask">${esc(q.ask)}</p>
      <div class="prompt-row">
        <div>${q.prompt}</div>
        ${q.speak ? `<button class="icon-btn" id="say" aria-label="Seslendir">${SPEAKER}</button>` : ''}
      </div>
      ${retryTag || deckTag ? `<div>${retryTag}${deckTag}</div>` : ''}
    </section>

    <div class="options${q.long ? ' long' : ''}" id="opts">
      ${q.options.map((o, i) => `
        <button class="opt" data-i="${i}">
          <span class="k">${LETTERS[i]}</span>
          <span class="t">${esc(o.label)}<span class="reveal">${esc(o.reveal)}</span></span>
        </button>`).join('')}
    </div>
    <div id="after"></div>
  `;

  $('#quit').addEventListener('click', endSession);
  $('#say')?.addEventListener('click', () => speak(q.speak));
  view.querySelectorAll('.opt').forEach((b) => b.addEventListener('click', () => answer(+b.dataset.i)));

  if (s.answered !== null) showAnswer(); // yeniden çizimde cevap durumunu koru
  else if (S.settings.autoSpeak && q.speak) speak(q.speak);
}

function answer(i) {
  const s = session;
  if (!s || s.answered !== null) return;
  s.answered = i;
  const q = s.q;
  const entry = s.queue[s.i];
  const ok = q.options[i].correct;

  if (s.exam) {
    grade(q.item.key, ok);
    if (ok) { s.firstTry++; s.correct++; } else s.misses.push(q.item);
    s.log.push({ item: q.item, q, ok, chosen: q.options[i].label, right: q.options.find((o) => o.correct)?.label, why: q.explain || '' });
    const b = $(`#opts .opt[data-i="${i}"]`);
    if (b) b.classList.add('is-picked');
    $('#opts').classList.add('answered', 'exam');
    setTimeout(() => { if (session === s) next(); }, 280);
    return;
  }
  if (!entry.retry) {
    grade(q.item.key, ok);
    if (ok) s.firstTry++;
    else s.misses.push(q.item);
  } else {
    const d = S.days[dayKey()] || (S.days[dayKey()] = { n: 0, ok: 0 });
    d.n++; if (ok) d.ok++;
    save();
  }
  if (ok) s.correct++;
  // yanlışlar oturumun sonunda bir kez daha sorulur
  if (!ok && !entry.retry) s.queue.push({ item: q.item, variant: entry.variant, retry: true });

  if (navigator.vibrate && !ok) navigator.vibrate(40);
  showAnswer();
}

function showAnswer() {
  const s = session;
  const q = s.q;
  const i = s.answered;
  const ok = q.options[i].correct;
  const opts = $('#opts');
  opts.classList.add('answered');
  opts.querySelectorAll('.opt').forEach((b, j) => {
    b.disabled = true;
    if (q.options[j].correct) b.classList.add('is-ok');
    else if (j === i) b.classList.add('is-bad');
  });

  const item = q.item;
  let explain = q.explain || '';
  if (!explain && item.deck === 'words' && item.ex) {
    const pos = POS_TR[item.pos] ? ` <span class="muted">(${POS_TR[item.pos]})</span>` : '';
    explain = `<p><b>${esc(item.en)}: ${esc(item.tr)}</b>${pos}</p><p>${esc(item.ex)}</p>${item.exTr ? `<p class="muted">${esc(item.exTr)}</p>` : ''}`;
  }
  if (q.filled) { const pr = $('.card .prompt-row > div'); if (pr) pr.innerHTML = q.filled; }
  if (!explain && item.deck === 'phrasal') {
    explain = `<p><b>${esc(item.en)}: ${esc(item.tr)}</b></p><p>${esc(item.ex)}</p>${item.exTr ? `<p class="muted">${esc(item.exTr)}</p>` : ''}`;
  }
  $('#after').innerHTML = (explain ? `<div class="explain">${explain}</div>` : '') + flagHTML(item.key);
  bindFlag(q);

  const last = s.i + 1 >= s.queue.length;
  let dock = $('.dock');
  if (!dock) { dock = document.createElement('div'); dock.className = 'dock'; document.body.appendChild(dock); }
  dock.innerHTML = `
    <p class="verdict ${ok ? 'ok' : 'bad'}">${ok ? 'Doğru' : 'Yanlış. Bu soru turun sonunda tekrar gelecek.'}</p>
    <div class="dock-in">
      ${q.speakAfter || (q.speak && item.deck !== 'tenses') ? `<button class="icon-btn" id="say2" aria-label="Seslendir">${SPEAKER}</button>` : ''}
      <button class="btn btn-primary" id="next">${last ? 'Sonucu gör' : 'Devam'}</button>
    </div>`;
  $('#say2')?.addEventListener('click', () => speak(q.speakAfter || q.speak));
  $('#next').addEventListener('click', next);
  $('#next').focus({ preventScroll: true });
}

function flagHTML(key) {
  if (isFlagged(key)) return '<p class="flag-done small muted">Bu soruyu bildirdin; artık sorulmayacak.</p>';
  return `<div class="flag"><button class="link" id="flag-open">Bu soruda hata mı var?</button>
    <div class="flag-reasons" id="flag-reasons" hidden>
      ${FLAG_REASONS.map(([k, l]) => `<button class="chip" data-reason="${k}">${l}</button>`).join('')}
    </div></div>`;
}
function bindFlag(q, root = document) {
  root.querySelector('#flag-open')?.addEventListener('click', (e) => {
    e.currentTarget.hidden = true;
    root.querySelector('#flag-reasons').hidden = false;
  });
  root.querySelectorAll('[data-reason]').forEach((b) => b.addEventListener('click', () => {
    flagQuestion(q, b.dataset.reason);
    b.closest('.flag').outerHTML = flagHTML(q.item.key);
    toast('Bildirildi. Bu soru artık karşına çıkmayacak.');
  }));
}

function next() {
  const s = session;
  if (!s || s.answered === null) return;
  s.i++;
  s.answered = null;
  $('.dock')?.remove();
  if (s.i < s.queue.length) s.q = makeQuestion(s.queue[s.i].item, s.queue[s.i].variant);
  renderSession($('#view'));
  window.scrollTo(0, 0);
}

function endSession() {
  clearInterval(examTimer);
  $('.dock')?.remove();
  window.speechSynthesis?.cancel();
  session = null;
  if (history.length > 1 && route() === 'session') history.back();
  else go('today');
}

function renderExamSummary(view) {
  const s = session;
  clearInterval(examTimer);
  const n = s.queue.length;
  const ok = s.log.filter((l) => l.ok).length;
  const used = Math.min(s.exam.limit, Date.now() - s.exam.start);
  if (!s.exam.saved) {
    const by = {};
    for (const l of s.log) { const b = by[l.item.deck] || (by[l.item.deck] = [0, 0]); b[1]++; if (l.ok) b[0]++; }
    for (const e of s.queue.slice(s.log.length)) { const b = by[e.item.deck] || (by[e.item.deck] = [0, 0]); b[1]++; }
    S.exams.push({ t: Date.now(), n, ok, dur: used, by });
    S.exams = S.exams.slice(-30);
    save();
    s.exam.saved = true;
  }
  const res = S.exams[S.exams.length - 1];
  const score = Math.round((ok / n) * 100);
  const unanswered = n - s.log.length;

  view.innerHTML = `
    <div class="session-top">
      <button class="icon-btn" id="quit" aria-label="Kapat">${CLOSE}</button>
      <div class="bar"><i style="width:100%"></i></div>
      <span class="count">Bitti</span>
    </div>
    <p class="muted">Mini deneme sonucu${s.exam.timeUp ? ' (süre doldu)' : ''}</p>
    <div class="result-score">${ok}<span class="muted" style="font-size:28px"> / ${n}</span></div>
    <p>YDS ölçeğinde yaklaşık <b>${score} puan</b>. ${fmtTime(used)} sürede bitirdin${unanswered ? `, ${unanswered} soru boş kaldı` : ''}.</p>
    <p class="small muted" style="margin-top:4px">${n} soruluk bir tahmin; gerçek sınavda 80 soru ve 180 dakika var.</p>

    <h2>Soru tipine göre</h2>
    <ul class="breakdown">
      ${Object.entries(res.by).map(([deck, [a, t]]) => `<li><div class="row"><span>${esc(DECKS[deck]?.name || deck)}</span><span class="muted">${a} / ${t}</span></div>
        <div class="bar"><i style="width:${(a / t) * 100}%"></i></div></li>`).join('')}
    </ul>

    ${s.log.some((l) => !l.ok) ? `
      <h2>Yanlışların</h2>
      <ul class="review">
        ${s.log.filter((l) => !l.ok).map((l) => `<li>
          <p class="small muted">${esc(DECKS[l.item.deck].short)}</p>
          <p class="rq">${esc(reviewText(l.item))}</p>
          <p class="small"><span class="bad-t">Senin cevabın: ${esc(l.chosen)}</span><br><span class="ok-t">Doğru: ${esc(l.right)}</span></p>
          ${l.why ? `<details><summary>Açıklama</summary><div class="explain">${l.why}</div></details>` : ''}
          ${isFlagged(l.item.key) ? '<p class="small muted">Bildirildi.</p>' : `<button class="link" data-flag-log="${s.log.indexOf(l)}">Bu soruda hata mı var?</button>`}
        </li>`).join('')}
      </ul>` : ''}

    <div class="dock"><div class="dock-in">
      <button class="btn btn-ghost" id="home">Ana sayfa</button>
      <button class="btn btn-primary" id="again">Yeni deneme</button>
    </div></div>
  `;
  document.body.appendChild(view.querySelector('.dock'));
  $('#quit').addEventListener('click', endSession);
  $('#home').addEventListener('click', endSession);
  $('#again').addEventListener('click', () => { $('.dock')?.remove(); startExam(); });
  view.querySelectorAll('[data-flag-log]').forEach((b) => b.addEventListener('click', () => {
    const l = s.log[+b.dataset.flagLog];
    const box = document.createElement('div');
    box.innerHTML = flagHTML(l.item.key);
    b.replaceWith(box);
    box.querySelector('#flag-open').hidden = true;
    box.querySelector('#flag-reasons').hidden = false;
    box.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
    box.querySelectorAll('[data-reason]').forEach((r) => r.addEventListener('click', () => {
      flagQuestion(l.q, r.dataset.reason);
      box.innerHTML = '<p class="small muted">Bildirildi.</p>';
      toast('Bildirildi. Bu soru artık karşına çıkmayacak.');
    }));
  }));
}

function reviewText(item) {
  if (item.sentences) return item.sentences.map((t, i) => `(${ROMAN[i]}) ${t}`).join(' ');
  if (item.q) return item.q.replace('___', '……');
  if (item.deck === 'connectors') return item.ex;
  return item.en;
}

function renderSummary(view) {
  const s = session;
  $('.dock')?.remove();
  if (s.exam) return renderExamSummary(view);
  const firstTotal = s.queue.filter((e) => !e.retry).length;
  const pct = firstTotal ? Math.round((s.firstTry / firstTotal) * 100) : 0;
  const msg = pct === 100 ? 'Hepsini ilk denemede bildin.'
    : pct >= 70 ? 'İyi gidiyor. Yanlışların yarın tekrar karşına çıkacak.'
      : 'Takıldıkların 1. kutuya döndü, yarın yeniden sorulacak.';
  const done = todayCount();
  const goal = S.settings.dailyGoal;

  view.innerHTML = `
    <div class="session-top">
      <button class="icon-btn" id="quit" aria-label="Kapat">${CLOSE}</button>
      <div class="bar"><i style="width:100%"></i></div>
      <span class="count">Bitti</span>
    </div>
    <p class="muted">İlk denemede doğru</p>
    <div class="result-score">${s.firstTry}<span class="muted" style="font-size:28px"> / ${firstTotal}</span></div>
    <p>${msg}</p>
    <p class="small muted" style="margin-top:6px">Bugün ${done} soru çözdün${done >= goal ? ', günlük hedef tamam.' : `, hedefe ${goal - done} kaldı.`}</p>

    ${s.misses.length ? `
      <h2>Takıldıkların</h2>
      <ul class="miss-list">
        ${s.misses.map((m) => (m.choices
          ? `<li><span style="text-align:left;color:inherit">${esc(reviewText(m))}</span><b>${esc(m.answer)}</b></li>`
          : `<li><b>${esc(m.deck === 'connectors' ? connectorLabel(m.en) : m.en)}</b><span>${esc(m.tr)}</span></li>`)).join('')}
      </ul>` : ''}

    <div class="dock"><div class="dock-in">
      <button class="btn btn-ghost" id="home">Ana sayfa</button>
      <button class="btn btn-primary" id="again">Bir tur daha</button>
    </div></div>
  `;
  // özet ekranındaki dock görünümün parçası; bir sonraki render'da temizlenir
  const dock = view.querySelector('.dock');
  document.body.appendChild(dock);
  $('#quit').addEventListener('click', endSession);
  $('#home').addEventListener('click', endSession);
  $('#again').addEventListener('click', () => { const m = s.mode; $('.dock')?.remove(); startSession(m); });
}

document.addEventListener('keydown', (e) => {
  if (route() !== 'session' || !session || e.target.matches('input, select, textarea')) return;
  if (session.i >= session.queue.length) return;
  const n = session.q?.options.length || 4;
  const idx = /^[1-5]$/.test(e.key) ? +e.key - 1 : 'abcde'.indexOf(e.key.toLowerCase());
  if (session.answered === null && e.key.length === 1 && idx >= 0 && idx < n) { answer(idx); e.preventDefault(); }
  else if (session.answered !== null && (e.key === 'Enter' || e.key === ' ')) {
    if (document.activeElement?.id === 'next' && e.key === 'Enter') return; // buton zaten tetikler
    next(); e.preventDefault();
  } else if (e.key === 'Escape') endSession();
});

/* ---------------- Sözlük ---------------- */

const FILTERS = [['all', 'Tümü'], ['new', 'Yeni'], ['learning', 'Öğreniliyor'], ['hard', 'Zor'], ['learned', 'Öğrenildi']];

function renderLibrary(view) {
  view.innerHTML = `
    <h1>Sözlük</h1>
    <div class="seg" role="group" aria-label="Bölüm">
      ${Object.entries(DECKS).filter(([, d]) => d.inLibrary).map(([k, d]) => `<button data-deck="${k}" aria-pressed="${lib.deck === k}">${esc(d.name)}</button>`).join('')}
    </div>
    <input class="search" id="q" type="search" inputmode="search" autocomplete="off" placeholder="İngilizce ya da Türkçe ara" value="${esc(lib.q)}" aria-label="Ara">
    <div class="chips" role="group" aria-label="Duruma göre süz">
      ${FILTERS.map(([k, l]) => `<button class="chip" data-f="${k}" aria-pressed="${lib.filter === k}">${l}</button>`).join('')}
    </div>
    <div id="results"></div>
  `;
  view.querySelectorAll('[data-deck]').forEach((b) => b.addEventListener('click', () => {
    lib.deck = b.dataset.deck; lib.limit = 80; lib.open = null; renderLibrary(view);
  }));
  view.querySelectorAll('[data-f]').forEach((b) => b.addEventListener('click', () => {
    lib.filter = b.dataset.f; lib.limit = 80;
    view.querySelectorAll('[data-f]').forEach((c) => c.setAttribute('aria-pressed', c === b));
    renderResults();
  }));
  const input = $('#q');
  let t;
  input.addEventListener('input', () => {
    clearTimeout(t);
    t = setTimeout(() => { lib.q = input.value; lib.limit = 80; renderResults(); }, 120);
  });
  renderResults();
}

function entryBody(it) {
  const st = status(it.key);
  const r = rec(it.key);
  let html = '';
  if (it.deck === 'tenses') {
    html += `<p><b>Yapı:</b> ${esc(it.structure)}</p><p class="ex">${esc(it.ex)}</p><p class="muted">${esc(it.exTr)}</p><p class="muted">${esc(it.hint)}</p>`;
  } else if (it.deck === 'connectors') {
    const meta = [TYPE_TR[it.type], FORM_TR[it.form]].filter(Boolean).join(' · ');
    html += `${meta ? `<p class="small muted">${esc(meta)}</p>` : ''}<p class="ex">${esc(it.ex)}</p><p class="muted">${esc(it.exTr)}</p>${it.note ? `<p>${esc(it.note)}</p>` : ''}`;
  } else if (it.ex) {
    html += `<p class="ex">${esc(it.ex)}</p>${it.exTr ? `<p class="muted">${esc(it.exTr)}</p>` : ''}`;
  }
  if (POS_TR[it.pos]) html = `<p class="small muted">${POS_TR[it.pos]}</p>` + html;
  if (r && (r.ok || r.bad)) {
    const when = r.b >= LEARNED_BOX ? 'Öğrenildi'
      : r.due <= Date.now() ? 'Tekrarı geldi'
        : `Sonraki tekrar: ${Math.max(1, Math.round((r.due - Date.now()) / DAY))} gün sonra`;
    html += `<p class="small muted">${r.ok} doğru, ${r.bad} yanlış · ${when}</p>`;
  }
  html += `<div class="entry-actions">
      ${it.deck !== 'tenses' ? `<button class="btn btn-ghost" data-act="say">${SPEAKER.replace('<svg', '<svg width="18" height="18" fill="currentColor"')} Dinle</button>` : ''}
      ${st === 'learned'
        ? '<button class="btn btn-ghost" data-act="relearn">Tekrar çalışılacaklara ekle</button>'
        : '<button class="btn btn-ghost" data-act="known">Zaten biliyorum</button>'}
    </div>`;
  return html;
}

function renderResults() {
  const box = $('#results');
  if (!box) return;
  const q = fold(lib.q.trim());
  let list = D[lib.deck];
  if (q) list = list.filter((it) => fold(it.en).includes(q) || fold(it.tr).includes(q));
  if (lib.filter !== 'all') list = list.filter((it) => status(it.key) === lib.filter);
  if (lib.deck !== 'tenses') list = list.slice().sort((a, b) => a.en.localeCompare(b.en, 'en', { sensitivity: 'base' }));

  if (!list.length) {
    const why = q ? `"${esc(lib.q)}" için sonuç yok.` : 'Bu süzgece uyan öğe yok.';
    box.innerHTML = `<p class="empty">${why}</p>`;
    return;
  }
  const shown = list.slice(0, lib.limit);
  box.innerHTML = `
    <p class="result-count">${list.length} öğe</p>
    <ul class="entries">
      ${shown.map((it) => {
        const open = lib.open === it.key;
        const label = it.deck === 'connectors' ? connectorLabel(it.en) : it.en;
        return `<li class="entry" data-key="${esc(it.key)}">
          <button aria-expanded="${open}"><span class="dot" data-s="${status(it.key)}"></span><span class="en">${esc(label)}</span><span class="tr">${esc(it.tr)}</span></button>
          ${open ? `<div class="entry-body">${entryBody(it)}</div>` : ''}
        </li>`;
      }).join('')}
    </ul>
    ${list.length > shown.length ? `<button class="btn btn-ghost more" id="more">${Math.min(80, list.length - shown.length)} tane daha göster</button>` : ''}
  `;
  box.querySelectorAll('.entry > button').forEach((b) => b.addEventListener('click', () => {
    const key = b.parentElement.dataset.key;
    lib.open = lib.open === key ? null : key;
    renderResults();
  }));
  box.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', () => {
    const key = b.closest('.entry').dataset.key;
    const it = BY_KEY.get(key);
    if (b.dataset.act === 'say') speak(it.deck === 'connectors' ? `${connectorLabel(it.en)}. ${it.ex}` : it.ex ? `${it.en}. ${it.ex}` : it.en);
    if (b.dataset.act === 'known') { setBox(key, LEARNED_BOX); toast('Öğrenildi olarak işaretlendi.'); renderResults(); }
    if (b.dataset.act === 'relearn') { setBox(key, 1); toast('Tekrar listesine eklendi.'); renderResults(); }
  }));
  $('#more')?.addEventListener('click', () => { lib.limit += 80; renderResults(); });
}

/* ---------------- İlerleme ---------------- */

// Deste + konu bazında doğruluk; en az 4 deneme olan en zayıf 6 konu
function weakTopics() {
  const groups = new Map();
  for (const [deck, list] of Object.entries(D)) {
    for (const it of list) {
      const r = rec(it.key);
      if (!r || !(r.ok + r.bad)) continue;
      const topic = topicOf(it);
      const id = `${deck}:${topic}`;
      const g = groups.get(id) || { deck, topic, ok: 0, n: 0, item: it };
      g.ok += r.ok; g.n += r.ok + r.bad;
      groups.set(id, g);
    }
  }
  return [...groups.values()]
    .filter((g) => g.n >= 4)
    .map((g) => {
      const t = topicLabel(g.item, g.topic);
      return { ...g, acc: Math.round((g.ok / g.n) * 100), label: t ? `${DECKS[g.deck].name}: ${t}` : DECKS[g.deck].name, mode: `topic:${g.deck}:${g.topic}` };
    })
    .filter((g) => g.acc < 90)
    .sort((a, b) => a.acc - b.acc || b.n - a.n)
    .slice(0, 6);
}

function renderProgress(view) {
  const days = Object.values(S.days);
  const totalN = days.reduce((a, d) => a + d.n, 0);
  const totalOk = days.reduce((a, d) => a + d.ok, 0);
  const acc = totalN ? Math.round((totalOk / totalN) * 100) : 0;

  const last14 = [];
  for (let k = 13; k >= 0; k--) {
    const t = Date.now() - k * DAY;
    last14.push({ key: dayKey(t), n: S.days[dayKey(t)]?.n || 0, d: new Date(t) });
  }
  const max = Math.max(...last14.map((d) => d.n), S.settings.dailyGoal);
  const dayNames = ['Pz', 'Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct'];

  const weak = weakTopics();
  const sel = (id, value, opts) => `<select id="${id}">${opts.map(([v, l]) => `<option value="${v}" ${String(v) === String(value) ? 'selected' : ''}>${l}</option>`).join('')}</select>`;

  view.innerHTML = `
    <h1>İlerleme</h1>
    <div class="stats" style="margin-top:16px">
      <div class="stat"><b>${todayCount()}</b><span>bugün</span></div>
      <div class="stat"><b>${totalN ? acc + '%' : '–'}</b><span>doğruluk</span></div>
      <div class="stat"><b>${streak()}</b><span>gün seri</span></div>
    </div>

    <h2>Son 14 gün</h2>
    <div class="chart" role="img" aria-label="Son 14 günde çözülen soru sayıları: ${last14.map((d) => d.n).join(', ')}">
      <div class="chart-bars">
        ${last14.map((d, i) => `<div title="${d.key}: ${d.n} soru"><i class="${i === 13 ? 'today' : d.n ? '' : 'zero'}" style="height:${Math.max(2, Math.round((d.n / max) * 100))}%"></i></div>`).join('')}
      </div>
      <div class="chart-axis">${last14.map((d) => `<span>${dayNames[d.d.getDay()]}</span>`).join('')}</div>
    </div>

    <h2>Zayıf konuların</h2>
    ${weak.length ? `<ul class="weak">
      ${weak.map((w) => `<li>
        <div class="row"><span><b>${esc(w.label)}</b></span><span class="muted">%${w.acc} · ${w.ok}/${w.n}</span></div>
        <div class="bar"><i style="width:${w.acc}%"></i></div>
        <button class="btn btn-ghost" data-topic="${esc(w.mode)}">Bu konuyu çalış</button>
      </li>`).join('')}
    </ul>` : '<p class="small muted">Birkaç tur çözdükten sonra en çok zorlandığın konular burada sıralanacak.</p>'}

    ${S.exams.length ? `<h2>Mini denemeler</h2>
    <ul class="exams">
      ${S.exams.slice(-6).reverse().map((e) => `<li><span>${new Date(e.t).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })}</span><b>${e.ok} / ${e.n}</b><span class="muted">~${Math.round((e.ok / e.n) * 100)} puan · ${fmtTime(e.dur)}</span></li>`).join('')}
    </ul>` : ''}

    <h2>Bölümler</h2>
    <ul class="breakdown">
      ${Object.entries(DECKS).map(([k, d]) => {
        const list = D[k];
        if (!list.length) return '';
        const learned = list.filter((it) => status(it.key) === 'learned').length;
        const seen = list.filter((it) => rec(it.key)?.b).length;
        let ok = 0, n = 0;
        for (const it of list) { const r = rec(it.key); if (r) { ok += r.ok; n += r.ok + r.bad; } }
        return `<li><div class="row"><span>${esc(d.name)}</span><span class="muted">${n ? `%${Math.round((ok / n) * 100)} doğru · ` : ''}${seen} / ${list.length} görüldü</span></div>
          <div class="bar"><i style="width:${(learned / list.length) * 100}%"></i></div></li>`;
      }).join('')}
    </ul>
    <p class="small muted" style="margin-top:6px">Çubuk öğrenilen oranı gösterir.</p>

    ${Object.keys(S.flags).length ? `<h2>Bildirdiğin sorular</h2>
    <p class="small muted">Bu sorular sana artık sorulmuyor. Listeyi paylaşıp düzeltilmesini isteyebilirsin.</p>
    <ul class="flags">
      ${Object.entries(S.flags).sort((a, b) => b[1].t - a[1].t).map(([key, f]) => `<li>
        <p class="small muted">${esc(DECKS[f.deck]?.short || f.deck)} · ${esc(Object.fromEntries(FLAG_REASONS)[f.reason] || '')}</p>
        <p class="fq">${esc(f.text)}</p>
        <button class="link" data-unflag="${esc(key)}">Bildirimi geri al</button>
      </li>`).join('')}
    </ul>
    <button class="btn btn-ghost" id="share-flags" style="margin-top:10px">Listeyi paylaş</button>` : ''}

    <h2>Ayarlar</h2>
    <div class="settings">
      <div class="setting"><label for="goal">Günlük hedef</label>${sel('goal', S.settings.dailyGoal, [[10, '10 soru'], [20, '20 soru'], [30, '30 soru'], [50, '50 soru'], [100, '100 soru']])}</div>
      <div class="setting"><label for="size">Bir turdaki soru</label>${sel('size', S.settings.sessionSize, [[5, '5'], [10, '10'], [15, '15'], [20, '20'], [30, '30']])}</div>
      <div class="setting"><label for="auto">İngilizceyi otomatik seslendir</label><input type="checkbox" class="switch" id="auto" ${S.settings.autoSpeak ? 'checked' : ''}></div>
      <div class="setting"><label for="theme">Görünüm</label>${sel('theme', S.settings.theme, [['system', 'Telefona uy'], ['light', 'Açık'], ['dark', 'Koyu']])}</div>
    </div>

    <h2>Verilerin</h2>
    <p class="small muted">İlerlemen yalnızca bu tarayıcıda saklanıyor. Telefon değiştirirken ya da tarayıcı verilerini silmeden önce yedek al.</p>
    <div class="data-actions">
      <button class="btn btn-ghost" id="export">Yedek indir</button>
      <button class="btn btn-ghost" id="import">Yedekten yükle</button>
    </div>
    <input type="file" id="file" accept="application/json,.json" hidden>
    <button class="btn btn-ghost danger" id="reset" style="margin-top:10px">İlerlemeyi sıfırla</button>
  `;

  view.querySelectorAll('[data-unflag]').forEach((b) => b.addEventListener('click', () => {
    delete S.flags[b.dataset.unflag]; save(); toast('Bildirim geri alındı.'); render();
  }));
  $('#share-flags')?.addEventListener('click', async () => {
    const text = `YDS Master – hatalı soru bildirimleri (${Object.keys(S.flags).length})\n\n${flagsReport()}`;
    try {
      if (navigator.share) { await navigator.share({ title: 'Hatalı sorular', text }); return; }
    } catch (e) { if (e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(text); toast('Liste panoya kopyalandı.'); }
    catch { toast('Kopyalanamadı.'); }
  });
  view.querySelectorAll('[data-topic]').forEach((b) => b.addEventListener('click', () => startSession(b.dataset.topic)));
  const setNum = (id, key) => $('#' + id).addEventListener('change', (e) => { S.settings[key] = +e.target.value; save(); toast('Kaydedildi.'); });
  setNum('goal', 'dailyGoal');
  setNum('size', 'sessionSize');
  $('#auto').addEventListener('change', (e) => { S.settings.autoSpeak = e.target.checked; save(); });
  $('#theme').addEventListener('change', (e) => { S.settings.theme = e.target.value; save(); applyTheme(); });

  $('#export').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify({ app: 'yds-master', v: 1, exported: new Date().toISOString(), ...S })], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `yds-master-yedek-${dayKey()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  $('#import').addEventListener('click', () => $('#file').click());
  $('#file').addEventListener('change', async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (!data || typeof data.items !== 'object') throw new Error();
      if (!confirm('Yedekteki ilerleme mevcut ilerlemenin yerine geçecek. Devam edilsin mi?')) return;
      S.items = data.items; S.days = data.days || {}; S.exams = data.exams || []; S.flags = data.flags || {}; S.settings = { ...DEFAULT_SETTINGS, ...(data.settings || {}) };
      save(); applyTheme(); toast('Yedek yüklendi.'); render();
    } catch { toast('Bu dosya bir YDS Master yedeği değil.'); }
  });
  $('#reset').addEventListener('click', () => {
    if (!confirm('Tüm ilerlemen, kutuların ve istatistiklerin silinecek. Bu geri alınamaz. Emin misin?')) return;
    S.items = {}; S.days = {}; S.exams = []; save(); toast('İlerleme sıfırlandı.'); render();
  });
}

/* ---------------- Başlangıç ---------------- */

function applyTheme() {
  document.documentElement.dataset.theme = S.settings.theme;
  const dark = S.settings.theme === 'dark' || (S.settings.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
    m.setAttribute('content', dark ? '#141A28' : '#EEF1F6');
    m.removeAttribute('media');
  });
}

async function boot() {
  applyTheme();
  const view = $('#view');
  view.innerHTML = '<p class="loading">Kelimeler yükleniyor…</p>';
  try {
    await loadData();
  } catch (e) {
    view.innerHTML = '<p class="empty">Kelime listesi yüklenemedi. İnternet bağlantını kontrol edip sayfayı yenile.</p>';
    return;
  }
  if (route() === 'session') history.replaceState(null, '', '#today');
  render();
}

boot();

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
