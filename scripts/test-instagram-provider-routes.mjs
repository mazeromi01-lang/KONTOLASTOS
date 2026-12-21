import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

const originalFetch = globalThis.fetch;
const originalToken = process.env.ANONYIG_API_TOKEN;
process.env.ANONYIG_API_TOKEN = 'test-token-not-real';

const mockResponses = {
  userInfo: { data: { username: 'romm_krnwn', full_name: 'Romm', biography: 'Bio', follower_count: 321, following_count: 45, post_count: 12, profile_pic_url: 'https://cdn.example/avatar.jpg' } },
  posts: { data: { posts: [{ shortcode: 'ABC123', image_url: 'https://cdn.example/post.jpg', caption: 'Post publik' }] } },
  stories: { data: { stories: [{ image_url: 'https://cdn.example/story.jpg' }] } },
  highlights: { data: { highlights: [{ id: 'hl-1', title: 'Sorotan', cover_url: 'https://cdn.example/cover.jpg' }] } },
  highlightStories: { data: { stories: [{ image_url: 'https://cdn.example/hl-story.jpg' }] } },
};

globalThis.fetch = async (url, options = {}) => {
  const method = String(url).split('/').pop();
  assert.match(String(url), /^https:\/\/scraperapi\.to\/scrape\/instagram-scraper\//);
  assert.equal(options.method, 'POST');
  assert.equal(options.headers.authorization, 'Bearer test-token-not-real');
  return new Response(JSON.stringify(mockResponses[method] || {}), { status: 200, headers: { 'content-type': 'application/json' } });
};

try {
  const { handler } = require('../netlify/functions/api.js');
  const call = async (query) => {
    const response = await handler({ queryStringParameters: query, headers: {} });
    assert.equal(response.statusCode, 200);
    return JSON.parse(response.body);
  };

  const profile = await call({ a: 'profile', p: 'instagram', q: '@romm_krnwn' });
  assert.equal(profile.user.handle, 'romm_krnwn');
  assert.equal(profile.user.stats.Pengikut, 321);
  assert.equal(profile.posts[0].url, 'https://www.instagram.com/p/ABC123/');
  assert.equal(profile.source, 'AnonyIG REST API');

  const stories = await call({ a: 'story', p: 'instagram', q: 'romm_krnwn' });
  assert.equal(stories.items[0].url, 'https://cdn.example/story.jpg');

  const highlights = await call({ a: 'highlights', p: 'instagram', q: 'romm_krnwn' });
  assert.equal(highlights.groups[0].items[0].url, 'https://cdn.example/hl-story.jpg');

  const ping = await call({ a: 'ping' });
  assert.equal(ping.env.ANONYIG_API_TOKEN, true);
  console.log('Instagram route integration tests passed: Netlify profile/story/highlights return native JSON from AnonyIG adapter.');
} finally {
  globalThis.fetch = originalFetch;
  if (originalToken === undefined) delete process.env.ANONYIG_API_TOKEN;
  else process.env.ANONYIG_API_TOKEN = originalToken;
}
