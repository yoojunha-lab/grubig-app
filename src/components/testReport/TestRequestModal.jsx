import React, { useMemo, useRef, useState } from 'react';
import { X, Save, Printer, FlaskConical, Wand2, Plus, Minus } from 'lucide-react';
import { ModalBackdrop } from '../common/ModalBackdrop';
import { UnsavedChangesDialog } from '../common/UnsavedChangesDialog';
import { SearchableSelect } from '../common/SearchableSelect';
import { useUnsavedGuard } from '../../hooks/useUnsavedGuard';
import {
  KOTITI_ITEM_GROUPS, STANDARDS, SPEEDS, RESULT_BY, KC_TARGETS, KC_ITEMS, SAMPLE_KEYS,
  compositionOf, checkedItemCount, lastRequestOfBuyer,
} from '../../utils/testReportModel';

// ============================================================
// 시험 의뢰서 작성 창 (KOTITI 기본 양식 — 대표님 요청 2026-11-29, B1)
//  · 생산 현황 오더를 고르면 컬러(최대 5개 — 시료 A~E) · Article · 바이어 · 섬유 혼용률(조성섬유)이 채워짐
//  · 시험 항목 · 규격 · 발급 조건은 같은 바이어 지난 의뢰로 미리 체크 (바이어를 바꾸면 [지난 의뢰 항목 불러오기])
//  · [저장] / [저장하고 인쇄] — 저장하면 생산 현황 그 컬러 '발행중' (useTestReport)
//  props: initial(기록) · isNew · orders · fabrics · yarnLibrary · records · onSave(rec, { print }) → 저장본 | null · onClose
// ============================================================

const INPUT = 'w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-300';
const LABEL = 'block text-[11px] font-bold text-slate-500 mb-0.5';
const Chip = ({ on, onClick, children, title }) => (
  <button type="button" onClick={onClick} title={title}
    className={`px-2 py-0.5 rounded-full border text-[11px] font-bold transition-colors ${on ? 'bg-teal-600 border-teal-600 text-white' : 'bg-white border-slate-300 text-slate-600 hover:border-teal-400'}`}>
    {children}
  </button>
);
const Section = ({ title, children, right = null }) => (
  <section className="bg-white border border-slate-200 rounded-xl p-3">
    <div className="flex items-center gap-2 mb-2">
      <h4 className="text-xs font-extrabold text-slate-700">{title}</h4>
      {right && <div className="ml-auto">{right}</div>}
    </div>
    {children}
  </section>
);

const toggleIn = (list, v) => ((list || []).includes(v) ? (list || []).filter(x => x !== v) : [...(list || []), v]);

export const TestRequestModal = ({ initial, isNew = false, orders = [], fabrics = [], yarnLibrary = [], records = [], onSave, onClose }) => {
  const [rec, setRec] = useState(() => JSON.parse(JSON.stringify(initial)));
  const [confirmOpen, setConfirmOpen] = useState(false);
  const savingRef = useRef(false);
  //  새 의뢰는 빈 양식 기준 — 오더 · 지난 의뢰에서 채운 내용도 저장 전이면 '저장할까요?' (팝업 창 규약 — terminology §4)
  const [blankBase] = useState(() => (isNew ? {
    ...initial, orderId: null, orderNo: '', articleNo: '', fabricId: null, buyerName: '',
    samples: [{ key: 'A', colorId: '', colorName: '', verdict: '' }],
    request: { ...initial.request, sampleName: '', composition: '', items: {}, extraItems: [], fromLast: null },
  } : null));
  const guard = useUnsavedGuard(rec, true, { initial: blankBase });
  const rq = rec.request || {};

  const setRq = (patch) => setRec(prev => ({ ...prev, request: { ...prev.request, ...patch } }));
  const setItem = (key, patch) => setRec(prev => {
    const items = { ...(prev.request.items || {}) };
    const next = { ...(items[key] || {}), ...patch };
    if (!next.on && !next.count && !next.method && !next.option) delete items[key]; else items[key] = next;
    return { ...prev, request: { ...prev.request, items } };
  });

  const order = useMemo(() => orders.find(o => o.id === rec.orderId) || null, [orders, rec.orderId]);
  const fabric = useMemo(() => fabrics.find(f => (rec.fabricId && String(f.id) === String(rec.fabricId))
    || String(f.article || '').trim().toUpperCase() === String(rec.articleNo || '').trim().toUpperCase()) || null, [fabrics, rec.fabricId, rec.articleNo]);
  const blend = fabric ? compositionOf(fabric, yarnLibrary) : '';
  const orderOptions = useMemo(() => orders
    .filter(o => o.orderNumber)
    .map(o => ({ id: o.id, name: [o.orderNumber, o.articleNo, o.customer, o.detail].filter(Boolean).join(' · ') })), [orders]);
  const lastOfBuyer = lastRequestOfBuyer(records.filter(r => r.id !== rec.id), rec.buyerName);

  // 오더 고르기 — 컬러는 앞에서 5개까지 시료로 (나중에 체크로 바꿀 수 있음)
  const pickOrder = (id) => {
    const o = orders.find(x => x.id === id) || null;
    setRec(prev => {
      const art = String(o?.articleNo || prev.articleNo || '').trim();
      const fab = fabrics.find(f => String(f.article || '').trim().toUpperCase() === art.toUpperCase()) || null;
      return {
        ...prev,
        orderId: o?.id || null,
        orderNo: o?.orderNumber || '',
        articleNo: art,
        fabricId: fab?.id || o?.linkedFabricId || null,
        buyerName: prev.buyerName || o?.customer || '',
        samples: (o?.colors || []).slice(0, SAMPLE_KEYS.length).map((c, i) => ({ key: SAMPLE_KEYS[i], colorId: c.id, colorName: c.name || '', verdict: '' })),
        request: {
          ...prev.request,
          sampleName: prev.request.sampleName || art,
          composition: prev.request.composition || (fab ? compositionOf(fab, yarnLibrary) : ''),
        },
      };
    });
  };
  // 오더 컬러 체크 → 시료 A~E (체크한 순서가 아니라 오더 컬러 순서)
  const toggleColor = (color) => setRec(prev => {
    const on = (prev.samples || []).some(s => s.colorId === color.id);
    const ids = on ? prev.samples.filter(s => s.colorId !== color.id).map(s => s.colorId) : [...prev.samples.map(s => s.colorId), color.id];
    const picked = (order?.colors || []).filter(c => ids.includes(c.id)).slice(0, SAMPLE_KEYS.length);
    return { ...prev, samples: picked.map((c, i) => ({ key: SAMPLE_KEYS[i], colorId: c.id, colorName: c.name || '', verdict: '' })) };
  });
  const setSampleName = (idx, name) => setRec(prev => {
    const list = [...(prev.samples || [])];
    while (list.length <= idx) list.push({ key: SAMPLE_KEYS[list.length], colorId: '', colorName: '', verdict: '' });
    list[idx] = { ...list[idx], colorName: name };
    return { ...prev, samples: list.filter((s, i) => i <= idx || s.colorName) };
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

  const doSave = async (print = false) => {
    if (savingRef.current) return false;
    savingRef.current = true;
    try {
      const saved = await onSave(rec, { print });
      if (saved) guard.rebase();
      return !!saved;
    } finally {
      savingRef.current = false;
    }
  };
  const requestClose = () => { if (guard.isDirty()) setConfirmOpen(true); else onClose(); };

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

  return (
    <ModalBackdrop className="fixed inset-0 z-[150] bg-black/50 backdrop-blur-sm flex items-start justify-center p-3 overflow-y-auto" onClose={requestClose}>
      <div className="bg-slate-50 rounded-2xl w-full max-w-6xl shadow-2xl my-4" onClick={e => e.stopPropagation()}>
        <div className="flex items-center gap-2 px-5 py-3 border-b border-slate-200 bg-white rounded-t-2xl sticky top-0 z-10">
          <FlaskConical className="w-5 h-5 text-teal-600" />
          <h3 className="text-base font-extrabold text-slate-800">시험 의뢰서 <span className="text-xs font-bold text-slate-400">KOTITI 기본 양식 (일반/KC)</span></h3>
          <span className="text-[11px] text-slate-500 ml-2">시험 항목 {checkedItemCount(rq)}개</span>
          <div className="ml-auto flex gap-2">
            <button onClick={requestClose} className="px-3 py-1.5 text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg flex items-center gap-1"><X className="w-3.5 h-3.5" /> 닫기</button>
            <button onClick={() => doSave(false)} className="px-3 py-1.5 text-xs font-bold text-teal-700 bg-teal-50 border border-teal-200 hover:bg-teal-100 rounded-lg flex items-center gap-1"><Save className="w-3.5 h-3.5" /> 저장</button>
            <button onClick={() => doSave(true)} className="px-4 py-1.5 text-xs font-bold text-white bg-teal-600 hover:bg-teal-700 rounded-lg flex items-center gap-1 shadow"><Printer className="w-3.5 h-3.5" /> 저장하고 인쇄</button>
          </div>
        </div>

        <div className="p-4 grid grid-cols-1 lg:grid-cols-2 gap-3">
          {/* 오더 · 시료 */}
          <Section title="① 오더 · 시료 (A~E)">
            <label className={LABEL}>생산 현황 오더 <span className="font-normal text-slate-400">— 고르면 컬러 · Article · 바이어가 채워지고, 저장하면 그 컬러가 '발행중'이 돼요</span></label>
            <SearchableSelect options={orderOptions} value={rec.orderId || ''} onChange={pickOrder} placeholder="order# · Article · 바이어 검색 (없으면 비워 두세요)" />
            {order && (
              <div className="mt-2 flex flex-wrap gap-1">
                {(order.colors || []).map(c => {
                  const on = (rec.samples || []).some(s => s.colorId === c.id);
                  const idx = (rec.samples || []).findIndex(s => s.colorId === c.id);
                  return <Chip key={c.id} on={on} onClick={() => toggleColor(c)}>{on ? `${SAMPLE_KEYS[idx]} · ` : ''}{c.name || '(이름 없음)'}</Chip>;
                })}
                {(order.colors || []).length > SAMPLE_KEYS.length && <span className="text-[10px] text-amber-700">한 장에 5개(A~E)까지 — 나머지는 의뢰서를 한 장 더</span>}
              </div>
            )}
            {!order && (
              <div className="mt-2 grid grid-cols-5 gap-1">
                {SAMPLE_KEYS.map((k, i) => (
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
                  const fab = fabrics.find(f => String(f.article || '').trim().toUpperCase() === art.trim());
                  setRec(prev => ({ ...prev, articleNo: art, fabricId: fab?.id || prev.fabricId || null, request: { ...prev.request, sampleName: (!prev.request.sampleName || prev.request.sampleName === prev.articleNo) ? art : prev.request.sampleName } }));
                }} className={`${INPUT} font-mono font-bold`} />
                <datalist id="tr-fabric-articles">{fabrics.map(f => <option key={f.id} value={f.article}>{f.itemName}</option>)}</datalist>
              </div>
              <div>
                <label className={LABEL}>신청일</label>
                <input type="date" value={rq.requestDate || ''} onChange={e => setRq({ requestDate: e.target.value })} className={INPUT} />
              </div>
            </div>
          </Section>

          {/* 시료 정보 */}
          <Section title="② 시료 정보 (의뢰서에 찍히는 칸)">
            <div className="grid grid-cols-2 gap-2">
              <div><label className={LABEL}>시료명</label><input value={rq.sampleName || ''} onChange={e => setRq({ sampleName: e.target.value })} className={`${INPUT} font-bold`} /></div>
              <div><label className={LABEL}>바이어명</label><input value={rec.buyerName || ''} onChange={e => setRec(prev => ({ ...prev, buyerName: e.target.value }))} className={INPUT} /></div>
              <div><label className={LABEL}>브랜드명</label><input value={rq.brandName || ''} onChange={e => setRq({ brandName: e.target.value })} className={INPUT} /></div>
              <div><label className={LABEL}>스타일번호</label><input value={rq.styleNo || ''} onChange={e => setRq({ styleNo: e.target.value })} className={INPUT} /></div>
              <div className="col-span-2">
                <label className={LABEL}>조성섬유</label>
                <input value={rq.composition || ''} onChange={e => setRq({ composition: e.target.value })} placeholder="예: 87%Merino Wool 13%Nylon" className={INPUT} />
                {blend && blend !== rq.composition && (
                  <button type="button" onClick={() => setRq({ composition: blend })} className="mt-1 text-[10px] font-bold text-violet-700 bg-violet-50 border border-violet-200 rounded px-1.5 py-0.5 hover:bg-violet-100 inline-flex items-center gap-1">
                    <Wand2 className="w-3 h-3" /> 섬유 혼용률로 채우기 → {blend}
                  </button>
                )}
                {fabric && !blend && <p className="mt-1 text-[10px] text-amber-700">아이템 원사의 섬유 조성을 몰라서 자동으로 못 채워요 — 원사 라이브러리에서 넣어 주세요</p>}
              </div>
            </div>
          </Section>

          {/* 의뢰 조건 */}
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

          {/* 메모 */}
          <Section title="메모 (의뢰서에는 안 찍혀요)">
            <textarea value={rec.memo || ''} onChange={e => setRec(prev => ({ ...prev, memo: e.target.value }))} rows={4} className={`${INPUT} resize-none`} placeholder="예: 바이어 요청 — 일광견뢰도 재시험" />
            {rq.fromLast && <p className="mt-1.5 text-[10px] text-teal-700">시험 항목 · 조건은 같은 바이어 지난 의뢰({rq.fromLast.label})에서 가져왔어요.</p>}
          </Section>

          {/* 시험 항목 */}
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
        </div>
      </div>
      <UnsavedChangesDialog
        open={confirmOpen}
        message="시험 의뢰서에 저장하지 않은 내용이 있어요."
        onSave={async () => { setConfirmOpen(false); if (await doSave(false)) onClose(); }}
        onDiscard={() => { setConfirmOpen(false); onClose(); }}
        onKeepEditing={() => setConfirmOpen(false)}
      />
    </ModalBackdrop>
  );
};
