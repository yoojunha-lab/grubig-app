import { useState, useRef, useEffect, useCallback } from 'react';
import { editorNameOf } from '../../utils/helpers';
import { calculateCostTiers, computeCostAtQty } from '../../utils/costModel';
import { findLinkedSheet } from '../../components/fabric/fabricRowModel';
import { GREIGE_RUNNING_START_QTY, GREIGE_RUNNING_TEST_SEPARATE_MAX } from '../../constants/quote';

// GRUBIG ERP - 원단(Fabric) 도메인 로직 및 비용 계산 훅
//  원단 고치기 · 새 원단은 설계서 창 하나 (2026-12-18 원가 계산기 폼 · 원단 → 설계서 역동기화 없앰 — 설계서 저장이 원단으로 넘김)
//  여기엔 원단 삭제 · [생지 러닝] 체크 · 원가 계산 · 목록 펼침만

// 원가 엔진에 넘기는 값 (원사 라이브러리 · 환율 · 원가 설정)
//  환율: 평소엔 화면 위 공통 환율 두 칸 { domestic, export } → 내수 원가는 내수 환율, 수출 원가는 수출 환율
//        환율을 따로 주면(견적 환율 등 숫자 하나) 내수·수출 모두 그 값
//  overrideExchangeRate: 숫자(내수·수출 같은 환율) 또는 { domestic, export } (수출 견적 — 견적서 원단 MOQ를 내수 환율 원가로, 2026-12-13)
const makeCostCtx = (yarnLibrary, exchangeRates, costSettings, overrideExchangeRate) => ({
  yarnLibrary,
  exchangeRate: overrideExchangeRate === null
    ? exchangeRates
    : (typeof overrideExchangeRate === 'object' ? overrideExchangeRate : Number(overrideExchangeRate)),
  settings: costSettings,
});

// costSettings: 원가 설정 (resolveCostSettings 결과 — 편직 정액·LOSS 구간·가공 유형·이화학·운임·외관검사)
// exchangeRates: 화면 위 공통 환율 두 칸 { domestic: 내수 환율, export: 수출 환율 } (App에서 같은 값이면 같은 객체)
export const useFabric = (yarnLibrary, savedFabrics, designSheets, saveDocToCloud, deleteDocFromCloud, setSyncStatus, showToast, exchangeRates, savedQuotes = [], costSettings = null, user = null) => {
  const [expandedFabricId, setExpandedFabricId] = useState(null);
  // 삭제 확인·연결 정리에 쓰는 최신 목록 — 원단 행(memo)은 견적 목록이 바뀌어도 다시 그려지지 않아 옛 함수가 불릴 수 있음
  //  → 누른 순간의 최신 목록으로 판단 (옛 설계서 내용으로 덮어쓰는 일 방지). 그리기가 끝난 뒤 갱신
  const latestRef = useRef({ savedFabrics, designSheets, savedQuotes });
  useEffect(() => { latestRef.current = { savedFabrics, designSheets, savedQuotes }; });

  const handleDeleteFabric = async (id) => {
    const { savedFabrics: fabricsNow, designSheets: sheetsNow, savedQuotes: quotesNow } = latestRef.current;
    // 견적(quotes)에서 사용 중인지 — 기준 견적 items[*].fabricId(예전 견적은 items[*].id) + 별도 견적 customItems[*].fabricId
    const usedInQuotes = (quotesNow || []).filter(q =>
      [...(q.items || []), ...(q.customItems || [])].some(it => String(it.fabricId ?? it.id ?? '') === String(id))
    );
    const usedCount = usedInQuotes.length;
    // 연결된 설계서 — 지우면 연결이 풀리고, 아이템화 단계였으면 샘플 진행으로 돌아감 (아래 [B2])
    const fabric = (fabricsNow || []).find(f => f.id === id);
    //  (원단 관리 목록 칩과 같은 규칙 — 원단 쪽 linkedSheetId 가 없어도 설계서 쪽 linkedFabricId 로 — 2026-12-13)
    const sheet = fabric ? findLinkedSheet(fabric, sheetsNow) : null;
    const linkedSheet = sheet?.linkedFabricId && String(sheet.linkedFabricId) === String(id) ? sheet : null;
    const baseMsg = "정말로 이 원단을 삭제하시겠습니까? (이 결정은 되돌릴 수 없습니다.)";
    const notes = [];
    if (usedCount > 0) notes.push(`⚠️ 이 원단은 견적 ${usedCount}건에서 사용 중입니다. (기존 견적 이력은 유지됩니다)`);
    if (linkedSheet) notes.push(`🔗 설계서(${[linkedSheet.devOrderNo, linkedSheet.fabricName || linkedSheet.articleNo].filter(Boolean).join(' · ') || '이름 없음'})는 지우지 않고 연결만 풀려요${linkedSheet.stage === 'articled' ? " — 아이템화 단계라 '샘플 진행'으로 돌아가고, 원단 관리 목록에서 빠져 개발/설계 현황에 다시 보여요" : ''}.`);
    const warnMsg = notes.length > 0 ? `${notes.join('\n')}\n\n${baseMsg}` : baseMsg;
    if (!window.confirm(warnMsg)) return;

    // 먼저 지우고, 지워졌을 때만 설계서 연결 정리 (삭제가 실패했는데 연결만 끊기는 일 방지)
    //  deleteDocFromCloud는 실패 시 throw 하지 않고 false를 돌려줌 (실패 알림은 그쪽에서)
    const deleted = await deleteDocFromCloud('fabrics', id);
    if (deleted === false) return;

    // [B2 수정] 연결된 설계서의 linkedFabricId를 해제 → 유령 참조 방지
    if (linkedSheet) {
      const now = new Date().toISOString();
      // [연동 보호] 원단이 사라졌으므로, 아이템화 상태였다면 직전 단계(sampling)로 되돌린다.
      //   articled로 남으면 원단도 없는데 삭제/DROP이 막혀 설계서가 고립되므로,
      //   재편집·재등록이 가능한 상태로 복구한다.
      const wasArticled = linkedSheet.stage === 'articled';
      saveDocToCloud('designSheets', {
        ...linkedSheet,
        linkedFabricId: null,
        stage: wasArticled ? 'sampling' : linkedSheet.stage,
        stageEnteredAt: wasArticled
          ? { ...(linkedSheet.stageEnteredAt || {}), sampling: now }
          : linkedSheet.stageEnteredAt,
        updatedAt: now
      });
    }
    showToast("삭제되었습니다.", "success");
  };

  // 생지 러닝 아이템 켜고 끄기 — 원단 관리 목록 MOQ · MCQ 칸의 [생지 러닝] 체크 (대표님 결정 2026-12-13 7차, docs/costing-model.md §5-E)
  //  켜면 견적서: MOQ 없음 · 수량 상관없이 2,000YD 단가부터 · 컬러당 MCQ보다 적을 때만 MCQ 서차지 · 1,000YD 이하 시험성적서 별도
  //  누르면 확인 뒤 바로 저장 (원단에만 — 설계서를 저장해도 원단의 이 값은 그대로 남음). 누가 · 언제 바꿨는지 greigeRunningLog
  //  누른 순간의 최신 원단으로 (목록 줄은 memo라 옛 값이 올 수 있음 — latestRef)
  const handleToggleGreigeRunning = async (fabric, on) => {
    const cur = (latestRef.current.savedFabrics || []).find(f => String(f.id) === String(fabric?.id)) || fabric;
    if (!cur?.id) return false;
    const name = cur.article || '이 원단';
    // 이미 그 값이면 저장 안 함 (다른 창에서 먼저 바꾼 뒤 옛 줄을 누른 경우 — 기록만 새로 쌓이지 않게)
    if ((cur.greigeRunning === true) === (on === true)) return true;
    const startQty = GREIGE_RUNNING_START_QTY.toLocaleString('en-US');
    const msg = on
      ? `${name}을(를) 생지 러닝 아이템으로 바꿀까요?\n\n· 견적서: MOQ 없음 · 수량 상관없이 ${startQty}YD 단가부터 (컬러당 MCQ보다 적을 때만 MCQ 서차지)\n· 시험성적서를 단가에 넣는 견적이면 '${GREIGE_RUNNING_TEST_SEPARATE_MAX.toLocaleString('en-US')}YD 이하 오더는 시험성적서 비용 별도' 한 줄\n· 이미 만든 견적은 [현재 원가로 다시 계산]을 눌러야 바뀌어요`
      : `${name}의 생지 러닝을 풀까요?\n\n· 견적서에 원단 MOQ와 MOQ 서차지가 다시 붙어요\n· 이미 만든 견적은 [현재 원가로 다시 계산]을 눌러야 바뀌어요`;
    if (!window.confirm(msg)) return false;
    const now = new Date().toISOString();
    const ok = await saveDocToCloud('fabrics', {
      ...cur,
      greigeRunning: on === true,
      greigeRunningLog: { on: on === true, by: editorNameOf(user), at: now },
      updatedAt: now,
    });
    if (ok === false) return false;
    showToast(on ? `${name} — 생지 러닝 아이템으로 바꿨어요 (MOQ 없음 · ${startQty}YD 단가부터)` : `${name} — 생지 러닝을 풀었어요`, 'success');
    return true;
  };

  // ----------------------------------------------------------------------
  // 원가 계산 (Cost Calculation) — 계산식은 utils/costModel.js (docs/costing-model.md)
  //  · 편직비 = max(난이도 정액, 생지kg × kg단가), 편직 LOSS = 생지kg 구간, 가공 LOSS = 가공 유형별
  //  · 이화학·운임은 오더 총액 ÷ 수량, 외관검사는 YD당 (모두 원가 설정값)
  //  · 판매마진 없음(영업/견적에서 결정). 위험마진(%)만 가산 → 영업 기준원가(finalCostYd)
  // ----------------------------------------------------------------------
  //  두 함수는 원사 라이브러리·공통 환율(내수·수출)·원가 설정이 바뀔 때만 새로 만듦 (useCallback)
  //  → 계산기 원가(useMemo)·모바일 카드 등이 그 사이엔 다시 계산하지 않음 (계산식은 그대로)

  // 원가 표용 구간 — 300·500·700YD(2컬러 기준) + 1,000·3,000·5,000YD(MCQ 충족 기준, tier1k/tier3k/tier5k)
  const calculateCost = useCallback((fabricData, overrideExchangeRate = null) =>
    calculateCostTiers(fabricData, makeCostCtx(yarnLibrary, exchangeRates, costSettings, overrideExchangeRate)),
  [yarnLibrary, exchangeRates, costSettings]);

  // 임의 수량(YD) 1개 — 나중에 '수량 직접 입력' 칸에서 바로 사용
  //  opts: { colors: 컬러수 가정, assumeMcq: 컬러마다 MCQ 충족 → 염색 최소 청구 없음 } (없으면 수량 구간 기본)
  const calculateCostAtQty = useCallback((fabricData, qty, overrideExchangeRate = null, opts = {}) =>
    computeCostAtQty(fabricData, qty, makeCostCtx(yarnLibrary, exchangeRates, costSettings, overrideExchangeRate), opts),
  [yarnLibrary, exchangeRates, costSettings]);

  return {
    expandedFabricId, setExpandedFabricId,
    handleDeleteFabric, handleToggleGreigeRunning,
    calculateCost, calculateCostAtQty
  };
};
