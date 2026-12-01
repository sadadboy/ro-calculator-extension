// 확장을 실제 Chromium에 설치하고, ro.gnjoy.com 접속을 로컬 HTTPS 테스트 서버로 돌린다.
// (확장이 chrome.tabs.create로 연 탭은 Playwright의 route 가로채기를 거치지 않아 서버 방식을 쓴다.)
const fs = require('node:fs');
const https = require('node:https');
const path = require('node:path');
const { chromium } = require('playwright');
const { renderDealListPage, renderBlankPage } = require('./fixture');

const EXTENSION_PATH = path.resolve(__dirname, '..', '..');
const FIXTURES = path.join(__dirname, '..', 'fixtures');

function startFakeMarket(shops) {
  const server = https.createServer(
    {
      key: fs.readFileSync(path.join(FIXTURES, 'test-only-key.pem')),
      cert: fs.readFileSync(path.join(FIXTURES, 'test-only-cert.pem')),
    },
    (req, res) => {
      const url = new URL(req.url, 'https://ro.gnjoy.com');
      // 실제 사이트처럼 1페이지에만 결과가 있고, 그 뒤 페이지는 빈 목록을 돌려준다
      const pageShops = url.searchParams.get('curpage') === '1' ? shops : [];
      const html = url.pathname.endsWith('itemDealList.asp') ? renderDealListPage(pageShops) : renderBlankPage();
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(html);
    },
  );
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

async function launchExtension({ shops = [] } = {}) {
  const market = await startFakeMarket(shops);
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    headless: true,
    args: [
      `--disable-extensions-except=${EXTENSION_PATH}`,
      `--load-extension=${EXTENSION_PATH}`,
      `--host-resolver-rules=MAP ro.gnjoy.com:443 127.0.0.1:${market.address().port}`,
      '--ignore-certificate-errors',
      '--no-proxy-server',
    ],
  });

  let [worker] = context.serviceWorkers();
  if (!worker) worker = await context.waitForEvent('serviceworker');
  const extensionId = new URL(worker.url()).host;

  // onInstalled의 저장소 초기화가 끝난 뒤에 테스트 데이터를 넣어야 덮어써지지 않는다
  await worker.evaluate(async () => {
    for (;;) {
      const { searchHistory, favorites } = await chrome.storage.local.get(['searchHistory', 'favorites']);
      if (searchHistory && favorites) return;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  });

  return {
    context,
    worker,
    extensionId,
    setStorage: (data) => worker.evaluate((d) => chrome.storage.local.set(d), data),
    getStorage: (keys) => worker.evaluate((k) => chrome.storage.local.get(k), keys),
    async openPanel() {
      const page = await context.newPage();
      page.on('dialog', (dialog) => dialog.accept());
      await page.goto(`chrome-extension://${extensionId}/popup.html`);
      return page;
    },
    async close() {
      await context.close();
      await new Promise((resolve) => market.close(resolve));
    },
  };
}

module.exports = { launchExtension, EXTENSION_PATH };
