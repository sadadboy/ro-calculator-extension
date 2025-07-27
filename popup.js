// popup.js - 완전한 RO 조합 계산기 (수정된 버전)

console.log('🟢 popup.js 로딩 시작!');

$(document).ready(function() {
    console.log('🟢 jQuery ready 실행!');
    try {
        const app = new ROCalculatorApp();
        console.log('🟢 ROCalculatorApp 생성 성공!');
        app.init();
        console.log('🟢 app.init() 완료!');
        
        // 전역에서 접근 가능하도록 설정
        window.app = app;
    } catch (error) {
        console.error('🚨 popup.js 오류:', error);
    }
});

class ROCalculatorApp {
    constructor() {
        console.log('🟢 ROCalculatorApp constructor 시작!');
        this.materials = [];
        this.searchResults = {};
        this.isSearching = false;
        console.log('🟢 ROCalculatorApp constructor 완료!');
    }

    init() {
        console.log('🟢 init() 시작!');
        try {
            this.setupEventListeners();
            console.log('🟢 setupEventListeners() 완료!');
            
            this.loadSavedData();
            console.log('🟢 loadSavedData() 완료!');
            
            this.setupExampleData();
            console.log('🟢 setupExampleData() 완료!');
            
            console.log('🟢 init() 전체 완료!');
        } catch (error) {
            console.error('🚨 init() 오류:', error);
        }
    }

    // 이벤트 리스너 설정
    setupEventListeners() {
        // 재료 추가 버튼
        $('#addMaterialBtn').click(() => this.showMaterialModal());
        
        // 모달 관련
        $('#closeModal, #cancelModal').click(() => this.hideMaterialModal());
        $('#addMaterial').click(() => this.addMaterial());
        
        // 재료 추가 폼에서 엔터키 처리
        $('#materialName, #materialCount').keypress((e) => {
            if (e.which === 13) this.addMaterial();
        });
        
        // 검색 버튼
        $('#searchBtn').click(() => this.performSearch());
        
        // 즐겨찾기 버튼
        $('#favoriteBtn').click(() => this.showFavorites());
        
        // 히스토리 버튼
        $('#historyBtn').click(() => this.showHistory());
        
        // 즐겨찾기 저장 버튼
        $('#saveFavoriteBtn').click(() => this.saveFavorite());
        
        // 결과 버튼들
        $('#copyListBtn').click(() => this.copyShoppingList());
        $('#refreshBtn').click(() => this.performSearch());
        
        // 모달 외부 클릭 시 닫기
        $('#materialModal').click((e) => {
            if (e.target.id === 'materialModal') {
                this.hideMaterialModal();
            }
        });
        
        // 즐겨찾기 모달
        $('#closeFavoriteModal, #closeFavoriteModal2').click(() => this.hideFavoriteModal());
        $('#favoriteModal').click((e) => {
            if (e.target.id === 'favoriteModal') {
                this.hideFavoriteModal();
            }
        });
        
        // 히스토리 모달
        $('#closeHistoryModal, #closeHistoryModal2').click(() => this.hideHistoryModal());
        $('#clearHistory').click(() => this.clearHistory());
        $('#historyModal').click((e) => {
            if (e.target.id === 'historyModal') {
                this.hideHistoryModal();
            }
        });
        
        // 템플릿 버튼
        $('#templatesBtn').click(() => this.showTemplates());
        
        // 템플릿 모달
        $('#closeTemplatesModal, #closeTemplatesModal2').click(() => this.hideTemplatesModal());
        $('#templatesModal').click((e) => {
            if (e.target.id === 'templatesModal') {
                this.hideTemplatesModal();
            }
        });
        
        // 디버깅용 테스트 버튼 (개발 중에만 활성화)
        if (window.location.hostname === 'localhost' || window.location.protocol === 'chrome-extension:') {
            // 테스트 히스토리 생성 (Ctrl+Shift+H)
            $(document).keydown((e) => {
                if (e.ctrlKey && e.shiftKey && e.which === 72) { // Ctrl+Shift+H
                    this.createTestHistory();
                }
            });
        }
    }

    // 저장된 데이터 로드
    loadSavedData() {
        chrome.storage.local.get(['lastSearch'], (result) => {
            if (result.lastSearch) {
                const data = result.lastSearch;
                $('#serverSelect').val(data.serverID || '129');
                $('#targetItem').val(data.targetItem || '');
                $('#quantity').val(data.quantity || 1);
                $('#craftCost').val(data.craftCost || 0);
                
                if (data.materials && data.materials.length > 0) {
                    this.materials = data.materials;
                    this.renderMaterialsList();
                }
            }
        });
    }

    // 개발용 예시 데이터
    setupExampleData() {
        if (this.materials.length === 0) {
            $('#targetItem').val('시공의 마력 룬');
            $('#quantity').val('16');
            $('#craftCost').val('50000');
            
            this.materials = [
                { name: '심연의 마력 룬', count: 5 },
                { name: '응고된 마력', count: 15 },
                { name: '오염된 마력', count: 10 },
                { name: '시간의 마력', count: 3 }
            ];
            
            this.renderMaterialsList();
        }
    }

    // 재료 추가 모달 표시
    showMaterialModal() {
        $('#materialName').val('');
        $('#materialCount').val('1');
        $('#materialModal').removeClass('hidden');
        $('#materialName').focus();
    }

    // 재료 추가 모달 숨기기
    hideMaterialModal() {
        $('#materialModal').addClass('hidden');
    }

    // 재료 추가
    addMaterial() {
        const name = $('#materialName').val().trim();
        const count = parseInt($('#materialCount').val()) || 1;
        
        if (!name) {
            alert('재료명을 입력해주세요.');
            return;
        }
        
        // 중복 체크
        const exists = this.materials.some(m => m.name === name);
        if (exists) {
            alert('이미 추가된 재료입니다.');
            return;
        }
        
        this.materials.push({ name, count });
        this.renderMaterialsList();
        this.hideMaterialModal();
        this.saveCurrentData();
    }

    // 재료 제거
    removeMaterial(index) {
        this.materials.splice(index, 1);
        this.renderMaterialsList();
        this.saveCurrentData();
    }

    // 재료 목록 렌더링
    renderMaterialsList() {
        const $list = $('#materialsList');
        $list.empty();
        
        this.materials.forEach((material, index) => {
            const $item = $(`
                <div class="material-item">
                    <div class="material-info">
                        <div class="material-name">${material.name}</div>
                        <div class="material-count">개당 ${material.count.toLocaleString()}개 필요</div>
                    </div>
                    <button class="remove-material" data-index="${index}">×</button>
                </div>
            `);
            
            $list.append($item);
        });
        
        // 제거 버튼 이벤트
        $('.remove-material').click((e) => {
            const index = parseInt($(e.target).data('index'));
            this.removeMaterial(index);
        });
    }

    // 🔥 수정된 검색 수행
    async performSearch() {
        if (this.isSearching) return;
        
        const serverID = $('#serverSelect').val();
        const targetItem = $('#targetItem').val().trim();
        const quantity = parseInt($('#quantity').val()) || 1;
        const craftCost = parseInt($('#craftCost').val()) || 0;
        
        if (!targetItem) {
            alert('목표 아이템을 입력해주세요.');
            return;
        }
        
        if (this.materials.length === 0) {
            alert('필요 재료를 추가해주세요.');
            return;
        }
        
        this.isSearching = true;
        this.showLoading();
        this.hideResults();
        
        try {
            console.log('🔍 검색 시작!');
            
            // 검색 데이터 준비
            const searchData = {
                serverID,
                targetItem,
                quantity,
                craftCost,
                materials: this.materials
            };
            
            // 히스토리에 저장
            await this.saveToHistory(searchData);
            
            // 각 재료별 검색
            const results = {};
            
            for (let i = 0; i < this.materials.length; i++) {
                const material = this.materials[i];
                const needQuantity = material.count * quantity;
                
                console.log(`🔍 ${i + 1}/${this.materials.length}: ${material.name} 검색 중...`);
                this.updateLoadingText(`${material.name} 검색 중... (${i + 1}/${this.materials.length})`);
                
                try {
                    const result = await this.searchMaterial(serverID, material.name);
                    
                    if (result.shops && result.shops.length > 0) {
                        results[material.name] = {
                            ...result,
                            needQuantity: needQuantity,
                            materialCount: material.count
                        };
                        
                        console.log(`✅ ${material.name}: ${result.shops.length}개 노점 발견`);
                    } else {
                        console.log(`❌ ${material.name}: 검색 결과 없음`);
                        // 빈 결과도 추가
                        results[material.name] = {
                            shops: [],
                            needQuantity: needQuantity,
                            materialCount: material.count
                        };
                    }
                } catch (error) {
                    console.error(`🚨 ${material.name} 검색 오류:`, error);
                    results[material.name] = {
                        shops: [],
                        needQuantity: needQuantity,
                        materialCount: material.count,
                        error: error.message
                    };
                }
                
                // 검색 간격 (서버 부하 방지)
                if (i < this.materials.length - 1) {
                    await this.delay(2000);
                }
            }
            
            console.log('🔍 모든 재료 검색 완료:', results);
            
            this.searchResults = results;
            this.calculateOptimalPurchase(craftCost, quantity);
            this.showResults();
            this.saveCurrentData();
            
            console.log('✅ 검색 및 계산 완료!');
            
        } catch (error) {
            console.error('🚨 검색 오류:', error);
            alert('검색 중 오류가 발생했습니다: ' + error.message);
        } finally {
            this.hideLoading();
            this.isSearching = false;
        }
    }

    // 🔥 수정된 개별 재료 검색 (정확한 이름 매칭 + 판매노점만 + 서버 필터링)
    searchMaterial(serverID, itemName) {
        console.log(`🔍 검색 시작: ${itemName} (서버: ${serverID})`);
        
        return new Promise((resolve, reject) => {
            const searchUrl = this.generateSearchUrl(serverID, itemName);
            console.log(`🌍 검색 URL: ${searchUrl}`);
            
            chrome.runtime.sendMessage({
                action: 'searchShopData',
                url: searchUrl,
                itemName: itemName,
                serverID: serverID, // 🔥 서버ID 명시적 전달
                maxPages: 3
            }, (response) => {
                console.log(`📊 ${itemName} 검색 응답:`, response);
                
                if (response && response.success) {
                    const allShops = response.data.shops || [];
                    console.log(`📊 ${itemName} 전체 노점: ${allShops.length}개`);
                    
                    // 🔥 강화된 서버 필터링
                    const serverFilteredShops = allShops.filter(shop => {
                        const shopServer = shop.server ? shop.server.trim() : '';
                        const targetServer = this.getServerName(serverID);
                        
                        // 서버명 정규화 후 비교
                        const normalizedShopServer = this.normalizeServerName(shopServer);
                        const normalizedTargetServer = this.normalizeServerName(targetServer);
                        
                        // 전체 서버 선택 시 모든 서버 포함
                        if (serverID === '' || targetServer === '전체') {
                            console.log(`ℹ️ 전체 서버 모드 - "${shopServer}" 포함`);
                            return true;
                        }
                        
                        const matches = normalizedShopServer === normalizedTargetServer;
                        
                        if (!matches) {
                            console.log(`❌ 서버 불일치: "${shopServer}" (정규화: "${normalizedShopServer}") !== "${targetServer}" (정규화: "${normalizedTargetServer}")`);
                        } else {
                            console.log(`✅ 서버 일치: "${shopServer}" = "${targetServer}"`);
                        }
                        
                        return matches;
                    });
                    
                    console.log(`🎯 ${itemName} 서버 필터링 후: ${serverFilteredShops.length}개`);
                    
                    // 🔥 1. 정확한 아이템명 매칭 (대소문자 구분 없이)
                    const exactMatches = serverFilteredShops.filter(shop => {
                        const shopItemName = (shop.itemName || '').trim().toLowerCase();
                        const targetItemName = itemName.trim().toLowerCase();
                        return shopItemName === targetItemName;
                    });
                    
                    console.log(`🎯 ${itemName} 정확한 매칭: ${exactMatches.length}개`);
                    
                    // 🔥 2. 판매노점만 필터링 (sell)
                    const sellShops = exactMatches.filter(shop => shop.shopType === 'sell');
                    
                    console.log(`🏪 ${itemName} 판매노점: ${sellShops.length}개`);
                    
                    // 🔥 3. 가격순 정렬 (낮은 가격부터) - price 사용
                    sellShops.sort((a, b) => a.price - b.price);
                    
                    if (sellShops.length > 0) {
                        console.log(`💰 ${itemName} 최저가: ${sellShops[0].price.toLocaleString()}제니 (서버: ${sellShops[0].server})`);
                    }
                    
                    resolve({
                        itemName: itemName,
                        shops: sellShops,
                        totalCount: sellShops.length,
                        originalCount: allShops.length,
                        serverFiltered: serverFilteredShops.length,
                        exactMatches: exactMatches.length
                    });
                } else {
                    console.error(`❌ ${itemName} 검색 실패:`, response?.error);
                    reject(new Error(response?.error || '검색 실패'));
                }
            });
        });
    }
    
    // 서버ID를 서버명으로 변환 (추가 매핑 포함)
    getServerName(serverID) {
        const serverMap = {
            '': '전체',
            '129': '바포메트',
            '229': '이그드라실', 
            '529': '다크로드',
            '729': '이프리트'
        };
        return serverMap[serverID] || '알수없음';
    }
    
    // 서버명 정규화 (여러 형태의 서버명 처리)
    normalizeServerName(serverName) {
        if (!serverName) return '';
        
        const normalized = serverName.trim();
        
        // 다양한 형태의 서버명 매핑
        const serverAliases = {
            '바포메트': ['바포메트', 'Baphomet', 'baphomet'],
            '이그드라실': ['이그드라실', 'Yggdrasil', 'yggdrasil'],
            '다크로드': ['다크로드', 'Dark Lord', 'darklord'],
            '이프리트': ['이프리트', 'Ifrit', 'ifrit']
        };
        
        for (const [standardName, aliases] of Object.entries(serverAliases)) {
            if (aliases.some(alias => normalized.toLowerCase().includes(alias.toLowerCase()))) {
                return standardName;
            }
        }
        
        return normalized;
    }

    // 🔥 수정된 최적 구매 계산 (판매노점만 사용)
    calculateOptimalPurchase(craftCost, quantity) {
        console.log('💰 최적 구매 계산 시작');
        
        const totalCraftCost = craftCost * quantity;
        let totalMaterialCost = 0;
        const purchaseList = {};
        
        Object.keys(this.searchResults).forEach(materialName => {
            const data = this.searchResults[materialName];
            const needQuantity = data.needQuantity;
            const shops = data.shops || []; // 이미 판매노점만 필터링됨
            
            console.log(`📊 ${materialName} 계산:`);
            console.log(`  필요 수량: ${needQuantity.toLocaleString()}개`);
            console.log(`  사용 가능 노점: ${shops.length}개`);
            
            if (shops.length === 0) {
                purchaseList[materialName] = {
                    error: '판매 노점을 찾을 수 없습니다.',
                    needQuantity: needQuantity
                };
                console.log(`  ❌ 판매 노점 없음`);
                return;
            }
            
            // 최저가 순으로 구매 계산
            let remainingQuantity = needQuantity;
            let materialCost = 0;
            const purchases = [];
            
            for (const shop of shops) {
                if (remainingQuantity <= 0) break;
                
                const buyQuantity = Math.min(remainingQuantity, shop.quantity);
                const cost = shop.price * buyQuantity; // 🔥 price 사용 (전체 가격)
                
                purchases.push({
                    shopName: shop.shopName,
                    quantity: buyQuantity,
                    unitPrice: shop.price, // 🔥 price를 개당 가격으로 사용
                    totalPrice: cost
                });
                
                materialCost += cost;
                remainingQuantity -= buyQuantity;
                
                console.log(`    구매: ${buyQuantity}개 × ${shop.price.toLocaleString()}제니 = ${cost.toLocaleString()}제니`);
            }
            
            purchaseList[materialName] = {
                needQuantity: needQuantity,
                totalCost: materialCost,
                purchases: purchases,
                shortfall: remainingQuantity > 0 ? remainingQuantity : 0
            };
            
            totalMaterialCost += materialCost;
            console.log(`  💰 ${materialName} 총 비용: ${materialCost.toLocaleString()}제니`);
            
            if (remainingQuantity > 0) {
                console.log(`  ⚠️ ${materialName} 부족: ${remainingQuantity}개`);
            }
        });
        
        this.purchaseList = purchaseList;
        this.totalMaterialCost = totalMaterialCost; // 재료비 총합
        this.totalCraftCost = totalCraftCost; // 조합비 총합
        this.totalCost = totalMaterialCost + totalCraftCost;
        this.perItemCost = Math.round(this.totalCost / quantity);
        
        console.log(`💰 최종 계산 결과:`);
        console.log(`  재료 비용: ${totalMaterialCost.toLocaleString()}제니`);
        console.log(`  조합 비용: ${totalCraftCost.toLocaleString()}제니`);
        console.log(`  총 비용: ${this.totalCost.toLocaleString()}제니`);
        console.log(`  개당 비용: ${this.perItemCost.toLocaleString()}제니`);
    }

    // 결과 표시
    showResults() {
        // 총 비용 표시 (세분화)
        $('#totalCost').html(`
            <div class="cost-breakdown">
                <div class="cost-item material-cost-total">
                    🧾 재료비 총합: <span>${this.totalMaterialCost.toLocaleString()}</span> 제니
                </div>
                <div class="cost-item craft-cost-total">
                    🔨 조합비 총합: <span>${this.totalCraftCost.toLocaleString()}</span> 제니
                </div>
                <div class="cost-divider"></div>
                <div class="cost-item total-cost">
                    💰 총 비용: <span>${this.totalCost.toLocaleString()}</span> 제니
                </div>
                <div class="cost-item per-item-cost">
                    📦 개당 비용: <span>${this.perItemCost.toLocaleString()}</span> 제니
                </div>
            </div>
        `);
        
        // 상세 결과 표시
        const $detail = $('#detailResults');
        $detail.empty();
        
        Object.keys(this.purchaseList).forEach(materialName => {
            const data = this.purchaseList[materialName];
            
            // 재료별 상태 확인
            const hasError = !!data.error;
            const hasShortfall = data.shortfall > 0;
            const materialTotalCost = data.totalCost || 0;
            
            // 재료 헤더 생성
            let headerClass = 'material-result';
            let statusIcon = '✅';
            let statusText = '';
            
            if (hasError) {
                headerClass += ' material-error';
                statusIcon = '❌';
                statusText = ` - ${data.error}`;
            } else if (hasShortfall) {
                headerClass += ' material-warning';
                statusIcon = '⚠️';
                statusText = ` - ${data.shortfall.toLocaleString()}개 부족`;
            }
            
            const $materialResult = $(`
                <div class="${headerClass}">
                    <div class="material-result-header">
                        <div class="material-title">
                            ${statusIcon} ${materialName} (${data.needQuantity.toLocaleString()}개 필요)
                            ${statusText}
                        </div>
                        <div class="material-cost">
                            💰 재료비: ${materialTotalCost.toLocaleString()}제니
                        </div>
                    </div>
                </div>
            `);
            
            if (data.purchases && data.purchases.length > 0) {
                data.purchases.forEach(purchase => {
                    const $shopItem = $(`
                        <div class="shop-item">
                            <div class="shop-info">
                                <div class="shop-quantity">${purchase.quantity.toLocaleString()}개 × ${purchase.unitPrice.toLocaleString()}제니</div>
                                <div class="shop-name">${purchase.shopName}</div>
                            </div>
                            <div class="shop-price">${purchase.totalPrice.toLocaleString()}제니</div>
                        </div>
                    `);
                    $materialResult.append($shopItem);
                });
                
                if (data.shortfall > 0) {
                    $materialResult.append(`
                        <div class="shop-item shortage-item">
                            <div class="shop-info">
                                <div class="shop-quantity">⚠️ 부족: ${data.shortfall.toLocaleString()}개</div>
                                <div class="shop-name">추가 검색이나 다른 서버 확인 필요</div>
                            </div>
                            <div class="shop-price">미확인</div>
                        </div>
                    `);
                }
            } else if (hasError) {
                $materialResult.append(`
                    <div class="shop-item error-item">
                        <div class="shop-info">
                            <div class="shop-quantity">❌ 검색 실패</div>
                            <div class="shop-name">${data.error}</div>
                        </div>
                        <div class="shop-price">-</div>
                    </div>
                `);
            }
            
            $detail.append($materialResult);
        });
        
        $('#results').removeClass('hidden');
    }

    // 구매 목록 복사
    copyShoppingList() {
        let text = `=== ${$('#targetItem').val()} ${$('#quantity').val()}개 제작 구매 목록 ===\n\n`;
        
        // 비용 세분화 정보
        text += `🧾 재료비 총합: ${this.totalMaterialCost.toLocaleString()} 제니\n`;
        text += `🔨 조합비 총합: ${this.totalCraftCost.toLocaleString()} 제니\n`;
        text += `${'='.repeat(30)}\n`;
        text += `💰 총 비용: ${this.totalCost.toLocaleString()} 제니\n`;
        text += `📦 개당 비용: ${this.perItemCost.toLocaleString()} 제니\n\n`;
        
        Object.keys(this.purchaseList).forEach(materialName => {
            const data = this.purchaseList[materialName];
            const materialCost = data.totalCost || 0;
            const hasShortfall = data.shortfall > 0;
            const hasError = !!data.error;
            
            // 상태 아이콘 결정
            let statusIcon = '✅';
            if (hasError) statusIcon = '❌';
            else if (hasShortfall) statusIcon = '⚠️';
            
            text += `▶ ${statusIcon} ${materialName} (${data.needQuantity.toLocaleString()}개 필요) - 재료비: ${materialCost.toLocaleString()}제니\n`;
            
            if (data.purchases && data.purchases.length > 0) {
                data.purchases.forEach(purchase => {
                    text += `  - ${purchase.quantity.toLocaleString()}개 × ${purchase.unitPrice.toLocaleString()}제니 = ${purchase.totalPrice.toLocaleString()}제니\n`;
                    text += `    🏪 ${purchase.shopName}\n`;
                });
                
                if (data.shortfall > 0) {
                    text += `  ⚠️ 부족: ${data.shortfall.toLocaleString()}개 (추가 검색 필요)\n`;
                }
            } else if (data.error) {
                text += `  ❌ 검색 실패: ${data.error}\n`;
            }
            
            text += '\n';
        });
        
        text += `\n출력 시간: ${new Date().toLocaleString('ko-KR')}`;
        
        navigator.clipboard.writeText(text).then(() => {
            alert('✅ 구매 목록이 클립보드에 복사되었습니다.');
        }).catch(() => {
            alert('❌ 복사에 실패했습니다.');
        });
    }

    // 즐겨찾기 저장
    saveFavorite() {
        const targetItem = $('#targetItem').val().trim();
        const quantity = parseInt($('#quantity').val()) || 1;
        const craftCost = parseInt($('#craftCost').val()) || 0;
        const serverID = $('#serverSelect').val();
        
        if (!targetItem) {
            alert('목표 아이템을 입력해주세요.');
            return;
        }
        
        if (this.materials.length === 0) {
            alert('필요 재료를 추가해주세요.');
            return;
        }
        
        const favoriteData = {
            serverID,
            targetItem,
            quantity,
            craftCost,
            materials: [...this.materials] // 복사본 생성
        };
        
        chrome.runtime.sendMessage({
            action: 'saveFavorite',
            data: favoriteData
        }, (response) => {
            if (response && response.success) {
                alert('✅ 즐겨찾기에 저장되었습니다!');
            } else {
                alert('❌ ' + (response?.error || '즐겨찾기 저장에 실패했습니다.'));
            }
        });
    }

    // 즐겨찾기 표시
    showFavorites() {
        chrome.runtime.sendMessage({ action: 'getFavorites' }, (response) => {
            if (response && response.success) {
                const favorites = response.data;
                this.renderFavoritesList(favorites);
                $('#favoriteModal').removeClass('hidden');
            } else {
                alert('즐겨찾기를 불러오는데 실패했습니다.');
            }
        });
    }

    // 즐겨찾기 목록 렌더링
    renderFavoritesList(favorites) {
        const $list = $('#favoritesList');
        $list.empty();
        
        if (favorites.length === 0) {
            $list.append('<div class="empty-list">저장된 즐겨찾기가 없습니다.</div>');
            return;
        }
        
        favorites.forEach((fav, index) => {
            const savedDate = new Date(fav.savedAt).toLocaleDateString('ko-KR');
            const serverName = this.getServerName(fav.serverID);
            const materialsPreview = fav.materials.map(m => m.name).slice(0, 3).join(', ');
            const moreCount = fav.materials.length > 3 ? ` 외 ${fav.materials.length - 3}개` : '';
            
            const $item = $(`
                <div class="list-item clickable" data-index="${index}">
                    <div class="list-item-actions">
                        <button class="btn-small-icon btn-load" data-action="load" data-index="${index}">불러오기</button>
                        <button class="btn-small-icon btn-delete" data-action="delete" data-id="${fav.id}">삭제</button>
                    </div>
                    <div class="list-item-header">
                        <div class="list-item-title">${fav.targetItem} (${fav.quantity}개)</div>
                        <div class="list-item-date">${savedDate}</div>
                    </div>
                    <div class="list-item-details">
                        <span class="list-item-server">${serverName}</span>
                        조합비: ${fav.craftCost.toLocaleString()}제니
                    </div>
                    <div class="materials-preview">
                        <strong>재료:</strong> ${materialsPreview}${moreCount}
                    </div>
                </div>
            `);
            
            $list.append($item);
        });
        
        // 이벤트 처리
        $('.list-item').off('click').on('click', (e) => {
            if (!$(e.target).hasClass('btn-small-icon')) {
                const index = parseInt($(e.currentTarget).data('index'));
                this.loadFavorite(favorites[index]);
            }
        });
        
        $('.btn-load').off('click').on('click', (e) => {
            e.stopPropagation();
            const index = parseInt($(e.target).data('index'));
            this.loadFavorite(favorites[index]);
        });
        
        $('.btn-delete').off('click').on('click', (e) => {
            e.stopPropagation();
            const id = $(e.target).data('id');
            this.deleteFavorite(id);
        });
    }

    // 즐겨찾기 불러오기
    loadFavorite(favorite) {
        $('#serverSelect').val(favorite.serverID);
        $('#targetItem').val(favorite.targetItem);
        $('#quantity').val(favorite.quantity);
        $('#craftCost').val(favorite.craftCost);
        
        this.materials = [...favorite.materials];
        this.renderMaterialsList();
        this.saveCurrentData();
        
        this.hideFavoriteModal();
        alert('✅ 즐겨찾기가 불러와졌습니다!');
    }

    // 즐겨찾기 삭제
    deleteFavorite(id) {
        if (!confirm('정말 삭제하시겠습니까?')) return;
        
        chrome.runtime.sendMessage({
            action: 'deleteFavorite',
            id: id
        }, (response) => {
            if (response && response.success) {
                this.showFavorites(); // 목록 새로고침
            } else {
                alert('삭제에 실패했습니다.');
            }
        });
    }

    // 즐겨찾기 모달 숨기기
    hideFavoriteModal() {
        $('#favoriteModal').addClass('hidden');
    }

    // 히스토리 표시
    showHistory() {
        console.log('📋 히스토리 버튼 클릭됨!'); // 디버깅
        
        chrome.runtime.sendMessage({ action: 'getHistory' }, (response) => {
            console.log('📋 히스토리 응답:', response); // 디버깅
            
            if (response && response.success) {
                const history = response.data;
                console.log('📋 히스토리 데이터:', history); // 디버깅
                
                this.renderHistoryList(history);
                $('#historyModal').removeClass('hidden');
                console.log('📋 히스토리 모달 표시 완료!'); // 디버깅
            } else {
                console.error('📋 히스토리 불러오기 실패:', response); // 디버깅
                alert('히스토리를 불러오는데 실패했습니다.');
            }
        });
    }

    // 히스토리 목록 렌더링
    renderHistoryList(history) {
        const $list = $('#historyList');
        $list.empty();
        
        if (history.length === 0) {
            $list.append('<div class="empty-list">검색 히스토리가 없습니다.</div>');
            return;
        }
        
        history.forEach((item, index) => {
            // 날짜 처리 (searchedAt 또는 timestamp)
            let searchDate = '날짜 없음';
            if (item.searchedAt) {
                searchDate = new Date(item.searchedAt).toLocaleDateString('ko-KR');
            } else if (item.timestamp) {
                // timestamp가 객체인 경우와 문자열인 경우 모두 처리
                const timestampValue = typeof item.timestamp === 'object' ? item.timestamp.value || item.timestamp : item.timestamp;
                if (timestampValue) {
                    searchDate = new Date(timestampValue).toLocaleDateString('ko-KR');
                }
            }
            
            // 서버명 처리
            const serverName = this.getServerName(item.serverID || '');
            
            // 목표 아이템명 처리
            const targetItem = item.targetItem || '알수없는 아이템';
            
            // 수량 처리
            const quantity = item.quantity || 1;
            
            // 조합비 처리 (craftCost 또는 totalCost)
            const craftCost = item.craftCost !== undefined ? item.craftCost : (item.totalCost || 0);
            
            // materials가 없는 경우를 처리
            const materials = item.materials || item.details || [];
            const materialsPreview = materials.length > 0 
                ? materials.map(m => m.name || '알수없는재료').slice(0, 3).join(', ')
                : '재료 정보 없음';
            const moreCount = materials.length > 3 ? ` 외 ${materials.length - 3}개` : '';
            
            const $item = $(`
                <div class="list-item clickable" data-index="${index}">
                    <div class="list-item-actions">
                        <button class="btn-small-icon btn-load" data-action="load" data-index="${index}">불러오기</button>
                    </div>
                    <div class="list-item-header">
                        <div class="list-item-title">${targetItem} (${quantity}개)</div>
                        <div class="list-item-date">${searchDate}</div>
                    </div>
                    <div class="list-item-details">
                        <span class="list-item-server">${serverName}</span>
                        조합비: ${craftCost.toLocaleString()}제니
                    </div>
                    <div class="materials-preview">
                        <strong>재료:</strong> ${materialsPreview}${moreCount}
                    </div>
                </div>
            `);
            
            $list.append($item);
        });
        
        // 이벤트 처리
        $('.list-item').off('click').on('click', (e) => {
            if (!$(e.target).hasClass('btn-small-icon')) {
                const index = parseInt($(e.currentTarget).data('index'));
                this.loadHistory(history[index]);
            }
        });
        
        $('.btn-load').off('click').on('click', (e) => {
            e.stopPropagation();
            const index = parseInt($(e.target).data('index'));
            this.loadHistory(history[index]);
        });
    }

    // 히스토리 불러오기
    loadHistory(historyItem) {
        // 서버ID 처리
        $('#serverSelect').val(historyItem.serverID || '129');
        
        // 목표 아이템 처리
        $('#targetItem').val(historyItem.targetItem || '');
        
        // 수량 처리
        $('#quantity').val(historyItem.quantity || 1);
        
        // 조합비 처리 (craftCost 또는 totalCost)
        const craftCost = historyItem.craftCost !== undefined ? historyItem.craftCost : (historyItem.totalCost || 0);
        $('#craftCost').val(craftCost);
        
        // materials가 없는 경우를 처리
        const materials = historyItem.materials || historyItem.details || [];
        this.materials = [...materials];
        this.renderMaterialsList();
        this.saveCurrentData();
        
        this.hideHistoryModal();
        alert('✅ 히스토리가 불러와졌습니다!');
    }

    // 히스토리 전체 삭제
    clearHistory() {
        if (!confirm('모든 검색 히스토리를 삭제하시겠습니까?')) return;
        
        chrome.storage.local.set({ searchHistory: [] }, () => {
            this.showHistory(); // 목록 새로고침
            alert('✅ 모든 히스토리가 삭제되었습니다.');
        });
    }

    // 히스토리 모달 숨기기
    hideHistoryModal() {
        $('#historyModal').addClass('hidden');
    }
    
    // 디버깅용 테스트 히스토리 생성
    createTestHistory() {
        const testHistories = [
            {
                serverID: '129',
                targetItem: '시공의 마력 룬',
                quantity: 16,
                craftCost: 50000,
                materials: [
                    { name: '심연의 마력 룬', count: 5 },
                    { name: '응고된 마력', count: 15 }
                ],
                searchedAt: new Date().toISOString(),
                id: Date.now().toString() + '_1'
            },
            {
                serverID: '229',
                targetItem: '고대의 마력 룬',
                quantity: 8,
                craftCost: 30000,
                materials: [
                    { name: '마력의 결정', count: 3 },
                    { name: '오염된 마력', count: 10 }
                ],
                searchedAt: new Date(Date.now() - 3600000).toISOString(),
                id: Date.now().toString() + '_2'
            },
            {
                serverID: '129',
                targetItem: '시간의 마력 룬',
                quantity: 5,
                craftCost: 25000,
                materials: [
                    { name: '여명의 거울', count: 2 },
                    { name: '아르가나 대장장이의 밤', count: 1 }
                ],
                searchedAt: new Date(Date.now() - 7200000).toISOString(),
                id: Date.now().toString() + '_3'
            }
        ];
        
        chrome.storage.local.set({ searchHistory: testHistories }, () => {
            console.log('🧪 테스트 히스토리 생성 완료!');
            alert('🧪 테스트 히스토리가 생성되었습니다!\n이제 히스토리 버튼을 눌러보세요.');
        });
    }

    // 딜레이 함수
    delay(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    // 히스토리에 저장
    saveToHistory(data) {
        return new Promise((resolve) => {
            chrome.runtime.sendMessage({
                action: 'saveHistory',
                data: data
            }, () => resolve());
        });
    }

    // 현재 데이터 저장
    saveCurrentData() {
        const data = {
            serverID: $('#serverSelect').val(),
            targetItem: $('#targetItem').val(),
            quantity: parseInt($('#quantity').val()) || 1,
            craftCost: parseInt($('#craftCost').val()) || 0,
            materials: this.materials
        };
        
        chrome.storage.local.set({ lastSearch: data });
    }

    // 검색 URL 생성
    generateSearchUrl(serverID, itemName) {
        const encodedItemName = encodeURIComponent(itemName);
        return `https://ro.gnjoy.com/itemDeal/itemDealList.asp?svrID=${serverID}&itemFullName=${encodedItemName}&itemOrder=&inclusion=&curpage=1`;
    }

    // 로딩 표시
    showLoading() {
        $('#loading').removeClass('hidden');
    }

    // 로딩 숨기기
    hideLoading() {
        $('#loading').addClass('hidden');
    }

    // 로딩 텍스트 업데이트
    updateLoadingText(text) {
        $('#loading p').text(text);
    }

    // 결과 숨기기
    hideResults() {
        $('#results').addClass('hidden');
    }
    
    // 템플릿 보이기
    showTemplates() {
        console.log('📜 템플릿 모달 열기');
        
        // 템플릿 데이터 로드
        fetch('recipe-templates.json')
            .then(response => response.json())
            .then(data => {
                this.templates = data.templates;
                this.renderTemplatesCategories();
                $('#templatesModal').removeClass('hidden');
            })
            .catch(error => {
                console.error('템플릿 로드 오류:', error);
                alert('템플릿을 불러오는데 실패했습니다.');
            });
    }
    
    // 템플릿 카테고리 렌더링
    renderTemplatesCategories() {
        // 카테고리 탭 이벤트 설정
        $('.category-tab').off('click').on('click', (e) => {
            const category = $(e.target).data('category');
            
            // 탭 활성화 상태 변경
            $('.category-tab').removeClass('active');
            $(e.target).addClass('active');
            
            // 해당 카테고리 템플릿 표시
            this.renderTemplatesList(category);
        });
        
        // 기본으로 룬나이트룬 표시
        this.renderTemplatesList('룬나이트룬');
    }
    
    // 템플릿 목록 렌더링
    renderTemplatesList(category) {
        const $list = $('#templatesList');
        $list.empty();
        
        const categoryTemplates = this.templates[category];
        if (!categoryTemplates || Object.keys(categoryTemplates).length === 0) {
            $list.append('<div class="empty-list">해당 카테고리에 템플릿이 없습니다.</div>');
            return;
        }
        
        Object.entries(categoryTemplates).forEach(([itemName, template]) => {
            const materialsPreview = template.materials.map(m => `${m.name}(${m.count})`).slice(0, 3).join(', ');
            const moreCount = template.materials.length > 3 ? ` 외 ${template.materials.length - 3}개` : '';
            
            const $item = $(`
                <div class="template-item clickable" data-name="${itemName}" data-category="${category}">
                    <div class="template-header">
                        <div class="template-title">${itemName}</div>
                        <div class="template-quantity">${template.quantity}개</div>
                    </div>
                    <div class="template-details">
                        <span class="template-cost">조합비: ${template.craftCost.toLocaleString()}제니</span>
                    </div>
                    <div class="materials-preview">
                        <strong>재료:</strong> ${materialsPreview}${moreCount}
                    </div>
                </div>
            `);
            
            $list.append($item);
        });
        
        // 클릭 이벤트 처리
        $('.template-item').off('click').on('click', (e) => {
            const $item = $(e.currentTarget);
            const itemName = $item.data('name');
            const category = $item.data('category');
            this.loadTemplate(category, itemName);
        });
    }
    
    // 템플릿 불러오기
    loadTemplate(category, itemName) {
        const template = this.templates[category][itemName];
        if (!template) return;
        
        // 기본 작성 폼에 값 설정
        $('#targetItem').val(itemName);
        $('#quantity').val(template.quantity);
        $('#craftCost').val(template.craftCost);
        
        // 재료 목록 설정
        this.materials = [...template.materials];
        this.renderMaterialsList();
        
        // 현재 데이터 저장
        this.saveCurrentData();
        
        // 모달 닫기
        this.hideTemplatesModal();
        
        alert(`✅ "${itemName}" 템플릿이 불러와졌습니다!`);
    }
    
    // 템플릿 모달 숨기기
    hideTemplatesModal() {
        $('#templatesModal').addClass('hidden');
    }
}
