import { useState, useRef, useEffect, useCallback } from 'react';
import { clampNum, yarnNameById, editorNameOf } from '../../utils/helpers';
import { calculateCostTiers, computeCostAtQty } from '../../utils/costModel';
import { makeInitialCostFields, pickItemCostFields, syncItemCostFields } from '../../utils/costFields';
import { findLinkedSheet } from '../../components/fabric/fabricRowModel';
import { fabricSyncHistoryEntry } from '../../utils/sheetHistory';
import { cleanTagInfo } from '../../utils/tagInfo';
import { GREIGE_RUNNING_START_QTY, GREIGE_RUNNING_TEST_SEPARATE_MAX } from '../../constants/quote';

// GRUBIG ERP - 원단(Fabric) 도메인 로직 및 비용 계산 훅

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

// 수치 필드별 입력 범위 (음수/이상값 차단)
//   numeric clamp 표 — 입력 시점과 저장 시점 양쪽에서 사용
const FABRIC_NUM_RANGE = {
  gsm:           [0, 2000],
  widthFull:     [0, 200],
  widthCut:      [0, 200],
  knitKgRate:    [0, Infinity],
  knittingFee1k: [0, Infinity],
  knittingFee3k: [0, Infinity],
  knittingFee5k: [0, Infinity],
  dyeingFee:     [0, Infinity],
  extraFee1k:    [0, Infinity],
  extraFee3k:    [0, Infinity],
  extraFee5k:    [0, Infinity],
};
// yarn ratio는 0~100
const RATIO_RANGE = [0, 100];

// 안전 숫자 변환 + 범위 clamp
const clampField = (name, value) => {
  const range = FABRIC_NUM_RANGE[name];
  if (!range) return value; // 비숫자 필드 그대로
  return clampNum(value, range[0], range[1]);
};

// costSettings: 원가 설정 (resolveCostSettings 결과 — 편직 정액·LOSS 구간·가공 유형·이화학·운임·외관검사)
// exchangeRates: 화면 위 공통 환율 두 칸 { domestic: 내수 환율, export: 수출 환율 } (App에서 같은 값이면 같은 객체)
// onSheetSynced(sheet): 원단을 고쳐 연결된 설계서로 넘긴 뒤 — 설계서 → 생산 현황 샘플 오더 article# · detail · 폭 · GSM
//  (App 이 오더 훅에 연결, 2026-12-03 — 오더 훅이 같은 값이면 저장 안 함)
export const useFabric = (yarnLibrary, savedFabrics, designSheets, saveDocToCloud, deleteDocFromCloud, setSyncStatus, showToast, exchangeRates, savedQuotes = [], costSettings = null, user = null, onSheetSynced = null) => {
  const [editingFabricId, setEditingFabricId] = useState(null);
  const [expandedFabricId, setExpandedFabricId] = useState(null);
  const savingRef = useRef(false); // 저장 in-flight 가드 (빠른 더블클릭 중복 방지)
  // 삭제 확인·연결 정리에 쓰는 최신 목록 — 원단 행(memo)은 견적 목록이 바뀌어도 다시 그려지지 않아 옛 함수가 불릴 수 있음
  //  → 누른 순간의 최신 목록으로 판단 (옛 설계서 내용으로 덮어쓰는 일 방지). 그리기가 끝난 뒤 갱신
  const latestRef = useRef({ savedFabrics, designSheets, savedQuotes });
  useEffect(() => { latestRef.current = { savedFabrics, designSheets, savedQuotes }; });

  const getInitialFabricInput = () => ({
    // moqYd · mcqYd: 원단 MOQ(총수량) · MCQ(컬러당) 직접 입력 — 비우면 자동 (원가 엔진 — 견적서·가견적서·원단 목록 같은 값, 2026-12-13)
    article: '', itemName: '', widthFull: 58, widthCut: 56, gsm: 300, costGYd: '', moqYd: '', mcqYd: '', remarks: '',
    ...makeInitialCostFields(), // 원가 칸 초기값 (utils/costFields — 설계서·가설계서와 같음)
    yarns: [{ yarnId: '', ratio: 100 }, { yarnId: '', ratio: 0 }, { yarnId: '', ratio: 0 }, { yarnId: '', ratio: 0 }]
  });

  const [fabricInput, setFabricInput] = useState(getInitialFabricInput);

  const handleFabricChange = (e) => {
    let { name, value } = e.target;
    if (name === 'article') value = String(value || '').toUpperCase();

    // 비숫자 필드는 그대로, 숫자 필드는 [min,max] 범위로 clamp
    // moqYd / mcqYd / costGYd 는 빈 문자열 허용(비어있으면 자동 계산값 사용) → text로 취급
    const isText = name === 'article' || name === 'itemName' || name === 'costGYd' || name === 'moqYd' || name === 'mcqYd' || name === 'remarks';
    const finalValue = isText ? value : clampField(name, value);

    setFabricInput(prev => ({ ...prev, [name]: finalValue }));
  };


  const handleYarnSlotChange = (index, field, value) => {
    const newYarns = [...fabricInput.yarns];
    const safeValue = field === 'ratio'
      ? clampNum(value, RATIO_RANGE[0], RATIO_RANGE[1])
      : String(value || '');
    newYarns[index] = { ...newYarns[index], [field]: safeValue };
    setFabricInput({ ...fabricInput, yarns: newYarns });
  };

  const resetFabricForm = () => {
    setFabricInput(getInitialFabricInput());
    setEditingFabricId(null);
  };

  const handleEditFabric = (fabric, setActiveTab) => {
    const init = getInitialFabricInput();
    setFabricInput({
      ...fabric,
      remarks: String(fabric.remarks || ''),
      // 원단 MOQ · MCQ 칸 — 없는 예전 원단도 빈칸('' = 자동)으로 (넣었다 지우면 '저장할까요?'가 뜨던 것 막기 — 2026-12-13)
      moqYd: fabric.moqYd ?? '', mcqYd: fabric.mcqYd ?? '',
      losses: fabric.losses || init.losses,
      // [방어] yarns 없는(레거시/손상) 원단도 안전하게 수정 — 기본 4슬롯 시드 (없으면 CalculatorPage에서 크래시)
      yarns: (Array.isArray(fabric.yarns) && fabric.yarns.length) ? fabric.yarns : init.yarns,
      // [원가 개편] 원가 모델 칸 — 기존 품목은 기본값 (난이도 A · kg단가 = 기존 5,000YD 편직료 · 가공 일반 · 기본 검사소)
      //  (설계서 불러오기 · 아이템화 등록과 같은 함수 — utils/costFields)
      ...pickItemCostFields(fabric),
      riskMarginPct: fabric.riskMarginPct ?? 0,
      offerPrice: fabric.offerPrice ?? ''
    });
    setEditingFabricId(fabric.id);
    if (setActiveTab) setActiveTab('calculator');
  };

  // 저장: 성공 시 true, 검증실패/중복호출/저장실패 시 false 반환 (워크스페이스 가드가 성공 여부로 이탈 결정)
  const handleSaveFabric = async (setActiveTab) => {
    if (savingRef.current) return false; // 저장 진행 중이면 무시 (빠른 더블클릭 중복 방지)
    if (!fabricInput.article) { showToast("Article을 입력해주세요.", 'error'); return false; }

    // [중복 차단] 같은 Article이 이미 원단 리스트에 있으면 저장 중단
    //   - 대소문자/앞뒤 공백 무시하고 비교
    //   - 수정 중일 땐 자기 자신(editingFabricId)은 제외
    const normalizedArticle = String(fabricInput.article || '').trim().toUpperCase();
    const isDuplicate = (savedFabrics || []).some(f =>
      String(f.id) !== String(editingFabricId) &&
      String(f.article || '').trim().toUpperCase() === normalizedArticle
    );
    if (isDuplicate) {
      showToast(`이미 등록된 Article입니다: ${normalizedArticle}`, 'error');
      return false;
    }

    // [Phase 7 검증] 내폭은 외폭보다 클 수 없음
    if (Number(fabricInput.widthCut) > Number(fabricInput.widthFull)) {
      showToast("내폭(Cut)은 외폭(Full)보다 클 수 없습니다.", 'error');
      return false;
    }

    // [기획오류 #6 수정] ID를 문자열(fab_)로 통일 — useDesignSheet의 registerFabricFromSheet와 동일한 포맷
    // updatedAt: 원단 관리 목록 '최근 수정 순' (2026-12-13 — 예전 원단엔 없어서 id 의 만든 때로 봄)
    const itemToSave = { id: editingFabricId || `fab_${Date.now()}`, date: new Date().toLocaleDateString(), ...fabricInput, updatedAt: new Date().toISOString() };
    // TAG · 부가 정보 — 칸마다 띄어쓰기 정리 (원가 계산기 'TAG · 부가 정보' 칸 — 2026-12-13)
    if (itemToSave.tagInfo) itemToSave.tagInfo = cleanTagInfo(itemToSave.tagInfo);
    // 생지 러닝 — 원단 관리 목록 체크 한 곳에서만 바꿈 → 원가 계산기를 연 뒤 목록에서 바꿨어도 저장된 지금 값을 그대로 (2026-12-14 검토)
    if (editingFabricId) {
      const saved = (savedFabrics || []).find(f => String(f.id) === String(editingFabricId));
      delete itemToSave.greigeRunning;
      delete itemToSave.greigeRunningLog;
      if (saved?.greigeRunning === true) itemToSave.greigeRunning = true;
      if (saved?.greigeRunningLog) itemToSave.greigeRunningLog = saved.greigeRunningLog;
    }
    // 연결된 설계서 — 원단 쪽 linkedSheetId 가 없어도 설계서 쪽 linkedFabricId 로 찾음 (원단 관리 목록 칩과 같은 규칙 — fabricRowModel.findLinkedSheet)
    //  한쪽만 이어진 예전 자료면 원단에도 이어 줌 (2026-12-13 — 예전엔 칩은 보이는데 저장은 설계서로 안 넘어갔음)
    const linkedSheet = editingFabricId ? findLinkedSheet(itemToSave, designSheets) : null;
    if (linkedSheet && !itemToSave.linkedSheetId) itemToSave.linkedSheetId = linkedSheet.id;

    savingRef.current = true; // 검증 통과 → 저장 시작 (가드 잠금)
    try {
    const ok = await saveDocToCloud('fabrics', itemToSave);
    if (ok === false) return false; // 클라우드 저장 실패 → 후처리/폼리셋/이동 안 함

    // [양방향 동기화] 사용자가 원단을 직접 편집했고 연결된 설계서가 있으면 설계서로 역동기화한다.
    //   설계서 → 원단 동기화(useDesignSheet.handleSaveSheet)는 DB에 직접 쓰므로 이 핸들러를
    //   거치지 않는다. 즉 두 동기화 경로가 서로의 save 핸들러를 호출하지 않아 무한루프가 발생하지 않는다.
    if (linkedSheet) {
          const syncedSheet = {
             ...linkedSheet,
             // 원단 쪽만 이어진 예전 자료면 설계서에도 이어 줌 (디버깅 2026-12-13 — 그래야 설계서를 고칠 때 이 원단으로 넘어감)
             linkedFabricId: String(itemToSave.id),
             // [기획오류 #7 수정] 원단→설계서 역방향 article/fabricName 동기화
             articleNo: itemToSave.article ?? linkedSheet.articleNo,
             fabricName: itemToSave.itemName ?? linkedSheet.fabricName,
             costInput: {
                ...linkedSheet.costInput,
                widthFull: itemToSave.widthFull ?? linkedSheet.costInput?.widthFull,
                widthCut: itemToSave.widthCut ?? linkedSheet.costInput?.widthCut,
                gsm: itemToSave.gsm ?? linkedSheet.costInput?.gsm,
                costGYd: itemToSave.costGYd ?? linkedSheet.costInput?.costGYd,
                knittingFee1k: itemToSave.knittingFee1k ?? linkedSheet.costInput?.knittingFee1k,
                knittingFee3k: itemToSave.knittingFee3k ?? linkedSheet.costInput?.knittingFee3k,
                knittingFee5k: itemToSave.knittingFee5k ?? linkedSheet.costInput?.knittingFee5k,
                dyeingFee: itemToSave.dyeingFee ?? linkedSheet.costInput?.dyeingFee,
                extraFee1k: itemToSave.extraFee1k ?? linkedSheet.costInput?.extraFee1k,
                extraFee3k: itemToSave.extraFee3k ?? linkedSheet.costInput?.extraFee3k,
                extraFee5k: itemToSave.extraFee5k ?? linkedSheet.costInput?.extraFee5k,
                losses: itemToSave.losses ?? linkedSheet.costInput?.losses,
                marginTier: itemToSave.marginTier ?? linkedSheet.costInput?.marginTier,
                brandExtra: itemToSave.brandExtra ?? linkedSheet.costInput?.brandExtra,
                // [원가 개편] 편직 난이도·kg단가·구간 단가·가공 유형·외관검사 검사소·후가공·추가비용·위험마진
                //  (설계서 → 원단 동기화와 같은 칸 목록 — utils/costFields.ITEM_COST_SYNC_KEYS)
                ...syncItemCostFields(itemToSave, linkedSheet.costInput),
             },
             // 원단 비고 → 설계서 '원단 비고' 칸 (2026-12-13)
             fabricRemarks: itemToSave.remarks ?? linkedSheet.fabricRemarks ?? '',
             // TAG · 부가 정보 → 설계서 'TAG · 부가 정보' 칸 (같은 값 — 2026-12-13)
             tagInfo: itemToSave.tagInfo ?? linkedSheet.tagInfo,
             yarns: itemToSave.yarns || linkedSheet.yarns || [],
             updatedAt: new Date().toISOString()
          };
          // 설계서 변경 이력에도 남김 — '원단 관리에서 수정' (개발 고도화 3단계 2026-11-24, 예전엔 설계서 이력에 안 남았음)
          const yarnName = (yarnId) => yarnNameById(yarnLibrary, yarnId, (id) => `(지운 원사 ${id})`);
          //  누가 고쳤는지도 (2026-11-30 — 설계서 칸 이력 🕘 에 '원단 관리에서 수정 · 누가')
          const entry = fabricSyncHistoryEntry({ before: linkedSheet, after: syncedSheet, yarnName, by: editorNameOf(user), now: syncedSheet.updatedAt, costSettings });
          if (entry) syncedSheet.changeHistory = [entry, ...(linkedSheet.changeHistory || [])];
          // 생산 현황 샘플 오더도 설계서대로 — article# · detail(원단명) · 폭 · GSM (대표님 결정 2026-12-03 — 설계서가 기준)
          //  설계서가 저장됐을 때만 (리팩토링 · 디버깅 2026-12-03 — 예전엔 설계서 저장이 실패해도 오더가 먼저 바뀌었음)
          const sheetSaved = await saveDocToCloud('designSheets', syncedSheet);
          if (sheetSaved !== false) onSheetSynced?.(syncedSheet);
    }

    resetFabricForm();
    if (setActiveTab) setActiveTab('list');
    return true;
    } finally {
      savingRef.current = false;
    }
  };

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
    fabricInput, setFabricInput,
    editingFabricId, expandedFabricId, setExpandedFabricId,
    handleFabricChange, handleYarnSlotChange,
    handleSaveFabric, handleEditFabric, handleDeleteFabric, resetFabricForm, handleToggleGreigeRunning,
    calculateCost, calculateCostAtQty
  };
};
