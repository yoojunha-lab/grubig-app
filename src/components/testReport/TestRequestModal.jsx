import React, { useMemo, useState } from 'react';
import { X, Save, Printer, FlaskConical, Plus, Minus, FileSpreadsheet, RotateCcw } from 'lucide-react';
import { ModalBackdrop } from '../common/ModalBackdrop';
import { UnsavedChangesDialog } from '../common/UnsavedChangesDialog';
import { SearchableSelect } from '../common/SearchableSelect';
import { useGuardedModal } from '../../hooks/useGuardedModal';
import { INPUT, LABEL, Chip, Section, BlendFillButton } from './RequestParts';
import { BuyerFormSections } from './BuyerFormSections';
import {
  KOTITI_ITEM_GROUPS, STANDARDS, SPEEDS, RESULT_BY, KC_TARGETS, KC_ITEMS,
  compositionOf, checkedItemCount, lastRequestOfBuyer, articleKey, fabricOfArticle, fabricOfRecord, sampleKeysOf, requestTestCount, makeSample,
} from '../../utils/testReportModel';
import {
  FORM_KOTITI, FORM_OTHER, FORM_CHOICES, TEST_LABS, buyerFormOf, defaultFormOfBuyer, makeBuyerFormData, lastRequestOfForm, formIdOf,
} from '../../utils/buyerForms';

// ============================================================
// 시험 의뢰서 작성 창 (대표님 요청 2026-11-29, B1 · 투입 양식 2026-11-30)
//  · 맨 위 [투입 양식]: KOTITI 기본 양식(인쇄) · 등록된 바이어 양식(코오롱스포츠 — 양식 그대로 엑셀) · 기타 바이어 양식(기록만)
//    새 의뢰는 바이어가 지난번에 쓴 양식이 기본 (코오롱 바이어면 코오롱스포츠 양식) — 직접 고르면 그 뒤로는 안 바뀜
//  · 생산 현황 오더를 고르면 컬러(KOTITI 5개 · 바이어 양식 8개까지) · Article · 바이어 · 섬유 혼용률(조성섬유)이 채워짐
//  · 시험 항목 · 규격 · 발급 조건은 같은 바이어 지난 의뢰로 미리 체크 (바이어 양식은 그 양식 지난 의뢰)
//  · 저장하면 생산 현황 그 컬러 '발행중' (불합격 다음이면 '재투입' — useTestReport) · 재투입 의뢰는 위에 표시
//  props: initial(기록) · isNew · orders · fabrics · yarnLibrary · records · settings(의뢰자 정보) · onSave(rec, { print }) → 저장본 | null · onClose
// ============================================================

const toggleIn = (list, v) => ((list || []).includes(v) ? (list || []).filter(x => x !== v) : [...(list || []), v]);

export const TestRequestModal = ({ initial, isNew = false, orders = [], fabrics = [], yarnLibrary = [], records = [], settings = null, onSave, onClose }) => {
  const [rec, setRec] = useState(() => JSON.parse(JSON.stringify(initial)));
  //  새 의뢰는 빈 양식 기준 — 오더 · 지난 의뢰에서 채운 내용도 저장 전이면 '저장할까요?' (팝업 창 규약 — terminology §4)
  const [blankBase] = useState(() => (isNew ? {
    ...initial, orderId: null, orderNo: '', articleNo: '', fabricId: null, buyerName: '',
    samples: [{ key: 'A', colorId: '', colorName: '', verdict: '' }],
    request: { ...initial.request, sampleName: '', composition: '', items: {}, extraItems: [], fromLast: null },
  } : null));
  //  양식을 직접 골랐는지 — 안 골랐으면 오더(바이어)를 바꿀 때 그 바이어 기본 양식으로
  //  저장된 의뢰 · 재투입 의뢰(불합격 의뢰의 양식 그대로)는 양식을 저절로 안 바꿈 (리팩토링 · 디버깅 2026-11-30)
  const [formTouched, setFormTouched] = useState(!isNew || !!initial.request?.retestOf);
  const rq = rec.request || {};
  const formId = formIdOf(rec);
  const form = buyerFormOf(formId);
  const keys = sampleKeysOf(formId);
  const otherRecords = useMemo(() => records.filter(r => r.id !== rec.id), [records, rec.id]);

  //  저장할 때 — 고른 양식이 아닌 칸(다른 양식으로 바꿨다 돌아온 흔적)은 뺌
  //  '저장할까요?' 비교도 이 모양으로 (리팩토링 · 디버깅 2026-11-30 — 코오롱 → KOTITI 로 돌아오기만 해도 '저장할까요?'가 떴음)
  const tidy = (r) => (!r || buyerFormOf(formIdOf(r)) ? r : { ...r, request: { ...r.request, buyerForm: null } });
  const { doSave, requestClose, dialogProps } = useGuardedModal(tidy(rec), { initial: tidy(blankBase), onSave: (print = false) => onSave(tidy(rec), { print }), onClose });

  const setRq = (patch) => setRec(prev => ({ ...prev, request: { ...prev.request, ...patch } }));
  const setItem = (key, patch) => setRec(prev => {
    const items = { ...(prev.request.items || {}) };
    const next = { ...(items[key] || {}), ...patch };
    if (!next.on && !next.count && !next.method && !next.option) delete items[key]; else items[key] = next;
    return { ...prev, request: { ...prev.request, items } };
  });

  const order = useMemo(() => orders.find(o => o.id === rec.orderId) || null, [orders, rec.orderId]);
  //  원단 — 고른 원단 → Article (양식 엑셀 받기와 같은 규칙 — fabricOfRecord)
  const fabric = useMemo(() => fabricOfRecord(fabrics, { fabricId: rec.fabricId, articleNo: rec.articleNo }), [fabrics, rec.fabricId, rec.articleNo]);
  const blend = fabric ? compositionOf(fabric, yarnLibrary) : '';
  const orderOptions = useMemo(() => orders
    .filter(o => o.orderNumber)
    .map(o => ({ id: o.id, name: [o.orderNumber, o.articleNo, o.customer, o.detail].filter(Boolean).join(' · ') })), [orders]);
  const lastOfBuyer = lastRequestOfBuyer(otherRecords, rec.buyerName);
  const lastOfForm = form ? lastRequestOfForm(otherRecords, formId) : null;
  const otherFormNames = useMemo(() => [...new Set(records.filter(r => formIdOf(r) === FORM_OTHER).map(r => String(r.request?.formName || '').trim()).filter(Boolean))], [records]);

  // 양식 바꾸기 — 시료 칸 수를 넘는 시료는 빼고, 바이어 양식이면 그 양식 칸을 새로(전에 적은 게 있으면 그대로)
  //  재투입 의뢰면 새 양식 칸에도 '재검사' + 불합격 항목 체크
  //  기타 바이어 양식은 양식 이름 · 시험기관이 비었으면 그 바이어 지난 기타 양식 그대로 (리팩토링 · 디버깅 2026-11-30 — 오더로 바뀔 때 비어 있었음)
  const applyForm = (prev, id) => {
    const k = sampleKeysOf(id);
    const bf = buyerFormOf(id);
    const fresh = () => {
      const made = makeBuyerFormData(id, { records: otherRecords, articleNo: prev.articleNo });
      return prev.request.retestOf?.failed ? bf.retestPatch(made, prev.request.retestOf.failed) : made;
    };
    const lastOther = id === FORM_OTHER && !String(prev.request.formName || '').trim() ? lastRequestOfForm(otherRecords, FORM_OTHER, prev.buyerName) : null;
    const otherPatch = id !== FORM_OTHER ? {}
      : lastOther ? { formName: lastOther.request.formName || '', lab: lastOther.request.lab || prev.request.lab || 'KOTITI' }
        : { lab: prev.request.lab || 'KOTITI' };
    return {
      ...prev,
      samples: (prev.samples || []).slice(0, k.length),
      request: {
        ...prev.request,
        form: id,
        buyerForm: bf ? (prev.request.buyerForm?.id === id ? prev.request.buyerForm : fresh()) : prev.request.buyerForm,
        ...otherPatch,
      },
    };
  };
  const switchForm = (id) => {
    if (id === formId) return;
    const k = sampleKeysOf(id);
    if ((rec.samples || []).length > k.length
      && !window.confirm(`이 양식은 시료가 ${k.length}개까지예요.\n${k.length + 1}번째 시료부터는 빼고 바꿀까요?`)) return;
    setFormTouched(true);
    setRec(prev => applyForm(prev, id));
  };

  // 오더 고르기 — 컬러는 앞에서 양식 칸 수만큼 시료로 (나중에 체크로 바꿀 수 있음)
  //  시료명 · 조성섬유 · 바이어는 비었거나 앞 오더가 채운 값 그대로면 새 오더 값으로 — 직접 고친 글자는 그대로
  //  (리팩토링 · 디버깅 2026-11-30 — 예전엔 오더를 바꿔도 앞 오더의 시료명 · 조성섬유 · 바이어가 남아 의뢰서에 찍혔음)
  //  양식을 직접 안 골랐으면 새 바이어의 기본 양식으로 (코오롱 오더 → 코오롱스포츠 양식)
  //  같은 오더를 다시 고르면 그대로 (리팩토링 · 디버깅 2026-11-30 — 예전엔 재투입 시료 · 시료 줄 칸이 오더 앞 컬러로 바뀌었음)
  //  기타 바이어 양식 이름 · 시험기관도 앞 바이어 지난 값 그대로면 새 바이어 값으로
  const pickOrder = (id) => {
    const o = orders.find(x => x.id === id) || null;
    setRec(prev => {
      if ((o?.id || null) === (prev.orderId || null)) return prev;
      const prevOrder = orders.find(x => x.id === prev.orderId) || null;
      const prevFab = fabricOfArticle(fabrics, prev.articleNo);
      const art = articleKey(o?.articleNo || prev.articleNo);
      const fab = fabricOfArticle(fabrics, art);
      const auto = (cur, prevAuto) => !String(cur || '').trim() || String(cur).trim() === String(prevAuto || '').trim();
      const buyerName = auto(prev.buyerName, prevOrder?.customer) ? (o?.customer || prev.buyerName || '') : prev.buyerName;
      const curForm = formIdOf(prev);
      const nextForm = formTouched ? curForm : defaultFormOfBuyer(otherRecords, buyerName);
      const k = sampleKeysOf(nextForm);
      // 기타 바이어 양식 — 양식 이름이 비었거나 앞 바이어 지난 양식 이름 그대로면 새 바이어 지난 값으로
      const otherNow = curForm === FORM_OTHER && nextForm === FORM_OTHER && buyerName !== prev.buyerName
        ? { before: lastRequestOfForm(otherRecords, FORM_OTHER, prev.buyerName), after: lastRequestOfForm(otherRecords, FORM_OTHER, buyerName) } : null;
      const otherPatch = otherNow && auto(prev.request.formName, otherNow.before?.request?.formName)
        ? { formName: otherNow.after?.request?.formName || '', lab: otherNow.after?.request?.lab || prev.request.lab } : {};
      const next = {
        ...prev,
        orderId: o?.id || null,
        orderNo: o?.orderNumber || '',
        articleNo: art,
        fabricId: fab?.id || o?.linkedFabricId || null,
        buyerName,
        samples: (o?.colors || []).slice(0, k.length).map((c, i) => makeSample(k[i], c)),
        request: {
          ...prev.request,
          sampleName: auto(prev.request.sampleName, prev.articleNo) ? art : prev.request.sampleName,
          composition: auto(prev.request.composition, prevFab ? compositionOf(prevFab, yarnLibrary) : '')
            ? (fab ? compositionOf(fab, yarnLibrary) : '') : prev.request.composition,
          ...otherPatch,
        },
      };
      return nextForm !== curForm ? applyForm(next, nextForm) : next;
    });
  };
  // 오더 컬러 체크 → 시료 A~ (체크한 순서가 아니라 오더 컬러 순서) · 바이어 양식 시료 줄 칸은 그 컬러에 그대로
  const toggleColor = (color) => setRec(prev => {
    const k = sampleKeysOf(formIdOf(prev));
    const on = (prev.samples || []).some(s => s.colorId === color.id);
    const ids = on ? prev.samples.filter(s => s.colorId !== color.id).map(s => s.colorId) : [...prev.samples.map(s => s.colorId), color.id];
    const picked = (order?.colors || []).filter(c => ids.includes(c.id)).slice(0, k.length);
    return { ...prev, samples: picked.map((c, i) => makeSample(k[i], c, (prev.samples || []).find(s => s.colorId === c.id))) };
  });
  // 오더 없이 컬러를 직접 적기 — 양식 칸 수만큼, 끝쪽 빈 칸만 뺌 (중간 칸을 비워도 뒤 칸의 A~ 는 그대로)
  const setSampleName = (idx, name) => setRec(prev => {
    const k = sampleKeysOf(formIdOf(prev));
    const list = k.map((key, i) => ({ key, colorId: '', colorName: '', verdict: '', ...(prev.samples || []).find(s => s.key === key), ...(i === idx ? { colorName: name } : {}) }));
    while (list.length > 1 && !list[list.length - 1].colorName.trim() && !list[list.length - 1].formRow) list.pop();
    return { ...prev, samples: list };
  });
  const loadLastItems = () => {
    if (!lastOfBuyer) return;
    if (checkedItemCount(rq) && !window.confirm(`지금 고른 시험 항목을 '${lastOfBuyer.articleNo}' 의뢰(${lastOfBuyer.request?.requestDate || ''}) 항목으로 바꿀까요?`)) return;
    const l = lastOfBuyer.request;
    setRq({
      items: JSON.parse(JSON.stringify(l.items || {})), extraItems: [...(l.extraItems || [])],
      standards: [...(l.standards || [])], speed: l.speed, originals: [...(l.originals || [])], resultBy: l.resultBy,
      kcTarget: l.kcTarget || '', kcItems: [...(l.kcItems || [])], conformity: l.conformity || '', kolas: !!l.kolas,
      fromLast: { id: lastOfBuyer.id, label: [lastOfBuyer.articleNo, l.requestDate].filter(Boolean).join(' · ') },
    });
  };
  // 바이어 양식 — 그 양식 지난 의뢰의 체크를 다시 불러오기 (빈 결제업체 · 참조 · 코팅 · 부위도 지난 값으로)
  //  지금 적어 둔 글자 칸 · 시료 줄('모든 줄' 포함)은 그대로, 재투입 의뢰면 '재검사' 체크도 다시 (리팩토링 · 디버깅 2026-11-30 — 예전엔 다 지워졌음)
  const loadLastForm = () => {
    if (!form || !lastOfForm) return;
    if (!window.confirm(`${form.short} 양식 체크를 '${lastOfForm.articleNo}' 의뢰(${lastOfForm.request?.requestDate || ''}) 그대로 바꿀까요?\n적어 둔 글자 칸 · 시료 줄은 그대로예요.`)) return;
    setRec(prev => {
      const cur = prev.request.buyerForm || {};
      const made = form.makeData({ last: lastOfForm, articleNo: prev.articleNo });
      const keepFilled = (base, mine) => ({ ...(base || {}), ...Object.fromEntries(Object.entries(mine || {}).filter(([, v]) => String(v ?? '').trim())) });
      const merged = { ...cur, id: form.id, checks: made.checks, fields: keepFilled(made.fields, cur.fields), common: keepFilled(made.common, cur.common) };
      const next = prev.request.retestOf?.failed ? form.retestPatch(merged, prev.request.retestOf.failed) : merged;
      return { ...prev, request: { ...prev.request, buyerForm: next } };
    });
  };

  const groupsOf = (side) => KOTITI_ITEM_GROUPS.filter(g => g.side === side);
  const renderGroup = (g) => (
    <div key={g.group} className="border border-slate-200 rounded-lg overflow-hidden">
      <div className="bg-slate-50 px-2 py-1 text-[11px] font-extrabold text-slate-600 border-b border-slate-200">{g.group}</div>
      {g.checkOnly ? (
        <div className="p-2 flex flex-wrap gap-1">
          {g.items.map(it => (
            <Chip key={it.key} on={!!rq.items?.[it.key]?.on} onClick={() => setItem(it.key, { on: !rq.items?.[it.key]?.on })}>{it.label}</Chip>
          ))}
        </div>
      ) : (
        <div className="divide-y divide-slate-100">
          {g.items.map(it => {
            const v = rq.items?.[it.key] || {};
            return (
              <div key={it.key} className={`flex items-center gap-1.5 px-2 py-1 ${v.on ? 'bg-teal-50/60' : ''}`}>
                <label className="flex items-center gap-1.5 min-w-[118px] cursor-pointer text-[12px] font-bold text-slate-700">
                  <input type="checkbox" checked={!!v.on} onChange={() => setItem(it.key, { on: !v.on })} className="accent-teal-600" />
                  {it.label}
                </label>
                {it.options && (
                  <div className="flex gap-1">
                    {it.options.map(o => (
                      <Chip key={o} on={v.on && v.option === o} onClick={() => setItem(it.key, { on: true, option: v.option === o ? '' : o })}>{o}</Chip>
                    ))}
                  </div>
                )}
                <input value={v.count || ''} onChange={e => setItem(it.key, { count: e.target.value, on: v.on || !!e.target.value })}
                  placeholder="시료수" title="시료수 — 비우면 인쇄에 'v'" className="w-14 shrink-0 border border-slate-200 rounded px-1.5 py-0.5 text-[11px] text-center" />
                <input value={v.method || ''} onChange={e => setItem(it.key, { method: e.target.value, on: v.on || !!e.target.value })}
                  placeholder="시험 방법 (예: Random tumble)" className="flex-1 min-w-0 border border-slate-200 rounded px-1.5 py-0.5 text-[11px]" />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  const count = requestTestCount(rec);
  const subtitle = formId === FORM_KOTITI ? 'KOTITI 기본 양식 (일반/KC)'
    : form ? `${form.name} (${form.version}) — 양식 그대로 엑셀로 받아요`
      : '양식은 바이어 파일로 따로 써서 내고, 여기엔 기록만';

  return (
    <ModalBackdrop className="fixed inset-0 z-[150] bg-black/50 backdrop-blur-sm flex items-start justify-center p-3 overflow-y-auto" onClose={requestClose}>
      <div className="bg-slate-50 rounded-2xl w-full max-w-6xl shadow-2xl my-4" onClick={e => e.stopPropagation()}>
        <div className="px-5 py-3 border-b border-slate-200 bg-white rounded-t-2xl sticky top-0 z-10 space-y-2">
          <div className="flex items-center gap-2">
            <FlaskConical className="w-5 h-5 text-teal-600" />
            <h3 className="text-base font-extrabold text-slate-800">시험 의뢰서 <span className="text-xs font-bold text-slate-400">{subtitle}</span></h3>
            {count != null && <span className="text-[11px] text-slate-500 ml-2">시험 {count}개</span>}
            <div className="ml-auto flex gap-2">
              <button onClick={requestClose} className="px-3 py-1.5 text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg flex items-center gap-1"><X className="w-3.5 h-3.5" /> 닫기</button>
              <button onClick={() => doSave(false)} className={`px-3 py-1.5 text-xs font-bold rounded-lg flex items-center gap-1 ${formId === FORM_OTHER ? 'text-white bg-teal-600 hover:bg-teal-700 shadow' : 'text-teal-700 bg-teal-50 border border-teal-200 hover:bg-teal-100'}`}><Save className="w-3.5 h-3.5" /> 저장</button>
              {formId === FORM_KOTITI && <button onClick={() => doSave(true)} className="px-4 py-1.5 text-xs font-bold text-white bg-teal-600 hover:bg-teal-700 rounded-lg flex items-center gap-1 shadow"><Printer className="w-3.5 h-3.5" /> 저장하고 인쇄</button>}
              {form && <button onClick={() => doSave(true)} className="px-4 py-1.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg flex items-center gap-1 shadow"><FileSpreadsheet className="w-3.5 h-3.5" /> 저장하고 엑셀 받기</button>}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold text-slate-500 mr-1">투입 양식</span>
            {FORM_CHOICES.map(c => (
              <button key={c.id} type="button" onClick={() => switchForm(c.id)} title={c.title || ''}
                className={`px-3 py-1 rounded-lg border text-[12px] font-bold ${formId === c.id ? 'bg-slate-800 border-slate-800 text-white' : 'bg-white border-slate-300 text-slate-600 hover:border-slate-500'}`}>
                {c.label}
              </button>
            ))}
            {rq.retestOf && (
              <span className="ml-2 text-[11px] font-bold text-red-700 bg-red-50 border border-red-200 rounded-full px-2 py-0.5 flex items-center gap-1">
                <RotateCcw className="w-3 h-3" /> 재투입 — {rq.retestOf.reportNo || '성적서'} 불합격{rq.retestOf.items?.length ? ` (${rq.retestOf.items.join(', ')})` : ''}
              </span>
            )}
          </div>
        </div>

        <div className="p-4 grid grid-cols-1 lg:grid-cols-2 gap-3">
          {/* 오더 · 시료 */}
          <Section title={`① 오더 · 시료 (${keys[0]}~${keys[keys.length - 1]})`}>
            <label className={LABEL}>생산 현황 오더 <span className="font-normal text-slate-400">— 고르면 컬러 · Article · 바이어가 채워지고, 저장하면 그 컬러가 '발행중'이 돼요</span></label>
            <SearchableSelect options={orderOptions} value={rec.orderId || ''} onChange={pickOrder} placeholder="order# · Article · 바이어 검색 (없으면 비워 두세요)" />
            {order && (
              <div className="mt-2 flex flex-wrap gap-1">
                {(order.colors || []).map(c => {
                  const on = (rec.samples || []).some(s => s.colorId === c.id);
                  const idx = (rec.samples || []).findIndex(s => s.colorId === c.id);
                  return <Chip key={c.id} on={on} onClick={() => toggleColor(c)}>{on ? `${keys[idx]} · ` : ''}{c.name || '(이름 없음)'}</Chip>;
                })}
                {(order.colors || []).length > keys.length && <span className="text-[10px] text-amber-700">한 장에 {keys.length}개({keys[0]}~{keys[keys.length - 1]})까지 — 나머지는 의뢰서를 한 장 더</span>}
              </div>
            )}
            {!order && (
              <div className={`mt-2 grid ${keys.length > 5 ? 'grid-cols-4' : 'grid-cols-5'} gap-1`}>
                {keys.map((k, i) => (
                  <div key={k}>
                    <label className={LABEL}>시료 {k}</label>
                    <input value={rec.samples?.[i]?.colorName || ''} onChange={e => setSampleName(i, e.target.value)} placeholder="컬러" className={INPUT} />
                  </div>
                ))}
              </div>
            )}
            <div className="grid grid-cols-2 gap-2 mt-2">
              <div>
                <label className={LABEL}>Article</label>
                <input list="tr-fabric-articles" value={rec.articleNo || ''} onChange={e => {
                  const art = e.target.value.toUpperCase();
                  //  원단은 그 Article 의 원단으로만 (예전엔 모르는 Article 을 적어도 앞 원단이 남아 섬유 혼용률을 엉뚱하게 제안했음)
                  const fab = fabricOfArticle(fabrics, art);
                  setRec(prev => ({ ...prev, articleNo: art, fabricId: fab?.id || null, request: { ...prev.request, sampleName: (!prev.request.sampleName || prev.request.sampleName === prev.articleNo) ? art : prev.request.sampleName } }));
                }} className={`${INPUT} font-mono font-bold`} />
                <datalist id="tr-fabric-articles">{fabrics.map(f => <option key={f.id} value={f.article}>{f.itemName}</option>)}</datalist>
              </div>
              <div>
                <label className={LABEL}>{formId === FORM_KOTITI ? '신청일' : '투입일 (신청일)'}</label>
                <input type="date" value={rq.requestDate || ''} onChange={e => setRq({ requestDate: e.target.value })} className={INPUT} />
              </div>
            </div>
          </Section>

          {/* ── KOTITI 기본 양식 ── */}
          {formId === FORM_KOTITI && (
            <>
              <Section title="② 시료 정보 (의뢰서에 찍히는 칸)">
                <div className="grid grid-cols-2 gap-2">
                  <div><label className={LABEL}>시료명</label><input value={rq.sampleName || ''} onChange={e => setRq({ sampleName: e.target.value })} className={`${INPUT} font-bold`} /></div>
                  <div><label className={LABEL}>바이어명</label><input value={rec.buyerName || ''} onChange={e => setRec(prev => ({ ...prev, buyerName: e.target.value }))} className={INPUT} /></div>
                  <div><label className={LABEL}>브랜드명</label><input value={rq.brandName || ''} onChange={e => setRq({ brandName: e.target.value })} className={INPUT} /></div>
                  <div><label className={LABEL}>스타일번호</label><input value={rq.styleNo || ''} onChange={e => setRq({ styleNo: e.target.value })} className={INPUT} /></div>
                  <div className="col-span-2">
                    <label className={LABEL}>조성섬유</label>
                    <input value={rq.composition || ''} onChange={e => setRq({ composition: e.target.value })} placeholder="예: 87%Merino Wool 13%Nylon" className={INPUT} />
                    <BlendFillButton blend={blend} value={rq.composition} onFill={v => setRq({ composition: v })} />
                    {fabric && !blend && <p className="mt-1 text-[10px] text-amber-700">아이템 원사의 섬유 조성을 몰라서 자동으로 못 채워요 — 원사 라이브러리에서 넣어 주세요</p>}
                  </div>
                </div>
              </Section>

              <Section title="③ 의뢰 조건" right={lastOfBuyer && (
                <button type="button" onClick={loadLastItems} className="text-[10px] font-bold text-teal-700 bg-teal-50 border border-teal-200 rounded px-2 py-0.5 hover:bg-teal-100">
                  {rec.buyerName} 지난 의뢰 항목 불러오기
                </button>
              )}>
                <div className="space-y-2 text-[12px]">
                  <div className="flex flex-wrap items-center gap-1"><span className="w-20 font-bold text-slate-500">시험규격</span>
                    {STANDARDS.map(s => <Chip key={s} on={(rq.standards || []).includes(s)} onClick={() => setRq({ standards: toggleIn(rq.standards, s) })}>{s}</Chip>)}
                    <Chip on={!!rq.kolas} onClick={() => setRq({ kolas: !rq.kolas })}>KOLAS성적서</Chip>
                  </div>
                  <div className="flex flex-wrap items-center gap-1"><span className="w-20 font-bold text-slate-500">성적서 발급</span>
                    {SPEEDS.map(s => <Chip key={s.key} on={rq.speed === s.key} onClick={() => setRq({ speed: s.key })}>{s.label}</Chip>)}
                  </div>
                  <div className="flex flex-wrap items-center gap-1"><span className="w-20 font-bold text-slate-500">성적서 원본</span>
                    {[['ko', '국문'], ['en', '영문'], ['zh', '중문'], ['ja', '일문']].map(([k, l]) => <Chip key={k} on={(rq.originals || []).includes(k)} onClick={() => setRq({ originals: toggleIn(rq.originals, k) })}>{l}</Chip>)}
                    <span className="ml-2 text-[11px] text-slate-500">부본수 국문</span>
                    <input value={rq.copies?.ko || ''} onChange={e => setRq({ copies: { ...rq.copies, ko: e.target.value } })} className="w-10 border border-slate-200 rounded px-1 text-center" />
                    <span className="text-[11px] text-slate-500">영문</span>
                    <input value={rq.copies?.en || ''} onChange={e => setRq({ copies: { ...rq.copies, en: e.target.value } })} className="w-10 border border-slate-200 rounded px-1 text-center" />
                  </div>
                  <div className="flex flex-wrap items-center gap-1"><span className="w-20 font-bold text-slate-500">결과 수령</span>
                    {RESULT_BY.map(s => <Chip key={s.key} on={rq.resultBy === s.key} onClick={() => setRq({ resultBy: s.key })}>{s.label}</Chip>)}
                  </div>
                  <div className="flex flex-wrap items-center gap-1"><span className="w-20 font-bold text-slate-500">시료 반환</span>
                    {[['', '안 함'], ['card', '결과 카드(시험시편)'], ['rest', '잔여 시료']].map(([k, l]) => <Chip key={k || 'none'} on={(rq.returnSample || '') === k} onClick={() => setRq({ returnSample: k })}>{l}</Chip>)}
                  </div>
                  <div className="flex flex-wrap items-center gap-1"><span className="w-20 font-bold text-slate-500">KC 대상</span>
                    {[{ key: '', label: '해당 없음' }, ...KC_TARGETS].map(s => <Chip key={s.key || 'none'} on={(rq.kcTarget || '') === s.key} onClick={() => setRq({ kcTarget: s.key })}>{s.label}</Chip>)}
                  </div>
                  <div className="flex flex-wrap items-center gap-1"><span className="w-20 font-bold text-slate-500">KC 적용품목</span>
                    {KC_ITEMS.map(s => <Chip key={s.key} on={(rq.kcItems || []).includes(s.key)} onClick={() => setRq({ kcItems: toggleIn(rq.kcItems, s.key) })}>{s.label}</Chip>)}
                  </div>
                  <div className="flex flex-wrap items-center gap-1"><span className="w-20 font-bold text-slate-500">적합성 진술</span>
                    {[['', '안 고름'], ['need', '필요'], ['noneed', '불필요']].map(([k, l]) => <Chip key={k || 'none'} on={(rq.conformity || '') === k} onClick={() => setRq({ conformity: k })}>{l}</Chip>)}
                  </div>
                </div>
              </Section>

              <Section title="메모 (의뢰서에는 안 찍혀요)">
                <textarea value={rec.memo || ''} onChange={e => setRec(prev => ({ ...prev, memo: e.target.value }))} rows={4} className={`${INPUT} resize-none`} placeholder="예: 바이어 요청 — 일광견뢰도 재시험" />
                {rq.fromLast && <p className="mt-1.5 text-[10px] text-teal-700">시험 항목 · 조건은 같은 바이어 지난 의뢰({rq.fromLast.label})에서 가져왔어요.</p>}
              </Section>

              <div className="lg:col-span-2">
                <Section title="④ 시험 항목">
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                    <div className="space-y-2">
                      {groupsOf('left').map(renderGroup)}
                      <div className="border border-slate-200 rounded-lg overflow-hidden">
                        <div className="bg-slate-50 px-2 py-1 text-[11px] font-extrabold text-slate-600 border-b border-slate-200 flex items-center">
                          기타 항목 (수기)
                          <button type="button" onClick={() => setRq({ extraItems: [...(rq.extraItems || []), ''] })} className="ml-auto text-teal-700 flex items-center gap-0.5"><Plus className="w-3 h-3" /> 줄 추가</button>
                        </div>
                        <div className="p-2 space-y-1">
                          {(rq.extraItems || []).length === 0 && <p className="text-[11px] text-slate-400">예: Skew after Washing · Abrasion Resistance (Martindale) ASTM D4966</p>}
                          {(rq.extraItems || []).map((t, i) => (
                            <div key={i} className="flex gap-1">
                              <input value={t} onChange={e => setRq({ extraItems: rq.extraItems.map((x, j) => (j === i ? e.target.value : x)) })} className="flex-1 border border-slate-200 rounded px-1.5 py-0.5 text-[12px]" />
                              <button type="button" onClick={() => setRq({ extraItems: rq.extraItems.filter((_, j) => j !== i) })} className="p-1 text-slate-400 hover:text-red-500"><Minus className="w-3 h-3" /></button>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                    <div className="space-y-2">{groupsOf('right').map(renderGroup)}</div>
                  </div>
                </Section>
              </div>
            </>
          )}

          {/* ── 등록된 바이어 양식 (코오롱스포츠 …) ── */}
          {form && (
            <>
              <BuyerFormSections form={form} rec={rec} setRec={setRec} ctx={{ settings, fabric }} blend={blend} />
              <Section title="메모 (양식에는 안 찍혀요)" className="lg:col-span-2" right={lastOfForm && (
                <button type="button" onClick={loadLastForm} className="text-[10px] font-bold text-teal-700 bg-teal-50 border border-teal-200 rounded px-2 py-0.5 hover:bg-teal-100">
                  지난 {form.short} 의뢰 체크 불러오기
                </button>
              )}>
                <textarea value={rec.memo || ''} onChange={e => setRec(prev => ({ ...prev, memo: e.target.value }))} rows={2} className={`${INPUT} resize-none`} placeholder="예: 코오롱 MD 요청 — 일광견뢰도 영문 성적서" />
              </Section>
            </>
          )}

          {/* ── 기타 바이어 양식 (등록 안 된 양식 — 기록만) ── */}
          {formId === FORM_OTHER && (
            <>
              <Section title="② 양식 정보">
                <div className="grid grid-cols-2 gap-2">
                  <div className="col-span-2">
                    <label className={LABEL}>양식 이름</label>
                    <input list="tr-other-forms" value={rq.formName || ''} onChange={e => setRq({ formName: e.target.value })} placeholder="예: Deckers 시험 의뢰서" className={`${INPUT} font-bold`} />
                    <datalist id="tr-other-forms">{otherFormNames.map(n => <option key={n} value={n} />)}</datalist>
                  </div>
                  <div className="col-span-2">
                    <label className={LABEL}>시험기관</label>
                    <div className="flex flex-wrap items-center gap-1">
                      {TEST_LABS.filter(l => l !== '기타').map(l => <Chip key={l} on={rq.lab === l} onClick={() => setRq({ lab: l })}>{l}</Chip>)}
                      <input value={TEST_LABS.includes(rq.lab) ? '' : (rq.lab || '')} onChange={e => setRq({ lab: e.target.value })} placeholder="다른 곳 (직접)" className="w-32 border border-slate-200 rounded px-1.5 py-0.5 text-[12px]" />
                    </div>
                  </div>
                  <div><label className={LABEL}>바이어명</label><input value={rec.buyerName || ''} onChange={e => setRec(prev => ({ ...prev, buyerName: e.target.value }))} className={INPUT} /></div>
                  <div><label className={LABEL}>조성섬유 (기록용)</label><input value={rq.composition || ''} onChange={e => setRq({ composition: e.target.value })} placeholder={blend || ''} className={INPUT} /></div>
                </div>
                <p className="mt-2 text-[10px] text-slate-500">양식은 바이어 파일로 따로 써서 내 주세요. 자주 쓰는 양식이면 파일을 Claude에게 주시면 등록해서 엑셀로 바로 채워지게 해 드려요.</p>
              </Section>
              <Section title="메모">
                <textarea value={rec.memo || ''} onChange={e => setRec(prev => ({ ...prev, memo: e.target.value }))} rows={5} className={`${INPUT} resize-none`} placeholder="예: 세탁견뢰도 · 필링 · pH — 바이어 양식으로 KOTITI 투입" />
              </Section>
            </>
          )}
        </div>
      </div>
      <UnsavedChangesDialog {...dialogProps} message="시험 의뢰서에 저장하지 않은 내용이 있어요." />
    </ModalBackdrop>
  );
};
