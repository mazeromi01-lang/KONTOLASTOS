const VIEWERS = [
  { name: "AnonyIG Story", url: "https://anonyig.com/id1/", modes: ["profile", "story", "highlights"] },
  { name: "AnonyIG Profile", url: "https://anonyig.com/id1/instagram-viewer/", modes: ["profile"] },
  { name: "Insta Stories Viewer", url: "https://insta-stories-viewer.com/id/", modes: ["story"] },
  { name: "StoriesIG.info", url: "https://storiesig.info/id8XD/", modes: ["profile", "story"] },
  { name: "Snapgram Story", url: "https://www.snapgram.io/id/anonymous-instagram-story-viewer/", modes: ["story"] },
  { name: "Snapgram Downloader", url: "https://www.snapgram.io/id/instagram-story-downloader/", modes: ["story"] },
  { name: "IGExport", url: "https://igexport.com/id/ig-story-download/", modes: ["story"] },
  { name: "IQSaved", url: "https://iqsaved.com/id/instagram-story-viewer/", modes: ["story"] },
  { name: "Path Social", url: "https://www.pathsocial.com/id/free-instagram-tools/instagram-story-viewer/", modes: ["story"] },
  { name: "AnonyViewer", url: "https://anonyviewer.com/id", modes: ["profile", "story"] },
  { name: "StoriesIG.com", url: "https://storiesig.com/id1", modes: ["profile", "story"] },
  { name: "FastDL", url: "https://fastdl.app/id3gF/instagram-anonymously-viewer", modes: ["profile", "story"] },
  { name: "Imginn", url: "https://imginn.com/", modes: ["profile", "posts"] },
  { name: "Dolphin Radar", url: "https://www.dolphinradar.com/anonymous-instagram-story-viewer", modes: ["story"] },
  { name: "Anonystoryviewer", url: "https://anonystoryviewer.com/id/", modes: ["story"] },
  { name: "Anonystory", url: "https://anonystory.com/", modes: ["story"] },
  { name: "AnonyIG.io", url: "https://anonyig.io/", modes: ["profile", "story"] },
  { name: "Insnoop", url: "https://insnoop.com/", modes: ["profile", "story"] },
  { name: "Inviziogram", url: "https://inviziogram.com/", modes: ["profile", "story"] },
  { name: "AnonStories", url: "https://anonstories.org/", modes: ["story"] }
];

const TIKTOK_VIEWERS = [
  { name: "TokViewer", url: "https://tokviewer.net/id" },
  { name: "TikVib", url: "https://www.tikvib.com/" },
  { name: "TikLooker Repost", url: "https://tiklooker.com/id/tiktok-repost-viewer" }
];
const ALLOWED_HOSTS = [
  "tokviewer.net", "tikvib.com", "tiklooker.com",
  "anonyig.com", "insta-stories-viewer.com", "storiesig.info", "snapgram.io",
  "igexport.com", "iqsaved.com", "pathsocial.com", "anonyviewer.com",
  "storiesig.com", "fastdl.app", "imginn.com", "dolphinradar.com",
  "anonystory.com", "anonystoryviewer.com", "anonyig.io", "insnoop.com",
  "inviziogram.com", "anonstories.org", "instagram.com"
];
const $ = (selector) => document.querySelector(selector);
const address = $("#address");
const statusEl = $("#status");
const frameEl = $("#sj-frame");
let controller;
let frame;
let activeJobId = null;
let jobRunning = false;
let lastClient = null;
let lastBefore = null;
let cancelRequested = false;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const say = (text) => { statusEl.textContent = text; };

// Unduhan <a download> dilewatkan Chrome dari service worker (404), jadi ambil dulu lalu simpan sebagai blob.
async function unduh(win, mentah, nama) {
  const lapor = (message) => { say(message); sendToRoti("dl-status", { message }); };
  lapor("Mengunduh file…");
  for (const ambil of [() => fetch(mentah), () => win.fetch(unproxyUrl(mentah, lastClient, win))]) {
    try {
      const r = await ambil();
      if (!r.ok || /text\/html/i.test(r.headers.get("content-type") || "")) continue;
      const blob = await r.blob();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = nama && !/^https?:/.test(nama) ? nama : "roti-" + Date.now() + (blob.type.includes("image") ? ".jpg" : ".mp4");
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      return lapor("Unduhan dimulai.");
    } catch {}
  }
  lapor("File tidak bisa diambil dari situs ini. Coba situs viewer lain.");
}
function pasangUnduh(el) {
  let win, doc;
  try { win = el.contentWindow; doc = win.document; } catch { return; }
  if (doc.__rotiUnduh) return;
  doc.__rotiUnduh = true;
  const cek = (a) => {
    const raw = Element.prototype.getAttribute.call(a, "href");
    if (!raw || (!Element.prototype.hasAttribute.call(a, "download") && !/\.mp4(\?|$)/i.test(unproxyUrl(raw, lastClient, win)))) return false;
    unduh(win, new URL(raw, location.origin).href, Element.prototype.getAttribute.call(a, "download"));
    return true;
  };
  doc.addEventListener("click", (e) => {
    const a = e.target.closest?.("a[href]");
    if (a && cek(a)) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
  const klik = win.HTMLAnchorElement.prototype.click;
  win.HTMLAnchorElement.prototype.click = function () { if (!cek(this)) klik.call(this); };
}

function sendToRoti(type, data = {}) {
  if (window.parent === window) return;
  window.parent.postMessage({ channel: "roti-scramjet", type, ...data }, "*");
}

window.addEventListener("roti-scramjet-stage", (event) => {
  sendToRoti("stage", event.detail || {});
  if (event.detail?.stage) say(event.detail.stage);
});

function allowedUrl(value) {
  let url;
  try { url = new URL(value); } catch { throw new Error("URL tidak valid."); }
  if (url.protocol !== "https:") throw new Error("Hanya URL HTTPS yang diizinkan.");
  const host = url.hostname.toLowerCase();
  if (!ALLOWED_HOSTS.some((domain) => host === domain || host.endsWith("." + domain))) {
    throw new Error("Domain ini tidak masuk daftar situs viewer yang diizinkan.");
  }
  return url.toString();
}

function hostMatches(actual, expected) {
  const a = String(actual || "").toLowerCase().replace(/^www\./, "");
  const e = String(expected || "").toLowerCase().replace(/^www\./, "");
  return a === e || a.endsWith("." + e);
}

function isVisible(win, element) {
  try {
    const style = win.getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    return style.display !== "none" && style.visibility !== "hidden" && Number(style.opacity) !== 0 && rect.width > 2 && rect.height > 2;
  } catch { return false; }
}

function scoreSearchInput(win, input) {
  const type = String(input.type || "text").toLowerCase();
  if (["password", "email", "hidden", "file", "checkbox", "radio", "submit", "button"].includes(type)) return -100;
  if (!isVisible(win, input) || input.disabled || input.readOnly) return -100;
  const text = [input.name, input.id, input.placeholder, input.getAttribute("aria-label"), input.autocomplete].join(" ").toLowerCase();
  let score = 0;
  if (type === "search") score += 7;
  if (/username|user name|instagram|handle|account|profil|profile/.test(text)) score += 8;
  if (/search|cari|story|stories/.test(text)) score += 4;
  if (input.closest("form")) score += 2;
  if (/email|password|login|sign.?in/.test(text)) score -= 20;
  return score;
}

function findSearchField(win) {
  const selectors = [
    'input[type="search"]', 'input[autocomplete="username"]',
    'input[name*="user" i]', 'input[id*="user" i]',
    'input[placeholder*="user" i]', 'input[placeholder*="instagram" i]',
    'input[aria-label*="user" i]', 'input[type="text"]', 'input:not([type])',
    'textarea'
  ];
  const all = new Set();
  for (const selector of selectors) {
    try { win.document.querySelectorAll(selector).forEach((element) => all.add(element)); } catch {}
  }
  return [...all].map((element) => ({ element, score: scoreSearchInput(win, element) }))
    .filter((item) => item.score >= 2)
    .sort((a, b) => b.score - a.score)[0]?.element || null;
}

function findSubmitControl(win, field) {
  const form = field.form || field.closest("form");
  const scope = form || field.parentElement?.parentElement || field.parentElement;
  if (!scope) return { form, button: null };
  const controls = [...scope.querySelectorAll('button, input[type="submit"], [role="button"]')]
    .filter((element) => isVisible(win, element) && !element.disabled);
  const button = controls.find((element) => /search|cari|view|lihat|show|find|go|get|submit|story/i.test(
    [element.innerText, element.textContent, element.value, element.getAttribute("aria-label")].join(" ")
  )) || controls.find((element) => element.type === "submit") || controls[0] || null;
  return { form, button };
}

function setInputValue(win, input, value) {
  input.focus({ preventScroll: true });
  const prototype = Object.getPrototypeOf(input);
  const setter = Object.getOwnPropertyDescriptor(prototype, "value")?.set;
  if (setter) setter.call(input, value);
  else input.value = value;
  input.dispatchEvent(new win.InputEvent("input", { bubbles: true, inputType: "insertText", data: value }));
  input.dispatchEvent(new win.Event("change", { bubbles: true }));
}

function unproxyUrl(raw, client, win) {
  if (!raw) return "";
  try {
    const absolute = new URL(raw, win.location.href);
    const context = client?.context;
    const prefix = context?.prefix?.href;
    if (prefix && absolute.href.startsWith(prefix)) {
      const hashAt = absolute.href.indexOf("#");
      const fragment = hashAt >= 0 ? absolute.href.slice(hashAt) : "";
      const withoutHash = hashAt >= 0 ? absolute.href.slice(0, hashAt) : absolute.href;
      const encoded = withoutHash.slice(prefix.length);
      const decoded = context.interface.codecDecode(encoded);
      const original = new URL(decoded);
      original.hash = fragment;
      return original.href;
    }
    return absolute.href;
  } catch { return ""; }
}

function compactNumber(value) {
  if (!value) return null;
  let text = String(value).trim().toLowerCase();
  const suffix = text.match(/(rb|jt|k|m|b)$/)?.[1] || "";
  text = text.replace(/[^0-9.,]/g, "");
  if (!suffix && /^\d{1,3}([.,]\d{3})+$/.test(text)) text = text.replace(/[.,]/g, "");
  else text = text.replace(",", ".");
  const number = Math.round(parseFloat(text) * ({ k: 1e3, rb: 1e3, m: 1e6, jt: 1e6, b: 1e9 }[suffix] || 1));
  return Number.isFinite(number) ? number : null;
}

// Siluet abu-abu bawaan situs bukan foto profil.
function polos(img) {
  try {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 24;
    const context = canvas.getContext("2d");
    context.drawImage(img, 0, 0, 24, 24);
    const d = context.getImageData(0, 0, 24, 24).data;
    const count = {};
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] && Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) > 12) return false;
      const key = d[i + 3] ? d[i] >> 4 : 16;
      count[key] = (count[key] || 0) + 1;
    }
    const [x = 0, y = 0] = Object.values(count).sort((p, q) => q - p);
    return (x + y) / 576 > 0.75;
  } catch { return false; }
}

const UTAMA = ["Insta Stories Viewer", "IQSaved", "Path Social"];
const JUNK = "footer,nav,ins,[class*='advert' i],[class*='banner' i],[class*='logo' i]";
const dataCache = new WeakMap();
const rawSrc = (img) => img.currentSrc || img.src || "";

function urutanSitus() {
  let simpan = [];
  try { simpan = JSON.parse(localStorage.getItem("roti-utama") || "[]"); } catch {}
  const utama = [...new Set([...simpan, ...UTAMA])].map((n) => VIEWERS.find((s) => s.name === n)).filter(Boolean);
  return { sites: [...utama, ...VIEWERS.filter((s) => !utama.includes(s))], jumlahUtama: utama.length };
}

// Gambar disalin jadi data URL supaya tetap tampil di halaman Roti.
function keData(img) {
  if (dataCache.has(img)) return dataCache.get(img);
  try {
    const skala = Math.min(1, 900 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth * skala;
    canvas.height = img.naturalHeight * skala;
    canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
    const data = canvas.toDataURL("image/jpeg", 0.85);
    dataCache.set(img, data);
    return data;
  } catch { return ""; }
}

// Muat gambar lazy tanpa menggulir halaman, supaya layar pengguna tidak loncat.
const sudahDimuat = new WeakSet();
function muatGambar(win) {
  for (const img of win.document.images) {
    if (sudahDimuat.has(img)) continue;
    sudahDimuat.add(img);
    img.loading = "eager";
    const lazy = img.getAttribute("data-src");
    if (lazy) img.src = lazy;
  }
}

// Ambil semua foto/video yang sedang tampil di jendela situs (dipakai untuk Sorotan).
function ambilTampilan() {
  const win = frameEl.contentWindow;
  muatGambar(win);
  const items = [], seen = new Set();
  for (const el of win.document.querySelectorAll("img,video")) {
    const video = el.tagName === "VIDEO";
    const src = video ? el.currentSrc || el.src || el.querySelector("source")?.src : rawSrc(el);
    if (!src || seen.has(src) || lastBefore?.has(src) || /\.svg(\?|$)/i.test(src) || el.closest(JUNK) || !isVisible(win, el)) continue;
    if (!video && (el.naturalWidth < 60 || el.naturalHeight < 60 || polos(el))) continue;
    seen.add(src);
    const url = (video ? "" : keData(el)) || unproxyUrl(src, lastClient, win);
    const cover = video ? (el.poster ? unproxyUrl(el.poster, lastClient, win) : null) : url;
    if (url) items.push({ type: video ? "video" : "image", url, cover });
    if (items.length >= 60) break;
  }
  return items;
}

function bukaSorotan(win, task) {
  const cocok = [...win.document.querySelectorAll("button,a,li,[role='tab'],div,span")].filter((e) =>
    e.textContent.length < 30 && /^\W*(highlights?|sorotan)\b[^a-z]*$/i.test(e.textContent.trim()) &&
    !e.closest("nav,footer") && isVisible(win, e));
  let tab = cocok[0];
  if (!tab) return false;
  for (const e of cocok) if (tab.contains(e)) tab = e;
  task.preTab = new Set([...win.document.images].map(rawSrc));
  tab.click();
  return true;
}

function gabung(a, b) {
  if (!a) return b;
  const unik = (x, y) => [...new Map([...x, ...y].map((i) => [i.url, i])).values()].slice(0, 24);
  return { ...a, ...b, avatar: a.avatar || b.avatar, bio: b.bio || a.bio, stats: { ...a.stats, ...b.stats },
    media: unik(a.media, b.media), highlights: unik(a.highlights, b.highlights) };
}

function extractPage(win, client, task) {
  const doc = win.document;
  const bodyText = String(doc.body?.innerText || doc.body?.textContent || "").replace(/\s+/g, " ").trim();
  const lower = bodyText.toLowerCase();
  const username = task.username.toLowerCase();
  const currentUrl = client?.url?.href || win.location.href;
  const blocked = /captcha|verify (that )?you are human|unusual traffic|access denied|checking your browser|robot check|security challenge|cloudflare ray id|too many requests|rate limit|http\s*429|\b429\b|temporarily blocked|access blocked|have been blocked|automated requests/i.test(bodyText);
  const loginPrompt = /log in to continue|login to continue|sign in to continue|masuk untuk melanjutkan/i.test(bodyText);
  if (blocked) return { ok: false, status: "blocked", site: task.site.name, message: "Situs meminta verifikasi/menolak otomatisasi; dilewati tanpa melewati CAPTCHA." };
  if (loginPrompt && !lower.includes(username)) return { ok: false, status: "login_required", site: task.site.name, message: "Situs meminta login; Roti tidak mengirim kredensial." };

  const allTextHasUser = lower.includes(username) || lower.includes("@" + username);
  const instaLinks = [...doc.querySelectorAll('a[href]')]
    .map((a) => unproxyUrl(a.href, client, win))
    .filter((url) => /^https:\/\/(?:www\.)?instagram\.com\//i.test(url) && /\/(?:p|reel|stories|tv)\//i.test(url))
    .slice(0, 30);

  const statRules = [
    ["Pengikut", /([0-9][0-9.,]*\s*(?:rb|jt|[kmb])?)\s*(?:followers|follower|pengikut)/i],
    ["Mengikuti", /([0-9][0-9.,]*\s*(?:rb|jt|[kmb])?)\s*(?:following|mengikuti|berikutnya|diikuti)/i],
    ["Postingan", /([0-9][0-9.,]*\s*(?:rb|jt|[kmb])?)\s*(?:posts|postingan)/i],
  ];
  // Angka hanya diambil dari blok kecil yang memuat username, bukan teks promosi halaman.
  let stats = {}, sempit = Infinity;
  for (const el of doc.querySelectorAll("div,section,header,article,main")) {
    const raw = String(el.textContent || "").replace(/\s+/g, " ");
    if (raw.length >= sempit || raw.length > 600 || !raw.toLowerCase().includes(username)) continue;
    const text = String(el.innerText || raw).replace(/\s+/g, " ");
    const found = {};
    for (const [label, regex] of statRules) {
      const number = compactNumber(text.match(regex)?.[1]);
      if (number !== null) found[label] = number;
    }
    if (Object.keys(found).length >= 2) { stats = found; sempit = raw.length; }
  }
  if (!Object.values(stats).some(Boolean)) for (const key in stats) delete stats[key];

  const media = [], highlights = [], seen = new Set();
  let avatar = "";
  for (const img of doc.images) {
    const src = rawSrc(img);
    if (!src || seen.has(src) || task.before?.has(src) || /\.svg(\?|$)/i.test(src) || img.closest(JUNK) || /default|placeholder|no[-_]?avatar|blank/i.test(src) || polos(img) ||
      !isVisible(win, img) || img.naturalWidth < 40 || img.naturalHeight < 40) continue;
    seen.add(src);
    const info = `${img.alt} ${img.className} ${img.parentElement?.className || ""}`.toLowerCase();
    const square = Math.abs(img.naturalWidth - img.naturalHeight) < img.naturalWidth * 0.1;
    const url = keData(img) || unproxyUrl(src, client, win);
    if (!url) continue;
    let asal = src + " " + unproxyUrl(src, client, win);
    try { asal = decodeURIComponent(decodeURIComponent(asal)); } catch {}
    const social = /cdninstagram|fbcdn|scontent|tiktokcdn|ibyteimg|byteimg|muscdn/i.test(asal);
    let kartu = img, unduh = false;
    for (let i = 0; i < 3 && kartu.parentElement; i++) {
      kartu = kartu.parentElement;
      if (kartu.querySelectorAll("img").length > 1) break;
      if ([...kartu.querySelectorAll("a,button")].some((e) => e.hasAttribute("download") || /download|unduh|simpan/i.test(e.textContent))) unduh = true;
    }
    const asli = social || unduh;
    if (asli && (img.closest("[class*='highlight' i],[class*='sorotan' i]") || (task.preTab && !task.preTab.has(src)))) {
      highlights.push({ url, title: String(img.alt || img.parentElement?.innerText || img.parentElement?.parentElement?.innerText || "").trim().slice(0, 30) });
    } else if (!avatar && square && (social || info.includes(username)) && (info.includes(username) || /avatar|profile|user-?pic/.test(info))) {
      avatar = url;
    } else if (asli && img.naturalWidth >= 90 && img.naturalHeight >= 90 && media.length < 24) {
      media.push({ type: "image", url, cover: url, title: img.alt || "Media publik" });
    }
  }
  for (const video of [...doc.querySelectorAll("video")]) {
    const raw = video.currentSrc || video.src || video.querySelector("source")?.src;
    const url = unproxyUrl(raw, client, win);
    if (url && /^https:\/\//i.test(url) && !seen.has(url)) {
      seen.add(url);
      media.push({ type: "video", url, cover: unproxyUrl(video.poster, client, win) || null, title: "Video publik" });
    }
  }

  const headings = [...doc.querySelectorAll("h1,h2,[class*='username' i],[class*='profile-name' i]")]
    .filter((element) => isVisible(win, element) && element.parentElement?.parentElement?.textContent.toLowerCase().includes(username))
    .map((element) => String(element.innerText || element.textContent || "").trim())
    .filter((t) => t && t.length < 60 && !/faq|pertanyaan|viewer|download|unduh|cara |how |why |mengapa|stor(y|ies)|anonim|anonymous|instagram|tiktok/i.test(t));
  const meaningful = Object.keys(stats).length > 0 || media.length > 0 || highlights.length > 0 || !!avatar;
  const matched = allTextHasUser || currentUrl.toLowerCase().includes(username) || instaLinks.some((url) => url.toLowerCase().includes(username));
  if (!matched || !meaningful) {
    return { ok: false, status: "no_match", site: task.site.name, message: "Form sudah dicoba, tetapi hasil profil/media yang cocok belum ditemukan." };
  }

  const name = (headings[0] || task.username).replace(/\s*\(.*$/, "").slice(0, 80) || task.username;
  const bio = [...doc.querySelectorAll("[class*='bio' i]")].filter((e) => isVisible(win, e))
    .map((e) => String(e.innerText || "").trim()).find((t) => t && t.length < 300) || "";
  return {
    ok: true,
    status: "found",
    site: task.site.name,
    siteUrl: currentUrl,
    handle: task.username,
    name,
    avatar,
    stats,
    media,
    postLinks: instaLinks,
    highlights,
    bio,
    mode: task.mode,
  };
}

async function waitForBody(win, timeout = 3500) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    try { if (win.document?.body && win.document.readyState === "complete") return true; } catch {}
    await sleep(200);
  }
  try { return !!win.document.body; } catch { return false; }
}

// Tunggu data asli selesai dimuat (bukan template 0), lalu buka tab Sorotan.
async function waitForResult(win, client, task, timeout = task.single ? 35000 : 25000) {
  const start = Date.now();
  let last = null, sig = "", stableAt = 0;
  while (Date.now() - start < timeout && !task.done) {
    try {
      muatGambar(win);
      const result = extractPage(win, client, task);
      if (["blocked", "login_required"].includes(result.status)) return task.best || result;
      last = result;
      if (result.ok) {
        task.best = gabung(task.best, result);
        const now = JSON.stringify([result.stats, result.media.length, result.highlights.length]);
        if (now !== sig) { sig = now; stableAt = Date.now(); }
        else if (Date.now() - stableAt > 4000) {
          if (task.preTab || !bukaSorotan(win, task)) break;
          sig = "";
        }
      }
    } catch {}
    await sleep(700);
  }
  return task.best || last || { ok: false, status: "no_result", site: task.site.name, message: "Tidak ada hasil yang terbaca." };
}

async function automateCurrentPage(win, client, task) {
  if (!await waitForBody(win, 15000)) {
    finishTask(task, { ok: false, status: "page_error", site: task.site.name, message: "Halaman tidak selesai dimuat." });
    return;
  }
  for (const type of ["wheel", "touchstart", "pointerdown", "keydown"]) {
    win.addEventListener(type, (event) => { if (event.isTrusted) task.disentuh = true; }, { passive: true, capture: true });
  }
  await sleep(1500);
  let pageText = "";
  try { pageText = win.document.body?.innerText || ""; } catch {}
  if (/captcha|verify (that )?you are human|unusual traffic|access denied|security challenge|too many requests|rate limit|http\s*429|\b429\b|temporarily blocked|access blocked|have been blocked|automated requests/i.test(pageText)) {
    finishTask(task, { ok: false, status: "blocked", site: task.site.name, message: "Situs meminta verifikasi/menolak otomatisasi; dilewati." });
    return;
  }

  if (!task.submitted) {
    const start = Date.now();
    let field = findSearchField(win);
    while (!field && Date.now() - start < 8000) {
      await sleep(250);
      field = findSearchField(win);
    }
    if (!field) {
      finishTask(task, { ok: false, status: "no_form", site: task.site.name, message: "Kolom pencarian otomatis tidak ditemukan." });
      return;
    }
    const { form, button } = findSubmitControl(win, field);
    task.submitted = true;
    try {
      muatGambar(win);
      await sleep(600);
      task.before = lastBefore = new Set([...win.document.images].map(rawSrc));
      setInputValue(win, field, task.username);
      await sleep(160);
      if (button) button.click();
      else if (form && typeof form.requestSubmit === "function") form.requestSubmit();
      else if (form) form.submit();
      else {
        field.dispatchEvent(new win.KeyboardEvent("keydown", { key: "Enter", code: "Enter", bubbles: true }));
        field.dispatchEvent(new win.KeyboardEvent("keyup", { key: "Enter", code: "Enter", bubbles: true }));
      }
      sendToRoti("site-action", { jobId: activeJobId, site: task.site.name, action: "Username diisi dan pencarian dijalankan otomatis." });
    } catch (error) {
      finishTask(task, { ok: false, status: "submit_error", site: task.site.name, message: "Form tidak dapat dikirim: " + (error.message || "kesalahan halaman") });
      return;
    }
  }

  const result = await waitForResult(win, client, task);
  if (task.single) try {
    const el = [...win.document.body.querySelectorAll("*")].find((e) => !e.children.length &&
      e.textContent.toLowerCase().includes(task.username.toLowerCase()) && isVisible(win, e));
    if (el && !task.disentuh) win.scrollTo(0, el.getBoundingClientRect().top + win.scrollY - 120);
  } catch {}
  finishTask(task, result);
}

// Dibuat setelah aset Scramjet dimuat oleh initBootstrap().
const slots = []; // 3 jendela = 3 otak yang bekerja bersamaan
let RotiAutoSearchPlugin;
function defineAutoSearchPlugin() {
RotiAutoSearchPlugin = class extends $scramjetUtils.ManagedPlugin {
  constructor(slot) { super("roti-auto-search", []); this.rotiSlot = slot; }
  install(scramjetFrame) {
    super.install(scramjetFrame);
    this.tap(scramjetFrame.hooks.init.post, (context) => {
      if (!context.isTopLevel) return;
      lastClient = context.client;
      const task = this.rotiSlot.task;
      if (!task || task.done) return;
      let host = "";
      try { host = new URL(context.client.url.href).hostname; } catch { return; }
      if (!hostMatches(host, new URL(task.site.url).hostname)) return;
      void automateCurrentPage(context.window, context.client, task).catch((error) => {
        finishTask(task, { ok: false, status: "automation_error", site: task.site.name, message: error.message || "Otomasi gagal." });
      });
    });
  }
};
}

function finishTask(task, result) {
  if (!task || task.done) return;
  task.done = true;
  clearTimeout(task.timer);
  task.resolve(result);
}
function stopAll(status, message) {
  for (const { task } of slots) if (task) finishTask(task, task.best || { ok: false, status, site: task.site.name, message });
}

async function runAutomaticSearch(username, mode, jobId, pilihan) {
  if (jobRunning) throw new Error("Mesin Scramjet sedang menyelesaikan pencarian lain.");
  if (!slots.length) throw new Error("Browser Scramjet belum siap.");
  cancelRequested = false;
  activeJobId = jobId;
  const tt = mode === "tiktok";
  const satu = (tt ? TIKTOK_VIEWERS : VIEWERS).find((s) => s.name === pilihan);
  const antre = satu ? [satu] : [...(tt ? TIKTOK_VIEWERS : urutanSitus().sites)];
  const total = antre.length, results = [], pakai = slots.slice(0, satu ? 1 : 3), mulai = Date.now();
  let nomor = 0, cukup = false;
  slots.forEach(({ el }, i) => {
    el.hidden = i >= pakai.length;
    el.style.cssText = !el.hidden && pakai.length > 1 ? "display:block;width:100%;height:33.3vh;min-height:0;border:0" : "";
  });
  sendToRoti("started", { jobId, username, mode, total });
  jobRunning = true;
  try {
    await Promise.all(pakai.map(async (slot) => {
      while (antre.length && !cancelRequested && !cukup && Date.now() - mulai < 120000) {
        const site = antre.shift(), index = ++nomor;
        sendToRoti("progress", { jobId, index, total, site: site.name, status: "Memuat penuh lalu mencari…" });
        const result = await new Promise((resolve) => {
          const task = slot.task = { site, username, mode, single: !!satu, submitted: false, done: false, resolve, timer: null };
          const gagal = (status, message) => finishTask(task, task.best || { ok: false, status, site: site.name, message });
          task.timer = setTimeout(() => gagal("timeout", "Waktu situs habis."), satu ? 60000 : 50000);
          new Promise((r) => r(slot.frame.go(site.url))).catch((e) => gagal("navigation_error", e.message || "Situs gagal dibuka."));
        });
        slot.task = null;
        results.push(result);
        sendToRoti("site-result", { jobId, result, index, total });
        if (!cukup && result.ok && Object.keys(result.stats).length && (result.avatar || result.media.length)) {
          cukup = true;
          stopAll("skipped", "Hasil sudah didapat.");
        }
      }
    }));
    const berhasil = results.filter((item) => item.ok).map((item) => item.site);
    try { if (berhasil.length && !tt) localStorage.setItem("roti-utama", JSON.stringify(berhasil)); } catch {}
    sendToRoti("complete", { jobId, username, mode, results, total: results.length, found: berhasil.length, cancelled: cancelRequested });
    say(`Selesai. ${berhasil.length} dari ${results.length} situs memberi hasil.`);
    return results;
  } finally {
    slots.forEach((slot) => { slot.task = null; });
    activeJobId = null;
    jobRunning = false;
  }
}

async function init() {
  try {
    if (typeof window.initBootstrap !== "function") throw new Error("Bootstrap Scramjet tidak ditemukan. File /scramjet/bootstrap-init.js tidak termuat.");
    controller = await initBootstrap();
    defineAutoSearchPlugin();
    await controller.wait();
    const buat = (el) => {
      const slot = { el, task: null };
      el.addEventListener("load", () => pasangUnduh(el));
      slot.frame = controller.createFrame(el, { plugins: [
        new $scramjetUtils.HttpCachePlugin(),
        new $scramjetUtils.UrlWatcherPlugin((url) => { try { address.value = url; } catch {} }),
        new $scramjetUtils.CatchEscapedLinksPlugin((url) => new URL(`/?goto=${encodeURIComponent(url.href)}`, location.origin)),
        new RotiAutoSearchPlugin(slot)
      ] });
      slots.push(slot);
      return slot;
    };
    frame = buat(frameEl).frame;
    let akhir = frameEl;
    for (let i = 1; i < 3; i++) {
      const el = frameEl.cloneNode();
      el.id = "sj-frame-" + i; el.hidden = true;
      akhir.after(el); akhir = el; buat(el);
    }
    const params = new URLSearchParams(location.search);
    const user = (params.get("username") || "").replace(/^@/, "").trim();
    $("#username").value = user;
    const initial = params.get("goto");
    if (initial) await navigate(initial);
    else say("Scramjet siap melalui relay Wisp publik. Roti dapat mengendalikan pencarian situs viewer publik.");
    if (params.get("embed") === "1") document.body.classList.add("embedded");
    history.replaceState(null, "", location.pathname);
    sendToRoti("ready", { browser: "Scramjet", automation: true, wisp: window.ROTI_ACTIVE_WISP || "relay publik terpilih" });
  } catch (error) {
    console.error("Scramjet initialization failed", error);
    say("Scramjet gagal dimulai: " + (error.message || error));
    sendToRoti("error", { message: error.message || "Scramjet gagal dimulai.", stage: window.ROTI_SCRAMJET_STAGE || "inisialisasi" });
  }
}

async function navigate(value) {
  if (!frame) throw new Error("Scramjet belum siap. Muat ulang halaman.");
  let target = String(value || "").trim();
  if (!/^https:\/\//i.test(target)) target = "https://" + target;
  target = allowedUrl(target);
  address.value = target;
  say("Memuat " + new URL(target).hostname + "…");
  await frame.go(target);
  say("Halaman dimuat.");
}

$("#address-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  try { await navigate(address.value); }
  catch (error) { say(error.message || "Tidak dapat membuka situs."); }
});
$("#back").addEventListener("click", () => frame?.back());
$("#forward").addEventListener("click", () => frame?.forward());
$("#reload").addEventListener("click", () => frame?.reload());
$("#copy-user").addEventListener("click", async () => {
  const user = $("#username").value.trim().replace(/^@/, "");
  if (!user) { say("Isi username terlebih dahulu."); return; }
  try { await navigator.clipboard.writeText(user); say("Username disalin."); }
  catch { say("Clipboard tidak diizinkan. Salin username secara manual."); }
});

const sites = $("#sites");
for (const site of VIEWERS) {
  const card = document.createElement("div");
  card.className = "site";
  const title = document.createElement("b");
  title.textContent = site.name;
  const desc = document.createElement("small");
  desc.textContent = new URL(site.url).hostname;
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = "Muat di browser";
  button.addEventListener("click", () => navigate(site.url).catch((error) => say(error.message || "Situs gagal dimuat.")));
  card.append(title, desc, button);
  sites.append(card);
}

window.addEventListener("message", (event) => {
  if (event.source !== window.parent || !event.data || event.data.channel !== "roti-scramjet-parent") return;
  if (event.data.type === "auto-search") {
    const username = String(event.data.username || "").trim().replace(/^@/, "");
    const mode = String(event.data.mode || "profile");
    const jobId = String(event.data.jobId || "");
    if (!/^[A-Za-z0-9._]{1,30}$/.test(username) || !["profile", "story", "highlights", "tiktok"].includes(mode) || !jobId) {
      sendToRoti("error", { jobId, message: "Username atau jenis pencarian tidak valid." });
      return;
    }
    $("#username").value = username;
    runAutomaticSearch(username, mode, jobId, String(event.data.site || "")).catch((error) => {
      sendToRoti("error", { jobId, message: error.message || "Pencarian otomatis gagal." });
      say(error.message || "Pencarian otomatis gagal.");
    });
  } else if (event.data.type === "download") {
    const el = [...document.querySelectorAll('iframe[id^="sj-frame"]')].find((f) => !f.hidden);
    if (el) unduh(el.contentWindow, String(event.data.url || ""), String(event.data.name || ""));
  } else if (event.data.type === "grab") {
    let media = [];
    try { media = ambilTampilan(); } catch {}
    sendToRoti("grabbed", { media });
  } else if (event.data.type === "cancel") {
    cancelRequested = true;
    stopAll("cancelled", "Pencarian dibatalkan.");
  }
});

init();
