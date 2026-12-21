// Roti Manis — backend (Netlify Function). TikTok bawaan (tikwm), platform lain lewat Cobalt (opsional).
// Env opsional: COBALT_API_URL, COBALT_API_KEY, APIFY_TOKEN, INSTAGRAPI_API_URL, INSTAGRAPI_API_KEY
// Cadangan Instagram: yt-dlp open-source (build GitHub otomatis), Instagrapi/Apify opsional, dan Bibliogram best-effort.
const ytdlp = require("./ytdlp");
const instagramProviders = require("./instagram-providers");
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";
const json = (code, obj) => ({ statusCode: code, headers: { "content-type": "application/json", "cache-control": "no-store" }, body: JSON.stringify(obj) });
const fail = (msg, code = 400) => json(code, { error: msg });
const VERSI = "2026-12-21r-roti-anonyig-engine";
function isHostOrSubdomain(host, roots) {
  const value = String(host || '').toLowerCase().replace(/\.$/, '');
  return roots.some((root) => value === root || value.endsWith('.' + root));
}
function parsedPlatformUrl(value, roots) {
  try {
    const u = new URL(String(value || '').trim());
    return (u.protocol === 'https:' || u.protocol === 'http:') && isHostOrSubdomain(u.hostname, roots);
  } catch (_) { return false; }
}
const isTT = (u) => parsedPlatformUrl(u, ['tiktok.com']);
const isIG = (u) => parsedPlatformUrl(u, ['instagram.com', 'instagr.am']);
const handleOf = (s) => String(s || "").trim().replace(/^.*(tiktok|instagram)\.com\/(stories\/)?/i, "").replace(/[?#/].*$/, "").replace(/^@/, "");
const MEDIA_HOSTS = [
  // TikTok / Instagram / X / Pinterest
  "tikwm.com", "tiktok.com", "tiktokcdn.com", "tiktokv.com", "byteoversea.com",
  "ibytedtos.com", "muscdn.com", "cdninstagram.com", "fbcdn.net", "apifyusercontent.com",
  "twimg.com", "pinimg.com",
  // Common yt-dlp media CDNs. Kept explicit to avoid accepting arbitrary URLs.
  "googlevideo.com", "ytimg.com", "vimeocdn.com", "akamaized.net", "dmcdn.net",
  "dailymotion.com", "redditmedia.com", "redd.it", "reddit.com", "sndcdn.com",
  "soundcloud.com", "bandcamp.com", "ttvnw.net", "jtvnw.net", "twitchcdn.net",
  "twitch.tv", "bilivideo.com", "hdslb.com", "bilibili.com", "rumble.com",
  "rumble.cloud", "archive.org", "streamable.com", "streamableusercontent.com",
  "tumblr.com", "tumblr.co", "flickr.com", "staticflickr.com", "imgur.com",
  "imgur.io", "giphy.com", "giphyusercontent.com", "kick.com", "likee.video",
  "kwai.com", "kuaishou.com", "weibo.com", "mediafire.com"
];
const isAllowedMediaHost = (host) => isHostOrSubdomain(host, MEDIA_HOSTS);
// Domains with first-party yt-dlp extractors. This broadens the "Lainnya"
// tab without accepting arbitrary URLs (which could expose internal services).
const YTDLP_HOSTS = [
  "youtube.com", "youtu.be", "youtube-nocookie.com", "vimeo.com",
  "dailymotion.com", "facebook.com", "fb.watch", "reddit.com", "v.redd.it",
  "streamable.com", "streamableusercontent.com", "twitch.tv", "soundcloud.com", "mixcloud.com",
  "bandcamp.com", "bilibili.com", "rumble.com", "odysee.com", "archive.org",
  "tumblr.com", "flickr.com", "imgur.com", "giphy.com", "kick.com", "likee.video",
  "kwai.com", "kuaishou.com", "weibo.com", "mediafire.com", "ted.com", "loom.com"
];
const isYtDlpUrl = (value) => {
  try {
    const u = new URL(String(value || "").trim());
    return (u.protocol === "https:" || u.protocol === "http:") && isHostOrSubdomain(u.hostname, YTDLP_HOSTS);
  } catch (_) { return false; }
};


// Baca JSON dengan aman. Kalau yang datang halaman HTML (biasanya karena server Netlify diblokir), beri pesan jelas.
async function readJson(r, label) {
  const t = await r.text();
  try { return JSON.parse(t); }
  catch { const e = new Error(label + " membalas halaman web, bukan data. Server Netlify kemungkinan diblokir atau layanannya sedang gangguan."); e.notJson = label; throw e; }
}
const wait = (ms) => new Promise((res) => setTimeout(res, ms));
async function tikwm(path, retried) {
  const r = await fetch("https://www.tikwm.com/api" + path, { headers: { "user-agent": UA } });
  const j = await readJson(r, "TikTok (tikwm)");
  // tikwm gratis dibatasi sekitar 1 permintaan per detik: tunggu sebentar lalu coba sekali lagi
  if (j.code !== 0 && !retried && /limit|too many|frequen/i.test(String(j.msg || ""))) { await wait(1200); return tikwm(path, true); }
  if (j.code !== 0) throw new Error(j.msg || "TikTok tidak merespons");
  return j.data;
}
const abs = (u) => (u && u.startsWith("/") ? "https://www.tikwm.com" + u : u);


// ---- Instagram (diport dari OmniGet instagram.rs): API mobile -> halaman embed ----
const MOBILE_UA = "Instagram 275.0.0.27.98 Android (33/13; 280dpi; 720x1423; Xiaomi; Redmi 7; onclite; qcom; en_US; 458229237)";
const ALPHA = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const mediaId = (code) => { if (code.length > 28) code = code.slice(0, -28); let n = 0n; for (const c of code) { const i = ALPHA.indexOf(c); if (i < 0) return null; n = n * 64n + BigInt(i); } return n.toString(); };
const bigVideo = (v) => (v || []).slice().sort((a, b) => b.width * b.height - a.width * a.height)[0];
const firstImg = (it) => ((it.image_versions2 || {}).candidates || [])[0]?.url || it.display_url || ((it.display_resources || []).slice(-1)[0] || {}).src;
function fromItem(it) {
  const one = (e) => { const v = bigVideo(e.video_versions); return v ? { type: "video", url: v.url } : (firstImg(e) ? { type: "image", url: firstImg(e) } : null); };
  const items = (it.carousel_media || [it]).map(one).filter(Boolean);
  if (!items.length) throw new Error("media tidak ditemukan");
  return { items, cover: firstImg(it.carousel_media ? it.carousel_media[0] : it), title: ((it.caption || {}).text) || "", author: (it.user || {}).full_name, handle: (it.user || {}).username };
}
function fromEmbed(d) {
  const m = d.gql_data ? (d.gql_data.shortcode_media || d.gql_data.xdt_shortcode_media) : (d.media || d);
  if (!m) throw new Error("embed kosong");
  if (m.carousel_media) return fromItem(m);
  const kids = m.edge_sidecar_to_children && m.edge_sidecar_to_children.edges;
  const one = (n) => (n.video_url ? { type: "video", url: n.video_url } : { type: "image", url: n.display_url });
  const items = (kids ? kids.map((e) => e.node) : [m]).map(one).filter((i) => i.url);
  if (!items.length && d.video_url) items.push({ type: "video", url: d.video_url });
  if (!items.length) throw new Error("media tidak ditemukan");
  const o = m.owner || {};
  return { items, cover: m.display_url || null, title: (((m.edge_media_to_caption || {}).edges || [])[0] || {}).node?.text || "", author: o.full_name, handle: o.username };
}
let igRateLimitUntil = 0;
async function igMedia(link) {
  if (Date.now() < igRateLimitUntil) {
    const err = new Error("Instagram sedang membatasi server (429). Sistem menahan permintaan baru sementara agar tidak memperpanjang pembatasan.");
    err.rateLimited = true;
    throw err;
  }
  let u = link;
  if (/instagram\.com\/share\//i.test(u)) u = (await fetch(u, { headers: { "user-agent": UA }, redirect: "follow" })).url;
  const m = u.match(/instagram\.com\/(?:[\w.]+\/)?(?:p|reels?|tv)\/([\w-]+)/i);
  if (!m) throw new Error("Link harus postingan atau Reel Instagram. Story butuh login, pakai menu Story.");
  const code = m[1], errs = [];
  try {
    const id = mediaId(code);
    const r = await fetch(`https://i.instagram.com/api/v1/media/${id}/info/`, { headers: { "user-agent": MOBILE_UA, "x-ig-app-locale": "en_US", "x-ig-device-locale": "en_US", "x-ig-mapped-locale": "en_US", "accept-language": "en-US", "x-fb-http-engine": "Liger", "x-fb-client-ip": "True", "x-fb-server-cluster": "True" } });
    if (!r.ok) {
      if (r.status === 429) {
        igRateLimitUntil = Date.now() + 10 * 60 * 1000;
        const limited = new Error("Instagram mengirim HTTP 429 (rate limit).");
        limited.rateLimited = true;
        throw limited;
      }
      throw new Error("mobile " + r.status);
    }
    return fromItem((await readJson(r, "Instagram")).items[0]);
  } catch (e) {
    errs.push(e.message);
    if (e.rateLimited) {
      const limited = new Error("Instagram sedang membatasi permintaan (429). Tunggu beberapa saat sebelum mencoba lagi.");
      limited.igCode = code;
      limited.rateLimited = true;
      throw limited;
    }
  }
  try {
    const r = await fetch(`https://www.instagram.com/p/${code}/embed/captioned/`, { headers: { "user-agent": UA, referer: "https://www.instagram.com/", "accept-language": "en-GB,en;q=0.9" } });
    const html = await r.text();
    let mm = html.match(/"init",\[\],\[(.*?)\]\],/);
    if (mm) { const c = JSON.parse(mm[1]).contextJSON; if (c) return fromEmbed(JSON.parse(c)); }
    mm = html.match(/window\.__additionalDataLoaded\('extra',\s*(\{.*?\})\s*\)/);
    if (mm) return fromEmbed(JSON.parse(mm[1]));
    throw new Error("embed tanpa data");
  } catch (e) { errs.push(e.message); }
  const igErr = new Error("Instagram menolak (" + errs.join(" / ") + "). Postingan privat atau server diblokir IG, coba lagi nanti.");
  igErr.igCode = code;
  throw igErr;
}

// ---- X/Twitter (diport dari OmniGet twitter.rs: endpoint syndication) ----
async function twMedia(link) {
  const id = (link.match(/status(?:es)?\/(\d+)/) || [])[1];
  if (!id) throw new Error("Link harus postingan X/Twitter (…/status/angka)");
  const token = ((Number(id) / 1e15) * Math.PI).toString(36).replace(/(0+|\.)/g, "");
  const r = await fetch(`https://cdn.syndication.twimg.com/tweet-result?id=${id}&token=${token}&lang=en`, { headers: { "user-agent": UA } });
  if (!r.ok) throw new Error("X menolak permintaan (" + r.status + ")");
  const d = await readJson(r, "X (Twitter)");
  if (!d || d.__typename === "TweetTombstone" || d.__typename === "TweetUnavailable") throw new Error("Postingan tidak tersedia");
  const media = d.mediaDetails || d.photos || [];
  const items = media.map((m) => {
    const vs = (m.video_info || m.video || {}).variants;
    if (vs) { const b = vs.filter((v) => v.content_type === "video/mp4").sort((a, c) => (c.bitrate || 0) - (a.bitrate || 0))[0]; if (b) return { type: "video", url: b.url }; }
    const u = m.media_url_https || m.url;
    return u ? { type: "image", url: /pbs\.twimg\.com/.test(u) && !u.includes("?") ? u + "?name=orig" : u } : null;
  }).filter(Boolean);
  if (!items.length) throw new Error("Tidak ada foto atau video di postingan ini");
  return { platform: "x", title: d.text || "", cover: (media[0] || {}).media_url_https || null, author: (d.user || {}).name, handle: (d.user || {}).screen_name, items };
}

// ---- Pinterest (diport dari OmniGet pinterest.rs: PinResource) ----
async function pinMedia(link) {
  let u = link;
  if (/pin\.it\//i.test(u)) u = (await fetch(u, { headers: { "user-agent": UA }, redirect: "follow" })).url;
  const m = u.match(/\/pin\/(?:[^/?#]*--)?(\d+)/i);
  if (!m) throw new Error("Link harus berupa pin Pinterest");
  const data = JSON.stringify({ options: { id: m[1], field_set_key: "detailed" } });
  const r = await fetch("https://www.pinterest.com/resource/PinResource/get/?" + new URLSearchParams({ data, source_url: "" }), { headers: { "user-agent": UA, accept: "application/json, text/javascript, */*, q=0.01", "x-requested-with": "XMLHttpRequest", "x-pinterest-appstate": "active", "x-pinterest-pws-handler": "www/[username].js" } });
  if (!r.ok) throw new Error("Pinterest menolak (" + r.status + ")");
  const pin = ((await readJson(r, "Pinterest")).resource_response || {}).data;
  if (!pin) throw new Error("Pin tidak ditemukan");
  const mp4 = (l) => { const o = l || {}; const ok = (x) => x && x.url && x.url.split("?")[0].endsWith(".mp4"); const v = ok(o.V_720P) ? o.V_720P : Object.values(o).filter(ok).sort((a, b) => (b.width || 0) - (a.width || 0))[0]; return v && v.url; };
  let vid = mp4(pin.videos && pin.videos.video_list);
  if (!vid) for (const pg of (pin.story_pin_data || {}).pages || []) for (const b of pg.blocks || []) { vid = vid || mp4(b.video && b.video.video_list); }
  const img = pin.images && pin.images.orig && pin.images.orig.url;
  const items = vid ? [{ type: "video", url: vid }] : img ? [{ type: "image", url: img }] : [];
  if (!items.length) throw new Error("Tidak ada foto atau video di pin ini");
  return { platform: "pinterest", title: pin.title || pin.grid_title || "", cover: img || null, author: (pin.pinner || {}).full_name, handle: (pin.pinner || {}).username, items };
}

// ---- Optional Instagrapi bridge (Python service; credentials stay server-side) ----
async function instagrapiRequest(path, params = {}) {
  const base = (process.env.INSTAGRAPI_API_URL || '').replace(/\/+$/, '');
  const key = process.env.INSTAGRAPI_API_KEY || '';
  if (!base || !key) throw new Error('Layanan Instagrapi belum dikonfigurasi di Netlify.');
  const url = new URL(base + '/' + String(path).replace(/^\/+/, ''));
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
  const r = await fetch(url, {
    headers: { accept: 'application/json', 'x-api-key': key },
    signal: AbortSignal.timeout(45000),
  });
  const raw = await r.text();
  let data;
  try { data = JSON.parse(raw); } catch { throw new Error('Layanan Instagrapi mengirim respons yang bukan JSON.'); }
  if (!r.ok) throw new Error((data && (data.detail || data.error)) || ('Instagrapi gagal (' + r.status + ')'));
  return data;
}

// ---- Apify fallback untuk Instagram public (token hanya berada di server) ----
const APIFY_STORY_ACTOR = process.env.APIFY_STORY_ACTOR || "first-penguin~instagram-stories-downloader";
const APIFY_PROFILE_ACTOR = process.env.APIFY_PROFILE_ACTOR || "instagram-data-api~instagram-profile-scraper";
const APIFY_IG_ACTOR = "apify~instagram-scraper";
const APIFY_ID = /^[A-Za-z0-9_-]{5,100}$/;
function apifyToken() {
  const token = String(process.env.APIFY_TOKEN || "").trim();
  if (!token) throw new Error("APIFY_TOKEN belum dipasang di Environment Variables Netlify.");
  return token;
}
async function apifyFetch(path, options = {}) {
  const token = apifyToken();
  const url = new URL("https://api.apify.com/v2/" + String(path).replace(/^\/+/, ""));
  const response = await fetch(url, {
    ...options,
    headers: { accept: "application/json", authorization: "Bearer " + token, ...(options.headers || {}) },
    signal: options.signal || AbortSignal.timeout(25000),
  });
  const raw = await response.text();
  let data;
  try { data = raw ? JSON.parse(raw) : {}; }
  catch { throw new Error("Apify mengirim balasan yang bukan JSON (" + response.status + ")."); }
  if (!response.ok) {
    const detail = data?.error?.message || data?.message || ("HTTP " + response.status);
    throw new Error("Apify: " + detail);
  }
  return data;
}
async function apifyStart(actor, input) {
  const result = await apifyFetch(`acts/${actor}/runs?waitForFinish=0`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
    signal: AbortSignal.timeout(25000),
  });
  const run = result?.data;
  if (!run?.id || !run?.defaultDatasetId) throw new Error("Apify tidak mengembalikan ID proses atau dataset.");
  return { run: run.id, ds: run.defaultDatasetId, pending: true };
}
async function apifyReadRows(runId, datasetId) {
  if (!APIFY_ID.test(String(runId || "")) || !APIFY_ID.test(String(datasetId || ""))) throw new Error("ID proses Apify tidak valid.");
  const runResult = await apifyFetch(`actor-runs/${encodeURIComponent(runId)}`);
  const run = runResult?.data || {};
  if (["READY", "RUNNING", "TIMING-OUT", "ABORTING"].includes(run.status)) return { pending: true };
  if (run.status !== "SUCCEEDED") {
    const reason = run.statusMessage || run.status || "tidak diketahui";
    throw new Error("Pengambilan Instagram gagal (" + reason + "). Coba lagi nanti.");
  }
  const data = await apifyFetch(`datasets/${encodeURIComponent(datasetId)}/items?clean=1&format=json`, { signal: AbortSignal.timeout(25000) });
  const rows = Array.isArray(data) ? data : [];
  return { pending: false, rows };
}
function apifyProfileShape(row) {
  if (!row || !(row.username || row.ownerUsername)) throw new Error("Apify tidak menemukan profil Instagram publik tersebut.");
  const username = row.username || row.ownerUsername;
  const latest = Array.isArray(row.latestPosts) ? row.latestPosts : (Array.isArray(row.recentPosts) ? row.recentPosts : (Array.isArray(row.recentContent) ? row.recentContent : []));
  const stats = {};
  const counts = [
    ["Pengikut", row.followers ?? row.followersCount],
    ["Mengikuti", row.following ?? row.followsCount],
    ["Postingan", row.posts ?? row.postsCount],
  ];
  for (const [label, value] of counts) if (value !== undefined && value !== null && Number.isFinite(Number(value))) stats[label] = Number(value);
  return {
    user: {
      handle: username,
      name: row.fullName || row.full_name || username,
      avatar: row.profilePicUrlHD || row.profilePicUrlHd || row.profilePicUrl || row.profilePic || row.ownerProfilePicUrl || "",
      bio: row.biography || row.bio || "",
      verified: !!(row.isVerified ?? row.verified),
      priv: !!(row.isPrivate ?? row.private),
      stats,
    },
    posts: latest.map((post) => ({
      cover: post.displayUrl || post.thumbnailUrl || post.coverUrl || post.imageUrl || post.cover || post.picture || (Array.isArray(post.images) ? post.images[0] : "") || "",
      title: post.caption || post.text || "",
      url: post.url || post.permalink || (post.shortCode ? `https://www.instagram.com/p/${post.shortCode}/` : ""),
      time: post.timestamp || post.takenAt || post.postedAt ? Math.floor(new Date(post.timestamp || post.takenAt || post.postedAt).getTime() / 1000) : null,
    })).filter((post) => post.url),
  };
}
function apifyProfileStart(username) {
  return apifyStart(APIFY_PROFILE_ACTOR, {
    usernames: [username],
    includeContacts: false,
    includeAbout: false,
    includeRecentPosts: true,
    includeLatestPosts: true,
    includeRelated: false,
  });
}
function apifyStoryStart(username, mode) {
  const isHighlights = mode === "highlights";
  return apifyStart(APIFY_STORY_ACTOR, {
    usernames: [username],
    includeStories: !isHighlights,
    includeHighlights: isHighlights,
    maxHighlightsPerUser: isHighlights ? 10 : 0,
    // Hard cap to keep one accidental search from creating an unlimited bill.
    maxItems: 100,
    statusRows: true,
    // Keep media on provider CDN; permanent file saving is a separate paid add-on.
    saveMedia: false,
  });
}
function apifyMediaShape(rows) {
  const row = (rows || []).find((item) => item && (item.videoUrl || item.displayUrl || item.url || item.images || item.childPosts));
  if (!row) throw new Error("Apify tidak menemukan media publik pada tautan tersebut.");
  const sourceItems = Array.isArray(row.childPosts) && row.childPosts.length
    ? row.childPosts
    : Array.isArray(row.carouselMedia) && row.carouselMedia.length
      ? row.carouselMedia
      : Array.isArray(row.images) && row.images.length
        ? row.images.map((url) => ({ displayUrl: url }))
        : [row];
  const items = sourceItems.map((item) => {
    if (typeof item === "string") return { type: "image", url: item };
    const video = item.videoUrl || item.video_url || item.video?.url;
    const image = item.displayUrl || item.display_url || item.imageUrl || item.url || item.thumbnailUrl;
    return video ? { type: "video", url: video, cover: image || null } : (image ? { type: "image", url: image, cover: image } : null);
  }).filter((item) => item && item.url);
  if (!items.length) throw new Error("Media tersedia, tetapi URL foto/video tidak ditemukan dalam hasil Apify.");
  return {
    platform: "instagram",
    title: row.caption || row.text || "",
    cover: row.displayUrl || row.thumbnailUrl || items[0]?.cover || null,
    author: row.ownerFullName || row.fullName || "",
    handle: row.ownerUsername || row.username || "",
    items,
  };
}
async function storyPoll(runId, datasetId) {
  const result = await apifyReadRows(runId, datasetId);
  if (result.pending) return { pending: true, run: runId, ds: datasetId };
  const items = result.rows
    .filter((row) => !row.source || String(row.source).toLowerCase() === "story")
    .map((row) => ({
      type: String(row.mediaType || "").toLowerCase() === "video" ? "video" : "image",
      url: row.savedFileUrl || row.downloadUrl || row.videoUrl || row.imageUrl || row.mediaUrl || row.url || row.displayUrl || "",
      cover: row.thumbnailUrl || row.imageUrl || row.highlightCoverUrl || row.coverUrl || null,
      time: row.postedAt || row.takenAt || row.timestamp || null,
    }))
    .filter((item) => item.url);
  if (!items.length) {
    const status = result.rows.find((row) => row && row.status)?.status;
    if (status === "private") throw new Error("Akun Instagram ini privat. Roti hanya menampilkan konten yang dapat diakses secara publik.");
    if (status === "not_found") throw new Error("Username Instagram tidak ditemukan.");
    if (status === "failed") throw new Error("Penyedia tidak berhasil membaca akun ini. Coba lagi nanti.");
    throw new Error("Tidak ada Story aktif pada akun publik ini. Story yang sudah lewat 24 jam tidak akan tampil.");
  }
  return { items, source: "Apify" };
}
async function highlightsPoll(runId, datasetId) {
  const result = await apifyReadRows(runId, datasetId);
  if (result.pending) return { pending: true, run: runId, ds: datasetId };
  const groups = new Map();
  for (const row of result.rows) {
    if (row.source && String(row.source).toLowerCase() !== "highlight") continue;
    const id = String(row.highlightId || row.highlightTitle || "sorotan");
    const title = row.highlightTitle || "Sorotan";
    if (!groups.has(id)) groups.set(id, { id, title, cover: row.highlightCoverUrl || row.coverUrl || null, items: [] });
    const type = String(row.mediaType || "").toLowerCase() === "video" ? "video" : "image";
    const url = row.savedFileUrl || row.downloadUrl || row.videoUrl || row.imageUrl || row.mediaUrl || row.url || row.displayUrl || "";
    if (url) groups.get(id).items.push({ type, url, cover: row.thumbnailUrl || row.imageUrl || null, time: row.postedAt || row.takenAt || row.timestamp || null });
  }
  const data = Array.from(groups.values()).filter((group) => group.items.length);
  if (!data.length) {
    const status = result.rows.find((row) => row && row.status)?.status;
    if (status === "private") throw new Error("Akun Instagram ini privat. Sorotan hanya tersedia untuk konten publik.");
    if (status === "not_found") throw new Error("Username Instagram tidak ditemukan.");
    if (status === "failed") throw new Error("Penyedia tidak berhasil membaca Sorotan akun ini. Coba lagi nanti.");
    throw new Error("Belum ada Sorotan publik yang dapat ditampilkan dari akun ini.");
  }
  return { groups: data, source: "Apify" };
}
async function profilePoll(runId, datasetId) {
  const result = await apifyReadRows(runId, datasetId);
  if (result.pending) return { pending: true, run: runId, ds: datasetId };
  const row = result.rows.find((item) => item && (item.username || item.ownerUsername));
  return apifyProfileShape(row);
}
async function mediaPoll(runId, datasetId) {
  const result = await apifyReadRows(runId, datasetId);
  if (result.pending) return { pending: true, run: runId, ds: datasetId };
  return apifyMediaShape(result.rows);
}

// ---- Cadangan Bibliogram (diport dari cloudrac3r/bibliogram, AGPL-3.0): _sharedData profil + GraphQL query_hash ----
// Tanpa login. Instagram sering menutup jalur ini, jadi dipakai paling akhir dan kegagalannya tidak pernah merusak jalur lain.
const BG_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/74.0.3729.169 Safari/537.36";
const BG_HASH = { timeline: "e769aa130647d2354c40ea6a439bfc08", shortcode: "2b0673e0dc4580674a88d426fe00ea90" };
const bgFetch = (url) => fetch(url, { headers: { "user-agent": BG_UA }, signal: AbortSignal.timeout(5000) });
function bgSharedData(html) {
  const key = "window._sharedData = ";
  const a = html.indexOf(key);
  if (a < 0) throw new Error("data profil tidak ada di halaman (Instagram meminta login)");
  const b = html.indexOf(";</script>", a);
  if (b < 0) throw new Error("data profil terpotong");
  return JSON.parse(html.slice(a + key.length, b));
}
async function bgGraphql(hash, variables) {
  const r = await bgFetch("https://www.instagram.com/graphql/query/?" + new URLSearchParams({ query_hash: hash, variables: JSON.stringify(variables) }));
  if (!r.ok) throw new Error("graphql " + r.status);
  let j; try { j = JSON.parse(await r.text()); } catch { throw new Error("graphql bukan JSON"); }
  if (!j || !j.data) throw new Error("graphql kosong");
  return j.data;
}
const bgCaption = (n) => String((((n.edge_media_to_caption || {}).edges || [])[0] || {}).node?.text || "").replace(/\u2063/g, "");
const bgPost = (n) => ({ cover: n.display_url || n.thumbnail_src, title: bgCaption(n), url: `https://www.instagram.com/p/${n.shortcode}/`, time: n.taken_at_timestamp || null });
async function bibliogramProfile(username) {
  if (!/^[\w.]{1,30}$/.test(username)) throw new Error("username tidak valid");
  const r = await bgFetch(`https://www.instagram.com/${username}/`);
  if (!r.ok) throw new Error("halaman profil " + r.status);
  const pg = (bgSharedData(await r.text()).entry_data || {}).ProfilePage;
  if (!pg || !pg[0]) throw new Error("ProfilePage tidak ada (Instagram meminta login)");
  const g = pg[0].graphql.user;
  const tl = g.edge_owner_to_timeline_media || { count: 0, edges: [], page_info: {} };
  let edges = tl.edges || [];
  // halaman ke-2 (12 postingan berikutnya), seperti infinite scroll Bibliogram; gagal = abaikan
  if (!g.is_private && edges.length && tl.page_info && tl.page_info.has_next_page) {
    try { const d = await bgGraphql(BG_HASH.timeline, { id: g.id, first: 12, after: tl.page_info.end_cursor }); edges = edges.concat(d.user.edge_owner_to_timeline_media.edges || []); }
    catch (e) { console.warn("Bibliogram halaman 2:", e.message); }
  }
  return {
    user: { handle: g.username, name: g.full_name, avatar: g.profile_pic_url_hd || g.profile_pic_url, bio: g.biography || "", verified: !!g.is_verified, priv: !!g.is_private,
      stats: { Pengikut: (g.edge_followed_by || {}).count || 0, Mengikuti: (g.edge_follow || {}).count || 0, Postingan: tl.count || 0 } },
    posts: edges.map((e) => bgPost(e.node)),
  };
}
async function bibliogramMedia(code) {
  if (!/^[\w-]+$/.test(code || "")) throw new Error("kode postingan tidak valid");
  const d = await bgGraphql(BG_HASH.shortcode, { shortcode: code });
  if (!d.shortcode_media) throw new Error("media tidak ditemukan");
  return fromEmbed({ gql_data: d });
}

// ---- Official Meta Instagram oEmbed (tokenless for public posts) ----
// This is a display fallback, not a media-download API. Meta documents that
// tokenless oEmbed access is available for Instagram public posts/Reels.
const IG_OEMBED_CACHE = new Map();
function canonicalInstagramPost(input) {
  let u;
  try { u = new URL(String(input || "").trim()); } catch { throw new Error("Link Instagram tidak valid."); }
  if (!isIG(u.toString())) throw new Error("Link harus berasal dari instagram.com atau instagr.am.");
  const match = u.pathname.match(/^\/(?:p|reel|reels|tv)\/([\w-]+)\/?$/i);
  if (!match) throw new Error("Link harus berupa postingan, Reel, atau video Instagram publik.");
  const kind = /^reels?$/i.test(match[0].split("/")[1]) ? "reel" : match[0].split("/")[1].toLowerCase();
  return `https://www.instagram.com/${kind}/${match[1]}/`;
}
async function instagramOembed(input) {
  const postUrl = canonicalInstagramPost(input);
  const cached = IG_OEMBED_CACHE.get(postUrl);
  if (cached && cached.expires > Date.now()) return { ...cached.value };
  const endpoint = new URL("https://graph.facebook.com/v27.0/instagram_oembed");
  endpoint.searchParams.set("url", postUrl);
  endpoint.searchParams.set("maxwidth", "658");
  endpoint.searchParams.set("omitscript", "true");
  const response = await fetch(endpoint, {
    headers: { accept: "application/json", "user-agent": UA },
    signal: AbortSignal.timeout(18000),
  });
  const raw = await response.text();
  let data;
  try { data = raw ? JSON.parse(raw) : {}; }
  catch { throw new Error("Meta oEmbed mengirim respons yang bukan JSON."); }
  if (!response.ok || data.error) {
    const detail = data?.error?.message || `HTTP ${response.status}`;
    throw new Error("Meta oEmbed: " + detail);
  }
  if (!data.html || String(data.provider_name || "").toLowerCase() !== "instagram") {
    throw new Error("Postingan tidak tersedia untuk embed publik. Pastikan postingan tidak privat atau dihapus.");
  }
  const value = {
    platform: "instagram",
    embedHtml: String(data.html),
    postUrl,
    title: "Pratinjau Instagram",
    viewOnly: true,
  };
  // A 10-minute in-memory cache reduces repeated calls against Meta's
  // documented tokenless per-endpoint quota when the Netlify worker is warm.
  IG_OEMBED_CACHE.set(postUrl, { value, expires: Date.now() + 10 * 60 * 1000 });
  if (IG_OEMBED_CACHE.size > 300) {
    for (const [key, entry] of IG_OEMBED_CACHE) if (entry.expires <= Date.now()) IG_OEMBED_CACHE.delete(key);
    while (IG_OEMBED_CACHE.size > 300) IG_OEMBED_CACHE.delete(IG_OEMBED_CACHE.keys().next().value);
  }
  return { ...value };
}

// ---- RSS profil Instagram (fitur Bibliogram): /.netlify/functions/api?a=rss&q=USERNAME ----
const xe = (s) => String(s == null ? "" : s).replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" }[c]));
async function rss(q, host) {
  const u = handleOf(q);
  if (!u) throw new Error("Isi username dulu");
  const result = await profile("instagram", u);
  if (result.run) throw new Error("Profil sedang diproses Apify. Buka menu Profil Instagram di halaman Roti Manis untuk menunggu hasilnya.");
  const { user, posts } = result;
  const self = (host ? "https://" + host : "") + "/.netlify/functions/api?a=rss&q=" + encodeURIComponent(user.handle);
  const items = posts.slice(0, 12).map((p) => {
    const cap = String(p.caption || p.title || "");
    const intro = cap.split("\n")[0].split(". ")[0] || "Tanpa keterangan";
    const html = `<p style="white-space: pre-line">${xe(cap)}</p><img src="${xe(p.cover)}" alt="">`;
    return `<item><title>${xe(intro)}</title><link>${xe(p.url)}</link><guid isPermaLink="true">${xe(p.url)}</guid>` + (p.time ? `<pubDate>${new Date(p.time * 1000).toUTCString()}</pubDate>` : "") + `<dc:creator>${xe(user.handle)}</dc:creator><description>${xe(html)}</description></item>`;
  }).join("");
  const body = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>@${xe(user.handle)}</title><link>https://www.instagram.com/${xe(user.handle)}/</link><description>${xe(user.bio)}</description><atom:link href="${xe(self)}" rel="self" type="application/rss+xml"/>` + (user.avatar ? `<image><url>${xe(user.avatar)}</url><title>@${xe(user.handle)}</title><link>https://www.instagram.com/${xe(user.handle)}/</link></image>` : "") + `<ttl>30</ttl>${items}</channel></rss>`;
  return { statusCode: 200, headers: { "content-type": "application/rss+xml; charset=utf-8", "cache-control": "public, max-age=1800" }, body };
}

async function video(q, mp3) {
  if (isIG(q)) {
    // First use the bundled open-source engine. If Instagram blocks the request,
    // continue through the existing mobile/embed/API fallbacks below.
    if (ytdlp.hasYtDlp()) {
      try { return await ytdlp.extractMedia(q, "instagram", mp3); }
      catch (e) {
        console.warn("yt-dlp Instagram:", e.message);
        if (/\b429\b|too many requests|rate.?limit/i.test(e.message || ""))
          igRateLimitUntil = Date.now() + 10 * 60 * 1000;
      }
    }
    try { const r = await igMedia(q); r.platform = "instagram"; return r; }
    catch (primaryError) {
      const extra = [];
      if (process.env.INSTAGRAPI_API_URL && process.env.INSTAGRAPI_API_KEY) {
        try { return await instagrapiRequest('download', { url: q }); }
        catch (fallbackError) { extra.push('Instagrapi: ' + fallbackError.message); }
      }
      if (primaryError.igCode && !primaryError.rateLimited) {
        try { const r = await bibliogramMedia(primaryError.igCode); r.platform = "instagram"; return r; }
        catch (bgError) { console.warn("Bibliogram download:", bgError.message); }
      }
      if (process.env.APIFY_TOKEN) {
        try {
          const match = q.match(/instagram\.com\/(p|reel|reels?|tv)\/([\w-]+)/i) || (primaryError.igCode ? ["", "p", primaryError.igCode] : null);
          if (!match) throw new Error("Tautan bukan URL post atau Reel Instagram yang dikenali.");
          const canonical = `https://www.instagram.com/${/^reels?$/i.test(match[1]) ? "reel" : match[1]}/${match[2]}/`;
          const resultType = /^reels?$/i.test(match[1]) ? "reels" : "posts";
          return await apifyStart(APIFY_IG_ACTOR, { directUrls: [canonical], resultsType: resultType, resultsLimit: 1 });
        } catch (apifyError) { extra.push('Apify: ' + apifyError.message); }
      }
      // No-key official fallback: show the public Instagram post in an embed.
      // It cannot expose original media URLs, so the UI labels this as preview-only.
      try { return await instagramOembed(q); }
      catch (embedError) { extra.push('Meta oEmbed: ' + embedError.message); }
      const rateMessage = /429|menolak|denied|login/i.test(primaryError.message || "")
        ? "Instagram membatasi permintaan (429). Server sudah menghentikan percobaan berulang. Untuk konten publik, aktifkan jalur resmi Instagram Graph API bila akun memenuhi syarat, atau konfigurasi penyedia cadangan seperti Apify (dapat berbayar). Coba lagi setelah pembatasan mereda."
        : primaryError.message;
      throw new Error([rateMessage, ...extra].join(" | "));
    }
  }
  if (isTT(q)) {
    // yt-dlp is the primary self-hosted extractor; TikWM remains a fallback.
    if (ytdlp.hasYtDlp()) {
      try { return await ytdlp.extractMedia(q, "tiktok", false); }
      catch (e) { console.warn("yt-dlp TikTok:", e.message); }
    }
    const d = await tikwm("/?hd=1&url=" + encodeURIComponent(q));
    return {
      platform: "tiktok", title: d.title || "", cover: abs(d.cover),
      author: d.author && d.author.nickname, handle: d.author && d.author.unique_id,
      video: d.images && d.images.length ? null : { nowm: abs(d.play), hd: abs(d.hdplay), wm: abs(d.wmplay) },
      music: abs(d.music), images: (d.images || []).map(abs),
    };
  }
  if (/(^|\/\/|\.)(x|twitter)\.com\//i.test(q)) return twMedia(q);
  if (/pinterest\.|pin\.it\//i.test(q)) return pinMedia(q);
  if (isYtDlpUrl(q) && ytdlp.hasYtDlp()) {
    try { return await ytdlp.extractMedia(q, "lain", mp3); }
    catch (e) {
      console.warn("yt-dlp platform lain:", e.message);
      if (!process.env.COBALT_API_URL) throw new Error("Mesin open-source belum bisa membaca tautan ini. Detail: " + e.message);
    }
  }
  const base = process.env.COBALT_API_URL;
  if (!base) throw new Error("Link ini belum didukung untuk domain tersebut oleh extractor Roti Manis. Coba TikTok, Instagram, X, Pinterest, YouTube, Facebook, Vimeo, Dailymotion, Reddit, Twitch, SoundCloud, Bilibili, Rumble, Tumblr, Flickr, Imgur, Giphy, Kick, Likee, Kwai, Weibo, atau Archive.org. Konten privat/login-only tetap memerlukan akses yang sah.");
  const headers = { accept: "application/json", "content-type": "application/json" };
  if (process.env.COBALT_API_KEY) headers.authorization = "Api-Key " + process.env.COBALT_API_KEY;
  const r = await fetch(base, { method: "POST", headers, body: JSON.stringify({ url: q, downloadMode: mp3 ? "audio" : "auto", videoQuality: "1080" }) });
  const d = await readJson(r, "Cobalt");
  if (d.status === "error") throw new Error("Gagal: " + ((d.error && d.error.code) || "tidak diketahui"));
  const out = { platform: "lain", title: d.filename || "", cover: null, author: "", handle: "" };
  if (d.status === "picker") {
    out.images = d.picker.filter((p) => p.type === "photo").map((p) => p.url);
    const v = d.picker.find((p) => p.type !== "photo");
    out.video = v ? { nowm: v.url } : null; out.cover = (d.picker[0] || {}).thumb || null;
  } else if (mp3) out.music = d.url; else out.video = { nowm: d.url };
  return out;
}

async function profile(platform, u, provider = "auto") {
  u = handleOf(u);
  if (!u) throw new Error("Isi username dulu");
  if (platform === "instagram" && !/^[\w.]{1,30}$/.test(u)) throw new Error("Username Instagram tidak valid.");
  if (platform === "instagram" && provider === "apify") {
    if (!process.env.APIFY_TOKEN) throw new Error("Penyedia Apify dipilih, tetapi APIFY_TOKEN belum dipasang di Environment Variables Netlify.");
    return apifyProfileStart(u);
  }
  if (platform === "instagram" && provider === "instagrapi") {
    if (!process.env.INSTAGRAPI_API_URL || !process.env.INSTAGRAPI_API_KEY) throw new Error("Layanan Instagrapi belum dikonfigurasi di server Roti Manis.");
    return instagrapiRequest("profile", { username: u });
  }
  // The AnonyIG REST API is a structured JSON provider. When configured, use
  // it before Instagram's shared Netlify egress IP so a 429 there does not
  // prevent the profile from loading in Roti's native result cards.
  let anonyigError = null;
  if (platform === "instagram" && process.env.ANONYIG_API_TOKEN && ["auto", "anonyig"].includes(provider)) {
    try { return await instagramProviders.anonyigProfile(u); }
    catch (error) { anonyigError = error; console.warn("AnonyIG profil:", error.message); }
  } else if (platform === "instagram" && provider === "anonyig") {
    throw new Error("ANONYIG_API_TOKEN belum dipasang di Environment Variables Netlify.");
  }
  if (platform === "tiktok") {
    try {
      const [i, p] = await Promise.all([tikwm("/user/info?unique_id=" + encodeURIComponent(u)), tikwm("/user/posts?count=18&cursor=0&unique_id=" + encodeURIComponent(u)).catch(() => ({}))]);
      if (!i || !i.user) throw new Error("TikWM tidak mengembalikan profil");
      return {
        user: { handle: i.user.uniqueId, name: i.user.nickname, avatar: i.user.avatarLarger, bio: i.user.signature, verified: i.user.verified, priv: i.user.privateAccount,
          stats: { Pengikut: i.stats && i.stats.followerCount, Mengikuti: i.stats && i.stats.followingCount, Suka: i.stats && i.stats.heartCount, Video: i.stats && i.stats.videoCount } },
        posts: (p.videos || []).map((v) => ({ cover: abs(v.cover), title: v.title, url: `https://www.tiktok.com/@${i.user.uniqueId}/video/${v.video_id}` })),
      };
    } catch (primaryError) {
      if (ytdlp.hasYtDlp()) {
        try { return await ytdlp.extractTikTokProfile(u); }
        catch (fallbackError) { console.warn("yt-dlp profil TikTok:", fallbackError.message); }
      }
      throw new Error("Profil TikTok tidak berhasil dibaca. TikTok sedang membatasi permintaan; coba kembali nanti. Detail: " + primaryError.message);
    }
  }

  let publicResult = null, publicError = null;
  try {
    const r = await fetch("https://www.instagram.com/api/v1/users/web_profile_info/?username=" + encodeURIComponent(u), { headers: { "user-agent": UA, "x-ig-app-id": "936619743392459" } });
    if (!r.ok) throw new Error("Instagram menolak permintaan (" + r.status + ").");
    const jj = await readJson(r, "Instagram");
    if (!jj || !jj.data || !jj.data.user) throw new Error("Instagram meminta login atau profil tidak ditemukan.");
    const x = jj.data.user;
    publicResult = {
      user: { handle: x.username, name: x.full_name, avatar: x.profile_pic_url_hd, bio: x.biography, verified: x.is_verified, priv: x.is_private,
        stats: { Pengikut: x.edge_followed_by.count, Mengikuti: x.edge_follow.count, Postingan: x.edge_owner_to_timeline_media.count } },
      posts: (x.edge_owner_to_timeline_media.edges || []).map((e) => ({ cover: e.node.display_url, title: "", caption: bgCaption(e.node), url: `https://www.instagram.com/p/${e.node.shortcode}/`, time: e.node.taken_at_timestamp || null })),
      source: "Instagram web public",
    };
  } catch (e) { publicError = e; }

  // Instagram can rate-limit the shared Netlify egress IP (HTTP 429).
  // In that case, do not immediately send more anonymous requests to Instagram
  // or legacy mirrors: use the configured independent provider first.
  // APIFY_TOKEN is read only on the server and is never exposed to the browser.
  const hasInstaService = !!(process.env.INSTAGRAPI_API_URL && process.env.INSTAGRAPI_API_KEY);
  // Auto/free mode never silently invokes a separately hosted or paid provider.
  // Authenticated adapters are used only when the user explicitly selects them.
  let serviceError = null;
  if (provider === "instagrapi" && hasInstaService && (!publicResult || publicResult.user.priv)) {
    try { return await instagrapiRequest('profile', { username: u }); }
    catch (e) { serviceError = e; }
  }
  if (!publicResult && publicError && /429|rate limit|too many requests/i.test(String(publicError.message || ""))) {
    return {
      user: { handle: u, name: "@" + u, avatar: "", bio: "", verified: false, priv: false, stats: {} },
      posts: [], officialOnly: true, source: "dibatasi Instagram",
      notice: "Instagram sedang membatasi permintaan server (429). Mesin Roti menghentikan percobaan otomatis agar tidak memperpanjang pembatasan. " + (process.env.ANONYIG_API_TOKEN ? "AnonyIG API juga belum mengembalikan profil: " + (anonyigError?.message || "tidak ada data terverifikasi") : "Untuk mengaktifkan mesin data alternatif, pasang ANONYIG_API_TOKEN di Environment Variables Netlify. Token API bukan password Instagram.") + " Coba lagi nanti setelah sumber siap.",
    };
  }
  if (publicResult) {
    if (!publicResult.posts.length && !publicResult.user.priv) {
      try {
        const b = await bibliogramProfile(u);
        if (b.posts.length) { publicResult.posts = b.posts; publicResult.source = "Instagram web public + Bibliogram"; }
      } catch (e) { console.warn("Bibliogram profil:", e.message); }
      if (!publicResult.posts.length && ytdlp.hasYtDlp()) {
        try {
          const fallback = await ytdlp.extractInstagramProfile(u);
          if (fallback.posts.length) {
            publicResult.posts = fallback.posts;
            publicResult.source = "Instagram web public + yt-dlp";
          }
        } catch (e) { console.warn("yt-dlp profil Instagram:", e.message); }
      }
    }
    return publicResult;
  }
  try {
    const b = await bibliogramProfile(u);
    b.source = "Bibliogram";
    return b;
  } catch (e) { console.warn("Bibliogram profil:", e.message); }
  if (ytdlp.hasYtDlp()) {
    try {
      const fallback = await ytdlp.extractInstagramProfile(u);
      if (fallback.posts.length) return fallback;
    } catch (e) { console.warn("yt-dlp profil Instagram:", e.message); }
  }
  // Do not fabricate follower counts or post data when all public engines fail.
  return {
    user: { handle: u, name: "@" + u, avatar: "", bio: "", verified: false, priv: false, stats: {} },
    posts: [],
    officialOnly: true,
    source: "semua sumber publik tidak tersedia",
    notice: "Mesin Roti sudah mencoba sumber publik yang tersedia (AnonyIG API bila dikonfigurasi, Instagram, Bibliogram, lalu yt-dlp), tetapi belum mendapat data yang dapat diverifikasi. " + (!process.env.ANONYIG_API_TOKEN ? "Pasang ANONYIG_API_TOKEN di Environment Variables Netlify untuk mengaktifkan sumber JSON alternatif. " : "") + "Profil asli tetap bisa dibuka langsung di Instagram.",
  };
}

// Story TikTok lewat endpoint publik tikwm. Mengembalikan null kalau bentuk datanya tidak dikenal.
async function ttStories(u) {
  const d = await tikwm("/user/story?unique_id=" + encodeURIComponent(u));
  const raw = Array.isArray(d) ? d : d && (d.videos || d.stories || d.list || d.items);
  if (!Array.isArray(raw)) return null;
  const items = [];
  for (const v of raw) {
    const imgs = (v.images || []).map(abs).filter(Boolean);
    if (imgs.length) { imgs.forEach((x) => items.push({ type: "image", url: x, cover: x })); continue; }
    const url = abs(v.hdplay || v.play || v.wmplay);
    if (url) items.push({ type: "video", url, cover: abs(v.cover) || null });
  }
  return items;
}
async function story(platform, input, provider = "auto") {
  const raw = String(input || "").trim();
  if (platform === "tiktok") {
    const directStory = (() => {
      try {
        const u = new URL(raw);
        return isTT(raw) && u.protocol === "https:" && /\/story\/\d+/i.test(u.pathname) ? u.toString() : "";
      } catch (_) { return ""; }
    })();
    const hasInstagramService = !!(process.env.INSTAGRAPI_API_URL && process.env.INSTAGRAPI_API_KEY);
    if (directStory) {
      const errors = [];
      if (hasInstagramService) {
        try { return await instagrapiRequest("tiktok-story-link", { url: directStory }); }
        catch (e) { errors.push("tt-dlp link: " + e.message); }
      }
      if (ytdlp.hasYtDlp()) {
        try {
          const extracted = await ytdlp.extractMedia(directStory, "tiktok", false);
          if (extracted.items?.length) return { items: extracted.items };
          if (extracted.images?.length) return { items: extracted.images.map((url) => ({ type: "image", url, cover: url })) };
          if (extracted.video?.nowm) return { items: [{ type: "video", url: extracted.video.nowm, cover: extracted.cover || null }] };
        } catch (e) { errors.push("yt-dlp: " + e.message); }
      }
      throw new Error("Link Story TikTok tidak dapat diambil. " + errors.join(" | "));
    }

    const u = handleOf(raw);
    if (!u) throw new Error("Isi username TikTok atau tempel link Story langsung.");
    let list = null;
    try { list = await ttStories(u); } catch (e) { console.warn("Story TikTok (tikwm):", e.message); }
    if (list && list.length) return { items: list };
    const errors = [];
    if (hasInstagramService) {
      try { return await instagrapiRequest("tiktok-stories", { username: u }); }
      catch (e) { errors.push("tt-dlp: " + e.message); }
    }
    if (list) throw new Error("Tidak ada Story aktif saat ini. " + errors.join(" | "));
    return { external: "https://tikviewer.org/@" + u, note: "Story TikTok dilihat anonim lewat viewer eksternal. " + errors.join(" | ") };
  }
  const u = handleOf(raw);
  if (!u) throw new Error("Isi username dulu");
  if (!/^[\w.]{1,30}$/.test(u)) throw new Error("Username Instagram tidak valid.");
  const errors = [];
  if (process.env.ANONYIG_API_TOKEN && ["auto", "anonyig"].includes(provider)) {
    try { return await instagramProviders.anonyigStories(u); }
    catch (error) { errors.push("AnonyIG: " + error.message); }
  } else if (provider === "anonyig") {
    throw new Error("ANONYIG_API_TOKEN belum dipasang di Environment Variables Netlify.");
  }
  if (provider === "apify") {
    if (!process.env.APIFY_TOKEN) throw new Error("Penyedia Apify dipilih, tetapi APIFY_TOKEN belum dipasang di Environment Variables Netlify.");
    return apifyStoryStart(u, "story");
  }
  if (provider === "instagrapi") {
    if (!process.env.INSTAGRAPI_API_URL || !process.env.INSTAGRAPI_API_KEY) throw new Error("Layanan Instagrapi belum dikonfigurasi di server Roti Manis.");
    return instagrapiRequest("stories", { username: u });
  }
  // Best-effort public Story extraction through the yt-dlp binary bundled at
  // Netlify build time. This needs no additional key or Instagram login.
  // Instagram may still deny the request (for example HTTP 429); this is not
  // a bypass and must never retry aggressively.
  if (ytdlp.hasYtDlp()) {
    try {
      const extracted = await ytdlp.extractMedia(`https://www.instagram.com/stories/${encodeURIComponent(u)}/`, "instagram", false);
      if (extracted.items && extracted.items.length) return { items: extracted.items, source: "yt-dlp" };
      if (extracted.images && extracted.images.length) return { items: extracted.images.map((url) => ({ type: "image", url, cover: url })), source: "yt-dlp" };
      if (extracted.video && extracted.video.nowm) return { items: [{ type: "video", url: extracted.video.nowm, cover: extracted.cover || null }], source: "yt-dlp" };
    } catch (e) { errors.push("yt-dlp: " + e.message); }
  }
  // Optional providers remain available for an operator who has authorized
  // credentials. They are not required for the GitHub-only build.
  // Free/auto mode stays on best-effort public sources only.
  // Paid or separately hosted providers run only after explicit selection above.
  return {
    unavailable: true,
    note: "Story Instagram belum dapat diambil oleh mesin yang aktif. Instagram mungkin membatasi server (429), Story mungkin tidak tersedia, atau akun bukan publik. " + (!process.env.ANONYIG_API_TOKEN ? "Pasang ANONYIG_API_TOKEN di Environment Variables Netlify untuk mengaktifkan sumber JSON alternatif. " : "") + "Roti Manis tidak akan membuka situs lain atau menampilkan hasil palsu. " + errors.join(" | "),
  };
}


async function highlights(platform, input, provider = "auto") {
  if (platform !== "instagram") throw new Error("Sorotan hanya tersedia untuk Instagram.");
  const u = handleOf(input);
  if (!u) throw new Error("Masukkan username Instagram terlebih dahulu.");
  if (!/^[\w.]{1,30}$/.test(u)) throw new Error("Username Instagram tidak valid.");
  const errors = [];
  if (process.env.ANONYIG_API_TOKEN && ["auto", "anonyig"].includes(provider)) {
    try { return await instagramProviders.anonyigHighlights(u); }
    catch (error) { errors.push("AnonyIG: " + error.message); console.warn("AnonyIG Sorotan:", error.message); }
  } else if (provider === "anonyig") {
    throw new Error("ANONYIG_API_TOKEN belum dipasang di Environment Variables Netlify.");
  }
  if (provider === "apify") {
    if (!process.env.APIFY_TOKEN) throw new Error("Penyedia Apify dipilih, tetapi APIFY_TOKEN belum dipasang di Environment Variables Netlify.");
    return apifyStoryStart(u, "highlights");
  }
  if (provider === "instagrapi") {
    if (!process.env.INSTAGRAPI_API_URL || !process.env.INSTAGRAPI_API_KEY) throw new Error("Layanan Instagrapi belum dikonfigurasi di server Roti Manis.");
    return instagrapiRequest("highlights", { username: u });
  }
  throw new Error("Sorotan belum berhasil dimuat. " + (errors.join(" | ") || "Pasang ANONYIG_API_TOKEN untuk mengaktifkan sumber JSON AnonyIG, atau konfigurasi penyedia lain yang berizin."));
}

async function dl(u, name) {
  let current;
  try { current = new URL(u); } catch { return fail("URL tidak valid"); }
  const cobaltHost = (() => {
    try { return process.env.COBALT_API_URL ? new URL(process.env.COBALT_API_URL).hostname : ""; }
    catch { return ""; }
  })();
  const allowed = (host) => isAllowedMediaHost(host) || (!!cobaltHost && host === cobaltHost);
  if (current.protocol !== "https:" || !allowed(current.hostname)) return fail("Sumber file tidak diizinkan", 403);

  // Validate each redirect hop to prevent an approved CDN from redirecting
  // this public endpoint to arbitrary/private addresses.
  let response = null;
  for (let hop = 0; hop < 6; hop++) {
    response = await fetch(current, {
      headers: { "user-agent": UA, referer: "https://www.tiktok.com/" },
      redirect: "manual"
    });
    if (![301, 302, 303, 307, 308].includes(response.status)) break;
    const location = response.headers.get("location");
    if (!location) return fail("Sumber media mengirim redirect tanpa tujuan.", 502);
    const next = new URL(location, current);
    if (next.protocol !== "https:" || !allowed(next.hostname)) {
      return fail("Redirect media mengarah ke host yang tidak diizinkan.", 403);
    }
    current = next;
  }
  if (!response || [301, 302, 303, 307, 308].includes(response.status)) {
    return fail("Terlalu banyak redirect saat mengambil file.", 502);
  }
  if (!response.ok) return fail("Sumber media gagal mengirim file (HTTP " + response.status + ").", 502);
  const len = Number(response.headers.get("content-length")) || 0;
  if (!len || len > 5.5e6) {
    return { statusCode: 302, headers: { location: current.toString() }, body: "" };
  }
  const buf = Buffer.from(await response.arrayBuffer());
  return {
    statusCode: 200,
    isBase64Encoded: true,
    body: buf.toString("base64"),
    headers: {
      "content-type": response.headers.get("content-type") || "application/octet-stream",
      "content-disposition": `attachment; filename="${String(name || "roti-manis").replace(/[^\w.\-]/g, "_")}"`
    }
  };
}

exports.handler = async (event) => {
  const p = event.queryStringParameters || {};
  try {
    if (p.a === "video") return p.q ? json(200, await video(p.q.trim(), p.mp3 === "1")) : fail("Tempel link dulu");
    if (p.a === "profile") return json(200, await profile(p.p, p.q, p.provider || "auto"));
    if (p.a === "story") return json(200, await story(p.p, p.q, p.provider || "auto"));
    if (p.a === "highlights") return json(200, await highlights(p.p, p.q, p.provider || "auto"));
    if (p.a === "storyp") return json(200, await storyPoll(p.run, p.ds));
    if (p.a === "highlightsp") return json(200, await highlightsPoll(p.run, p.ds));
    if (p.a === "profilep") return json(200, await profilePoll(p.run, p.ds));
    if (p.a === "mediap") return json(200, await mediaPoll(p.run, p.ds));
    if (p.a === "igembed") return json(200, await instagramOembed(p.q));
    if (p.a === "dl") return await dl(p.u, p.n);
    if (p.a === "rss") return await rss(p.q, (event.headers || {}).host);
    if (p.a === "igproviders") return json(200, {
      engine: "Roti Smart Engine",
      mode: "automatic-public-fallback",
      providers: {
        instagram_public: true,
        bibliogram: true,
        ytdlp: ytdlp.hasYtDlp(),
        anonyig_api: !!process.env.ANONYIG_API_TOKEN,
        apify: !!process.env.APIFY_TOKEN,
        instagrapi: !!(process.env.INSTAGRAPI_API_URL && process.env.INSTAGRAPI_API_KEY),
        anonyig_mcp: false,
        storiesig_mcp: false,
        fastdl_api: false,
        viewer_forms_as_api: false
      },
      notes: {
        automatic: "Profil: AnonyIG REST API (jika token dipasang) → Instagram publik → Bibliogram → yt-dlp. Story/Sorotan: AnonyIG REST API (jika token dipasang), lalu fallback yang tersedia. Hasil JSON ditampilkan native di Roti.",
        anonyig_api: "REST API milik penyedia AnonyIG untuk data publik; bukan API resmi Meta/Instagram. Membutuhkan ANONYIG_API_TOKEN di Environment Variables Netlify. Token tidak dikirim ke browser.",
        anonyig_mcp: "MCP tersedia tetapi perlu proses sign-in/OAuth penyedia; belum tersambung ke Netlify.",
        storiesig_mcp: "MCP/OAuth tersedia dengan trial terbatas; REST API perlu akses penyedia.",
        fastdl_api: "API tersedia melalui akses/kontak penyedia; belum ada kredensial di server.",
        igexport: "Tidak digunakan sebagai scraper otomatis; ketentuan IGExport melarang scraping otomatis/bulk.",
        website_only: "Situs viewer berbasis halaman tidak dapat diperlakukan sebagai API tanpa izin dan kontrak data."
      }
    });
    if (p.a === "ping") return json(200, {
      ok: true,
      versi: VERSI,
      ig_service_url: process.env.INSTAGRAPI_API_URL || "",
      env: {
        YTDLP: ytdlp.hasYtDlp(),
        ANONYIG_API_TOKEN: !!process.env.ANONYIG_API_TOKEN,
        COBALT_API_URL: !!process.env.COBALT_API_URL,
        APIFY_TOKEN: !!process.env.APIFY_TOKEN,
        INSTAGRAPI: !!(process.env.INSTAGRAPI_API_URL && process.env.INSTAGRAPI_API_KEY),
        TIKTOK_STORY_FALLBACK: !!(process.env.INSTAGRAPI_API_URL && process.env.INSTAGRAPI_API_KEY),
        IG_STORY_FALLBACK: !!process.env.ANONYIG_API_TOKEN || ytdlp.hasYtDlp() || !!(process.env.INSTAGRAPI_API_URL && process.env.INSTAGRAPI_API_KEY) || !!process.env.APIFY_TOKEN,
        MEDIA_CDN_ALLOWLIST: MEDIA_HOSTS.length
      }
    });
    return fail("Aksi tidak dikenal");
  } catch (e) {
    // tikwm memblokir server Netlify: index.html otomatis mencoba langsung dari browser pengunjung kalau balasan backend bukan JSON.
    if (e.notJson === "TikTok (tikwm)" && ((p.a === "video" && isTT(p.q || "")) || (p.a === "profile" && p.p === "tiktok")))
      return { statusCode: 502, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" }, body: "tikwm-diblokir" };
    return fail(e.message || "Terjadi kesalahan", 502);
  }
};
