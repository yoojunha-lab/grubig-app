import React, { useMemo, useState } from 'react';
import { Save, Trash2, PackagePlus, PackageMinus, ClipboardCheck } from 'lucide-react';
import { SearchableSelect } from '../common/SearchableSelect';
import { useDialogForm } from '../../hooks/useDialogForm';
import { DialogShell, Problem, FooterButtons, primaryBtn } from './LabdipDialogShell';
import { LdField, ldInputCls, LabdipDevChip } from './LabdipParts';
import { SampleStockChip } from './LabdipSampleParts';
import { todayLocalISO, formatMonthDay } from '../../utils/helpers';
import { fieldsFromFabric, fieldsFromDev, labdipDevOptions, labdipFabricOptions } from '../../utils/labdipModel';
import { SAMPLE_MOVES, SAMPLE_STATES, sampleInfoOf, sampleRefOf, sampleMoveProblem, sampleAfterMove, sampleYdText } from '../../utils/labdipSampleModel';

// ============================================================
// LAB-DIP 시료 창 2개 (2026-12-24) — ① 넣기 · 쓰기 · 세어서 맞추기  ② 시료 기록
//  · 창 틀 · '저장할까요?' · 저장 중 잠금은 L/D 진행 창과 같은 부품 (LabdipDialogShell · useDialogForm)
//  · L/D 의뢰에 넣는 시료는 여기서 안 씀 — L/D 작성 화면 '시료 투입 YD' (두 번 빠지지 않게 안내)
// ============================================================

const blankMoveForm = () => ({ fabricId: '', devOption: '', article: '', yd: '', date: todayLocalISO(), memo: '' });

/**
 * ① 넣기 · 쓰기 · 세어서 맞추기
 *  type: 'in' | 'out' | 'count' · target: { item, sample, yd, ref, lastAt } (없으면 아이템부터 고름 — 넣기만)
 *  onSave(target, type, { yd, date, memo }) → 저장됐으면 true
 */
export const SampleMoveDialog = ({ type, target = null, book, onSave, onClose }) => {
  const meta = SAMPLE_MOVES[type];
  const picking = !target;
  const { form, setForm, dirty, problem, setProblem, busy, run } = useDialogForm(blankMoveForm);
  const patch = (fields) => setForm(prev => ({ ...prev, ...fields }));
  const fabricOptions = useMemo(() => labdipFabricOptions(book.ctx.savedFabrics), [book]);
  const devOptions = useMemo(() => labdipDevOptions(book.ctx).options, [book]);

  // 고른 아이템 — 원단 / 개발 건 / 직접 적은 ARTICLE 중 하나 (L/D 작성 화면과 같은 차례)
  const picked = (() => {
    if (!picking) return target;
    const fabric = form.fabricId ? book.ctx.savedFabrics.find(f => String(f.id) === String(form.fabricId)) : null;
    const dev = form.devOption ? devOptions.find(o => o.id === form.devOption) : null;
    const src = fabric ? fieldsFromFabric(fabric) : dev ? fieldsFromDev(dev) : { article: form.article };
    const info = sampleInfoOf(src, book);
    return info ? { ...info, ref: sampleRefOf(src) } : null;
  })();
  const nowYd = picked?.sample ? picked.yd : null;
  const ready = !!picked && !sampleMoveProblem(type, form.yd);
  const after = ready ? sampleAfterMove(nowYd, type, form.yd) : null;

  const submit = (keepOpen = false) => run(async () => {
    if (!picked) { setProblem('어느 아이템 시료인지 골라 주세요. (원단 · 개발 건 · ARTICLE 중 하나)'); return; }
    const issue = sampleMoveProblem(type, form.yd);
    if (issue) { setProblem(issue); return; }
    const ok = await onSave(picked, type, { yd: form.yd, date: form.date || todayLocalISO(), memo: form.memo });
    if (!ok) return;
    if (keepOpen) setForm(blankMoveForm());
    else onClose();
  });

  return (
    <DialogShell width={560} title={picking ? '시료 넣기' : `${picked.item.article || '시료'} — ${meta.label}`}
      subtitle={picking ? '어느 아이템 시료가 몇 YD 있는지 넣어요' : picked.item.itemName}
      onClose={onClose} dirty={dirty} onSaveDirty={() => submit(false)} dirtyMessage="아직 저장하지 않았어요. 저장할까요?"
      footer={close => (
        <FooterButtons onCancel={close}>
          {picking && (
            <button type="button" onClick={() => submit(true)} disabled={busy}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-teal-700 bg-white border border-teal-300 rounded-lg hover:bg-teal-50 disabled:opacity-50">
              <PackagePlus className="w-3.5 h-3.5" /> 저장하고 계속 넣기
            </button>
          )}
          <button type="button" onClick={() => submit(false)} disabled={busy} className={primaryBtn}><Save className="w-3.5 h-3.5" /> 저장</button>
        </FooterButtons>
      )}>
      <div className={`p-4 space-y-3 ${picking ? 'min-h-[430px]' : ''}`}>
        {picking && (
          <>
            <LdField label="원단 관리에서 고르기">
              <SearchableSelect value={form.fabricId} options={fabricOptions} placeholder="Article · 원단명으로 검색"
                onChange={id => patch({ fabricId: id || '', ...(id ? { devOption: '', article: '' } : {}) })} />
            </LdField>
            <LdField label="또는 개발 건에서 고르기" hint="아직 Article이 없을 때">
              <SearchableSelect value={form.devOption} options={devOptions} placeholder="개발번호 · 바이어 · 품목명으로 검색"
                onChange={id => patch({ devOption: id || '', ...(id ? { fabricId: '', article: '' } : {}) })} />
            </LdField>
            <LdField label="또는 ARTICLE 직접 적기" hint="원단 관리에도 개발 건에도 없을 때">
              <input value={form.article} onChange={e => patch({ article: e.target.value.toUpperCase(), fabricId: '', devOption: '' })}
                placeholder="PW1050" className={`${ldInputCls} font-mono font-bold uppercase`} />
            </LdField>
          </>
        )}

        {picked && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
            {picking && <span className="text-sm font-mono font-extrabold text-slate-800">{picked.item.article}</span>}
            <SampleStockChip yd={nowYd} state={picked.state} />
            {after !== null && (
              <span className={`text-xs font-extrabold ${SAMPLE_STATES[after < 0 ? 'over' : 'ok'].text}`}>
                → 저장하면 {sampleYdText(after)}{after < 0 ? ' (재고보다 많이 써요 — 저장은 돼요)' : ''}
              </span>
            )}
            {!picked.sample && <span className="text-[11px] text-slate-500">처음 넣는 시료예요 — 지금 실제로 있는 YD를 넣어 주세요</span>}
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <LdField label={`${meta.ydLabel} *`}>
            <input value={form.yd} onChange={e => patch({ yd: e.target.value })} inputMode="decimal" placeholder={type === 'count' ? '예: 4.2 (없으면 0)' : '예: 5'}
              onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); submit(false); } }}
              data-autofocus={picking ? undefined : ''} className={`${ldInputCls} font-mono font-bold placeholder:font-sans placeholder:font-normal`} />
          </LdField>
          <LdField label={meta.dateLabel}>
            <input type="date" value={form.date} onChange={e => patch({ date: e.target.value })} className={ldInputCls} />
          </LdField>
          <LdField label="메모" hint="선택" className="col-span-2">
            <input value={form.memo} onChange={e => patch({ memo: e.target.value })}
              placeholder={type === 'in' ? '예: 킹텍스에서 받은 생지 / 프리세팅한 것' : type === 'out' ? '예: 바이어 스와치로 보냄 / 버림' : '예: 연말 재고 조사'} className={ldInputCls} />
          </LdField>
        </div>
        {type === 'out' && <p className="text-[11px] text-slate-500">L/D 의뢰에 넣는 시료는 여기 말고 <b>L/D 작성 화면 '시료 투입 YD'</b>에 적어 주세요 — 두 곳에 적으면 두 번 빠져요.</p>}
        {type === 'count' && <p className="text-[11px] text-slate-500">지금 센 YD가 기준이 돼요. 이 전에 넣고 쓴 기록은 남지만 재고 계산에는 더 안 들어가요.</p>}
      </div>
      <Problem text={problem} />
    </DialogShell>
  );
};

const KIND_CLS = {
  in: 'bg-teal-50 text-teal-700 border-teal-200',
  out: 'bg-slate-100 text-slate-600 border-slate-300',
  count: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  ld: 'bg-blue-50 text-blue-700 border-blue-200',
};
const actionBtn = 'flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-bold';

/**
 * ② 시료 기록 — 언제 · 누가 · 몇 YD를 넣고 썼는지 (최근 것이 위) + 메모
 *  L/D 투입 줄은 L/D NO.를 누르면 그 L/D로 (거기서 고침), 나머지 줄은 🗑로 지움
 *  메모를 고치다 [넣기] · [쓰기] · [세어서 맞추기] · L/D NO.를 눌러도 '저장할까요?'를 물음 (leave)
 */
export const SampleHistoryDialog = ({ row, onMove, onRemoveMove, onSaveMemo, onDelete, onOpenLabdip, onClose }) => {
  const [memo, setMemo] = useState(row.memo);
  const memoDirty = memo.trim() !== row.memo;
  const saveMemo = async () => (memoDirty ? onSaveMemo(row, memo) : true);
  const list = [...row.timeline].reverse();
  return (
    <DialogShell width={720} title={`${row.item.article || '시료'} — 시료 기록`} subtitle={row.item.itemName}
      onClose={onClose} dirty={memoDirty} onSaveDirty={async (go) => { if (await saveMemo()) go(); }} dirtyMessage="메모를 저장하지 않았어요. 저장할까요?"
      footer={close => (
        <div className="flex items-center justify-between gap-2">
          <button type="button" onClick={async () => { if (await onDelete(row)) onClose(); }} className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-red-600 bg-white border border-slate-300 rounded-lg hover:bg-red-50">
            <Trash2 className="w-3.5 h-3.5" /> 시료 지우기
          </button>
          <button type="button" onClick={close} className="px-3 py-1.5 text-xs font-bold text-slate-600 bg-white border border-slate-300 rounded-lg hover:bg-slate-100">닫기</button>
        </div>
      )}>
      {leave => (<div className="p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <SampleStockChip yd={row.yd} state={row.state} />
          <LabdipDevChip link={row.item.devLink} size="md" />
          <div className="flex flex-wrap gap-1.5 md:ml-auto">
            <button type="button" onClick={() => leave(() => onMove('in', row))} className={`${actionBtn} bg-teal-600 border-teal-600 text-white hover:bg-teal-700`}><PackagePlus className="w-3.5 h-3.5" /> 넣기</button>
            <button type="button" onClick={() => leave(() => onMove('out', row))} className={`${actionBtn} bg-white border-slate-300 text-slate-600 hover:bg-slate-50`}><PackageMinus className="w-3.5 h-3.5" /> 쓰기</button>
            <button type="button" onClick={() => leave(() => onMove('count', row))} className={`${actionBtn} bg-white border-slate-300 text-slate-600 hover:bg-slate-50`}><ClipboardCheck className="w-3.5 h-3.5" /> 세어서 맞추기</button>
          </div>
        </div>
        <LdField label="메모" hint="생지 · 프리세팅 구분, 보관 자리">
          <div className="flex gap-1.5">
            <input value={memo} onChange={e => setMemo(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); saveMemo(); } }}
              placeholder="예: 생지 / 2층 선반" className={ldInputCls} />
            <button type="button" onClick={saveMemo} disabled={!memoDirty} className={`${primaryBtn} shrink-0`}><Save className="w-3.5 h-3.5" /> 메모 저장</button>
          </div>
        </LdField>
        <div className="border border-slate-200 rounded-lg overflow-x-auto">
          <table className="w-full text-left min-w-[560px]">
            <thead>
              <tr className="bg-slate-100/70 text-[11px] font-extrabold text-slate-500 border-b border-slate-200">
                <th className="px-2 py-1.5 w-16">날짜</th>
                <th className="px-2 py-1.5 w-24">구분</th>
                <th className="px-2 py-1.5 w-20 text-right">YD</th>
                <th className="px-2 py-1.5 w-20 text-right">남은 YD</th>
                <th className="px-2 py-1.5">L/D NO. · 메모</th>
                <th className="px-2 py-1.5 w-20">담당</th>
                <th className="px-2 py-1.5 w-9" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {list.map(r => (
                <tr key={r.id} className={r.skipped ? 'opacity-50' : ''}>
                  <td className="px-2 py-1.5 text-xs font-mono text-slate-600">{formatMonthDay(r.date) || '-'}</td>
                  <td className="px-2 py-1.5"><span className={`inline-block px-1.5 py-px rounded border text-[10px] font-extrabold whitespace-nowrap ${KIND_CLS[r.kind]}`}>{r.kind === 'ld' ? `L/D 투입${r.roundNo > 1 ? ` ${r.roundNo}차` : ''}` : SAMPLE_MOVES[r.kind].done}</span></td>
                  <td className={`px-2 py-1.5 text-xs font-mono font-bold text-right ${r.kind === 'in' ? 'text-teal-700' : 'text-slate-700'}`}>{r.kind === 'in' ? '+' : r.kind === 'count' ? '=' : '−'}{r.yd}</td>
                  <td className={`px-2 py-1.5 text-xs font-mono font-extrabold text-right ${r.balance < 0 ? 'text-red-600' : 'text-slate-800'}`}>{r.skipped ? '–' : r.balance}</td>
                  <td className="px-2 py-1.5 text-xs text-slate-600">
                    {r.kind === 'ld'
                      ? <button type="button" onClick={() => leave(() => onOpenLabdip(r.ldId))} title="이 L/D 열기 — 투입 YD는 거기서 고쳐요" className="font-mono font-bold text-blue-700 hover:underline">{r.ldNo || 'L/D 열기'}</button>
                      : r.memo}
                    {r.skipped && <span className="ml-1.5 text-[10px] text-slate-500">시료를 처음 넣기 전 — 재고에 안 셈</span>}
                  </td>
                  <td className="px-2 py-1.5 text-[11px] text-slate-500 truncate">{r.by || '-'}</td>
                  <td className="px-1 py-1.5">
                    {r.kind !== 'ld' && (
                      <button type="button" onClick={async () => { const last = row.sample.moves.length <= 1; if (await onRemoveMove(row, r) && last) onClose(); }} title="잘못 적은 기록 지우기" className="p-1 rounded text-slate-400 hover:text-red-600 hover:bg-red-50"><Trash2 className="w-3.5 h-3.5" /></button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>)}
    </DialogShell>
  );
};
