const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { launchExtension, EXTENSION_PATH } = require('./helpers/extension');

const MATERIAL = '엘루니움';
const SAVED_SEARCH = {
  serverID: '129',
  targetItem: '테스트 아이템',
  quantity: 1,
  craftCost: 0,
  materials: [{ name: MATERIAL, count: 2 }],
};

function shop(overrides = {}) {
  return { server: '바포메트', itemName: MATERIAL, quantity: 5, price: 1000, shopName: '정상 노점', ...overrides };
}

async function runSearch(page) {
  await page.click('#searchBtn');
  await page.waitForSelector('#results:not(.hidden)', { timeout: 60000 });
}

test('저장된 데이터가 없으면 재료 목록이 비어 있다 (예시 데이터 미주입)', async () => {
  const ext = await launchExtension();
  try {
    const page = await ext.openPanel();
    await page.waitForTimeout(500);
    assert.equal(await page.locator('.material-item').count(), 0);
    assert.equal(await page.inputValue('#targetItem'), '');
  } finally {
    await ext.close();
  }
});

test('저장된 재료가 화면에 복원된다', async () => {
  const ext = await launchExtension();
  try {
    await ext.setStorage({ lastSearch: SAVED_SEARCH });
    const page = await ext.openPanel();
    await page.waitForSelector('.material-item');
    assert.equal(await page.locator('.material-item').count(), 1);
    assert.equal(await page.locator('.material-name').first().textContent(), MATERIAL);
  } finally {
    await ext.close();
  }
});

test('Ctrl+Shift+H를 눌러도 사용자 히스토리가 덮어써지지 않는다', async () => {
  const ext = await launchExtension();
  try {
    const history = [{ ...SAVED_SEARCH, id: 'mine', searchedAt: new Date().toISOString() }];
    await ext.setStorage({ searchHistory: history });
    const page = await ext.openPanel();
    await page.keyboard.press('Control+Shift+H');
    await page.waitForTimeout(500);
    const { searchHistory } = await ext.getStorage(['searchHistory']);
    assert.deepEqual(searchHistory.map((h) => h.id), ['mine']);
  } finally {
    await ext.close();
  }
});

test('iframe이 있는 페이지에서도 노점을 찾아 비용을 계산한다', async () => {
  const ext = await launchExtension({ shops: [shop()] });
  try {
    await ext.setStorage({ lastSearch: SAVED_SEARCH });
    const page = await ext.openPanel();
    await runSearch(page);
    const result = await page.locator('#detailResults').textContent();
    assert.doesNotMatch(result, /판매 노점을 찾을 수 없습니다/);
    assert.match(result, /정상 노점/);
  } finally {
    await ext.close();
  }
});

test('노점 이름에 포함된 HTML은 태그가 아닌 글자로 표시된다', async () => {
  const injected = '<b id="injected">가짜</b>';
  const ext = await launchExtension({ shops: [shop({ shopName: injected.replace(/</g, '&lt;').replace(/>/g, '&gt;') })] });
  try {
    await ext.setStorage({ lastSearch: SAVED_SEARCH });
    const page = await ext.openPanel();
    await runSearch(page);
    assert.equal(await page.locator('#injected').count(), 0);
    assert.match(await page.locator('.shop-name').first().textContent(), /<b id="injected">/);
  } finally {
    await ext.close();
  }
});

test('확장 아이콘은 팝업 대신 사이드 패널을 연다', async () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(EXTENSION_PATH, 'manifest.json'), 'utf8'));
  assert.equal(manifest.action.default_popup, undefined);
  assert.equal(manifest.side_panel?.default_path, 'popup.html');

  const ext = await launchExtension();
  try {
    const behavior = await ext.worker.evaluate(() => chrome.sidePanel.getPanelBehavior());
    assert.equal(behavior.openPanelOnActionClick, true);
  } finally {
    await ext.close();
  }
});

test('가격은 개당 가격으로 보고, 싼 노점부터 나눠 사서 총비용을 계산한다', async () => {
  // 묶음 총액으로 잘못 해석하면 A(10개, 300)가 개당 30으로 더 싸 보인다
  const shops = [
    shop({ shopName: 'A 노점', quantity: 10, price: 300 }),
    shop({ shopName: 'B 노점', quantity: 1, price: 100 }),
  ];
  const ext = await launchExtension({ shops });
  try {
    await ext.setStorage({ lastSearch: SAVED_SEARCH }); // 엘루니움 2개 필요
    const page = await ext.openPanel();
    await runSearch(page);
    const purchases = await page.locator('.shop-item .shop-name').allTextContents();
    assert.deepEqual(purchases.map((s) => s.trim()), ['B 노점', 'A 노점']);
    assert.match(await page.locator('.total-cost').textContent(), /400/);
  } finally {
    await ext.close();
  }
});
