import React from 'react';
import { Plus, Minus, Wand2 } from 'lucide-react';
import { MINI_BTN, MINI_PLAIN } from '../counsel/counselTableStyle';
import { FIBER_SUGGESTIONS, fiberTotal, fibersError, fibersText, guessFibersFromYarnName, normalizeFibers, isCoveringYarnName } from '../../utils/fiberContent';

// ============================================================
// 원사 등록 · 수정 창의 '섬유 조성' 칸 (대표님 요청 2026-11-29 — 설계서 보강 A)
//  · 줄마다 섬유 이름 + % (합계 100%) — 원단 '섬유 혼용률'을 계산하는 데 씀 (utils/fiberContent)
//  · [이름에서 채우기]: 원사 이름(SW/N 87/13 · NYLON 70D · SPAN 40D …)에서 추측 — 누를 때만, 고칠 수 있음
//  · 비워 두면 저장은 되지만, 이 원사가 들어간 원단은 섬유 혼용률이 '모름'으로 나옴
// ============================================================

const fieldCls = 'h-8 border border-slate-200 rounded-md text-sm bg-white outline-none focus:border-indigo-400 focus:ring-2 ring-indigo-100';

export const YarnFiberEditor = ({ yarnName, fibers, onChange }) => {
  const rows = Array.isArray(fibers) ? fibers : [];
  const total = fiberTotal(rows);
  const err = fibersError(rows);
  const guess = guessFibersFromYarnName(yarnName);
  const guessText = fibersText(guess);
  const sameAsGuess = guessText && guessText === fibersText(rows);

  const setRow = (idx, field, value) => onChange(rows.map((r, i) => (i === idx ? { ...r, [field]: value } : r)));
  const addRow = () => onChange([...rows, { name: '', pct: rows.length ? '' : 100 }]);
  const removeRow = (idx) => onChange(rows.filter((_, i) => i !== idx));
  const fillFromName = () => {
    if (!guess.length) return;
    if (normalizeFibers(rows).length && !window.confirm(`지금 적힌 섬유 조성을 '${guessText}'(으)로 바꿀까요?`)) return;
    onChange(guess.map(g => ({ ...g })));
  };

  return (
    <section>
      <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
        <h4 className="text-sm font-extrabold text-slate-800">섬유 조성</h4>
        <span className="text-[11px] text-slate-500">원단의 섬유 혼용률(예: 59%Merino Wool 37%Nylon 4%PU)을 자동으로 계산할 때 써요</span>
        <div className="ml-auto flex flex-wrap gap-1.5">
          {guess.length > 0 && !sameAsGuess && (
            <button type="button" onClick={fillFromName} title="원사 이름에서 추측한 값이에요 — 채운 뒤 고칠 수 있어요"
              className={`${MINI_BTN} bg-violet-50 border-violet-200 text-violet-700 hover:bg-violet-100`}>
              <Wand2 className="w-3.5 h-3.5" /> 이름에서 채우기 <span className="font-normal">→ {guessText}</span>
            </button>
          )}
          <button type="button" onClick={addRow} className={`${MINI_BTN} ${MINI_PLAIN}`}><Plus className="w-3.5 h-3.5" /> 섬유 추가</button>
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="text-[11px] text-slate-500 bg-slate-50 border border-slate-200 rounded-md px-3 py-2">
          아직 안 적었어요. 이 원사가 들어간 원단은 섬유 혼용률이 '모름'으로 나와요.
          {isCoveringYarnName(yarnName) && ' 커버링사는 이름만으로 비율을 알 수 없어서 직접 적어 주세요 (예: Nylon 83 / PU 17).'}
        </p>
      ) : (
        <div className="space-y-1.5">
          <datalist id="fiber-suggestions">
            {FIBER_SUGGESTIONS.map(f => <option key={f} value={f} />)}
          </datalist>
          {rows.map((r, idx) => (
            <div key={idx} className="flex items-center gap-1.5">
              <input type="text" list="fiber-suggestions" value={r.name ?? ''} onChange={e => setRow(idx, 'name', e.target.value)} aria-label="섬유 이름"
                placeholder="섬유 이름 (예: Merino Wool(17.5mic))" className={`${fieldCls} flex-1 min-w-0 px-2.5`} />
              <div className="relative w-24 shrink-0">
                <input type="number" min="0" max="100" step="0.1" value={r.pct ?? ''} onChange={e => setRow(idx, 'pct', e.target.value)} aria-label="섬유 비율 %"
                  className={`${fieldCls} w-full pl-2 pr-6 text-right font-mono font-bold`} />
                <span className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-slate-500">%</span>
              </div>
              <button type="button" onClick={() => removeRow(idx)} title="이 줄 빼기" aria-label={`${r.name || '섬유'} 줄 빼기`}
                className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-md"><Minus className="w-4 h-4" /></button>
            </div>
          ))}
          <p className={`text-[11px] font-bold ${err ? 'text-red-600' : 'text-emerald-600'}`}>
            {err || `✓ 합계 ${total}%`}
          </p>
        </div>
      )}
    </section>
  );
};
