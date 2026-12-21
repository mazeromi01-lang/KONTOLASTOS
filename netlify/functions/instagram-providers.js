'use strict';

// Structured Instagram provider adapter for Roti Manis.
// AnonyIG documents these authenticated JSON endpoints:
// POST https://scraperapi.to/scrape/instagram-scraper/{userInfo|posts|stories|highlights|highlightStories}
// The API token is read only from the server environment, never from the browser.

const ANONYIG_ENDPOINT = 'https://scraperapi.to/scrape/instagram-scraper/';
const REQUEST_TIMEOUT_MS = 18000;
const MIN_REQUEST_GAP_MS = 550; // Published free-tier rate: 2 req/s.
let lastRequestAt = 0;

const asObject = (value) => value && typeof value === 'object' && !Array.isArray(value);
const asArray = (value) => Array.isArray(value) ? value : [];
const firstValue = (...values) => values.find((value) => value !== undefined && value !== null && value !== '');
const toText = (value) => {
  if (typeof value === 'string') return value;
  if (typeof value === 'number') return String(value);
  if (asObject(value)) return String(firstValue(value.text, value.caption, value.value, '') || '');
  return '';
};
const toNumber = (value) => {
  if (value === null || value === undefined || value === '') return undefined;
  const n = Number(String(value).replace(/[, ]/g, ''));
  return Number.isFinite(n) ? n : undefined;
};
const toBoolean = (value) => {
  if (typeof value === 'string') {
    if (/^(false|0|no)$/i.test(value.trim())) return false;
    if (/^(true|1|yes)$/i.test(value.trim())) return true;
  }
  return Boolean(value);
};
const secureUrl = (value) => {
  if (typeof value !== 'string' || !value.trim()) return '';
  try {
    const url = new URL(value.trim());
    return url.protocol === 'https:' ? url.toString() : '';
  } catch (_) { return ''; }
};

function unwrap(root) {
  let value = root;
  for (let i = 0; i < 4; i++) {
    if (!asObject(value)) break;
    const next = firstValue(value.data, value.result, value.response);
    if (!asObject(next) && !Array.isArray(next)) break;
    // Do not unwrap a real entity that itself has a data field.
    if (firstValue(value.username, value.handle, value.user, value.profile)) break;
    value = next;
  }
  return value;
}

function walkObjects(root, maxDepth = 5) {
  const out = [];
  const queue = [{ value: root, depth: 0 }];
  const seen = new Set();
  while (queue.length) {
    const { value, depth } = queue.shift();
    if (!asObject(value) || seen.has(value) || depth > maxDepth) continue;
    seen.add(value);
    out.push(value);
    for (const child of Object.values(value)) {
      if (asObject(child)) queue.push({ value: child, depth: depth + 1 });
      else if (Array.isArray(child)) {
        for (const item of child.slice(0, 100)) if (asObject(item)) queue.push({ value: item, depth: depth + 1 });
      }
    }
  }
  return out;
}

function findProfileObject(root) {
  const candidates = walkObjects(unwrap(root));
  return candidates.find((item) =>
    firstValue(item.username, item.userName, item.handle, item.uniqueId) &&
    (firstValue(item.full_name, item.fullName, item.biography, item.bio, item.profile_pic_url, item.profilePicUrl,
      item.follower_count, item.followerCount, item.edge_followed_by) !== undefined)
  ) || candidates.find((item) => firstValue(item.username, item.userName, item.handle, item.uniqueId)) || null;
}

function findArray(root, names) {
  if (Array.isArray(root)) return root;
  for (const object of walkObjects(unwrap(root))) {
    for (const name of names) {
      if (Array.isArray(object[name])) {
        const list = object[name];
        if (name === 'edges') return list.map((entry) => entry && (entry.node || entry.media) || entry).filter(Boolean);
        return list;
      }
    }
  }
  return [];
}

function mediaUrl(item, keys) {
  for (const key of keys) {
    const value = item && item[key];
    if (typeof value === 'string') {
      const url = secureUrl(value);
      if (url) return url;
    }
    if (Array.isArray(value)) {
      for (const entry of value) {
        const url = typeof entry === 'string' ? secureUrl(entry) : secureUrl(entry && (entry.url || entry.src));
        if (url) return url;
      }
    }
    if (asObject(value)) {
      const url = secureUrl(firstValue(value.url, value.src, value.uri));
      if (url) return url;
    }
  }
  const candidates = item && item.image_versions2 && item.image_versions2.candidates;
  if (Array.isArray(candidates) && candidates.length) return secureUrl(candidates[0].url);
  const versions = item && item.video_versions;
  if (Array.isArray(versions) && versions.length) {
    const sorted = versions.slice().sort((a, b) => (Number(b.width) || 0) * (Number(b.height) || 0) - (Number(a.width) || 0) * (Number(a.height) || 0));
    return secureUrl(sorted[0].url);
  }
  return '';
}

function captionOf(item) {
  return toText(firstValue(item.caption, item.caption_text, item.captionText, item.text,
    item.edge_media_to_caption && item.edge_media_to_caption.edges && item.edge_media_to_caption.edges[0] && item.edge_media_to_caption.edges[0].node));
}

function normalizeMediaItem(item) {
  if (typeof item === 'string') {
    const url = secureUrl(item);
    return url ? { type: 'image', url, cover: url } : null;
  }
  if (!asObject(item)) return null;
  const nested = asArray(firstValue(item.carousel_media, item.carouselMedia, item.childPosts, item.resources, item.items));
  if (nested.length) return nested.map(normalizeMediaItem).flat().filter(Boolean);

  const video = mediaUrl(item, ['video_url', 'videoUrl', 'play_url', 'playUrl', 'video', 'download_url', 'downloadUrl']);
  const image = mediaUrl(item, ['display_url', 'displayUrl', 'thumbnail_url', 'thumbnailUrl', 'image_url', 'imageUrl', 'cover_url', 'coverUrl', 'cover', 'url', 'src']);
  const isVideo = !!video || item.is_video === true || item.isVideo === true || Number(item.media_type) === 2 || String(item.type || item.media_type || '').toLowerCase().includes('video');
  const url = video || image;
  if (!url) return null;
  return { type: isVideo ? 'video' : 'image', url, cover: image || (isVideo ? null : url), time: firstValue(item.taken_at, item.takenAt, item.timestamp, item.created_at) || null };
}

function postArray(root) {
  return findArray(root, ['posts', 'stories', 'items', 'medias', 'media', 'results', 'list', 'edges', 'data']);
}

function normalizePost(item) {
  const mediaItems = normalizeMediaItem(item);
  const media = Array.isArray(mediaItems) ? mediaItems : mediaItems ? [mediaItems] : [];
  if (!media.length) return null;
  const code = firstValue(item.shortcode, item.shortCode, item.code, item.media_code, item.mediaCode);
  let url = secureUrl(firstValue(item.permalink, item.link, item.post_url, item.postUrl, item.url));
  if (!url && code) url = `https://www.instagram.com/${String(item.product_type || '').toLowerCase() === 'clips' || item.is_video ? 'reel' : 'p'}/${encodeURIComponent(code)}/`;
  return {
    cover: secureUrl(firstValue(item.display_url, item.displayUrl, item.thumbnail_url, item.thumbnailUrl)) || media[0].cover || media[0].url,
    title: captionOf(item),
    url: url || '',
    time: firstValue(item.taken_at, item.takenAt, item.timestamp, null),
  };
}

function normalizeProfile(userResponse, postsResponse, username) {
  const profile = findProfileObject(userResponse);
  if (!profile) throw new Error('AnonyIG API tidak mengembalikan objek profil yang dikenali.');
  const handle = String(firstValue(profile.username, profile.userName, profile.handle, profile.uniqueId, username));
  const follower = toNumber(firstValue(profile.follower_count, profile.followerCount, profile.followers,
    profile.followersCount, profile.edge_followed_by && profile.edge_followed_by.count));
  const following = toNumber(firstValue(profile.following_count, profile.followingCount, profile.following,
    profile.followingsCount, profile.edge_follow && profile.edge_follow.count));
  const postCount = toNumber(firstValue(profile.post_count, profile.postCount, profile.media_count,
    profile.mediaCount, profile.edge_owner_to_timeline_media && profile.edge_owner_to_timeline_media.count));
  const stats = {};
  if (follower !== undefined) stats.Pengikut = follower;
  if (following !== undefined) stats.Mengikuti = following;
  if (postCount !== undefined) stats.Postingan = postCount;

  const embeddedPosts = postArray(profile);
  const apiPosts = postsResponse ? postArray(postsResponse) : [];
  const posts = (apiPosts.length ? apiPosts : embeddedPosts).map(normalizePost).filter((post) => post && (post.cover || post.url)).slice(0, 36);
  return {
    user: {
      handle,
      name: toText(firstValue(profile.full_name, profile.fullName, profile.name, handle)),
      avatar: secureUrl(firstValue(profile.profile_pic_url_hd, profile.profilePicUrlHd, profile.profile_pic_url,
        profile.profilePicUrl, profile.avatar_url, profile.avatar)),
      bio: toText(firstValue(profile.biography, profile.bio, profile.description)),
      verified: toBoolean(firstValue(profile.is_verified, profile.isVerified, profile.verified, false)),
      priv: toBoolean(firstValue(profile.is_private, profile.isPrivate, profile.private, false)),
      stats,
    },
    posts,
    source: 'AnonyIG REST API',
  };
}

async function anonyigRequest(method, payload) {
  const token = String(process.env.ANONYIG_API_TOKEN || '').trim();
  if (!token) throw new Error('ANONYIG_API_TOKEN belum dipasang di Environment Variables Netlify.');
  const elapsed = Date.now() - lastRequestAt;
  if (elapsed < MIN_REQUEST_GAP_MS) await new Promise((resolve) => setTimeout(resolve, MIN_REQUEST_GAP_MS - elapsed));
  lastRequestAt = Date.now();

  let response;
  try {
    response = await fetch(ANONYIG_ENDPOINT + encodeURIComponent(method), {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify(payload || {}),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    if (error && error.name === 'TimeoutError') throw new Error(`AnonyIG API (${method}) melewati batas waktu.`);
    throw new Error(`AnonyIG API (${method}) tidak dapat dihubungi: ${error.message || 'jaringan gagal'}`);
  }

  const raw = await response.text();
  let data;
  try { data = raw ? JSON.parse(raw) : {}; }
  catch (_) { throw new Error(`AnonyIG API (${method}) membalas bukan JSON (HTTP ${response.status}).`); }
  if (!response.ok) {
    const detail = toText(firstValue(data.error, data.message, data.detail, data.msg)) || `HTTP ${response.status}`;
    if (response.status === 401 || response.status === 403) throw new Error('Token AnonyIG API ditolak. Periksa ANONYIG_API_TOKEN pada Netlify.');
    if (response.status === 429) throw new Error('Kuota atau batas laju AnonyIG API tercapai (429). Periksa kuota akun API dan tunggu sebelum mencoba lagi.');
    throw new Error(`AnonyIG API (${method}): ${detail}`);
  }
  if (data && (data.error || data.success === false)) {
    throw new Error(`AnonyIG API (${method}): ${toText(firstValue(data.error, data.message, data.detail)) || 'permintaan gagal'}`);
  }
  return data;
}

async function anonyigProfile(username) {
  const userResponse = await anonyigRequest('userInfo', { username });
  let postsResponse = null;
  try { postsResponse = await anonyigRequest('posts', { username }); }
  catch (error) { console.warn('AnonyIG posts:', error.message); }
  const result = normalizeProfile(userResponse, postsResponse, username);
  if (!result.user.handle) throw new Error('AnonyIG API mengembalikan profil tanpa username.');
  return result;
}

async function anonyigStories(username) {
  const response = await anonyigRequest('stories', { username });
  const items = postArray(response).map(normalizeMediaItem).flat().filter(Boolean).slice(0, 100);
  if (!items.length) throw new Error('AnonyIG API tidak menemukan Story aktif untuk akun publik ini.');
  return { items, source: 'AnonyIG REST API' };
}

function normalizeHighlightGroups(response) {
  const rows = findArray(response, ['highlights', 'items', 'results', 'reels', 'groups', 'data']);
  return rows.map((item, index) => {
    if (!asObject(item)) return null;
    const id = firstValue(item.id, item.highlight_id, item.highlightId, item.reel_id, item.reelId, item.pk, item.reel_pk);
    const directItems = postArray(item).map(normalizeMediaItem).flat().filter(Boolean);
    const cover = secureUrl(firstValue(item.cover_url, item.coverUrl, item.cover, item.thumbnail_url, item.thumbnailUrl, item.display_url));
    return { id: id === undefined ? '' : String(id), title: toText(firstValue(item.title, item.name, item.reel_title)) || `Sorotan ${index + 1}`, cover, items: directItems };
  }).filter(Boolean);
}

async function anonyigHighlights(username) {
  const response = await anonyigRequest('highlights', { username });
  const groups = normalizeHighlightGroups(response).slice(0, 8);
  if (!groups.length) throw new Error('AnonyIG API tidak menemukan Sorotan publik untuk akun ini.');
  for (const group of groups) {
    if (group.items.length || !group.id) continue;
    try {
      const detail = await anonyigRequest('highlightStories', { highlightId: group.id });
      group.items = postArray(detail).map(normalizeMediaItem).flat().filter(Boolean).slice(0, 100);
    } catch (error) {
      console.warn(`AnonyIG highlight ${group.id}:`, error.message);
    }
  }
  const available = groups.filter((group) => group.items.length);
  if (!available.length) throw new Error('AnonyIG menemukan daftar Sorotan, tetapi belum menerima media di dalamnya.');
  return { groups: available, source: 'AnonyIG REST API' };
}

module.exports = {
  anonyigRequest,
  anonyigProfile,
  anonyigStories,
  anonyigHighlights,
  normalizeProfile,
  normalizeMediaItem,
  normalizeHighlightGroups,
};
