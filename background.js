// background.js - 백그라운드 스크립트

console.log('🔧 Background Script 시작');

// 확장 아이콘을 누르면 사이드 패널을 연다 (팝업과 달리 탭을 옮겨도 닫히지 않음)
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true })
    .catch((error) => console.error('❌ 사이드 패널 설정 오류:', error));

// 검색 페이지 안의 iframe(광고 등)이 먼저 빈 결과로 응답하지 않도록 최상위 프레임에만 보낸다
const TOP_FRAME = { frameId: 0 };

// 메시지 리스너
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    console.log('📨 Background: 메시지 수신', request);
    
    if (request.action === 'searchShopData') {
        handleShopSearch(request, sendResponse);
        return true; // 비동기 응답을 위해 필요
    } else if (request.action === 'saveHistory') {
        handleSaveHistory(request, sendResponse);
        return true;
    } else if (request.action === 'getHistory') {
        handleGetHistory(request, sendResponse);
        return true;
    } else if (request.action === 'saveFavorite') {
        handleSaveFavorite(request, sendResponse);
        return true;
    } else if (request.action === 'getFavorites') {
        handleGetFavorites(request, sendResponse);
        return true;
    } else if (request.action === 'deleteFavorite') {
        handleDeleteFavorite(request, sendResponse);
        return true;
    }
});

// 노점 데이터 검색 처리 (다중 페이지 지원)
async function handleShopSearch(request, sendResponse) {
    try {
        const { serverID, itemName, maxPages = 3 } = request;
        console.log(`🔍 다중 페이지 검색 시작: ${itemName} (최대 ${maxPages}페이지)`);
        
        let allShops = [];
        let foundExactMatch = false;
        
        // 여러 페이지 검색
        for (let page = 1; page <= maxPages; page++) {
            console.log(`📄 페이지 ${page} 검색 중...`);
            
            const searchUrl = generateSearchUrl(serverID, itemName, page);
            console.log('🔍 검색 URL:', searchUrl);
            
            try {
                // 새 탭에서 검색 페이지 열기
                const tab = await chrome.tabs.create({ 
                    url: searchUrl, 
                    active: false 
                });
                
                // 페이지 로딩 완료 대기
                await waitForTabComplete(tab.id);
                
                // Content Script가 준비되었는지 확인
                let isContentScriptReady = false;
                for (let i = 0; i < 5; i++) { // 최대 5번 시도
                    try {
                        await chrome.tabs.sendMessage(tab.id, { action: 'ping' }, TOP_FRAME);
                        isContentScriptReady = true;
                        break;
                    } catch (e) {
                        console.log(`⏰ Content Script 대기 중... (${i + 1}/5)`);
                        await new Promise(resolve => setTimeout(resolve, 1000)); // 1초 대기
                    }
                }
                
                if (!isContentScriptReady) {
                    console.error(`❌ 페이지 ${page} Content Script가 준비되지 않음`);
                    try {
                        await chrome.tabs.remove(tab.id);
                    } catch (removeError) {
                        console.error('탭 제거 오류:', removeError);
                    }
                    continue;
                }
                
                // Content Script에 파싱 요청
                let result;
                try {
                    result = await chrome.tabs.sendMessage(tab.id, {
                        action: 'parseShopData',
                        targetItemName: itemName
                    }, TOP_FRAME);
                } catch (sendError) {
                    console.error(`❌ 페이지 ${page} content script 통신 오류:`, sendError);
                    // 탭 닫기
                    try {
                        await chrome.tabs.remove(tab.id);
                    } catch (removeError) {
                        console.error('탭 제거 오류:', removeError);
                    }
                    
                    // Service Worker 오류일 경우 다음 페이지로 계속
                    if (sendError.message.includes('No SW') || sendError.message.includes('Could not establish connection')) {
                        console.log(`⚠️ 페이지 ${page} 건너뛰고 계속...`);
                        continue;
                    }
                    // 다른 오류의 경우 중단
                    throw sendError;
                }
                
                // 탭 닫기
                try {
                    await chrome.tabs.remove(tab.id);
                } catch (removeError) {
                    console.error('탭 제거 오류:', removeError);
                }
                
                if (result && result.data && result.data.shops) {
                    console.log(`✅ 페이지 ${page} 파싱 완료: ${result.data.shops.length}개 아이템`);
                    
                    // 현재 페이지의 상점들을 전체 목록에 추가
                    allShops = allShops.concat(result.data.shops);
                    
                    // 정확한 아이템명 매치가 있는지 확인
                    if (result.data.shops.length > 0) {
                        foundExactMatch = true;
                        console.log(`🎯 페이지 ${page}에서 정확한 매치 발견!`);
                    }
                    
                    // 결과가 없으면 다음 페이지 검색 중단
                    if (result.data.originalCount === 0) {
                        console.log(`🔚 페이지 ${page}에 결과가 없음. 검색 종료.`);
                        break;
                    }
                } else {
                    console.log(`❌ 페이지 ${page} 파싱 실패`);
                    break;
                }
                
            } catch (pageError) {
                console.error(`❌ 페이지 ${page} 검색 오류:`, pageError);
                // 한 페이지 실패해도 계속 진행
                continue;
            }
        }
        
        // 가격순 정렬 (낮은 가격부터)
        allShops.sort((a, b) => a.unitPrice - b.unitPrice);
        
        console.log(`🎉 전체 검색 완료: ${allShops.length}개 상점 발견`);
        
        const finalResult = {
            shops: allShops,
            totalCount: allShops.length,
            timestamp: new Date().toISOString(),
            searchPages: Math.min(maxPages, 3) // 실제 검색한 페이지 수
        };
        
        sendResponse({ success: true, data: finalResult });
        
    } catch (error) {
        console.error('❌ 전체 검색 오류:', error);
        sendResponse({ success: false, error: error.message });
    }
}

// 검색 URL 생성
function generateSearchUrl(serverID, itemName, page = 1) {
    const encodedItemName = encodeURIComponent(itemName);
    return `https://ro.gnjoy.com/itemDeal/itemDealList.asp?svrID=${serverID}&itemFullName=${encodedItemName}&itemOrder=&inclusion=&curpage=${page}`;
}

// 탭 로딩 완료 대기
function waitForTabComplete(tabId) {
    return new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
            chrome.tabs.onUpdated.removeListener(listener);
            console.error('⚠️ 탭 로딩 타임아웃');
            resolve(); // reject 대신 resolve로 계속 진행
        }, 10000); // 10초 타임아웃
        
        const listener = (tabId_, changeInfo, tab) => {
            if (tabId_ === tabId) {
                if (changeInfo.status === 'complete') {
                    clearTimeout(timeout);
                    chrome.tabs.onUpdated.removeListener(listener);
                    // 추가 대기 시간으로 페이지 렌더링 완료 보장
                    setTimeout(resolve, 2000); // 2초로 증가
                }
                // 오류 발생 시 처리
                else if (tab && tab.status === 'unloaded') {
                    clearTimeout(timeout);
                    chrome.tabs.onUpdated.removeListener(listener);
                    console.error('❌ 탭이 unloaded 상태');
                    resolve(); // 계속 진행
                }
            }
        };
        chrome.tabs.onUpdated.addListener(listener);
    });
}

// 익스텐션 설치 시
chrome.runtime.onInstalled.addListener(() => {
    console.log('🎉 RO 조합 계산기 설치 완료');
    
    // 초기 스토리지 설정
    chrome.storage.local.get(['searchHistory', 'favorites'], (result) => {
        const updates = {};
        if (!result.searchHistory) {
            updates.searchHistory = [];
            console.log('📦 검색 히스토리 초기화');
        }
        if (!result.favorites) {
            updates.favorites = [];
            console.log('📦 즐겨찾기 초기화');
        }
        
        if (Object.keys(updates).length > 0) {
            chrome.storage.local.set(updates, () => {
                if (chrome.runtime.lastError) {
                    console.error('❌ 스토리지 초기화 오류:', chrome.runtime.lastError);
                } else {
                    console.log('✅ 스토리지 초기화 완료');
                }
            });
        }
    });
});

// 히스토리 저장
async function handleSaveHistory(request, sendResponse) {
    try {
        const data = request.data;
        data.searchedAt = new Date().toISOString();
        data.id = Date.now().toString();
        
        // 기존 히스토리 불러오기
        const result = await chrome.storage.local.get(['searchHistory']);
        let history = result.searchHistory || [];
        
        // 새 항목을 맨 앞에 추가
        history.unshift(data);
        
        // 최대 50개만 유지
        if (history.length > 50) {
            history = history.slice(0, 50);
        }
        
        // 저장
        await chrome.storage.local.set({ searchHistory: history });
        
        console.log('✅ 히스토리 저장 완료:', data.targetItem);
        sendResponse({ success: true });
    } catch (error) {
        console.error('❌ 히스토리 저장 오류:', error);
        sendResponse({ success: false, error: error.message });
    }
}

// 히스토리 불러오기
async function handleGetHistory(request, sendResponse) {
    try {
        const result = await chrome.storage.local.get(['searchHistory']);
        const history = result.searchHistory || [];
        
        console.log(`📃 히스토리 불러오기: ${history.length}개 항목`);
        sendResponse({ success: true, data: history });
    } catch (error) {
        console.error('❌ 히스토리 불러오기 오류:', error);
        sendResponse({ success: false, error: error.message });
    }
}

// 즐겨찾기 저장
async function handleSaveFavorite(request, sendResponse) {
    try {
        const data = request.data;
        data.savedAt = new Date().toISOString();
        data.id = Date.now().toString();
        
        // 기존 즐겨찾기 불러오기
        const result = await chrome.storage.local.get(['favorites']);
        let favorites = result.favorites || [];
        
        // 중복 찼크 (대상 아이템명으로)
        const exists = favorites.some(fav => fav.targetItem === data.targetItem);
        if (exists) {
            sendResponse({ success: false, error: '이미 즐겨찾기에 추가된 아이템입니다.' });
            return;
        }
        
        // 새 항목을 맨 앞에 추가
        favorites.unshift(data);
        
        // 최대 20개만 유지
        if (favorites.length > 20) {
            favorites = favorites.slice(0, 20);
        }
        
        // 저장
        await chrome.storage.local.set({ favorites: favorites });
        
        console.log('✅ 즐겨찾기 저장 완료:', data.targetItem);
        sendResponse({ success: true });
    } catch (error) {
        console.error('❌ 즐겨찾기 저장 오류:', error);
        sendResponse({ success: false, error: error.message });
    }
}

// 즐겨찾기 불러오기
async function handleGetFavorites(request, sendResponse) {
    try {
        const result = await chrome.storage.local.get(['favorites']);
        const favorites = result.favorites || [];
        
        console.log(`⭐ 즐겨찾기 불러오기: ${favorites.length}개 항목`);
        sendResponse({ success: true, data: favorites });
    } catch (error) {
        console.error('❌ 즐겨찾기 불러오기 오류:', error);
        sendResponse({ success: false, error: error.message });
    }
}

// 즐겨찾기 삭제
async function handleDeleteFavorite(request, sendResponse) {
    try {
        const { id } = request;
        
        // 기존 즐겨찾기 불러오기
        const result = await chrome.storage.local.get(['favorites']);
        let favorites = result.favorites || [];
        
        // 해당 ID 제거
        favorites = favorites.filter(fav => fav.id !== id);
        
        // 저장
        await chrome.storage.local.set({ favorites: favorites });
        
        console.log('✅ 즐겨찾기 삭제 완료:', id);
        sendResponse({ success: true });
    } catch (error) {
        console.error('❌ 즐겨찾기 삭제 오류:', error);
        sendResponse({ success: false, error: error.message });
    }
}