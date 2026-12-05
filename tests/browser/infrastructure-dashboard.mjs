import assert from 'node:assert/strict';

const site = process.env.TEST_SITE_URL ?? 'http://127.0.0.1:5699/offensive-ai-intel/';
const cdp = process.env.TEST_CDP_URL ?? 'http://127.0.0.1:9224';
const { webSocketDebuggerUrl } = await (await fetch(new URL('/json/version', cdp))).json();
const socket = new WebSocket(webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  socket.onopen = resolve;
  socket.onerror = reject;
});
const pending = new Map();
const requests = [];
let id = 0;
socket.onmessage = ({ data }) => {
  const message = JSON.parse(data);
  if (message.method === 'Network.requestWillBeSent') requests.push(message.params.request.url);
  const callback = pending.get(message.id);
  if (callback) {
    pending.delete(message.id);
    callback(message);
  }
};
const call = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
  pending.set(++id, ({ error, result }) => error ? reject(new Error(error.message)) : resolve(result));
  socket.send(JSON.stringify({ id, method, params, sessionId }));
});
const contexts = [];
const infraURL = new URL('dashboard/infrastructure/', site);

async function createSession() {
  const { browserContextId } = await call('Target.createBrowserContext');
  contexts.push(browserContextId);
  const { targetId } = await call('Target.createTarget', { url: 'about:blank', browserContextId });
  const { sessionId } = await call('Target.attachToTarget', { targetId, flatten: true });
  await call('Network.enable', {}, sessionId);
  await call('Network.setBlockedURLs', { urls: ['*://offensive.agency/*', '*://*.offensive.agency/*'] }, sessionId);
  return sessionId;
}

async function read(sessionId, expression) {
  const response = await call('Runtime.evaluate', { expression, returnByValue: true }, sessionId);
  if (response.exceptionDetails) throw new Error(response.exceptionDetails.text);
  return response.result.value;
}
async function wait(sessionId, expression) {
  for (let tries = 0; tries < 100; tries++) {
    if (await read(sessionId, expression)) return;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`Timed out waiting for ${expression}`);
}

try {
  const first = await createSession();
  await call('Page.navigate', { url: site }, first);
  await wait(first, 'document.querySelector("[data-dashboard]")');
  assert.equal(await read(first, 'Boolean(document.getElementById("infra-dashboard-data"))'), false);
  await read(first, `document.querySelector('nav[aria-label="Dashboard views"] a[data-view="infrastructure"]').click()`);
  await wait(first, 'document.querySelector("[data-infra-filters]:not([hidden])")');
  await wait(first, 'document.querySelector(".infra-kpi strong")?.textContent !== "—"');
  await read(first, `(() => {
    const select = document.querySelector('[name=framework]');
    select.value = 'artex';
    select.dispatchEvent(new Event('input', { bubbles: true }));
    document.querySelector('[data-infra-chart=trends]').scrollIntoView();
  })()`);
  await wait(first, 'location.search.includes("framework=artex") && document.querySelector("[data-infra-chart=trends] svg")');
  await call('Page.reload', {}, first);
  await wait(first, 'document.querySelector("[name=framework]")?.value === "artex"');
  const second = await createSession();
  await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 840, deviceScaleFactor: 1, mobile: true }, second);
  await call('Page.navigate', { url: infraURL.href }, second);
  await wait(second, 'document.querySelector("[data-infra-filters]:not([hidden])") && innerWidth === 390');
  assert(await read(second, 'document.documentElement.scrollWidth <= innerWidth'));
  assert(!requests.some((request) => /^https?:\/\/(?:[^/]+\.)?offensive\.agency\//i.test(request)));
  console.log('Passed opening, filtering, chart rendering, refresh and independent sessions with offensive.agency blocked.');
} finally {
  for (const browserContextId of contexts) await call('Target.disposeBrowserContext', { browserContextId });
  socket.close();
}
