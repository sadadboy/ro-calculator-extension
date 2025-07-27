// content.js - 노점 데이터 수집 스크립트

console.log('🟢 Content Script 로딩됨:', window.location.href);

class ROShopParser {
    constructor() {
        this.shops = [];
        this.setupMessageListener();
    }

    // 메시지 리스너 설정
    setupMessageListener() {
        console.log('📬 Content Script: 메시지 리스너 설정됨');
        
        chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
            console.log('📨 Content Script: 메시지 수신:', request);
            
            // ping 응답 (준비 확인용)
            if (request.action === 'ping') {
                sendResponse({success: true, message: 'Content Script Ready'});
                return true;
            }
            
            if (request.action === 'parseShopData') {
                const targetItemName = request.targetItemName || null;
                console.log('🔍 Content Script: 파싱 시작 for', targetItemName);
                
                this.parseCurrentPage(targetItemName)
                    .then(data => {
                        console.log('✅ Content Script: 파싱 성공', data);
                        sendResponse({success: true, data: data});
                    })
                    .catch(error => {
                        console.error('❌ Content Script: 파싱 실패', error);
                        sendResponse({success: false, error: error.message});
                    });
                return true; // 비동기 응답을 위해 필요
            }
        });
    }

    // 현재 페이지의 노점 데이터 파싱
    async parseCurrentPage(targetItemName = null) {
        try {
            // 페이지 로딩 완료 대기
            await this.waitForPageLoad();
            
            // 검색 결과 테이블 찾기
            const tableRows = document.querySelectorAll('table tr');
            console.log(`📊 테이블 행 수: ${tableRows.length}`);
            
            const allShops = []; // 원본 데이터 (필터링 전)
            const filteredShops = []; // 필터링된 데이터

            for (let i = 1; i < tableRows.length; i++) { // 헤더 제외
                const row = tableRows[i];
                const shopData = this.parseShopRow(row);
                
                if (shopData) {
                    allShops.push(shopData);
                    
                    // 필터링 적용 - 정확한 매치만
                    if (this.shouldIncludeItem(shopData.itemName, targetItemName)) {
                        filteredShops.push(shopData);
                        console.log(`✅ 매치된 아이템: "${shopData.itemName}"`);
                    }
                }
            }

            // 단가 기준으로 정렬 (낮은 가격부터) - 🔥 price 사용
            filteredShops.sort((a, b) => a.price - b.price);

            console.log(`파싱 완료: 원본 ${allShops.length}개, 필터링 후 ${filteredShops.length}개`);
            console.log('필터링된 아이템들:', filteredShops.map(shop => shop.itemName));

            return {
                shops: filteredShops,
                originalCount: allShops.length,
                totalCount: filteredShops.length,
                timestamp: new Date().toISOString(),
                url: window.location.href
            };

        } catch (error) {
            console.error('파싱 오류:', error);
            throw error;
        }
    }

    // 페이지 로딩 완료 대기
    async waitForPageLoad() {
        return new Promise((resolve) => {
            if (document.readyState === 'complete') {
                setTimeout(resolve, 500); // 추가 대기
            } else {
                window.addEventListener('load', () => {
                    setTimeout(resolve, 500);
                });
            }
        });
    }

    // 개별 노점 행 파싱
    parseShopRow(row) {
        try {
            const cells = row.querySelectorAll('td');
            if (cells.length < 5) return null;

            // 서버명
            const server = cells[0]?.textContent?.trim();
            if (!server) return null;

            // 아이템 정보
            const itemCell = cells[1];
            const itemImg = itemCell.querySelector('img');
            const itemLink = itemCell.querySelector('a span');
            const itemName = itemImg?.alt || itemLink?.textContent?.trim();
            
            if (!itemName) return null;
            
            const itemImage = itemImg?.src;
            
            // 수량
            const quantityText = cells[2]?.textContent?.trim();
            const quantity = parseInt(quantityText) || 0;
            if (quantity <= 0) return null;

            // 가격
            const priceElement = cells[3]?.querySelector('.priceLv6, .price span, .price');
            let priceText = priceElement?.textContent?.trim() || '';
            
            // 쉼표 제거하고 숫자만 추출
            priceText = priceText.replace(/[,\s]/g, '');
            const price = parseInt(priceText) || 0;
            if (price <= 0) return null;

            // 노점 타입 및 정보
            const shopCell = cells[4];
            
            // 🔥 shopType 구별 로직 개선
            let shopType = 'unknown';
            
            console.log(`🏪 노점 타입 디버깅 for "${itemName}":`);
            console.log(`  shopCell.className:`, shopCell?.className);
            console.log(`  shopCell.innerHTML:`, shopCell?.innerHTML);
            
            // 여러 방법으로 노점 타입 판별
            const shopName = shopCell?.textContent?.trim() || '알 수 없는 노점';
            
            // 1. 클래스명으로 판별
            if (shopCell && shopCell.classList) {
                if (shopCell.classList.contains('shop')) {
                    if (shopCell.classList.contains('sale')) {
                        shopType = 'sell'; // 판매노점 (우리가 살 수 있는 곳)
                        console.log(`  ✅ 클래스로 판매노점 발견!`);
                    } else if (shopCell.classList.contains('buy')) {
                        shopType = 'buy';  // 구매노점 (우리가 팔 수 있는 곳)
                        console.log(`  ✅ 클래스로 구매노점 발견!`);
                    }
                }
            }
            
            // 2. onclick 속성의 type 파라미터로 판별 (더 확실한 방법)
            const onclickAttr = itemCell.querySelector('a')?.getAttribute('onclick');
            if (onclickAttr && shopType === 'unknown') {
                const matches = onclickAttr.match(/CallItemDealView\(\d+,\d+,'[^']+',([01])\)/);
                if (matches) {
                    const typeParam = parseInt(matches[1]);
                    if (typeParam === 1) {
                        shopType = 'sell'; // 판매노점
                        console.log(`  ✅ onclick으로 판매노점 발견! (type=1)`);
                    } else if (typeParam === 0) {
                        shopType = 'buy';  // 구매노점
                        console.log(`  ✅ onclick으로 구매노점 발견! (type=0)`);
                    }
                }
            }
            
            // 3. 텍스트 내용으로 판별 (마지막 수단)
            if (shopType === 'unknown' && shopName) {
                if (shopName.includes('판매') || shopName.includes('Sale') || shopName.includes('sell')) {
                    shopType = 'sell';
                    console.log(`  ✅ 텍스트로 판매노점 추정!`);
                } else if (shopName.includes('구매') || shopName.includes('Buy') || shopName.includes('buy')) {
                    shopType = 'buy';
                    console.log(`  ✅ 텍스트로 구매노점 추정!`);
                } else {
                    // 기본적으로 판매노점으로 가정 (대부분의 경우)
                    shopType = 'sell';
                    console.log(`  ⚠️ 타입 불명 - 판매노점으로 가정`);
                }
            }
            
            console.log(`  최종 shopType: "${shopType}"`);

            // onclick 속성에서 상세 정보 추출 (이미 위에서 사용했으므로 중복 제거)
            const detailInfo = this.parseOnclickInfo(onclickAttr);

            return {
                server: server,
                itemName: itemName,
                itemImage: itemImage,
                quantity: quantity,
                price: price,
                unitPrice: quantity > 0 ? Math.round(price / quantity) : price,
                shopType: shopType,
                shopName: shopName,
                detailInfo: detailInfo,
                timestamp: new Date().toISOString()
            };

        } catch (error) {
            console.error('행 파싱 오류:', error);
            return null;
        }
    }
    
    // 아이템 포함 여부 결정 - 정확한 매치만
    shouldIncludeItem(itemName, targetItemName) {
        if (!targetItemName || !itemName) {
            return false; // 필터링 조건이 없으면 제외
        }
        
        // 정확한 매치 체크
        const normalizedItemName = itemName.trim();
        const normalizedTargetName = targetItemName.trim();
        
        console.log(`🔍 필터링 검사: "${normalizedItemName}" === "${normalizedTargetName}"`);
        
        const matches = normalizedItemName === normalizedTargetName;
        
        if (matches) {
            console.log(`✅ 정확한 매치: "${itemName}"`);
        } else {
            console.log(`❌ 매치 안됨: "${itemName}" (찾는 것: "${targetItemName}")`);
        }
        
        return matches;
    }

    // onclick 속성에서 상세 정보 추출
    parseOnclickInfo(onclickStr) {
        if (!onclickStr) return null;

        try {
            // CallItemDealView(129,2023,'7531283565091841358',1) 형태 파싱
            const matches = onclickStr.match(/CallItemDealView\((\d+),(\d+),'([^']+)',(\d+)\)/);
            if (matches) {
                return {
                    serverId: parseInt(matches[1]),
                    categoryId: parseInt(matches[2]),
                    dealId: matches[3],
                    type: parseInt(matches[4])
                };
            }
        } catch (error) {
            console.error('onclick 파싱 오류:', error);
        }
        
        return null;
    }

    // 특정 아이템 검색 URL 생성
    static generateSearchUrl(serverID, itemName, page = 1) {
        const encodedItemName = encodeURIComponent(itemName);
        return `https://ro.gnjoy.com/itemDeal/itemDealList.asp?svrID=${serverID}&itemFullName=${encodedItemName}&itemOrder=&inclusion=&curpage=${page}`;
    }

    // 검색 페이지로 이동하여 데이터 수집
    static async searchItem(serverID, itemName, maxPages = 3) {
        return new Promise((resolve, reject) => {
            // 백그라운드 스크립트에 검색 요청
            chrome.runtime.sendMessage({
                action: 'searchShopData',
                serverId: serverID,
                itemName: itemName,
                maxPages: maxPages
            }, (response) => {
                if (response && response.success) {
                    resolve(response.data);
                } else {
                    reject(new Error(response ? response.error : '알 수 없는 오류'));
                }
            });
        });
    }
}

// 페이지 로드 완료 후 파서 인스턴스 생성
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
        new ROShopParser();
    });
} else {
    new ROShopParser();
}

// 디버깅용 전역 함수
window.roParser = new ROShopParser();