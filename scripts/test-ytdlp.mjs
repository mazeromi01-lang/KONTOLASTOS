import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, chmodSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import adapter from '../netlify/functions/ytdlp.js';

const videoUrl = 'https://v16-webapp-prime.tiktok.com/video/sample.mp4';
const imageUrl = 'https://scontent.cdninstagram.com/photo/sample.jpg';

const ttVideo = adapter.normalizeMedia({
  id: '123', title: 'Video uji', uploader: 'Creator', uploader_id: 'creator',
  thumbnail: 'https://example.com/cover.jpg',
  formats: [
    { url: videoUrl, ext: 'mp4', vcodec: 'h264', acodec: 'aac', height: 1080, format_id: 'best' },
    { url: 'https://v16-webapp-prime.tiktok.com/video/wm.mp4', ext: 'mp4', vcodec: 'h264', acodec: 'aac', height: 720, format_note: 'Watermarked', format_id: 'watermark' }
  ]
}, 'tiktok');
assert.equal(ttVideo.platform, 'tiktok');
assert.equal(ttVideo.title, 'Video uji');
assert.equal(ttVideo.video.nowm, videoUrl);
assert.match(ttVideo.video.wm, /wm\.mp4$/);

const ttImages = adapter.normalizeMedia({
  title: 'Slideshow', entries: [
    { ext: 'jpg', url: imageUrl, thumbnail: imageUrl },
    { ext: 'jpg', url: 'https://scontent.cdninstagram.com/photo/2.jpg' }
  ]
}, 'tiktok');
assert.equal(ttImages.images.length, 2);
assert.equal(ttImages.images[0], imageUrl);

const igReel = adapter.normalizeMedia({
  title: 'Reel uji', uploader: 'IG creator',
  formats: [{ url: 'https://scontent.cdninstagram.com/reel/sample.mp4', ext: 'mp4', vcodec: 'h264', acodec: 'aac', height: 720 }]
}, 'instagram');
assert.equal(igReel.platform, 'instagram');
assert.equal(igReel.items[0].type, 'video');
assert.match(igReel.items[0].url, /sample\.mp4$/);

const profile = adapter.normalizeProfile({
  uploader: 'Creator Name', entries: [
    { id: '12345', title: 'Post 1', url: 'https://www.tiktok.com/@creator/video/12345', thumbnail: 'https://example.com/a.jpg' }
  ]
}, 'creator');
assert.equal(profile.user.handle, 'creator');
assert.equal(profile.posts.length, 1);
assert.match(profile.posts[0].url, /12345$/);

const igProfileFallback = adapter.normalizeInstagramProfile({
  uploader: 'IG Creator',
  playlist_count: 2,
  entries: [
    { id: 'AbC123', webpage_url: 'https://www.instagram.com/p/AbC123/', title: 'Foto 1', thumbnail: 'https://scontent.cdninstagram.com/a.jpg' },
    { id: 'ReEl456', original_url: 'https://www.instagram.com/reel/ReEl456/', title: 'Reel 2' },
    { id: 'bad', webpage_url: 'https://example.com/not-instagram', title: 'Jangan tampilkan' }
  ]
}, 'igcreator');
assert.equal(igProfileFallback.user.handle, 'igcreator');
assert.equal(igProfileFallback.posts.length, 2);
assert.equal(igProfileFallback.source, 'yt-dlp (cadangan publik)');
assert.equal(igProfileFallback.partial, true);
assert.match(igProfileFallback.posts[0].url, /instagram\.com\/p\/AbC123/);

// Exercise the child-process JSON adapter with a fake executable so this test
// remains deterministic and does not depend on Instagram/TikTok being online.
const dir = mkdtempSync(join(tmpdir(), 'roti-ytdlp-test-'));
const fake = join(dir, 'fake-ytdlp');
writeFileSync(fake, '#!/bin/sh\nprintf \'%s\\n\' \'{"id":"fixture","title":"fixture","formats":[{"url":"https://v16-webapp-prime.tiktok.com/video/fixture.mp4","ext":"mp4","vcodec":"h264","acodec":"aac"}]}\'\n');
chmodSync(fake, 0o755);
process.env.ROTI_YTDLP_BIN = fake;
try {
  const data = await adapter.runYtDlp('https://www.tiktok.com/@creator/video/123');
  assert.equal(data.id, 'fixture');

  // Exercise the deployed Netlify handler with the same fake executable.
  const require = createRequire(import.meta.url);
  const api = require('../netlify/functions/api.js');
  const ping = await api.handler({ queryStringParameters: { a: 'ping' }, headers: {} });
  const pingBody = JSON.parse(ping.body);
  assert.equal(pingBody.ok, true);
  assert.equal(pingBody.env.YTDLP, true);
  assert.ok(pingBody.env.MEDIA_CDN_ALLOWLIST >= 30);
  const engineResponse = await api.handler({ queryStringParameters: { a: 'igproviders' }, headers: {} });
  const engineBody = JSON.parse(engineResponse.body);
  assert.equal(engineBody.engine, 'Roti Smart Engine');
  assert.equal(engineBody.providers.instagram_public, true);
  assert.equal(engineBody.providers.bibliogram, true);
  assert.equal(engineBody.providers.anonyig_mcp, false);
  assert.match(engineBody.notes.igexport, /melarang scraping otomatis/i);

  // yt-dlp often returns Google Video URLs for YouTube. The public download
  // route must allow known CDNs and reject arbitrary/private origins.
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async (url) => {
      assert.match(String(url), /^https:\/\/r[0-9]+---sn-[a-z0-9]+\.googlevideo\.com\//i);
      return new Response(Buffer.from('media'), {
        status: 200,
        headers: { 'content-length': '5', 'content-type': 'video/mp4' }
      });
    };
    const fileResponse = await api.handler({ queryStringParameters: {
      a: 'dl', u: 'https://r1---sn-a5mekn7e.googlevideo.com/videoplayback?id=fixture', n: 'sample.mp4'
    }, headers: {} });
    assert.equal(fileResponse.statusCode, 200);
    assert.equal(Buffer.from(fileResponse.body, 'base64').toString(), 'media');
    assert.match(fileResponse.headers['content-disposition'], /sample\.mp4/);

    const blockedFile = await api.handler({ queryStringParameters: {
      a: 'dl', u: 'https://127.0.0.1/latest/meta-data', n: 'x'
    }, headers: {} });
    assert.equal(blockedFile.statusCode, 403);

    globalThis.fetch = async () => new Response(null, { status: 302, headers: { location: 'http://127.0.0.1/internal' } });
    const blockedRedirect = await api.handler({ queryStringParameters: {
      a: 'dl', u: 'https://r1---sn-a5mekn7e.googlevideo.com/videoplayback?id=redirect', n: 'x.mp4'
    }, headers: {} });
    assert.equal(blockedRedirect.statusCode, 403);
  } finally {
    globalThis.fetch = originalFetch;
  }

  const ttResponse = await api.handler({ queryStringParameters: {
    a: 'video', q: 'https://www.tiktok.com/@creator/video/123'
  }, headers: {} });
  const ttBody = JSON.parse(ttResponse.body);
  assert.equal(ttResponse.statusCode, 200);
  assert.equal(ttBody.platform, 'tiktok');
  assert.match(ttBody.video.nowm, /fixture\.mp4$/);

  const igResponse = await api.handler({ queryStringParameters: {
    a: 'video', q: 'https://www.instagram.com/reel/ABC123/'
  }, headers: {} });
  const igBody = JSON.parse(igResponse.body);
  assert.equal(igResponse.statusCode, 200);
  assert.equal(igBody.platform, 'instagram');
  assert.equal(igBody.items[0].type, 'video');

  const igStoryResponse = await api.handler({ queryStringParameters: {
    a: 'story', p: 'instagram', q: 'sample_creator'
  }, headers: {} });
  const igStoryBody = JSON.parse(igStoryResponse.body);
  assert.equal(igStoryResponse.statusCode, 200);
  assert.equal(igStoryBody.items[0].type, 'video');
  assert.equal(igStoryBody.source, 'yt-dlp');

  const ytResponse = await api.handler({ queryStringParameters: {
    a: 'video', q: 'https://www.youtube.com/watch?v=fixture123'
  }, headers: {} });
  const ytBody = JSON.parse(ytResponse.body);
  assert.equal(ytResponse.statusCode, 200);
  assert.equal(ytBody.platform, 'lain');
  assert.equal(ytBody.items[0].type, 'video');

  // Meta's documented tokenless Instagram oEmbed endpoint is used as a
  // public-post preview fallback. It must not require an OAuth/APIFY token.
  const fetchBeforeOembed = globalThis.fetch;
  try {
    let requestedOembed = '';
    globalThis.fetch = async (url) => {
      requestedOembed = String(url);
      return new Response(JSON.stringify({
        provider_name: 'Instagram',
        html: '<blockquote class=\"instagram-media\" data-instgrm-permalink=\"https://www.instagram.com/p/ABC123/\"></blockquote>'
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    };
    const response = await api.handler({ queryStringParameters: {
      a: 'igembed', q: 'https://www.instagram.com/p/ABC123/'
    }, headers: {} });
    const body = JSON.parse(response.body);
    assert.equal(response.statusCode, 200);
    assert.equal(body.platform, 'instagram');
    assert.equal(body.viewOnly, true);
    assert.match(body.embedHtml, /instagram-media/);
    assert.match(requestedOembed, /graph\.facebook\.com\/v27\.0\/instagram_oembed/);
    assert.match(requestedOembed, /omitscript=true/);
    assert.doesNotMatch(requestedOembed, /access_token=/i);
  } finally {
    globalThis.fetch = fetchBeforeOembed;
  }

  // End-to-end check: when yt-dlp and Instagram's direct API are blocked,
  // a public post falls back to Meta oEmbed without any environment secrets.
  const fetchBeforeIGFallback = globalThis.fetch;
  const savedIGEnv = {
    bin: process.env.ROTI_YTDLP_BIN,
    apify: process.env.APIFY_TOKEN,
    serviceUrl: process.env.INSTAGRAPI_API_URL,
    serviceKey: process.env.INSTAGRAPI_API_KEY
  };
  try {
    process.env.ROTI_YTDLP_BIN = '/path/that/does/not/exist/yt-dlp';
    delete process.env.APIFY_TOKEN;
    delete process.env.INSTAGRAPI_API_URL;
    delete process.env.INSTAGRAPI_API_KEY;
    const hits = [];
    globalThis.fetch = async (url) => {
      const value = String(url);
      hits.push(value);
      if (value.includes('i.instagram.com/api/v1/media/')) return new Response('rate limited', { status: 429 });
      if (value.includes('graph.facebook.com/v27.0/instagram_oembed')) {
        return new Response(JSON.stringify({
          provider_name: 'Instagram',
          html: '<blockquote class=\"instagram-media\" data-instgrm-permalink=\"https://www.instagram.com/reel/DEF456/\"></blockquote>'
        }), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      throw new Error('Unexpected fetch in Instagram fallback test: ' + value);
    };
    const fallbackResponse = await api.handler({ queryStringParameters: {
      a: 'video', q: 'https://www.instagram.com/reel/DEF456/'
    }, headers: {} });
    const fallbackBody = JSON.parse(fallbackResponse.body);
    assert.equal(fallbackResponse.statusCode, 200);
    assert.equal(fallbackBody.viewOnly, true);
    assert.match(fallbackBody.postUrl, /DEF456/);
    assert.ok(hits.some((x) => x.includes('graph.facebook.com/v27.0/instagram_oembed')));

    // Profile menu degrades to the actual Instagram profile link after 429;
    // it must not continue hammering old anonymous GraphQL endpoints.
    hits.length = 0;
    globalThis.fetch = async (url) => { hits.push(String(url)); return new Response('rate limited', { status: 429 }); };
    const profileResponse = await api.handler({ queryStringParameters: { a: 'profile', p: 'instagram', q: 'sample_creator' }, headers: {} });
    const profileBody = JSON.parse(profileResponse.body);
    assert.equal(profileResponse.statusCode, 200);
    assert.equal(profileBody.officialOnly, true);
    assert.equal(hits.length, 1);

    const hitsBeforeStoryFallback = hits.length;
    const storyResponse = await api.handler({ queryStringParameters: { a: 'story', p: 'instagram', q: 'sample_creator' }, headers: {} });
    const storyBody = JSON.parse(storyResponse.body);
    assert.equal(storyResponse.statusCode, 200);
    assert.equal(storyBody.unavailable, true);
    assert.match(storyBody.note, /Story Instagram belum dapat diambil/i);
    assert.equal(hits.length, hitsBeforeStoryFallback, 'Instagram story fallback must not navigate or issue unconfigured external calls');
  } finally {
    globalThis.fetch = fetchBeforeIGFallback;
    if (savedIGEnv.bin === undefined) delete process.env.ROTI_YTDLP_BIN; else process.env.ROTI_YTDLP_BIN = savedIGEnv.bin;
    if (savedIGEnv.apify === undefined) delete process.env.APIFY_TOKEN; else process.env.APIFY_TOKEN = savedIGEnv.apify;
    if (savedIGEnv.serviceUrl === undefined) delete process.env.INSTAGRAPI_API_URL; else process.env.INSTAGRAPI_API_URL = savedIGEnv.serviceUrl;
    if (savedIGEnv.serviceKey === undefined) delete process.env.INSTAGRAPI_API_KEY; else process.env.INSTAGRAPI_API_KEY = savedIGEnv.serviceKey;
  }

  // Native Instagram provider integration: profile, active Story, and Highlights
  // all return structured JSON via Apify; credentials stay in the server.
  const fetchBeforeApify = globalThis.fetch;
  const savedApifyToken = process.env.APIFY_TOKEN;
  try {
    process.env.APIFY_TOKEN = 'test-apify-token-never-ship';
    const calls = [];
    const actorRuns = {
      'profile-run-12345': { status: 'SUCCEEDED' },
      'story-run-12345': { status: 'SUCCEEDED' },
      'highlight-run-12345': { status: 'SUCCEEDED' }
    };
    globalThis.fetch = async (url, options = {}) => {
      const value = String(url);
      calls.push({ url: value, headers: options.headers || {}, method: options.method || 'GET', body: options.body || '' });
      if (value.includes('/acts/instagram-data-api~instagram-profile-scraper/runs?waitForFinish=0')) {
        return new Response(JSON.stringify({ data: { id: 'profile-run-12345', defaultDatasetId: 'profile-dataset-12345' } }), { status: 201 });
      }
      if (value.includes('/acts/first-penguin~instagram-stories-downloader/runs?waitForFinish=0')) {
        const isHighlights = String(options.body || '').includes('"includeHighlights":true');
        return new Response(JSON.stringify({ data: {
          id: isHighlights ? 'highlight-run-12345' : 'story-run-12345',
          defaultDatasetId: isHighlights ? 'highlight-dataset-12345' : 'story-dataset-12345'
        } }), { status: 201 });
      }
      const runMatch = value.match(/\/actor-runs\/([^?]+)/);
      if (runMatch && actorRuns[decodeURIComponent(runMatch[1])]) {
        return new Response(JSON.stringify({ data: actorRuns[decodeURIComponent(runMatch[1])] }), { status: 200 });
      }
      if (value.includes('/datasets/profile-dataset-12345/items')) {
        return new Response(JSON.stringify([{
          username: 'sample_creator', fullName: 'Sample Creator', followers: 1234,
          following: 321, posts: 45, biography: 'Public profile',
          profilePicUrl: 'https://scontent.cdninstagram.com/avatar.jpg',
          isVerified: false, isPrivate: false, latestPosts: [{
            url: 'https://www.instagram.com/p/TEST123/', caption: 'A recent post',
            imageUrl: 'https://scontent.cdninstagram.com/post.jpg', postedAt: '2026-12-20T10:00:00Z'
          }] 
        }]), { status: 200 });
      }
      if (value.includes('/datasets/story-dataset-12345/items')) {
        return new Response(JSON.stringify([{
          username: 'sample_creator', source: 'story', mediaType: 'video',
          videoUrl: 'https://scontent.cdninstagram.com/story.mp4',
          imageUrl: 'https://scontent.cdninstagram.com/story.jpg',
          postedAt: '2026-12-21T00:00:00Z'
        }]), { status: 200 });
      }
      if (value.includes('/datasets/highlight-dataset-12345/items')) {
        return new Response(JSON.stringify([{
          username: 'sample_creator', source: 'highlight', highlightId: 'hl-1',
          highlightTitle: 'Travel', highlightCoverUrl: 'https://scontent.cdninstagram.com/hl-cover.jpg',
          mediaType: 'image', url: 'https://www.instagram.com/stories/highlights/1/',
          imageUrl: 'https://scontent.cdninstagram.com/hl1.jpg',
          postedAt: '2026-12-21T00:00:00Z'
        }]), { status: 200 });
      }
      throw new Error('Unexpected Apify fixture request: ' + value);
    };

    let response = await api.handler({ queryStringParameters: {
      a: 'profile', p: 'instagram', q: 'sample_creator', provider: 'apify'
    }, headers: {} });
    let body = JSON.parse(response.body);
    assert.equal(response.statusCode, 200);
    assert.equal(body.pending, true);
    assert.equal(body.run, 'profile-run-12345');
    const profileStart = calls.find((call) => call.url.includes('/acts/instagram-data-api~instagram-profile-scraper/runs?waitForFinish=0'));
    assert.equal(JSON.parse(profileStart.body).includeLatestPosts, true);
    assert.equal(JSON.parse(profileStart.body).includeRecentPosts, true);
    response = await api.handler({ queryStringParameters: {
      a: 'profilep', run: body.run, ds: body.ds
    }, headers: {} });
    body = JSON.parse(response.body);
    assert.equal(response.statusCode, 200);
    assert.equal(body.user.handle, 'sample_creator');
    assert.equal(body.user.name, 'Sample Creator');
    assert.equal(body.user.stats.Pengikut, 1234);
    assert.equal(body.posts[0].url, 'https://www.instagram.com/p/TEST123/');
    assert.equal(body.posts[0].cover, 'https://scontent.cdninstagram.com/post.jpg');

    response = await api.handler({ queryStringParameters: {
      a: 'story', p: 'instagram', q: '@sample_creator', provider: 'apify'
    }, headers: {} });
    body = JSON.parse(response.body);
    assert.equal(response.statusCode, 200);
    assert.equal(body.pending, true);
    const storyStart = calls.find((call) => call.url.includes('/acts/first-penguin~instagram-stories-downloader/runs?waitForFinish=0') && !String(call.body).includes('\"includeHighlights\":true'));
    assert.equal(JSON.parse(storyStart.body).saveMedia, false);
    assert.equal(JSON.parse(storyStart.body).maxItems, 100);
    response = await api.handler({ queryStringParameters: {
      a: 'storyp', run: body.run, ds: body.ds
    }, headers: {} });
    body = JSON.parse(response.body);
    assert.equal(response.statusCode, 200);
    assert.equal(body.items[0].type, 'video');
    assert.match(body.items[0].url, /story\.mp4$/);
    assert.equal(body.source, 'Apify');

    response = await api.handler({ queryStringParameters: {
      a: 'highlights', p: 'instagram', q: 'sample_creator', provider: 'apify'
    }, headers: {} });
    body = JSON.parse(response.body);
    assert.equal(response.statusCode, 200);
    assert.equal(body.pending, true);
    const highlightsStart = calls.find((call) => call.url.includes('/acts/first-penguin~instagram-stories-downloader/runs?waitForFinish=0') && String(call.body).includes('\"includeHighlights\":true'));
    assert.equal(JSON.parse(highlightsStart.body).saveMedia, false);
    assert.equal(JSON.parse(highlightsStart.body).maxHighlightsPerUser, 10);
    response = await api.handler({ queryStringParameters: {
      a: 'highlightsp', run: body.run, ds: body.ds
    }, headers: {} });
    body = JSON.parse(response.body);
    assert.equal(response.statusCode, 200);
    assert.equal(body.groups[0].title, 'Travel');
    assert.equal(body.groups[0].items[0].type, 'image');

    assert.ok(calls.length >= 9);
    assert.ok(calls.every((call) => call.headers.authorization === 'Bearer test-apify-token-never-ship'));
    assert.ok(calls.every((call) => !call.url.includes('test-apify-token-never-ship')));
  } finally {
    globalThis.fetch = fetchBeforeApify;
    if (savedApifyToken === undefined) delete process.env.APIFY_TOKEN;
    else process.env.APIFY_TOKEN = savedApifyToken;
  }

  // Host parsing must reject look-alike domains before invoking the extractor.
  const lookalike = await api.handler({ queryStringParameters: {
    a: 'video', q: 'https://instagram.com.attacker.invalid/reel/ABC123/'
  }, headers: {} });
  assert.equal(lookalike.statusCode, 502);
  assert.match(JSON.parse(lookalike.body).error, /belum didukung/i);
} finally {
  delete process.env.ROTI_YTDLP_BIN;
  rmSync(dir, { recursive: true, force: true });
}

console.log('Roti Manis backend tests: 30+ assertions passed (yt-dlp adapter, tokenless Instagram oEmbed fallback, 429 handling, profile/story fallback, Apify native profile/story/highlights, platform routing, safe media downloads).');
