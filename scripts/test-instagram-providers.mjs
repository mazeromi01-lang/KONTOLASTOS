import assert from 'node:assert/strict';
import providers from '../netlify/functions/instagram-providers.js';

const originalFetch = globalThis.fetch;
const originalToken = process.env.ANONYIG_API_TOKEN;
process.env.ANONYIG_API_TOKEN = 'test-token-not-real';

const calls = [];
const responses = {
  userInfo: {
    data: {
      username: 'romm_krnwn', full_name: 'Romm', biography: 'Bio publik',
      profile_pic_url_hd: 'https://cdn.example/profile.jpg', is_verified: false,
      is_private: false, follower_count: 321, following_count: 45, post_count: 12,
    },
  },
  posts: {
    data: { posts: [{ shortcode: 'ABC123', display_url: 'https://cdn.example/post.jpg', caption: 'Caption publik' }] },
  },
  stories: {
    data: { stories: [{ media_type: 1, image_url: 'https://cdn.example/story.jpg' }, { media_type: 2, video_url: 'https://cdn.example/story.mp4', thumbnail_url: 'https://cdn.example/story-cover.jpg' }] },
  },
  highlights: {
    data: { highlights: [{ id: 'hl-1', title: 'Liburan', cover_url: 'https://cdn.example/highlight.jpg' }] },
  },
  highlightStories: {
    data: { stories: [{ media_type: 1, image_url: 'https://cdn.example/highlight-story.jpg' }] },
  },
};

globalThis.fetch = async (url, options = {}) => {
  const method = String(url).split('/').pop();
  calls.push({ url: String(url), method, options });
  return new Response(JSON.stringify(responses[method] || {}), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });
};

try {
  const profile = await providers.anonyigProfile('romm_krnwn');
  assert.equal(profile.user.handle, 'romm_krnwn');
  assert.equal(profile.user.name, 'Romm');
  assert.equal(profile.user.stats.Pengikut, 321);
  assert.equal(profile.posts.length, 1);
  assert.equal(profile.posts[0].url, 'https://www.instagram.com/p/ABC123/');
  assert.equal(profile.source, 'AnonyIG REST API');

  const stories = await providers.anonyigStories('romm_krnwn');
  assert.equal(stories.items.length, 2);
  assert.equal(stories.items[0].type, 'image');
  assert.equal(stories.items[1].type, 'video');

  const highlights = await providers.anonyigHighlights('romm_krnwn');
  assert.equal(highlights.groups.length, 1);
  assert.equal(highlights.groups[0].title, 'Liburan');
  assert.equal(highlights.groups[0].items.length, 1);
  assert.equal(highlights.groups[0].items[0].url, 'https://cdn.example/highlight-story.jpg');

  assert.ok(calls.every((call) => call.options.method === 'POST'));
  assert.ok(calls.every((call) => call.options.headers.authorization === 'Bearer test-token-not-real'));
  assert.ok(calls.every((call) => call.options.body));
  console.log('Instagram provider tests passed: profile, posts, stories and highlights normalize into native Roti data.');
} finally {
  globalThis.fetch = originalFetch;
  if (originalToken === undefined) delete process.env.ANONYIG_API_TOKEN;
  else process.env.ANONYIG_API_TOKEN = originalToken;
}
