import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X, Save, Plus, Trash2, Settings, AlertTriangle } from 'lucide-react';
import { ModalBackdrop } from '../common/ModalBackdrop';
import { UnsavedChangesDialog } from '../common/UnsavedChangesDialog';
import { useGuardedModal } from '../../hooks/useGuardedModal';
import { num } from '../../utils/helpers';
import { resolveCostSettings, resolveOrderColors, getFreightAmount, isImportSupplier, findKnitGrade, findProcessType, findVisualInspector } from '../../utils/costModel';
import { etcLinesOfCounsels } from '../../utils/etcQuoteModel';
import { COST_TABLE_TIERS, DEFAULT_IMPORT_COUNTRY_ID, SMALL_LOT_BASE_QTY } from '../../constants/costing';
import { buildNext, isBlank, checkBrackets, checkBreaks, checkNames, nextGradeName } from './costSettingsForm';
import { inCls, txtCls, Section, BracketEditor, BreakListEditor, DefaultBadge } from './CostSettingsParts';

// ④ 염색 최소 청구 안내에 넣는 원가 표 구간 — 구간에서 바로 만듦 (구간이 바뀌어도 글자가 어긋나지 않게 — 2026-10-21 800 → 700YD)

// ============================================================
// 원가 설정 모달 — 전 품목 공통 원가 기준값 편집
//  · 편직 정액(난이도별) / 편직 LOSS(생지 kg 구간) / 가공 LOSS(가공 유형) / 염색 최소 청구(컬러당)
//    / 이화학 / 운임 / 외관검사(검사소별 YD당 — 품목마다 고름, 2026-12-09) / 수입 원사 운반비(국가별 · 원사 kg 구간)
//    / 소량 견적 (MOQ·MCQ 서차지 경계 · 소량 최소 · 올림 단위 — 2026-12-13)
//  · 저장값은 settings/general.costSettings (App.jsx의 saveCostSettings) → 저장 즉시 모든 품목 원가 재계산
//  · 저장된 견적서는 단가(basePrice)를 따로 보관하므로 바뀌지 않음
//  · 숫자 칸은 입력 중 빈칸을 허용하려고 입력값 그대로 들고 있다가 저장할 때 숫자로 바꿈
//  · 부모(App)에서 열릴 때만 마운트 → useState 초기화로 편집 상태 시드
//  · initialFocus='importFreight' 면 열자마자 ⑧ 수입 원사 운반비로 스크롤 (원사 라이브러리에서 열 때)
// ============================================================

export const CostSettingsModal = ({
  onClose, costSettings, onSave, showToast,
  savedFabrics = [], designSheets = [],
  counsels = [],       // 고객 상담 원단기타견적(미완료) — 등급 · 유형 · 검사소 사용 확인 (2026-12-28, 가설계서 대신)
  yarnLibrary = [],    // 수입 국가별 사용 원사 수 표시·삭제 차단용
  initialFocus = null, // 'importFreight' → ⑧ 수입 원사 운반비로 스크롤
}) => {
  // 열릴 때의 설정을 깊은 복제해 편집 상태로 시드
  const [local, setLocal] = useState(() => JSON.parse(JSON.stringify(resolveCostSettings(costSettings))));
  const importSectionRef = useRef(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  // 첫 화면이 다 그려진 뒤(다음 프레임)에 스크롤 — 마운트 직후엔 높이가 덜 잡혀 안 내려가는 경우가 있음
  useEffect(() => {
    if (initialFocus !== 'importFreight') return undefined;
    const frame = requestAnimationFrame(() => importSectionRef.current?.scrollIntoView({ block: 'start' }));
    return () => cancelAnimationFrame(frame);
  }, [initialFocus]);

  const set = (key, value) => { setError(''); setLocal(prev => ({ ...prev, [key]: value })); };
  const setChem = (key, value) => { setError(''); setLocal(prev => ({ ...prev, chemTest: { ...prev.chemTest, [key]: value } })); };
  const setSmall = (key, value) => { setError(''); setLocal(prev => ({ ...prev, smallLot: { ...prev.smallLot, [key]: value } })); };
  const setListItem = (key, i, field, value) => { setError(''); setLocal(prev => ({ ...prev, [key]: prev[key].map((x, idx) => (idx === i ? { ...x, [field]: value } : x)) })); };

  // 등급/유형/검사소 사용 현황 — 원단(품목) / 설계서 · 고객 상담 견적(미완료 — 보낸 견적은 단가가 고정이라 안 셈). 값이 없는 기존 품목은 기본(A·일반·기본 검사소)으로 셈
  //  셋 다 저장된 설정으로 '실제 계산에 쓰는 줄'을 셈 — 기본 줄(A · 일반 · 기본 검사소)을 지웠으면 값이 없는 품목은
  //  첫 줄로 계산되므로 그 줄로 (디버깅 2026-12-09 — 예전 난이도·유형은 지운 'A'·'일반'으로 세서, 실제로 쓰는 첫 줄이
  //  '사용 0'이 되어 지울 수 있었고, 지우면 그 품목들 원가가 말없이 바뀌었음)
  const usage = useMemo(() => {
    const count = (list, pick) => list.reduce((m, x) => { const id = pick(x || {}); m[id] = (m[id] || 0) + 1; return m; }, {});
    const sheets = [...(designSheets || []).map(s => s?.costInput || {}), ...etcLinesOfCounsels(counsels).open.map(l => l?.cost || {})];
    const savedSettings = resolveCostSettings(costSettings);
    const gradeOf = x => findKnitGrade(savedSettings, x.knitGrade).id;
    const typeOf = x => findProcessType(savedSettings, x.processType).id;
    const inspOf = x => findVisualInspector(savedSettings, x.visualInspector).id;
    return {
      gradeFabric: count(savedFabrics || [], gradeOf), gradeSheet: count(sheets, gradeOf),
      typeFabric: count(savedFabrics || [], typeOf), typeSheet: count(sheets, typeOf),
      inspFabric: count(savedFabrics || [], inspOf), inspSheet: count(sheets, inspOf),
    };
  }, [savedFabrics, designSheets, counsels, costSettings]);

  const usedBy = (kind, id) => {
    const fab = usage[`${kind}Fabric`][id] || 0;
    const sheet = usage[`${kind}Sheet`][id] || 0;
    return { fab, sheet, total: fab + sheet };
  };

  // 수입 국가별 사용 현황 — 원사 라이브러리에서 [수입] 체크한 공급처 줄. 국가가 빈 줄은 기본(중국)으로 셈
  const countryUsage = useMemo(() => {
    const map = {};
    (yarnLibrary || []).forEach(y => (y?.suppliers || []).forEach(sup => {
      if (!isImportSupplier(sup)) return;
      const id = String(sup.importCountry || DEFAULT_IMPORT_COUNTRY_ID);
      if (!map[id]) map[id] = { yarnIds: new Set(), suppliers: new Set() };
      map[id].yarnIds.add(y.id);
      if (sup.name) map[id].suppliers.add(String(sup.name).toUpperCase());
    }));
    return map;
  }, [yarnLibrary]);
  const countryUsedBy = (id) => {
    const u = countryUsage[id];
    return { yarns: u ? u.yarnIds.size : 0, suppliers: u ? [...u.suppliers].sort() : [] };
  };

  // 미리보기 — 저장 전 값으로 원가 표 구간마다 이화학·운임·외관검사 YD당 금액
  //  (원가 표와 같은 4구간 — 기본 단가(1,000YD) · 2,000 · 3,000 · 5,000YD, 컬러수는 이화학 수량 구간)
  const preview = useMemo(() => {
    const s = resolveCostSettings(buildNext(local));
    return COST_TABLE_TIERS.map(t => {
      const colors = resolveOrderColors(s, t.qty, t.colors);
      const chem = colors * s.chemTest.feePerColor;
      const freight = getFreightAmount(s, t.qty);
      return { ...t, colors, chem, freight, perYd: (chem + freight) / t.qty + findVisualInspector(s).perYd };
    });
  }, [local]);
  // '기본' 줄 — 값을 안 고른 원단이 쓰는 등급 · 유형 · 검사소 (① · ③ · ⑦ '기본' 표시, ⑦은 미리보기에도)
  const defaultGrade = findKnitGrade({ knitGrades: local.knitGrades });
  const defaultType = findProcessType({ processTypes: local.processTypes });
  const defaultInspector = findVisualInspector({ visualInspectors: local.visualInspectors });

  // ── 등급 / 유형 추가·삭제 ──
  const addGrade = () => set('knitGrades', [...local.knitGrades, { id: `g_${Date.now()}`, name: nextGradeName(local.knitGrades), fixedFee: '', desc: '' }]);
  const removeGrade = (i) => {
    const g = local.knitGrades[i];
    const u = usedBy('grade', g.id);
    if (u.total > 0) { setError(`'${g.name}' 등급은 사용 중이라 삭제할 수 없어요. (원단 ${u.fab}개, 설계서 · 상담 견적 ${u.sheet}개) 먼저 품목의 편직 난이도를 바꿔 주세요.`); return; }
    if (local.knitGrades.length <= 1) { setError('편직 난이도는 최소 1개가 있어야 해요.'); return; }
    set('knitGrades', local.knitGrades.filter((_, idx) => idx !== i));
  };
  const addType = () => set('processTypes', [...local.processTypes, { id: `pt_${Date.now()}`, name: '', lossPct: '' }]);
  const removeType = (i) => {
    const t = local.processTypes[i];
    const u = usedBy('type', t.id);
    if (u.total > 0) { setError(`'${t.name}' 유형은 사용 중이라 삭제할 수 없어요. (원단 ${u.fab}개, 설계서 · 상담 견적 ${u.sheet}개) 먼저 품목의 가공 유형을 바꿔 주세요.`); return; }
    if (local.processTypes.length <= 1) { setError('가공 유형은 최소 1개가 있어야 해요.'); return; }
    set('processTypes', local.processTypes.filter((_, idx) => idx !== i));
  };
  // 외관검사 검사소 — 새 검사소는 이름·금액 빈칸으로 시작
  const addInspector = () => set('visualInspectors', [...local.visualInspectors, { id: `vi_${Date.now()}`, name: '', perYd: '' }]);
  const removeInspector = (i) => {
    const v = local.visualInspectors[i];
    const u = usedBy('insp', v.id);
    if (u.total > 0) { setError(`'${v.name}' 검사소는 사용 중이라 삭제할 수 없어요. (원단 ${u.fab}개, 설계서 · 상담 견적 ${u.sheet}개) 먼저 품목의 외관검사 검사소를 바꿔 주세요.`); return; }
    if (local.visualInspectors.length <= 1) { setError('외관검사 검사소는 최소 1개가 있어야 해요.'); return; }
    set('visualInspectors', local.visualInspectors.filter((_, idx) => idx !== i));
  };
  // 새 국가는 첫 번째 국가(중국) 구간을 복사해서 시작 → 금액만 고치면 됨
  const addCountry = () => set('importCountries', [
    ...local.importCountries,
    { id: `ic_${Date.now()}`, name: '', brackets: JSON.parse(JSON.stringify(local.importCountries[0]?.brackets || [{ max: null, perKg: '' }])) },
  ]);
  const removeCountry = (i) => {
    const c = local.importCountries[i];
    const u = countryUsedBy(c.id);
    if (u.yarns > 0) { setError(`'${c.name}'은(는) 사용 중이라 삭제할 수 없어요. (원사 ${u.yarns}개: ${u.suppliers.join(', ')}) 먼저 원사 라이브러리에서 수입 국가를 바꿔 주세요.`); return; }
    if (local.importCountries.length <= 1) { setError('수입 국가는 최소 1개가 있어야 해요.'); return; }
    set('importCountries', local.importCountries.filter((_, idx) => idx !== i));
  };

  const validate = () => {
    const gradeErr = checkNames(local.knitGrades, '편직 정액');
    if (gradeErr) return gradeErr;
    if (local.knitGrades.some(g => isBlank(g.fixedFee) || !(Number(g.fixedFee) >= 0))) return '편직 정액: 금액을 0 이상으로 입력해 주세요.';
    const typeErr = checkNames(local.processTypes, '가공 LOSS');
    if (typeErr) return typeErr;
    if (local.processTypes.some(t => isBlank(t.lossPct) || !(Number(t.lossPct) >= 0 && Number(t.lossPct) <= 99))) return '가공 LOSS: LOSS%는 0~99로 입력해 주세요.';
    const countryErr = checkNames(local.importCountries, '수입 국가');
    if (countryErr) return countryErr;
    const inspErr = checkNames(local.visualInspectors, '외관검사 검사소');
    if (inspErr) return inspErr;
    return checkBrackets(local.knitLossBrackets, 'pct', '편직 LOSS', { maxValue: 99 })
      || (isBlank(local.dyeMinKgPerColor) || !(Number(local.dyeMinKgPerColor) >= 0) ? '염색 최소 청구: kg를 0 이상으로 입력해 주세요. (0이면 최소 청구 없음)' : null)
      || (isBlank(local.chemTest.feePerColor) || !(Number(local.chemTest.feePerColor) >= 0) ? '이화학 검사: 1컬러당 검사비를 0 이상으로 입력해 주세요.' : null)
      || checkBrackets(local.chemTest.colorBrackets, 'colors', '이화학 컬러수', { integer: true })
      || checkBrackets(local.freightBrackets, 'amount', '운임')
      || (local.visualInspectors.some(v => isBlank(v.perYd) || !(Number(v.perYd) >= 0)) ? '외관검사: 검사소마다 YD당 단가를 0 이상으로 입력해 주세요.' : null)
      || local.importCountries.reduce((err, c) => err || checkBrackets(c.brackets, 'perKg', `수입 원사 운반비(${String(c.name).trim()})`), null)
      || checkBreaks(local.smallLot.moqBreaks, '소량 견적 MOQ 경계', { below: SMALL_LOT_BASE_QTY })
      || checkBreaks(local.smallLot.mcqBreaks, '소량 견적 MCQ 경계')
      || (['minTotalYd', 'minColorYd'].some(k => isBlank(local.smallLot[k]) || !Number.isInteger(Number(local.smallLot[k])) || Number(local.smallLot[k]) < 0) ? '소량 견적: 소량 최소는 0 이상 정수로 넣어 주세요.' : null)
      || (['roundKrw', 'roundUsd'].some(k => !(Number(local.smallLot[k]) > 0)) ? '소량 견적: 서차지 올림 단위는 0보다 크게 넣어 주세요.' : null)
      || smallLotMinError(local.smallLot);
  };

  // 소량 최소가 첫 경계보다 작으면 그 사이 수량은 서차지 표에 없음 → 막음 (2026-12-13 2차)
  const smallLotMinError = (sl) => {
    const firstMoq = Math.min(...(sl.moqBreaks || []).map(Number).filter(v => v > 0));
    const firstMcq = Math.min(...(sl.mcqBreaks || []).map(Number).filter(v => v > 0));
    if (Number.isFinite(firstMoq) && Number(sl.minTotalYd) < firstMoq) {
      return `소량 견적: 원단당 소량 최소(${num(sl.minTotalYd)}YD)가 MOQ 첫 경계(${num(firstMoq)}YD)보다 작아요 — 그 사이 수량은 서차지 표에 없어요. 소량 최소를 ${num(firstMoq)}YD 이상으로 넣거나 경계를 더 넣어 주세요.`;
    }
    if (Number.isFinite(firstMcq) && Number(sl.minColorYd) < firstMcq) {
      return `소량 견적: 컬러당 소량 최소(${num(sl.minColorYd)}YD)가 MCQ 첫 경계(${num(firstMcq)}YD)보다 작아요 — 그 사이 수량은 서차지 표에 없어요. 소량 최소를 ${num(firstMcq)}YD 이상으로 넣거나 경계를 더 넣어 주세요.`;
    }
    return null;
  };

  const save = async () => {
    const err = validate();
    if (err) { setError(err); return false; } // 고칠 곳은 창 아래 빨간 줄에
    setSaving(true);
    const ok = await onSave(buildNext(local));
    setSaving(false);
    if (ok === false) return false; // 실패 시 입력값 보존 (App이 실패 토스트 표시)
    showToast && showToast('원가 설정을 저장했어요. 모든 품목 원가에 바로 반영됩니다.', 'success');
    return true;
  };
  const { doSave, requestClose, dialogProps } = useGuardedModal(local, { onSave: save, onClose });
  const saveAndClose = async () => { if (await doSave()) onClose(); };

  const updated = costSettings?.updatedAt
    ? `${new Date(costSettings.updatedAt).toLocaleString('ko-KR', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}${costSettings.updatedBy ? ` · ${costSettings.updatedBy}` : ''}`
    : '아직 저장한 적 없음 (기본값 사용 중)';

  return (
    <ModalBackdrop className="fixed inset-0 z-[9995] bg-black/40 flex items-start justify-center p-3 md:p-4 overflow-y-auto print:hidden" onClose={requestClose}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl my-4 md:my-6 flex flex-col max-h-[92vh]" onClick={e => e.stopPropagation()}>
        {/* 헤더 */}
        <div className="flex items-start justify-between px-5 py-3.5 border-b border-slate-200 shrink-0">
          <div>
            <h3 className="text-base font-bold text-slate-800 flex items-center gap-2"><Settings className="w-5 h-5 text-blue-600" /> 원가 설정</h3>
            <p className="text-[11px] text-slate-500 mt-1">여기서 바꾸면 <b>모든 품목 원가</b>에 바로 반영돼요. 이미 저장한 견적서 단가는 바뀌지 않아요.</p>
            <p className="text-[10px] text-slate-400 mt-0.5">마지막 수정: {updated}</p>
          </div>
          <button aria-label="닫기" title="닫기" onClick={requestClose} className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg"><X className="w-5 h-5" /></button>
        </div>

        {/* 본문 */}
        <div className="px-4 md:px-5 py-4 space-y-4 overflow-y-auto">
          {/* 1. 편직 정액 */}
          <Section no={1} title="편직 정액 (편직 난이도별)" hint="편직비 = max(정액, 생지 kg × kg단가). 정액 ÷ kg단가 지점부터 자동으로 kg 계산으로 넘어가요. kg단가는 품목마다 입력합니다.">
            <div className="hidden sm:grid grid-cols-[80px_1fr_1.4fr_64px_28px] gap-2 text-[11px] font-bold text-slate-400 px-1">
              <div>등급</div><div className="text-right">정액 (원)</div><div>설명</div><div className="text-center">사용</div><div />
            </div>
            {local.knitGrades.map((g, i) => {
              const u = usedBy('grade', g.id);
              return (
                <div key={g.id} className="grid grid-cols-[80px_1fr_28px] sm:grid-cols-[80px_1fr_1.4fr_64px_28px] gap-2 items-center">
                  <div className="min-w-0">
                    <input type="text" value={g.name} onChange={e => setListItem('knitGrades', i, 'name', e.target.value)} className={`${txtCls} text-center font-bold`} placeholder="등급" />
                    {g.id === defaultGrade.id && (
                      <div className="flex justify-center mt-0.5"><DefaultBadge title="편직 난이도를 고르지 않은 원단은 이 등급으로 계산돼요" /></div>
                    )}
                  </div>
                  <div>
                    <input type="number" min="0" value={g.fixedFee} onChange={e => setListItem('knitGrades', i, 'fixedFee', e.target.value)} className={inCls} />
                    <div className="text-[10px] text-slate-400 text-right mt-0.5">{num(g.fixedFee)}원</div>
                  </div>
                  <input type="text" value={g.desc} onChange={e => setListItem('knitGrades', i, 'desc', e.target.value)} className={`${txtCls} hidden sm:block`} placeholder="예: 싱글 등 쉬운 아이템" />
                  <div className="hidden sm:block text-center text-xs text-slate-500" title={`원단 ${u.fab}개 · 설계서 · 상담 견적 ${u.sheet}개`}>{u.fab}</div>
                  <button type="button" onClick={() => removeGrade(i)} title={u.total > 0 ? '사용 중이라 삭제할 수 없어요' : '이 등급 삭제'} className={`justify-self-center ${u.total > 0 ? 'text-slate-200 cursor-not-allowed' : 'text-slate-300 hover:text-red-500'}`}><Trash2 className="w-4 h-4" /></button>
                </div>
              );
            })}
            <button type="button" onClick={addGrade} className="flex items-center gap-1 px-2.5 py-1 text-xs font-bold text-blue-700 bg-blue-50 border border-blue-200 rounded hover:bg-blue-100">
              <Plus className="w-3.5 h-3.5" /> 등급 추가
            </button>
          </Section>

          {/* 2. 편직 LOSS */}
          <Section no={2} title="편직 LOSS (오더 전체 생지 kg 기준)" hint="생지 kg = 가공지 kg × (1 + 가공 LOSS%). 그 생지 kg가 속한 구간의 LOSS%로 원사 투입량을 계산해요.">
            <BracketEditor rows={local.knitLossBrackets} valueKey="pct" unit="kg" valueUnit="%" onChange={v => set('knitLossBrackets', v)} />
          </Section>

          {/* 3. 가공 LOSS */}
          <Section no={3} title="가공 LOSS (가공 유형별)" hint="품목마다 가공 유형을 고르면 그 유형의 LOSS%가 적용돼요. 새 유형(예: 스판기모)도 추가할 수 있어요.">
            <div className="grid grid-cols-[1.4fr_1fr_64px_28px] gap-2 text-[11px] font-bold text-slate-400 px-1">
              <div>유형</div><div className="text-right">LOSS %</div><div className="text-center">사용</div><div />
            </div>
            {local.processTypes.map((t, i) => {
              const u = usedBy('type', t.id);
              return (
                <div key={t.id} className="grid grid-cols-[1.4fr_1fr_64px_28px] gap-2 items-center">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <input type="text" value={t.name} onChange={e => setListItem('processTypes', i, 'name', e.target.value)} className={txtCls} placeholder="예: 스판기모" />
                    {t.id === defaultType.id && <DefaultBadge title="가공 유형을 고르지 않은 원단은 이 유형으로 계산돼요" />}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input type="number" min="0" max="99" value={t.lossPct} onChange={e => setListItem('processTypes', i, 'lossPct', e.target.value)} className={inCls} />
                    <span className="text-xs text-slate-500">%</span>
                  </div>
                  <div className="text-center text-xs text-slate-500" title={`원단 ${u.fab}개 · 설계서 · 상담 견적 ${u.sheet}개`}>{u.fab}</div>
                  <button type="button" onClick={() => removeType(i)} title={u.total > 0 ? '사용 중이라 삭제할 수 없어요' : '이 유형 삭제'} className={`justify-self-center ${u.total > 0 ? 'text-slate-200 cursor-not-allowed' : 'text-slate-300 hover:text-red-500'}`}><Trash2 className="w-4 h-4" /></button>
                </div>
              );
            })}
            <button type="button" onClick={addType} className="flex items-center gap-1 px-2.5 py-1 text-xs font-bold text-blue-700 bg-blue-50 border border-blue-200 rounded hover:bg-blue-100">
              <Plus className="w-3.5 h-3.5" /> 유형 추가
            </button>
          </Section>

          {/* 4. 염색 최소 청구 (컬러당) */}
          <Section no={4} title="염색 최소 청구 (컬러당)" hint={`염색은 컬러마다 따로 하므로, 한 컬러의 완성(가공지) kg가 이 kg보다 적으면 모자란 kg만큼 더 청구돼요 (염가공비 자체는 생지 kg 그대로). 별도 견적·소량 견적의 MCQ 서차지(그리고 예전 6구간 견적의 300·500·700YD)에 쓰이고, 원가 표 단가 구간(기본 단가 ${num(SMALL_LOT_BASE_QTY)}YD ~ 5,000YD — 컬러마다 MCQ 이상)은 적용하지 않아요.`}>
            <div className="flex items-center gap-2 flex-wrap">
              <input type="number" min="0" value={local.dyeMinKgPerColor} onChange={e => set('dyeMinKgPerColor', e.target.value)} className={`${inCls} w-36`} />
              <span className="text-xs text-slate-500">kg / 컬러 (0이면 최소 청구 없음)</span>
            </div>
          </Section>

          {/* 5. 이화학 검사 */}
          <Section no={5} title="이화학 검사 (오더당)" hint="오더 검사비 = 컬러수 × 1컬러당 검사비. 원가에는 오더 검사비 ÷ 수량이 YD당으로 들어가요. 원가 표의 2컬러 기준 구간은 2컬러로 계산해요.">
            <div className="flex items-center gap-2 flex-wrap pb-1">
              <span className="text-sm font-bold text-slate-600">1컬러당 검사비</span>
              <input type="number" min="0" value={local.chemTest.feePerColor} onChange={e => setChem('feePerColor', e.target.value)} className={`${inCls} w-36`} />
              <span className="text-xs text-slate-500">원 ({num(local.chemTest.feePerColor)}원)</span>
            </div>
            <div className="text-[11px] font-bold text-slate-400">수량별 컬러수</div>
            <BracketEditor rows={local.chemTest.colorBrackets} valueKey="colors" unit="YD" valueUnit="컬러" onChange={v => setChem('colorBrackets', v)} />
          </Section>

          {/* 6. 운임 */}
          <Section no={6} title="운임 (오더당 총액)" hint="구간 경계마다 오더 운임을 적고, 경계 사이 수량은 앞뒤 금액을 직선으로 이어 붙여 계산해요 (예: 500YD 30만원 · 1,000YD 50만원이면 700YD 38만원). 첫 경계 이하는 첫 금액. 원가에는 운임 ÷ 수량이 YD당으로 들어가요.">
            <BracketEditor rows={local.freightBrackets} valueKey="amount" unit="YD" valueUnit="원" money onChange={v => set('freightBrackets', v)} />
          </Section>

          {/* 7. 외관검사 */}
          <Section no={7} title="외관검사 (검사소별 YD당)" hint="원단 원가 표에서 원단마다 검사소를 골라요. 외관검사 비용 = 고른 검사소의 YD당 단가 × 수량. 검사소를 고르지 않은 예전 원단은 '기본' 검사소로 계산돼요.">
            <div className="grid grid-cols-[1.4fr_1fr_64px_28px] gap-2 text-[11px] font-bold text-slate-400 px-1">
              <div>검사소 이름</div><div className="text-right">원 / YD</div><div className="text-center">사용</div><div />
            </div>
            {local.visualInspectors.map((v, i) => {
              const u = usedBy('insp', v.id);
              return (
                <div key={v.id} className="grid grid-cols-[1.4fr_1fr_64px_28px] gap-2 items-center">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <input type="text" value={v.name} onChange={e => setListItem('visualInspectors', i, 'name', e.target.value)} className={txtCls} placeholder="예: 세화검사" />
                    {v.id === defaultInspector.id && <DefaultBadge title="검사소를 고르지 않은 원단은 이 검사소로 계산돼요" />}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input type="number" min="0" value={v.perYd} onChange={e => setListItem('visualInspectors', i, 'perYd', e.target.value)} className={inCls} />
                    <span className="text-xs text-slate-500">원</span>
                  </div>
                  <div className="text-center text-xs text-slate-500" title={`원단 ${u.fab}개 · 설계서 · 상담 견적 ${u.sheet}개`}>{u.fab}</div>
                  <button type="button" onClick={() => removeInspector(i)} title={u.total > 0 ? '사용 중이라 삭제할 수 없어요' : '이 검사소 삭제'} className={`justify-self-center ${u.total > 0 ? 'text-slate-200 cursor-not-allowed' : 'text-slate-300 hover:text-red-500'}`}><Trash2 className="w-4 h-4" /></button>
                </div>
              );
            })}
            <button type="button" onClick={addInspector} className="flex items-center gap-1 px-2.5 py-1 text-xs font-bold text-blue-700 bg-blue-50 border border-blue-200 rounded hover:bg-blue-100">
              <Plus className="w-3.5 h-3.5" /> 검사소 추가
            </button>
          </Section>

          {/* 8. 수입 원사 운반비 (국가별) */}
          <div ref={importSectionRef} className={`scroll-mt-2 rounded-xl ${initialFocus === 'importFreight' ? 'ring-2 ring-emerald-300' : ''}`}>
            <Section no={8} title="수입 원사 운반비 (국가별 · 원사 kg 구간)" hint="원사 라이브러리에서 공급처를 [수입]으로 체크한 원사에만 적용돼요. 그 원사의 오더 투입 kg(원사 투입 kg × 혼용률)이 속한 구간의 kg당 금액을 원사 단가에 더하고, 원가 표의 수량 구간마다 따로 계산해요.">
              {local.importCountries.map((c, i) => {
                const u = countryUsedBy(c.id);
                return (
                  <div key={c.id} className="border border-slate-200 rounded-lg p-3 space-y-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[11px] font-bold text-slate-400">국가</span>
                      <input type="text" value={c.name} onChange={e => setListItem('importCountries', i, 'name', e.target.value)} className={`${txtCls} w-36 font-bold`} placeholder="예: 인도네시아" />
                      <span className="text-[11px] text-slate-500 min-w-0 truncate" title={u.suppliers.join(', ')}>
                        {u.yarns > 0 ? `원사 ${u.yarns}개 · ${u.suppliers.join(', ')}` : '아직 이 국가로 지정한 원사 없음'}
                      </span>
                      <button type="button" onClick={() => removeCountry(i)} title={u.yarns > 0 ? '사용 중이라 삭제할 수 없어요' : '이 국가 삭제'} className={`ml-auto ${u.yarns > 0 ? 'text-slate-200 cursor-not-allowed' : 'text-slate-300 hover:text-red-500'}`}><Trash2 className="w-4 h-4" /></button>
                    </div>
                    <BracketEditor
                      rows={c.brackets} valueKey="perKg" unit="kg" valueUnit="원/kg" money strict allLabel="모든 원사 kg"
                      onChange={v => setListItem('importCountries', i, 'brackets', v)}
                    />
                  </div>
                );
              })}
              <button type="button" onClick={addCountry} className="flex items-center gap-1 px-2.5 py-1 text-xs font-bold text-blue-700 bg-blue-50 border border-blue-200 rounded hover:bg-blue-100">
                <Plus className="w-3.5 h-3.5" /> 국가 추가
              </button>
              <p className="text-[10px] text-slate-400">새 국가는 첫 번째 국가 구간을 복사해서 시작해요. 수입 국가를 비워 둔 원사는 중국 기준으로 계산돼요.</p>
            </Section>
          </div>

          {/* 9. 소량 견적 (MOQ·MCQ 서차지 — 2026-12-13) */}
          <Section no={9} title="소량 견적 (MOQ·MCQ 서차지)" hint={`새 견적서(내수·수출)는 기본 단가(${num(SMALL_LOT_BASE_QTY)}YD 원가 — 원단 MOQ ~ 1,999YD)에 소량이면 서차지를 더해요. MOQ 서차지 = 총수량이 적어 YD당 더 드는 편직 정액·편직 LOSS·운임, MCQ 서차지 = 컬러당 수량이 적어 더 내는 염색 최소 청구(④). 원단 MOQ는 아래 MOQ 경계 중 편직 쪽 서차지가 올림 단위보다 작아지는 첫 경계(생지 로트), 원단 MCQ는 한 컬러 완성 kg가 ④ 염색 최소 청구 kg가 되는 YD(100YD 올림 · 최소 300YD)로 자동으로 정해져요 — 설계서 '단가' 탭에서 원단마다 직접 넣을 수도 있어요. 경계는 서차지 구간이 시작하는 곳 (구간은 원단 MOQ·MCQ에서 끝나요). 서차지에도 원단 위험마진이 들어가고, 견적서에서 시험성적서를 단가에 포함하면(기본) MOQ 서차지에 ⑤ 이화학 차이도 들어가요.`}>
            <div className="grid sm:grid-cols-[120px_1fr] gap-x-3 gap-y-2.5 items-center">
              <div className="text-sm font-bold text-slate-600">MOQ 경계</div>
              <BreakListEditor values={local.smallLot.moqBreaks} unit="YD" suffix={` · ${num(SMALL_LOT_BASE_QTY)}YD는 기본 단가 (고정)`} onChange={v => setSmall('moqBreaks', v)} />
              <div className="text-sm font-bold text-slate-600">MCQ 경계</div>
              <BreakListEditor values={local.smallLot.mcqBreaks} unit="YD / 컬러" suffix=" · 서차지 구간 시작 (원단 MCQ에서 끝남)" onChange={v => setSmall('mcqBreaks', v)} />
              <div className="text-sm font-bold text-slate-600">소량 최소</div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs text-slate-500">총</span>
                <input type="number" min="0" value={local.smallLot.minTotalYd} onChange={e => setSmall('minTotalYd', e.target.value)} className={`${inCls} w-24`} />
                <span className="text-xs text-slate-500">YD · 컬러당</span>
                <input type="number" min="0" value={local.smallLot.minColorYd} onChange={e => setSmall('minColorYd', e.target.value)} className={`${inCls} w-24`} />
                <span className="text-xs text-slate-500">YD (이보다 적으면 견적서는 'Upon request', 소량 견적은 경고만)</span>
              </div>
              <div className="text-sm font-bold text-slate-600">서차지 올림 단위</div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs text-slate-500">수출 $</span>
                <input type="number" min="0" step="0.01" value={local.smallLot.roundUsd} onChange={e => setSmall('roundUsd', e.target.value)} className={`${inCls} w-24`} />
                <span className="text-xs text-slate-500">· 내수 ₩</span>
                <input type="number" min="0" value={local.smallLot.roundKrw} onChange={e => setSmall('roundKrw', e.target.value)} className={`${inCls} w-24`} />
                <span className="text-xs text-slate-500">(이보다 작은 서차지는 받지 않아요 '–')</span>
              </div>
            </div>
          </Section>

          {/* 미리보기 */}
          <div className="bg-blue-50/60 border border-blue-200 rounded-xl p-3">
            <div className="text-xs font-extrabold text-blue-800 mb-2">미리보기 — 검사·운임이 YD당 얼마로 들어가는지 (저장 전 값 기준)</div>
            <div className="grid grid-cols-[1fr_1.3fr_1fr_1fr] gap-px bg-blue-100 rounded-lg overflow-hidden text-xs">
              <div className="bg-blue-100/80 px-2 py-1.5 font-bold text-blue-900">수량</div>
              <div className="bg-blue-100/80 px-2 py-1.5 font-bold text-blue-900 text-right">이화학</div>
              <div className="bg-blue-100/80 px-2 py-1.5 font-bold text-blue-900 text-right">운임</div>
              <div className="bg-blue-100/80 px-2 py-1.5 font-bold text-blue-900 text-right">YD당 합계</div>
              {preview.map(p => (
                <React.Fragment key={p.key}>
                  <div className="bg-white px-2 py-1.5 font-bold text-slate-700">
                    {p.label}
                    {p.sub && <span className="ml-1 text-[10px] font-semibold text-slate-500">{p.sub}</span>}
                  </div>
                  <div className="bg-white px-2 py-1.5 text-right font-mono text-slate-600">{p.colors}컬러 · {num(p.chem)}원</div>
                  <div className="bg-white px-2 py-1.5 text-right font-mono text-slate-600">{num(p.freight)}원</div>
                  <div className="bg-white px-2 py-1.5 text-right font-mono font-bold text-blue-700">{num(p.perYd)}원</div>
                </React.Fragment>
              ))}
            </div>
            <div className="text-[10px] text-slate-500 mt-1.5">YD당 합계 = (이화학 + 운임) ÷ 수량 + 외관검사 (기본 검사소 {String(defaultInspector.name || '').trim() || '이름 없음'} {num(defaultInspector.perYd)}원 — 원단마다 고른 검사소에 따라 달라요)</div>
          </div>
        </div>

        {/* 푸터 */}
        <div className="border-t border-slate-200 px-5 py-3 shrink-0 space-y-2">
          {error && (
            <div className="flex items-start gap-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-px" /> <span>{error}</span>
            </div>
          )}
          <div className="flex justify-end gap-2">
            <button onClick={requestClose} className="px-4 py-2 text-sm font-bold text-slate-600 bg-white border border-slate-300 rounded-lg hover:bg-slate-50">취소</button>
            <button onClick={saveAndClose} disabled={saving} className="px-5 py-2 text-sm font-bold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-60 flex items-center gap-1.5">
              <Save className="w-4 h-4" /> {saving ? '저장 중…' : '저장'}
            </button>
          </div>
        </div>
      </div>
      <UnsavedChangesDialog {...dialogProps} message="원가 설정에 저장하지 않은 내용이 있어요. 저장할까요?" />
    </ModalBackdrop>
  );
};
