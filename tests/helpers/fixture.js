// content.js가 파싱하는 아이템거래소 목록 페이지 구조를 재현한다.
// 실제 사이트에는 광고 등 다른 페이지를 담은 iframe이 있을 수 있어 함께 넣는다.

function renderShopRow({ server, itemName, quantity, price, shopName }) {
  return `
    <tr>
      <td>${server}</td>
      <td><a href="#" onclick="CallItemDealView(129,2023,'1234567890',1)"><img src="item.png" alt="${itemName}"><span>${itemName}</span></a></td>
      <td>${quantity}</td>
      <td><span class="price">${price.toLocaleString()}</span></td>
      <td class="shop sale">${shopName}</td>
    </tr>`;
}

function renderDealListPage(shops) {
  return `<!doctype html><html><head><meta charset="utf-8"></head><body>
    <iframe src="https://ro.gnjoy.com/ad/banner.asp"></iframe>
    <table>
      <tr><th>서버</th><th>아이템</th><th>수량</th><th>가격</th><th>노점</th></tr>
      ${shops.map(renderShopRow).join('')}
    </table>
  </body></html>`;
}

function renderBlankPage() {
  return '<!doctype html><html><head><meta charset="utf-8"></head><body>banner</body></html>';
}

module.exports = { renderDealListPage, renderBlankPage };
