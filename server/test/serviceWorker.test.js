import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { describe, it } from 'node:test';

const serviceWorkerSource = await readFile(new URL('../../public/sw.js', import.meta.url), 'utf8');

function makeServiceWorker(location = { origin: 'https://krikbuzz.test', hostname: 'krikbuzz.test', port: '' }) {
  const handlers = new Map();
  const cacheData = new Map();
  let fetchRequest = async (request) => new Response(JSON.stringify({ matches: [{ id: 'demo' }] }), {
    headers: { 'Content-Type': request.url.endsWith('/api/matches') ? 'application/json' : 'text/html' },
  });
  const getKey = (request) => typeof request === 'string' ? new URL(request, 'https://krikbuzz.test').href : request.url;
  const caches = {
    async open(name) {
      if (!cacheData.has(name)) cacheData.set(name, new Map());
      const data = cacheData.get(name);
      return {
        async addAll(urls) {
          await Promise.all(urls.map(async (url) => data.set(getKey(url), await fetchRequest(new Request(getKey(url))))));
        },
        async put(request, response) { data.set(getKey(request), response); },
        async match(request) { return data.get(getKey(request)); },
      };
    },
    async keys() { return [...cacheData.keys()]; },
    async delete(name) { return cacheData.delete(name); },
    async match(request) {
      for (const data of cacheData.values()) {
        const response = data.get(getKey(request));
        if (response) return response;
      }
      return undefined;
    },
  };
  const self = {
    location,
    clients: { claim: async () => {} },
    skipWaiting: () => {},
    addEventListener: (type, handler) => handlers.set(type, handler),
  };
  vm.runInNewContext(serviceWorkerSource, {
    self,
    caches,
    fetch: (...args) => fetchRequest(...args),
    URL,
    Request,
    Response,
  });
  return {
    setFetch: (fetcher) => { fetchRequest = fetcher; },
    async dispatch(type, event) {
      handlers.get(type)(event);
      await Promise.all(event.pending ?? []);
    },
    caches,
  };
}

function lifecycleEvent() {
  return { pending: [], waitUntil(promise) { this.pending.push(promise); } };
}

describe('offline scorecard service worker', () => {
  it('caches the app shell on install and the latest match response online', async () => {
    const worker = makeServiceWorker();
    await worker.dispatch('install', lifecycleEvent());
    const event = {
      request: new Request('https://krikbuzz.test/api/matches'),
      respondWith(promise) { this.response = promise; },
    };
    await worker.dispatch('fetch', event);
    const response = await event.response;
    assert.deepEqual((await response.json()).matches.map((match) => match.id), ['demo']);
    assert.deepEqual(await worker.caches.keys(), ['krikbuzz-shell-v3', 'krikbuzz-score-v1']);
  });

  it('returns the last saved match response when the network is offline', async () => {
    const worker = makeServiceWorker();
    await worker.dispatch('install', lifecycleEvent());
    const onlineEvent = {
      request: new Request('https://krikbuzz.test/api/matches'),
      respondWith(promise) { this.response = promise; },
    };
    await worker.dispatch('fetch', onlineEvent);
    await onlineEvent.response;

    worker.setFetch(async () => { throw new Error('network unavailable'); });
    const offlineEvent = {
      request: new Request('https://krikbuzz.test/api/matches'),
      respondWith(promise) { this.response = promise; },
    };
    await worker.dispatch('fetch', offlineEvent);
    const response = await offlineEvent.response;
    assert.deepEqual((await response.json()).matches.map((match) => match.id), ['demo']);
  });

  it('never serves a cached stale leaderboard after new predictions', async () => {
    const worker = makeServiceWorker();
    await worker.dispatch('install', lifecycleEvent());
    const cache = await worker.caches.open('krikbuzz-shell-v3');
    await cache.put('https://krikbuzz.test/api/matches/demo/leaderboard', new Response(JSON.stringify({ leaderboard: [] })));
    let fetchCount = 0;
    worker.setFetch(async () => {
      fetchCount += 1;
      return new Response(JSON.stringify({ leaderboard: [{ userId: `user-${fetchCount}`, points: 0 }] }), {
        headers: { 'Content-Type': 'application/json' },
      });
    });

    for (let index = 1; index <= 2; index += 1) {
      const event = {
        request: new Request('https://krikbuzz.test/api/matches/demo/leaderboard'),
        respondWith(promise) { this.response = promise; },
      };
      await worker.dispatch('fetch', event);
      const data = await (await event.response).json();
      assert.equal(data.leaderboard[0].userId, `user-${index}`);
    }
    assert.equal(fetchCount, 2);
  });

  it('uses Vite network files directly instead of stale PWA cache in development', async () => {
    const worker = makeServiceWorker({ origin: 'http://localhost:5173', hostname: 'localhost', port: '5173' });
    await worker.dispatch('install', lifecycleEvent());
    const cache = await worker.caches.open('krikbuzz-shell-v3');
    await cache.put('http://localhost:5173/src/App.jsx', new Response('stale module'));
    worker.setFetch(async () => new Response('fresh module'));

    const event = {
      request: new Request('http://localhost:5173/src/App.jsx'),
      respondWith(promise) { this.response = promise; },
    };
    await worker.dispatch('fetch', event);
    assert.equal(await (await event.response).text(), 'fresh module');
  });
});
