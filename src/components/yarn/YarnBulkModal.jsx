import React, { useRef, useState } from 'react';
import { Truck, X } from 'lucide-react';
import { ModalBackdrop } from '../common/ModalBackdrop';
import { findImportCountry } from '../../utils/costModel';
import { num } from '../../utils/helpers';
import { ImportBrackets } from './YarnParts';
import { importCountriesBySupplier, supplierKey, yarnSupplierNames } from './yarnRowModel';

// ============================================================
// 업체별 일괄변경 — 고른 업체의 모든 원사 공급처 줄을 한 번에 (2026-12-30 원사 라이브러리 화면에서 꺼냄 — 규칙은 그대로)
//  운반비 금액 / 수입사 지정(국가) / 수입 해제. 처음엔 업체가 모두 골라져 있음
//  열려 있을 때만 그림 (부르는 쪽에서 {열림 && <YarnBulkModal />})
// ============================================================

const MODES = [
  { key: 'freight', label: '운반비 금액 변경', run: '운반비 한꺼번에 바꾸기', desc: '국내 업체 운반비(원/kg)를 한 번에 바꿔요' },
  { key: 'import', label: '수입사로 지정', run: '수입사로 지정', desc: '운반비가 원가 설정의 국가별 kg 구간으로 계산돼요' },
  { key: 'domestic', label: '수입 해제', run: '수입 해제', desc: '[수입] 체크를 풀어요 — 운반비는 원사마다 적어 둔 금액(￦/kg)으로 돌아가요' },
];
const Title = ({ children }) => <h4 className="text-sm font-extrabold text-slate-800">{children}</h4>;

/** @param {Function} saveBatchToCloud 일괄 저장 (App) — 성공 true / 실패 false (실패 알림은 App) */
export const YarnBulkModal = ({ yarnLibrary = [], costSettings, saveBatchToCloud, onClose }) => {
  const [suppliers] = useState(() => yarnSupplierNames(yarnLibrary));
  const [importNames] = useState(() => importCountriesBySupplier(yarnLibrary, costSettings));
  const [picked, setPicked] = useState(suppliers);
  const [mode, setMode] = useState('freight');
  const [amount, setAmount] = useState('');
  const [countryId, setCountryId] = useState(() => findImportCountry(costSettings).id); // 기본 국가 (중국)
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const country = findImportCountry(costSettings, countryId);
  const toggle = (name) => setPicked(prev => (prev.includes(name) ? prev.filter(s => s !== name) : [...prev, name]));

  // 무엇으로 바꿀지 — { patch, ask(확인 글자), done(끝난 뒤 알림) } 또는 막는 이유(글자)
  const planOf = () => {
    if (picked.length === 0) return '바꿀 업체를 하나 이상 골라 주세요.';
    const names = picked.join(', ');
    if (mode === 'freight') {
      const freight = Number(amount);
      if (amount === '' || Number.isNaN(freight) || freight < 0) return '운반비 금액을 숫자로 적어 주세요.';
      return {
        patch: { freight },
        ask: `고른 업체(${names})의 운반비를 ￦${num(freight)}(으)로 바꿀까요?\n(수입사로 지정된 줄은 수입을 해제했을 때 이 금액이 쓰여요)`,
        done: '고른 업체의 운반비를 바꿨어요.',
      };
    }
    if (mode === 'import') {
      return {
        patch: { isImport: true, importCountry: country.id },
        ask: `고른 업체(${names})를 수입사(${country.name})로 지정할까요?\n운반비가 원가 설정의 '${country.name}' kg 구간으로 계산돼요.`,
        done: `고른 업체를 수입사(${country.name})로 지정했어요.\n관세는 바뀌지 않았어요 — 원사마다 관세(%)가 맞는지 확인해 주세요.`,
      };
    }
    return {
      patch: { isImport: false },
      ask: `고른 업체(${names})의 수입사 지정을 해제할까요?\n운반비는 원사마다 적어 둔 금액으로 돌아가요.`,
      done: '고른 업체의 수입사 지정을 해제했어요.\n관세는 바뀌지 않았어요 — 관세가 남은 원사는 목록에 \'원가 확인\'으로 보여요. 국내 원사면 0으로 고쳐 주세요.',
    };
  };

  // [저장 규약] 저장 성공(true)일 때만 창 닫기. 실패하면 창 그대로
  const run = async () => {
    if (busyRef.current) return;
    const plan = planOf();
    if (typeof plan === 'string') { window.alert(plan); return; }
    if (!window.confirm(plan.ask)) return;
    const isPicked = (s) => picked.includes(supplierKey(s?.name));
    const changed = yarnLibrary.filter(y => (y.suppliers || []).some(isPicked))
      .map(y => ({ ...y, suppliers: y.suppliers.map(s => (isPicked(s) ? { ...s, ...plan.patch } : s)) }));
    if (changed.length === 0) { onClose(); window.alert('바꿀 원사가 없어요.'); return; }
    busyRef.current = true;
    setBusy(true);
    try {
      if (!await saveBatchToCloud('yarns', changed)) return;
      onClose();
      window.alert(plan.done);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  return (
    <ModalBackdrop className="fixed inset-0 z-[120] bg-black/50 flex items-center justify-center p-2 sm:p-4" onClose={onClose}>
      <div role="dialog" aria-label="업체별 일괄변경" className="bg-white rounded-2xl w-full max-w-xl max-h-[94vh] shadow-2xl flex flex-col">
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3 border-b border-slate-200 shrink-0">
          <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2"><Truck className="w-5 h-5 text-emerald-600" /> 업체별 일괄변경</h3>
          <button type="button" onClick={onClose} aria-label="닫기" title="닫기" className="text-slate-400 hover:text-slate-600 shrink-0"><X className="w-6 h-6" /></button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          <section>
            <Title>1. 무엇을 바꿀까요?</Title>
            <div className="mt-1.5 grid grid-cols-3 gap-1.5">
              {MODES.map(m => (
                <button key={m.key} type="button" onClick={() => setMode(m.key)} aria-pressed={mode === m.key}
                  className={`h-9 px-1 rounded-md border text-xs sm:text-sm font-bold ${mode === m.key ? 'bg-emerald-600 border-emerald-600 text-white' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'}`}>{m.label}</button>
              ))}
            </div>
            <p className="mt-1 text-[11px] text-slate-500">{MODES.find(m => m.key === mode).desc}</p>
            {mode === 'freight' && (
              <label className="mt-2 flex items-center gap-2 text-xs font-bold text-slate-600">
                새 운반비 ￦/kg
                <input type="number" min="0" value={amount} onChange={e => setAmount(e.target.value)} placeholder="0" aria-label="새 운반비"
                  className="w-36 h-9 border border-slate-300 rounded-md px-2 text-right text-base font-mono font-bold text-slate-800 outline-none focus:border-emerald-500 focus:ring-2 ring-emerald-100" />
              </label>
            )}
            {mode === 'import' && (
              <div className="mt-2 text-[11px]">
                <label className="flex items-center gap-2 text-xs font-bold text-slate-600">
                  수입 국가
                  <select value={country.id} onChange={e => setCountryId(e.target.value)} className="h-9 min-w-[144px] border border-slate-300 rounded-md px-2 text-sm font-bold text-slate-800 bg-white outline-none focus:border-emerald-500">
                    {(costSettings?.importCountries || []).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </label>
                <div className="mt-1.5 bg-emerald-50/60 border border-emerald-100 rounded-md px-2.5 py-1.5">
                  <b className="text-emerald-700">{country.name} 운반비 (원사 kg 구간 · 원가 설정)</b>
                  <ImportBrackets country={country} />
                </div>
              </div>
            )}
          </section>

          <section>
            <div className="flex items-center gap-2">
              <Title>2. 어느 업체에?</Title>
              <span className="text-[11px] text-slate-500"><b className="font-mono text-indigo-700">{picked.length}</b>/{suppliers.length} 고름</span>
              <span className="ml-auto flex gap-3 text-xs font-bold">
                <button type="button" onClick={() => setPicked(suppliers)} className="text-indigo-700 hover:underline">전체선택</button>
                <button type="button" onClick={() => setPicked([])} className="text-slate-500 hover:underline">선택해제</button>
              </span>
            </div>
            <div className="mt-1.5 grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {suppliers.map(name => (
                <label key={name} title={name} className={`flex items-center gap-2 min-w-0 px-2 py-1.5 rounded-md border cursor-pointer ${picked.includes(name) ? 'bg-indigo-50 border-indigo-200 text-indigo-900' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'}`}>
                  <input type="checkbox" checked={picked.includes(name)} onChange={() => toggle(name)} className="w-4 h-4 shrink-0 accent-indigo-600" />
                  <span className="min-w-0">
                    <span className="block text-xs font-bold truncate">{name}</span>
                    {importNames.has(name) && <span className="block text-[10px] font-bold text-emerald-700 truncate">수입 · {importNames.get(name).join(', ')}</span>}
                  </span>
                </label>
              ))}
            </div>
            {suppliers.length === 0 && <p className="mt-1.5 py-6 text-center text-xs text-slate-500 border border-slate-200 rounded-md">원사에 적은 공급처가 없어요</p>}
          </section>
        </div>

        <div className="flex items-center justify-end gap-2 px-4 sm:px-5 py-3 border-t border-slate-200 shrink-0 bg-slate-50 rounded-b-2xl">
          <button type="button" onClick={onClose} className="bg-white border border-slate-300 text-slate-600 px-4 py-2 rounded-lg hover:bg-slate-50 text-sm font-bold">취소</button>
          <button type="button" onClick={run} disabled={busy} className="bg-emerald-600 text-white px-5 py-2 rounded-lg hover:bg-emerald-700 text-sm font-bold disabled:opacity-60 disabled:cursor-wait">{busy ? '바꾸는 중…' : MODES.find(m => m.key === mode).run}</button>
        </div>
      </div>
    </ModalBackdrop>
  );
};
