import React from 'react';
import { qcActualOf, specDiffPct, isOffSpec } from '../../utils/devFlowModel';

// ============================================================
// 메인/QC 결과 표 — 설계서 '실측 vs 설계' 칸 · 생산 현황 상세창 '메인/QC 결과' 공용 (리팩토링 2026-11-24 — 두 곳이 따로 만들었음)
//  줄: 컬러 · LOT / 가공 GSM / 가공 전폭 / (폭축 · 장축) / 판정 — 목표(GSM · 전폭)가 있으면 ±5% 넘는 값은 노랑
//  details: 메인/QC 시트 목록 (devFlowModel.qcDetailsFor) · targetGsm · targetWidth: 목표 · max: 보여 줄 줄 수
//  greige: { width, weight } — 설계서 생지 목표 (2026-11-29). 주면 '생지 폭 · 생지 중량' 칸이 더 생김 (메인/QC 생지 실측과 ±5%)
//  full: 오더 번호 · 토킹 · 수축 뒤 GSM 칸도 — 설계서 '연동 현황' 창 (design-sheet/SheetQcModal, 2026-12-30)
// ============================================================

const Value = ({ actual, target, unit, showPct }) => {
  if (actual == null) return <span className="text-slate-400">-</span>;
  const p = specDiffPct(actual, target);
  const off = isOffSpec(actual, target);
  return (
    <span className={`font-mono ${off ? 'text-amber-700 font-extrabold' : 'text-slate-800 font-bold'}`}
      title={target ? `목표 ${target}${unit} 대비 ${p > 0 ? '+' : ''}${p}%${off ? ' — ±5% 밖' : ''}` : '목표 값이 비어 있어요'}>
      {actual}{unit}
      {showPct && p != null && <span className={`ml-1 text-[10px] ${off ? '' : 'text-slate-500 font-normal'}`}>({p > 0 ? '+' : ''}{p}%)</span>}
    </span>
  );
};

const NUM_TD = 'py-0.5 px-2 text-right font-mono text-slate-600';

export const QcResultTable = ({ details = [], targetGsm = null, targetWidth = null, greige = null, max = 0, showShrink = false, showPct = true, size = 'sm', full = false }) => {
  const rows = max > 0 ? details.slice(0, max) : details;
  const text = size === 'xs' ? 'text-[11px]' : 'text-xs';
  return (
    <>
      <table className={`w-full ${text}`}>
        <thead>
          <tr className="text-[10px] text-slate-500 border-b border-slate-200">
            {full && <th className="text-left font-bold py-0.5 px-2">오더 번호</th>}
            <th className="text-left font-bold py-0.5 px-2">컬러 · LOT</th>
            {greige && <th className="text-right font-bold py-0.5 px-2">생지 폭</th>}
            {greige && <th className="text-right font-bold py-0.5 px-2">생지 중량</th>}
            <th className="text-right font-bold py-0.5 px-2">가공 GSM</th>
            <th className="text-right font-bold py-0.5 px-2">가공 전폭</th>
            {showShrink && <th className="text-right font-bold py-0.5 px-2">폭축 / 장축</th>}
            {full && <th className="text-right font-bold py-0.5 px-2">토킹</th>}
            {full && <th className="text-right font-bold py-0.5 px-2" title="세탁 시험 뒤 잰 중량">수축 뒤 GSM</th>}
            <th className="text-right font-bold py-0.5 px-2">판정</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map(d => {
            const a = qcActualOf(d);
            const tests = d.tests || [];
            const last = tests[tests.length - 1] || {};
            return (
              <tr key={d.id}>
                {full && <td className="py-0.5 px-2 font-mono font-bold text-slate-700">{d.orderNo || '-'}</td>}
                <td className="py-0.5 px-2 font-bold text-slate-700">{[d.colorInfo, d.lotNo && `LOT ${d.lotNo}`].filter(Boolean).join(' · ') || (!full && d.orderNo) || '-'}</td>
                {greige && <td className="py-0.5 px-2 text-right"><Value actual={a.greigeWidth} target={greige.width} unit={'"'} showPct={showPct} /></td>}
                {greige && <td className="py-0.5 px-2 text-right"><Value actual={a.greigeWeight} target={greige.weight} unit="g/yd" showPct={showPct} /></td>}
                <td className="py-0.5 px-2 text-right"><Value actual={a.gsm} target={targetGsm} unit="g" showPct={showPct} /></td>
                <td className="py-0.5 px-2 text-right"><Value actual={a.width} target={targetWidth} unit={'"'} showPct={showPct} /></td>
                {showShrink && <td className={NUM_TD}>{[last.shrinkWidth, last.shrinkLength].map(x => x || '-').join(' / ')}</td>}
                {full && <td className={NUM_TD}>{last.torque || '-'}</td>}
                {full && <td className={NUM_TD}>{last.gsm || '-'}</td>}
                <td className="py-0.5 px-2 text-right">
                  {a.status
                    ? <span className={`text-[10px] font-bold ${a.status === 'Pass' ? 'text-emerald-700' : 'text-red-600'}`}>{a.status}{a.round > 1 ? ` (${a.round}차)` : ''}</span>
                    : <span className="text-[11px] text-slate-500">판정대기</span>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {details.length > rows.length && <p className="text-[11px] text-slate-500 mt-0.5">외 {details.length - rows.length}장 — [연동 현황 보기]에서 다 볼 수 있어요</p>}
    </>
  );
};
