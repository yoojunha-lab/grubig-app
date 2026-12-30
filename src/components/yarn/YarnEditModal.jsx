import React, { useMemo, useState } from 'react';
import { AlertTriangle, Box, Plus, Save, Settings, Trash2, X } from 'lucide-react';
import { ModalBackdrop } from '../common/ModalBackdrop';
import { SearchPickField } from '../common/SearchPickField';
import { UnsavedChangesDialog } from '../common/UnsavedChangesDialog';
import { MINI_BTN, MINI_PLAIN } from '../counsel/counselTableStyle';
import { useGuardedModal } from '../../hooks/useGuardedModal';
import { findImportCountry, isImportSupplier } from '../../utils/costModel';
import { checkYarnNameDuplicate, cleanYarnName, describeYarn, num } from '../../utils/helpers';
import { YarnFiberEditor } from './YarnFiberEditor';
import { ImportBrackets } from './YarnParts';
import { importCountriesBySupplier, supplierKey, supplierPriceInfo, yarnMoney } from './yarnRowModel';

// ============================================================
// 원사 창 — 새 원사 · 고치기 (2026-12-30 원사 라이브러리 화면에서 꺼냄)
//  · 열려 있을 때만 그림 (부르는 쪽에서 {열림 && <YarnEditModal />}) · 저장 규칙은 hooks/domains/useYarn
//  · 고친 내용이 있으면 닫기 전에 '저장할까요?' (팝업 창 규약 — 예전엔 묻지 않고 사라졌음)
//  · 공급처마다 '내수 단가'가 바로 보임 — 단가 · 환율 · 관세 · 운반비가 원가에 어떻게 들어가는지
//  · z-[120]: 업체 고르는 목록(200) · 원가 설정(9995) · 업체 목록 관리(9999)가 이 창 위에 뜨게
// ============================================================

const inputCls = 'w-full h-8 border border-slate-200 rounded-md px-2 text-sm bg-white outline-none focus:border-indigo-400 focus:ring-2 ring-indigo-100';
const numCls = `${inputCls} text-right font-mono font-bold`;

const Field = ({ label, required, className = '', children }) => (
  <div className={`min-w-0 ${className}`}>
    <div className="mb-0.5 text-[11px] font-bold text-slate-500 whitespace-nowrap">{label}{required && <span className="text-red-500"> *</span>}</div>
    {children}
  </div>
);

/** 같은 이름 원사 안내 — 빨강: 저장 막힘 / 노랑: 예전부터 겹쳐 있던 원사를 이름 그대로 고치는 중 (저장됨 — 대표님 결정 2026-11-16) */
const SameNameNotice = ({ name, dup }) => {
  if (!dup.others.length) return null;
  const spelledDiff = dup.others.some(o => cleanYarnName(o.name) !== cleanYarnName(name));
  return (
    <div className={`mt-1 rounded-md border px-2.5 py-1.5 text-[11px] leading-snug ${dup.blocked ? 'bg-red-50 border-red-200 text-red-700' : 'bg-amber-50 border-amber-200 text-amber-800'}`}>
      <div className="font-bold flex items-center gap-1"><AlertTriangle className="w-3.5 h-3.5 shrink-0" /> {dup.blocked ? '이미 있는 원사예요:' : '같은 이름 원사가 또 있어요:'}</div>
      {dup.others.map(o => <div key={o.id} className="ml-[18px] font-bold">{describeYarn(o)}</div>)}
      <div className="ml-[18px] mt-0.5">{dup.blocked ? '이름을 바꾸거나, 목록에서 그 원사를 고쳐 주세요.' : '예전부터 이름이 겹쳐 있던 원사예요. 이름을 그대로 두면 저장돼요.'}</div>
      {dup.blocked && spelledDiff && <div className="ml-[18px] mt-0.5">띄어쓰기 · 대소문자가 달라도 같은 이름으로 봐요.</div>}
    </div>
  );
};

/** 공급처 한 줄 — 대표 · 업체명 · 화폐 · 단가 · 관세 · 수입 · 운반비(수입이면 국가) + 내수 단가 · 수입 구간 · 단가 기록 */
const SupplierRow = ({ sup, only, options, exchangeRates, costSettings, supplierActs, onManageSuppliers, onOpenImportFreight }) => {
  const set = (field) => (value) => supplierActs.change(sup.id, field, value);
  const typed = (field) => (e) => set(field)(e.target.value);
  const isImport = isImportSupplier(sup);
  const country = isImport ? findImportCountry(costSettings, sup.importCountry) : null;
  const countries = costSettings?.importCountries || [];
  const info = supplierPriceInfo(sup, exchangeRates, costSettings);
  const keptFreight = Number(sup.freight) || 0;
  const name = sup.name || '이름 없는 업체';
  return (
    <div className={`bg-white rounded-lg border px-3 py-2.5 ${sup.isDefault ? 'border-indigo-300 ring-2 ring-indigo-50' : 'border-slate-200'}`}>
      <div className="grid grid-cols-6 md:grid-cols-[44px_minmax(0,1fr)_72px_112px_68px_44px_116px_28px] items-end gap-x-2 gap-y-1.5">
        <label className="flex flex-col items-center cursor-pointer" title="원가는 대표 업체 단가로 계산해요">
          <span className="mb-0.5 text-[11px] font-bold text-slate-500">대표</span>
          <span className="h-8 flex items-center"><input type="radio" name="defaultSup" checked={!!sup.isDefault} onChange={() => set('isDefault')(true)} aria-label={`${name} 대표로`} className="w-4 h-4 accent-indigo-600 cursor-pointer" /></span>
        </label>
        <Field label="업체명" className={only ? 'col-span-5 md:col-span-1' : 'col-span-4 md:col-span-1'}>
          <SearchPickField value={sup.name || ''} options={options} onPick={set('name')} label="공급처" placeholder="업체 고르기" className={`${inputCls} font-bold uppercase`}
            manage={onManageSuppliers && { label: '업체 목록 관리', onClick: onManageSuppliers }} />
        </Field>
        <Field label="화폐" className="order-2 col-span-2 md:order-none md:col-span-1">
          <select value={sup.currency || 'KRW'} onChange={typed('currency')} aria-label={`${name} 화폐`} className={`${inputCls} !px-1 font-bold`}>
            <option value="KRW">￦ 원화</option>
            <option value="USD">$ 달러</option>
          </select>
        </Field>
        <Field label="단가 /kg" className="order-2 col-span-2 md:order-none md:col-span-1">
          <input type="number" min="0" value={sup.price ?? ''} onChange={typed('price')} placeholder="0" aria-label={`${name} 단가`} className={numCls} />
        </Field>
        <Field label="관세 %" className="order-2 col-span-2 md:order-none md:col-span-1">
          <input type="number" min="0" value={sup.tariff ?? ''} onChange={typed('tariff')} placeholder="0" aria-label={`${name} 관세 %`} className={numCls} />
        </Field>
        <label className="order-2 col-span-2 md:order-none md:col-span-1 flex flex-col items-center cursor-pointer" title="수입사면 체크 — 운반비가 원가 설정의 국가별 kg 구간으로 계산돼요">
          <span className={`mb-0.5 text-[11px] font-bold ${isImport ? 'text-emerald-700' : 'text-slate-500'}`}>수입</span>
          <span className="h-8 flex items-center"><input type="checkbox" checked={isImport} onChange={e => set('isImport')(e.target.checked)} aria-label={`${name} 수입사`} className="w-4 h-4 accent-emerald-600 cursor-pointer" /></span>
        </label>
        {isImport ? (
          <Field label="수입 국가" className="order-2 col-span-4 md:order-none md:col-span-1">
            <select value={country.id} onChange={typed('importCountry')} aria-label={`${name} 수입 국가`} className={`${inputCls} font-bold text-emerald-800`}>
              {!countries.some(c => c.id === country.id) && <option value={country.id}>{country.name}</option>}
              {countries.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
        ) : (
          <Field label="운반비 ￦/kg" className="order-2 col-span-4 md:order-none md:col-span-1">
            <input type="number" min="0" value={sup.freight ?? ''} onChange={typed('freight')} placeholder="0" aria-label={`${name} 운반비`} className={numCls} />
          </Field>
        )}
        {!only && (
          <button type="button" onClick={() => supplierActs.remove(sup.id)} aria-label={`${name} 빼기`} title="이 공급처 빼기"
            className="order-1 md:order-none h-8 w-7 justify-self-end flex items-center justify-center rounded text-slate-400 hover:text-red-600 hover:bg-red-50"><Trash2 className="w-4 h-4" /></button>
        )}
      </div>

      <div className="mt-2 pt-1.5 border-t border-slate-100 space-y-1 text-[11px] text-slate-600 md:pl-[52px]">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <span className="font-bold text-slate-500">내수 단가 /kg</span>
          {info.hasPrice
            ? <><b className="font-mono text-[13px] text-blue-700">￦{info.domText}</b>{info.how !== info.money && <span className="text-slate-500">= {info.how}</span>}</>
            : <span className="text-slate-500">단가를 적으면 계산돼요</span>}
        </div>
        {isImport && (
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="font-bold text-emerald-700">{country.name} 운반비 (원사 kg 구간)</span>
            <ImportBrackets country={country} />
            {onOpenImportFreight && <button type="button" onClick={onOpenImportFreight} className="font-bold text-emerald-700 underline underline-offset-2 hover:text-emerald-900 whitespace-nowrap">구간 금액 수정</button>}
            {keptFreight > 0 && <span className="text-slate-500">· 적어 둔 운반비 ￦{num(keptFreight)}는 [수입]을 풀면 다시 써요</span>}
            {!(Number(sup.tariff) > 0) && <span className="font-bold text-amber-700">· 관세 0%예요 — 관세가 있으면 넣어 주세요</span>}
          </div>
        )}
        {sup.history?.length > 0 && (
          <div className="flex flex-wrap items-center gap-1">
            <span className="mr-1 font-bold text-slate-500">단가 기록</span>
            {sup.history.map((h, i) => (
              <span key={i} className={`inline-flex items-center gap-1 h-5 rounded border pl-1.5 font-mono whitespace-nowrap ${i === 0 ? 'bg-indigo-50 border-indigo-200 text-indigo-800' : 'bg-white border-slate-200 text-slate-600'}`}>
                {h.date} <b>{yarnMoney(sup.currency, h.price)}</b>{i === 0 && <span className="font-sans text-[10px] font-bold">최신</span>}
                <button type="button" onClick={() => supplierActs.deleteHistory(sup.id, i)} aria-label={`${h.date} 단가 기록 지우기`} title="이 기록 지우기" className="px-0.5 text-slate-400 hover:text-red-600"><X className="w-3 h-3" /></button>
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

/**
 * @param {Object}   supplierActs  공급처 줄 처리 { add · change(id, 칸, 값) · remove(id) · deleteHistory(id, 몇 번째) }
 * @param {string[]} categories    분류 목록
 * @param {string[]} yarnSuppliers 등록한 원사 업체 이름들
 * @param {Function} onSave        저장 — 성공 true
 */
export const YarnEditModal = ({ yarnInput, setYarnInput, editingYarnId, yarnLibrary, categories = [], yarnSuppliers = [], supplierActs, exchangeRates, costSettings, onSave, onClose, onManageSuppliers, onOpenImportFreight }) => {
  const [busy, setBusy] = useState(false);
  const { doSave, requestClose, dialogProps } = useGuardedModal(yarnInput, { onSave, onClose });
  const save = async () => {
    setBusy(true);
    try { if (await doSave()) onClose(); } finally { setBusy(false); }
  };
  const set = (patch) => setYarnInput(prev => ({ ...prev, ...patch }));

  const editing = editingYarnId ? (yarnLibrary || []).find(y => y.id === editingYarnId) : null;
  const dup = useMemo(() => checkYarnNameDuplicate(yarnLibrary, yarnInput.name, editingYarnId), [yarnLibrary, yarnInput.name, editingYarnId]);

  // 고를 수 있는 업체 — 등록한 업체 + 이 원사에 이미 있는 이름 (목록에 없는 예전 이름도 보이게). 수입사는 '수입 · 국가', 이 원사에 이미 넣은 업체는 못 고름
  const importNames = useMemo(() => importCountriesBySupplier(yarnLibrary, costSettings), [yarnLibrary, costSettings]);
  const used = yarnInput.suppliers.map(s => supplierKey(s.name));
  const names = [...new Set([...yarnSuppliers.map(supplierKey), ...used])].filter(Boolean).sort((a, b) => a.localeCompare(b, 'ko'));
  const optionsFor = (sup) => names.map(value => {
    const taken = used.includes(value) && value !== supplierKey(sup.name);
    return { value, disabled: taken, note: taken ? '이미 넣음' : importNames.has(value) ? `수입 · ${importNames.get(value).join(', ')}` : '' };
  });
  const category = yarnInput.category || '';

  return (
    <>
      <ModalBackdrop className="fixed inset-0 z-[120] bg-black/50 flex items-center justify-center p-2 sm:p-4" onClose={requestClose}>
        <div role="dialog" aria-label={editingYarnId ? '원사 고치기' : '새 원사 등록'} className="bg-white rounded-2xl w-full max-w-4xl max-h-[94vh] shadow-2xl flex flex-col">
          <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3 border-b border-slate-200 shrink-0">
            <h3 className="min-w-0 text-lg font-bold text-slate-800 flex items-center gap-2">
              <Box className="w-5 h-5 text-indigo-600 shrink-0" />
              <span className="truncate">{editingYarnId ? `원사 고치기${editing?.name ? ` — ${editing.name}` : ''}` : '새 원사 등록'}</span>
            </h3>
            <button type="button" onClick={requestClose} aria-label="닫기" title="닫기" className="text-slate-400 hover:text-slate-600 shrink-0"><X className="w-6 h-6" /></button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
            <section className="grid grid-cols-[104px_minmax(0,1fr)] md:grid-cols-[120px_minmax(0,1fr)_minmax(0,1fr)] gap-x-2 gap-y-1.5 items-start">
              <Field label="분류" required>
                <select value={category} onChange={e => set({ category: e.target.value })} aria-label="분류" className={`${inputCls} font-bold uppercase`}>
                  <option value="" disabled>분류 고르기</option>
                  {category && !categories.includes(category) && <option value={category}>{category}</option>}
                  {categories.map(cat => <option key={cat} value={cat}>{cat}</option>)}
                </select>
              </Field>
              <Field label="원사명" required>
                <input type="text" value={yarnInput.name} onChange={e => set({ name: e.target.value.toUpperCase() })} autoFocus={!editingYarnId} placeholder="예: 2/48 WOOL" aria-label="원사명"
                  className={`${inputCls} font-bold uppercase placeholder:normal-case placeholder:font-normal ${dup.blocked ? '!border-red-400' : ''}`} />
                <SameNameNotice name={yarnInput.name} dup={dup} />
              </Field>
              <Field label="메모" className="col-span-2 md:col-span-1">
                <input type="text" value={yarnInput.remarks} onChange={e => set({ remarks: e.target.value })} placeholder="특이사항" aria-label="메모" className={inputCls} />
              </Field>
            </section>

            <YarnFiberEditor yarnName={yarnInput.name} fibers={yarnInput.fibers} onChange={(fibers) => set({ fibers })} />

            <section>
              <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                <h4 className="text-sm font-extrabold text-slate-800">공급처 단가</h4>
                <span className="text-[11px] text-slate-500">원가는 <b className="text-indigo-700">대표</b> 업체 단가로 계산해요</span>
                <div className="ml-auto flex gap-1.5">
                  {onManageSuppliers && <button type="button" onClick={onManageSuppliers} title="공급처를 고르는 목록에 업체 추가 · 삭제" className={`${MINI_BTN} ${MINI_PLAIN}`}><Settings className="w-3.5 h-3.5" /> 업체 목록 관리</button>}
                  <button type="button" onClick={supplierActs.add} className={`${MINI_BTN} bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100`}><Plus className="w-3.5 h-3.5" /> 공급처 추가</button>
                </div>
              </div>
              <div className="space-y-2">
                {yarnInput.suppliers.map(sup => (
                  <SupplierRow key={sup.id} sup={sup} only={yarnInput.suppliers.length === 1} options={optionsFor(sup)} exchangeRates={exchangeRates} costSettings={costSettings}
                    supplierActs={supplierActs} onManageSuppliers={onManageSuppliers} onOpenImportFreight={onOpenImportFreight} />
                ))}
              </div>
            </section>
          </div>

          <div className="flex items-center justify-end gap-2 px-4 sm:px-5 py-3 border-t border-slate-200 shrink-0 bg-slate-50 rounded-b-2xl">
            <span className="mr-auto min-w-0 text-[11px] text-slate-500">저장하면 이 원사를 쓰는 원단의 원가도 바로 바뀌어요</span>
            <button type="button" onClick={requestClose} className="shrink-0 bg-white border border-slate-300 text-slate-600 px-4 py-2 rounded-lg hover:bg-slate-50 text-sm font-bold">취소</button>
            <button type="button" onClick={save} disabled={busy} className="shrink-0 bg-indigo-600 text-white px-5 py-2 rounded-lg hover:bg-indigo-700 text-sm font-bold inline-flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-wait">
              <Save className="w-4 h-4" /> {busy ? '저장하는 중…' : '저장'}
            </button>
          </div>
        </div>
      </ModalBackdrop>
      <UnsavedChangesDialog {...dialogProps} message="원사에 저장하지 않은 내용이 있어요. 저장할까요?" />
    </>
  );
};
