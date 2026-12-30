import React, { useState } from 'react';
import { ChevronDown, ChevronRight, FileText, Plus } from 'lucide-react';
import { ExpandRow } from '../common/ExpandRow';
import { CostWarningBox } from '../cost/CostWarnings';
import { COUNSEL_GRID, CT, MINI_BTN } from '../counsel/counselTableStyle';
import { HistoryFieldLine, HistoryWho } from '../design-sheet/HistoryFieldLine';
import { historyReasonLabel } from '../design-sheet/constants';
import { KNIT_FEE_MODE_LABEL, COST_TABLE_TIERS } from '../../constants/costing';
import { calculateGYd, fmtMan, num } from '../../utils/helpers';
import { widthText } from '../../utils/labdipModel';
import { dyeingFeeText, fabricFiberLabel, fabricYarnMix, sheetKnitText } from './fabricRowModel';

// ============================================================
// 원단 관리 — ▸ 로 펼친 내용 (PC 표 · 휴대폰 카드 공용, 2026-12-30). 보기만 — 고치기는 줄을 눌러 설계서 창에서
//  왼쪽: 설계서 · 사용 원사 · 스펙(G/YD) · 편직 · 가공 · 비고 · 변경 이력 / 오른쪽: 구간별 원가 · 구간별 생산 조건 (기본 · 2K · 3K · 5K)
//  (예전엔 스펙 · 편직 · 가공이 줄 안에 네 줄씩 있어서 한 화면에 여섯 줄뿐이었음)
// ============================================================

/** 값들을 ' · '로 이어 붙임 — 빈 것은 빼고, 좁으면 묶음째 다음 줄로 */
const Line = ({ parts }) => (
  <div className="flex flex-wrap items-baseline gap-x-1">
    {parts.filter(Boolean).map((p, i) => <span key={i} className="max-w-full break-words">{i > 0 && <span className="text-slate-400">· </span>}{p}</span>)}
  </div>
);
const V = ({ label, title, children }) => <span title={title}>{label} <b className="font-mono text-slate-800">{children}</b></span>;

/** 설계서 변경 이력 (예전 설계서 보관함 펼친 칸과 같은 내용) */
const SheetHistory = ({ history }) => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(v => !v)} aria-expanded={open} className="inline-flex items-center gap-0.5 font-bold text-amber-700 hover:text-amber-900">
        {open ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}{history.length}건 {open ? '접기' : '보기'}
      </button>
      {open && (
        <div className="mt-1 space-y-2 max-h-56 overflow-y-auto pr-1">
          {history.map((entry, idx) => (
            <div key={idx} className="pl-2.5 border-l-2 border-amber-300">
              <p className="font-bold text-amber-700">
                {new Date(entry.date).toLocaleString('ko-KR', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                <HistoryWho entry={entry} />
              </p>
              {entry.reason && <p className="text-slate-600 bg-amber-50 px-1.5 rounded inline-block border border-amber-100">{historyReasonLabel(entry)}: {entry.reason}</p>}
              {Object.entries(entry.fields || {}).map(([fieldKey, oldValue]) => (
                <HistoryFieldLine key={fieldKey} fieldKey={fieldKey} oldValue={oldValue} entry={entry} className="text-[11px]" />
              ))}
            </div>
          ))}
        </div>
      )}
    </>
  );
};

const cell = 'px-1.5 py-1 whitespace-nowrap';
/** 구간별 표 — 항목 + 4구간 (견적서 단가 구간 COST_TABLE_TIERS, 3K 강조). rows: [{ label, value(구간 결과), total }] */
const TierTable = ({ title, note, c, rows }) => (
  <div className="w-full md:w-auto min-w-0 max-w-full">
    <div className="mb-0.5 text-[11px]"><b className="text-slate-600">{title}</b> <span className="text-slate-500">{note}</span></div>
    <div className="border border-slate-200 overflow-x-auto">
      <table className={`w-full text-left border-collapse bg-white ${COUNSEL_GRID}`}>
        <thead>
          <tr className={CT.headRow}>
            <th className={cell}>항목</th>
            {COST_TABLE_TIERS.map(t => <th key={t.key} title={t.sub || t.label} className={`${cell} text-right`}>{t.short}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.filter(Boolean).map(r => (
            <tr key={r.label} className={`border-b border-slate-100 ${r.total ? 'bg-slate-50' : ''}`}>
              <td className={`${cell} text-[11px] ${r.total ? 'font-extrabold text-slate-800' : 'font-bold text-slate-500'}`} title={r.title}>{r.label}</td>
              {COST_TABLE_TIERS.map(t => (
                <td key={t.key} className={`${cell} text-[11px] font-mono text-right ${r.total ? 'font-extrabold text-emerald-800' : t.main ? 'font-bold text-slate-800' : 'text-slate-600'} ${t.main ? 'bg-emerald-50/60' : ''}`}>{r.value(c[t.key] || {})}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </div>
);

export const FabricExpand = ({ row, c, yarnLibrary, knitAlarm = '', viewMode, act }) => {
  const { f, sheet } = row;
  const yarns = fabricYarnMix(f, yarnLibrary);
  const fiber = fabricFiberLabel(f, yarnLibrary);
  const risk = Number(f.riskMarginPct || 0);
  const realGYd = calculateGYd(Number(f.gsm), Number(f.widthFull));
  const kgTiers = (Array.isArray(f.knitKgRateTiers) ? f.knitKgRateTiers : []).filter(t => Number(t?.fromKg) > 0).length;
  const articled = String(sheet?.stageEnteredAt?.articled || '').slice(0, 10);
  const money = (key) => (t) => num(t[viewMode]?.[key], viewMode);
  const btn = `${MINI_BTN} bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100`;
  return (
    <div className="py-2 pl-3 md:pl-9 pr-3 space-y-2 cursor-default" onClick={e => e.stopPropagation()}>
      <CostWarningBox warnings={c.costWarnings} className="max-w-[760px]" />
      <div className="flex flex-wrap items-start gap-x-5 gap-y-2">
        <div className="w-full md:w-auto md:flex-1 md:min-w-[380px] md:max-w-[600px] space-y-1">
          <ExpandRow label="설계서">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              {sheet ? (
                <>
                  <Line parts={[
                    <b key="no" className="font-mono text-slate-800">{row.devNo || <span className="font-sans">자체 설계</span>}</b>,
                    sheet.status === 'dropped' && <b key="drop" className="text-red-600">Drop된 설계서</b>,
                    sheet.eztexOrderNo && <V key="ez" label="EZ-TEX">{sheet.eztexOrderNo}</V>,
                    row.buyer && <span key="buyer">바이어 <b className="text-slate-800">{row.buyer}</b></span>,
                    articled && <V key="at" label="아이템화">{articled}</V>,
                  ]} />
                  <button type="button" onClick={() => act.openSheet(row)} className={btn}><FileText className="w-3 h-3" /> 설계서 열기</button>
                </>
              ) : (
                <>
                  <span><b className="text-slate-800">없음</b> · {row.buyer && <>바이어 <b className="text-slate-800">{row.buyer}</b> · </>}원가만 등록한 원단이에요. 설계서 창이 이 원단 값으로 열리고, 저장하면 설계서가 생겨 연결돼요.</span>
                  <button type="button" onClick={() => act.makeSheet(row)} className={btn}><Plus className="w-3 h-3" /> 설계서 만들기</button>
                </>
              )}
            </div>
          </ExpandRow>
          <ExpandRow label="사용 원사">
            {yarns.length ? <Line parts={yarns.map((y, i) => <span key={i}>{y.name} <b className="font-mono text-slate-800">{y.ratio}%</b></span>)} /> : <span className="text-slate-500">고른 원사가 없어요</span>}
            {fiber && <div className="text-slate-500" title="원사 섬유 조성 × 비율">섬유 혼용률 <b className="text-slate-700">{fiber}</b></div>}
          </ExpandRow>
          <ExpandRow label="스펙">
            <Line parts={[
              <V key="w" label="폭" title="내폭/외폭 (Cut/Full)">{widthText(f) || '—'}</V>,
              <V key="g" label="GSM">{f.gsm || '—'}</V>,
              <V key="r" label="실제 G/YD" title="GSM 으로 계산한 실제 중량 (g/yd)">{realGYd > 0 ? num(realGYd) : '—'}</V>,
              <V key="p" label="생산 G/YD" title="원가 계산에 쓰는 중량 (g/yd)">{Math.round(Number(f.costGYd)) || '—'}</V>,
            ]} />
          </ExpandRow>
          <ExpandRow label="편직">
            <Line parts={[
              sheet && <b key="f" className="text-slate-800">{sheet.knitting?.factory || '편직처 미정'}</b>,
              sheet?.knitting?.structure,
              sheetKnitText(sheet),
              <span key="g">난이도 <b className="text-slate-800">{c.knitGrade?.name}</b> (정액 {fmtMan(c.knitGrade?.fixedFee)})</span>,
              <V key="k" label="kg단가" title={kgTiers ? `생지 kg이 많으면 단가가 달라지는 구간 ${kgTiers}개 (설계서 '단가' 탭)` : undefined}>￦{num(c.knitKgRate)}{kgTiers > 0 && ` +구간 ${kgTiers}`}</V>,
            ]} />
            {knitAlarm && <div className="font-bold text-red-700">⚠ {knitAlarm}</div>}
          </ExpandRow>
          <ExpandRow label="가공">
            <Line parts={[
              sheet && <b key="f" className="text-slate-800">{sheet.dyeing?.factory || '염색처 미정'}</b>,
              <span key="t">유형 <b className="text-slate-800">{c.processType?.name}</b> (LOSS {c.processLossPct}%)</span>,
              <V key="d" label="염가공료">{dyeingFeeText(f, '/kg')}</V>,
              sheet?.finishing?.type && <span key="fin">후가공 <b className="text-slate-800">{sheet.finishing.type}</b></span>,
              <span key="v">외관검사 <b className="text-slate-800">{c.visualInspector?.name}</b> <span className="font-mono">￦{num(c.visualInspector?.perYd)}/yd</span></span>,
            ]} />
          </ExpandRow>
          {f.remarks && <ExpandRow label="원단 비고"><span className="whitespace-pre-line break-words">{f.remarks}</span></ExpandRow>}
          {sheet?.changeHistory?.length > 0 && <ExpandRow label="변경 이력"><SheetHistory history={sheet.changeHistory} /></ExpandRow>}
        </div>
        {/* 구간별 표 둘 — 넓으면 나란히, 좁으면 위아래 */}
        <div className="w-full md:w-auto md:flex-1 md:min-w-[400px] flex flex-wrap items-start gap-x-5 gap-y-2">
          <TierTable title="원가" note={`1YD · ${viewMode === 'domestic' ? '내수 ￦' : '수출 $'}`} c={c} rows={[
            { label: '재료비', value: money('yarnCostYd') },
            { label: '편직비', value: money('knitCostYd') },
            { label: '가공비', value: money('dyeCostYd') },
            { label: '검사 · 운임 등', value: money('extraFeeYd') },
            risk > 0 && { label: '순원가', value: money('totalCostYd') },
            risk > 0 && { label: `위험마진 +${risk}%`, title: '메인 전 · 위험 원단 추가 마진 — 순원가에 더하면 영업 기준원가', value: money('riskAmtYd') },
            { label: '영업 기준원가', title: risk > 0 ? '순원가 + 위험마진 (판매마진은 견적에서)' : '순원가와 같음 — 위험마진 없음 (판매마진은 견적에서)', total: true, value: money('finalCostYd') },
          ]} />
          <TierTable title="생산 조건" note={`가공 LOSS ${c.processLossPct}%${c.finishingLossPct > 0 ? ` + 후가공 LOSS ${c.finishingLossPct}%` : ''} 포함`} c={c} rows={[
            { label: '생지 kg', value: t => num(t.kg?.greige) },
            { label: '편직 LOSS', value: t => `${t.kg?.knitLossPct ?? 0}%` },
            { label: '편직비 (전체)', title: '정액과 kg단가 × 생지 kg 가운데 큰 쪽', value: t => <>{fmtMan(t.knit?.total)} <span className="block md:inline font-sans font-normal text-[10px] leading-3 text-slate-500">{KNIT_FEE_MODE_LABEL[t.knit?.mode] || ''}</span></> },
          ]} />
        </div>
      </div>
    </div>
  );
};
