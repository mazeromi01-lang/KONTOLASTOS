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

const ALLOWED_HOSTS = [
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
let activeTask = null;
let activeJobId = null;
let jobRunning = false;
let cancelRequested = false;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const say = (text) => { statusEl.textContent = text; };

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
  input.focus();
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
  const normalized = String(value).trim().replace(/,/g, "");
  const match = normalized.match(/([0-9]+(?:\.[0-9]+)?)\s*([kmb])?/i);
  if (!match) return null;
  const factor = { k: 1e3, m: 1e6, b: 1e9 }[String(match[2] || "").toLowerCase()] || 1;
  const number = Math.round(Number(match[1]) * factor);
  return Number.isFinite(number) ? number : null;
}

function extractPage(win, client, task) {
  const doc = win.document;
  const bodyText = String(doc.body?.innerText || doc.body?.textContent || "").replace(/\s+/g, " ").trim();
  const lower = bodyText.toLowerCase();
  const username = task.username.toLowerCase();
  const currentUrl = client?.url?.href || win.location.href;
  const blocked = /captcha|verify (that )?you are human|unusual traffic|access denied|checking your browser|robot check|security challenge|cloudflare ray id|too many requests|rate limit|http\s*429|\b429\b|temporarily blocked|automated requests/i.test(bodyText);
  const loginPrompt = /log in to continue|login to continue|sign in to continue|masuk untuk melanjutkan/i.test(bodyText);
  if (blocked) return { ok: false, status: "blocked", site: task.site.name, message: "Situs meminta verifikasi/menolak otomatisasi; dilewati tanpa melewati CAPTCHA." };
  if (loginPrompt && !lower.includes(username)) return { ok: false, status: "login_required", site: task.site.name, message: "Situs meminta login; Roti tidak mengirim kredensial." };

  const allTextHasUser = lower.includes(username) || lower.includes("@" + username);
  const instaLinks = [...doc.querySelectorAll('a[href]')]
    .map((a) => unproxyUrl(a.href, client, win))
    .filter((url) => /^https:\/\/(?:www\.)?instagram\.com\//i.test(url) && /\/(?:p|reel|stories|tv)\//i.test(url))
    .slice(0, 30);

  const stats = {};
  const statRules = [
    ["Pengikut", /([0-9][0-9.,]*\s*[kmb]?)\s*(?:followers|follower|pengikut)/i],
    ["Mengikuti", /([0-9][0-9.,]*\s*[kmb]?)\s*(?:following|mengikuti)/i],
    ["Postingan", /([0-9][0-9.,]*\s*[kmb]?)\s*(?:posts|postingan)/i],
  ];
  for (const [label, regex] of statRules) {
    const match = bodyText.match(regex);
    const number = compactNumber(match?.[1]);
    if (number !== null) stats[label] = number;
  }

  const media = [];
  const seen = new Set();
  for (const img of [...doc.querySelectorAll("img")]) {
    if (!isVisible(win, img)) continue;
    const url = unproxyUrl(img.currentSrc || img.src || img.getAttribute("src"), client, win);
    if (!url || !/^https:\/\//i.test(url) || seen.has(url)) continue;
    const alt = [img.alt, img.title, img.getAttribute("aria-label")].join(" ").toLowerCase();
    const parentHref = img.closest("a[href]")?.href || "";
    const likelyMedia = /cdninstagram|fbcdn\.net|instagram/i.test(url) ||
      (img.naturalWidth >= 160 && img.naturalHeight >= 160 && (alt.includes(username) || parentHref.toLowerCase().includes(username)));
    if (!likelyMedia || img.naturalWidth < 90 || img.naturalHeight < 90) continue;
    seen.add(url);
    media.push({ type: "image", url, cover: url, title: img.alt || "Media publik" });
    if (media.length >= 24) break;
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
    .filter((element) => isVisible(win, element))
    .map((element) => String(element.innerText || element.textContent || "").trim())
    .filter(Boolean);
  const meaningful = Object.keys(stats).length > 0 || media.length > 0 || instaLinks.length > 0;
  const matched = allTextHasUser || currentUrl.toLowerCase().includes(username) || instaLinks.some((url) => url.toLowerCase().includes(username));
  if (!matched || !meaningful) {
    return { ok: false, status: "no_match", site: task.site.name, message: "Form sudah dicoba, tetapi hasil profil/media yang cocok belum ditemukan." };
  }

  const avatar = media[0]?.url || "";
  const name = headings.find((text) => text.toLowerCase() !== username && text.length < 100) || task.username;
  const summaryIndex = lower.indexOf(username);
  const summary = summaryIndex >= 0
    ? bodyText.slice(Math.max(0, summaryIndex - 140), Math.min(bodyText.length, summaryIndex + 1200))
    : bodyText.slice(0, 1000);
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
    summary,
    mode: task.mode,
  };
}

async function waitForBody(win, timeout = 3500) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    try { if (win.document?.body) return true; } catch {}
    await sleep(200);
  }
  return false;
}

async function waitForResult(win, client, task, timeout = 6500) {
  const start = Date.now();
  let last = null;
  while (Date.now() - start < timeout) {
    try {
      const result = extractPage(win, client, task);
      if (result.ok || ["blocked", "login_required"].includes(result.status)) return result;
      last = result;
    } catch {}
    await sleep(500);
  }
  return last || { ok: false, status: "no_result", site: task.site.name, message: "Tidak ada hasil yang terbaca." };
}

async function automateCurrentPage(win, client, task) {
  if (!await waitForBody(win)) {
    finishTask(task, { ok: false, status: "page_error", site: task.site.name, message: "Halaman tidak selesai dimuat." });
    return;
  }
  await sleep(500);
  let pageText = "";
  try { pageText = win.document.body?.innerText || ""; } catch {}
  if (/captcha|verify (that )?you are human|unusual traffic|access denied|security challenge|too many requests|rate limit|http\s*429|\b429\b|temporarily blocked|automated requests/i.test(pageText)) {
    finishTask(task, { ok: false, status: "blocked", site: task.site.name, message: "Situs meminta verifikasi/menolak otomatisasi; dilewati." });
    return;
  }

  if (!task.submitted) {
    const start = Date.now();
    let field = findSearchField(win);
    while (!field && Date.now() - start < 2200) {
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
  finishTask(task, result);
}

// Dibuat setelah aset Scramjet dimuat oleh initBootstrap().
let RotiAutoSearchPlugin;
function defineAutoSearchPlugin() {
RotiAutoSearchPlugin = class extends $scramjetUtils.ManagedPlugin {
  constructor() { super("roti-auto-search", []); }
  install(scramjetFrame) {
    super.install(scramjetFrame);
    this.tap(scramjetFrame.hooks.init.post, (context) => {
      if (!context.isTopLevel || !activeTask || activeTask.done) return;
      let host = "";
      try { host = new URL(context.client.url.href).hostname; } catch { return; }
      const expectedHost = new URL(activeTask.site.url).hostname;
      if (!hostMatches(host, expectedHost)) return;
      const task = activeTask;
      void automateCurrentPage(context.window, context.client, task).catch((error) => {
        finishTask(task, { ok: false, status: "automation_error", site: task.site.name, message: error.message || "Otomasi gagal." });
      });
    });
  }
}
;
}

function finishTask(task, result) {
  if (!task || task.done || activeTask !== task) return;
  task.done = true;
  clearTimeout(task.timer);
  if (typeof task.resolve === "function") task.resolve(result);
}

async function runAutomaticSearch(username, mode, jobId) {
  if (jobRunning) throw new Error("Mesin Scramjet sedang menyelesaikan pencarian lain.");
  if (!frame) throw new Error("Browser Scramjet belum siap.");
  jobRunning = true;
  cancelRequested = false;
  activeJobId = jobId;
  const sites = VIEWERS; // Every registered viewer is checked for each search mode.
  const results = [];
  sendToRoti("started", { jobId, username, mode, total: sites.length });
  try {
    for (let index = 0; index < sites.length; index++) {
      if (cancelRequested) break;
      const site = sites[index];
      sendToRoti("progress", { jobId, index: index + 1, total: sites.length, site: site.name, status: "Membuka situs dan mencari form…" });
      say(`Otomasi ${index + 1}/${sites.length}: membuka ${site.name}…`);
      const result = await new Promise((resolve) => {
        const task = { site, username, mode, submitted: false, done: false, resolve, timer: null };
        activeTask = task;
        task.timer = setTimeout(() => {
          finishTask(task, { ok: false, status: "timeout", site: site.name, message: "Waktu situs habis; lanjut ke sumber berikutnya." });
        }, 15000);
        try { frame.go(site.url); }
        catch (error) { finishTask(task, { ok: false, status: "navigation_error", site: site.name, message: error.message || "Situs gagal dibuka." }); }
      });
      activeTask = null;
      results.push(result);
      sendToRoti("site-result", { jobId, result, index: index + 1, total: sites.length });
      await sleep(650);
    }
    sendToRoti("complete", { jobId, username, mode, results, total: sites.length, found: results.filter((item) => item.ok).length, cancelled: cancelRequested });
    say(`Selesai. ${results.filter((item) => item.ok).length} dari ${sites.length} situs mengembalikan hasil yang cocok.`);
    return results;
  } finally {
    activeTask = null;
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
    const cachePlugin = new $scramjetUtils.HttpCachePlugin();
    const urlWatcher = new $scramjetUtils.UrlWatcherPlugin((url) => {
      try { address.value = url; } catch {}
    });
    const catchEscapedLinks = new $scramjetUtils.CatchEscapedLinksPlugin((url) =>
      new URL(`/?goto=${encodeURIComponent(url.href)}`, location.origin)
    );
    const robotPlugin = new RotiAutoSearchPlugin();
    frame = controller.createFrame(frameEl, {
      plugins: [cachePlugin, urlWatcher, catchEscapedLinks, robotPlugin]
    });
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
    if (!/^[A-Za-z0-9._]{1,30}$/.test(username) || !["profile", "story", "highlights"].includes(mode) || !jobId) {
      sendToRoti("error", { jobId, message: "Username atau jenis pencarian tidak valid." });
      return;
    }
    $("#username").value = username;
    runAutomaticSearch(username, mode, jobId).catch((error) => {
      sendToRoti("error", { jobId, message: error.message || "Pencarian otomatis gagal." });
      say(error.message || "Pencarian otomatis gagal.");
    });
  } else if (event.data.type === "cancel") {
    cancelRequested = true;
    if (activeTask) finishTask(activeTask, { ok: false, status: "cancelled", site: activeTask.site.name, message: "Pencarian dibatalkan." });
  }
});

init();

init();
