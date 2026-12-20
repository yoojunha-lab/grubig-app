import React from 'react';
import { createPortal } from 'react-dom';
import {
  normalizeAnalysis, yarnTable, analysisComposition, printablePlans, planRowChangeText, rowCountLabel,
  sourceLabel, LOOP_STITCHES, PLAN_ASSUMPTION, fmt,
} from '../../utils/swatchAnalysisModel';
import { countTriple, formatCount } from '../../utils/yarnCount';

// ============================================================
// 분석표 인쇄 — 'GRUBIG 분석표' A4 한 장 (대표님 분석표.xls 모양 — 2026-12-20)
//  머리(분석일 · O/No. · Art No. · BUYER) → 원단(혼용률 · 중량 · 폭 · 웨일 · 코스 · 조직 · 기계) → 시료 무게 · 실 풀기 기준(폭 · 코 수)
//  → 원사 표 A~ (사종 · 색상 · 번수 · 연수 · 사중량 · 사비률 · 1yd당 · 루프장(원사마다, 51코 기준) · 비고)
//  → 실 풀어 재기 표 (가닥 · 한 가닥 · 무게 → 실측 번수 · 시판 번수 · 검산 — 엑셀 아래 '원사 길이 · 중량 → 번수' 칸) → 특기사항 · 스와치 붙이는 칸
//  withPlans: 번수 바꿔보기 설계안도 아래에 (작성 창 · 보관함 [인쇄 ▾ 설계안도 같이])
//  .sheet-print-root + body.printing-sheet (설계서 · FDS 인쇄와 같은 방식 — hooks/useSheetPrint)
// ============================================================

const has = (v) => String(v ?? '').trim() !== '';
const B = 'border border-slate-500';
const TH = `${B} bg-slate-100 px-1.5 py-1 font-bold text-left whitespace-nowrap`;
const TD = `${B} px-1.5 py-1`;

// 이름 | 값 쌍 줄 (엑셀 머리 칸처럼)
const PairRow = ({ pairs }) => (
  <tr>
    {pairs.map(([k, v, opts = {}]) => (
      <React.Fragment key={k}>
        <th className={TH} style={{ width: opts.thW }}>{k}</th>
        <td className={`${TD} ${opts.mono ? 'font-mono' : ''}`} colSpan={opts.span || 1}>{v}</td>
      </React.Fragment>
    ))}
  </tr>
);

const Head = ({ children, right }) => (
  <div className="flex items-end justify-between mt-3 mb-1">
    <h2 className="text-[12px] font-black text-slate-900">{children}</h2>
    {right && <span className="text-[10px] text-slate-600">{right}</span>}
  </div>
);

export const AnalysisPrintSheet = ({ analysis, devRequests = [], yarnLibrary = [], withPlans = false }) => {
  const a = normalizeAnalysis(analysis);
  const t = yarnTable(a);
  const comp = analysisComposition(a, t);
  const sample = t.sample;
  const basis = t.basis;
  const dev = a.devRequestId ? devRequests.find(d => String(d.id) === String(a.devRequestId)) : null;
  const rows = t.rows.filter((r, i) => r.active || i < 5);
  // 바뀐 설계안만 (번수 · 루프장 · 드래프트 · 원사 라이브러리 원사) — [인쇄 ▾ 설계안도 같이] 메뉴와 같은 기준
  const plans = withPlans ? printablePlans(a, yarnLibrary) : [];
  // 실 풀어 재기 줄 — 설계안도 찍으면 잰 원사만 (A4 한 장 — 설계안 3개까지), 아니면 손으로 적을 빈 줄도
  const measuredRows = rows.filter(r => r.active && (has(r.row.measureLengthCm) || has(r.row.measureWeightG)));
  const strandRows = plans.length ? measuredRows : rows;
  const machine = [a.fabric.machineType, has(a.fabric.gauge) ? `${a.fabric.gauge}G` : '', has(a.fabric.machineInch) ? `${a.fabric.machineInch}"` : ''].filter(Boolean).join(' · ');

  return createPortal(
    <div className="sheet-print-root" style={{ position: 'fixed', top: 0, left: '-99999px', width: '794px', margin: 0, padding: 0, backgroundColor: '#fff', zIndex: 9996, boxSizing: 'border-box' }}>
      <div className="pdf-render-inner font-sans text-slate-900" style={{ width: '794px', padding: '24px 36px', boxSizing: 'border-box', backgroundColor: '#fff' }}>
        {/* 제목 */}
        <div className="flex items-end justify-between border-b-2 border-slate-900 pb-1.5">
          <div className="flex items-center gap-2">
            <img src="/logo.png" alt="" className="h-6 object-contain" onError={e => { e.currentTarget.style.display = 'none'; }} />
            <h1 className="text-[20px] font-black tracking-wide">GRUBIG 분석표</h1>
          </div>
          <div className="text-right text-[10px] leading-tight text-slate-700">
            <p>분석 번호 <b className="font-mono text-slate-900">{a.analysisNo || '(저장 전)'}</b></p>
            <p>{sourceLabel(a.source)}{has(a.analyst) ? ` · 분석 ${a.analyst}` : ''}</p>
          </div>
        </div>

        {/* 머리 */}
        <table className="w-full border-collapse text-[11px] mt-2">
          <tbody>
            <PairRow pairs={[
              ['분석일', a.analysisDate, { mono: true, thW: 70 }],
              ['O/No.', a.devOrderNo || '', { mono: true, thW: 60 }],
              ['Art No.', a.artNo, { mono: true, thW: 60 }],
              ['BUYER', a.buyerName || dev?.buyerName || '', { thW: 60 }],
            ]} />
            {(has(a.sampleNote) || dev?.devItem) && (
              <PairRow pairs={[['스와치', [a.sampleNote, dev?.devItem ? `의뢰 아이템: ${dev.devItem}` : ''].filter(Boolean).join(' · '), { span: 7 }]]} />
            )}
          </tbody>
        </table>

        {/* 원단 */}
        <Head>원단</Head>
        <table className="w-full border-collapse text-[11px]">
          <tbody>
            <PairRow pairs={[
              ['혼용률', comp.text, { span: 3, thW: 70 }],
              // 중량 — 화면과 같은 값 (GSM만 적었으면 GSM × 폭으로 g/yd)
              ['중량', [t.totalGyd ? `${fmt(t.totalGyd, 1)} g/yd` : '', t.gsm ? `${fmt(t.gsm, 0)} GSM` : ''].filter(Boolean).join(' · '), { mono: true, span: 3, thW: 60 }],
            ]} />
            <PairRow pairs={[
              ['폭', has(a.fabric.widthInch) ? `${a.fabric.widthInch}"` : '', { mono: true, thW: 70 }],
              ['웨일/1"', a.fabric.wale, { mono: true, thW: 60 }],
              ['코스/1"', a.fabric.course, { mono: true, thW: 60 }],
              ['조직', a.fabric.structure, { thW: 60 }],
            ]} />
            <PairRow pairs={[
              ['편직처', a.fabric.knitFactory, { thW: 70 }],
              ['기종', machine, { span: 3, thW: 60 }],
              ['침수', a.fabric.needleCount, { mono: true, span: 1, thW: 60 }],
            ]} />
          </tbody>
        </table>

        {/* 시료 무게 · 실 풀기 기준 */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Head right={t.weightFrom === 'sample' ? '원단 중량 = 이 값' : ''}>시료 무게</Head>
            <table className="w-full border-collapse text-[11px]">
              <tbody>
                <PairRow pairs={[['가로(폭)', has(a.sample.lengthCm) ? `${a.sample.lengthCm} cm` : '', { mono: true }], ['세로', has(a.sample.widthCm) ? `${a.sample.widthCm} cm` : '', { mono: true }]]} />
                <PairRow pairs={[['무게', has(a.sample.weightG) ? `${a.sample.weightG} g` : '', { mono: true }], ['→', sample ? `${fmt(sample.gsm, 1)} GSM${sample.gyd ? ` · ${fmt(sample.gyd, 1)} g/yd` : ''}` : '', { mono: true }]]} />
              </tbody>
            </table>
          </div>
          <div>
            <Head right={`루프장 ${LOOP_STITCHES}코 기준`}>실 풀기 기준</Head>
            <table className="w-full border-collapse text-[11px]">
              <tbody>
                <PairRow pairs={[
                  ['풀어낸 폭', basis.width ? `${fmt(basis.width, 1)} cm${basis.widthFrom === 'sample' ? ' (시료 가로)' : ''}` : '', { mono: true }],
                  ['코 수', basis.stitches ? `${fmt(basis.stitches, 1)}코${basis.stitchesFrom === 'typed' ? ' (직접)' : ''}` : '', { mono: true }],
                ]} />
                <PairRow pairs={[['루프장', `한 가닥 길이 ÷ 코 수 × ${LOOP_STITCHES} (원사마다 — 아래 원사 표)`, { span: 3 }]]} />
              </tbody>
            </table>
          </div>
        </div>

        {/* 원사 표 */}
        <Head right={t.mode === 'weight' ? '사비률 = 사중량 ÷ 사중량 합계' : t.mode === 'ratio' ? '사비률 = 적은 값' : ''}>원사</Head>
        <table className="w-full border-collapse text-[11px]">
          <thead>
            <tr>
              <th className={`${TH} w-[30px] text-center`}>사번</th>
              <th className={TH}>사종</th>
              <th className={TH}>색상</th>
              <th className={TH}>번수</th>
              <th className={TH}>연수</th>
              <th className={`${TH} text-right`}>사중량 g</th>
              <th className={`${TH} text-right`}>사비률</th>
              <th className={`${TH} text-right`}>1yd당 g</th>
              <th className={`${TH} text-right`}>루프장/{LOOP_STITCHES}코</th>
              <th className={TH}>비고</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(r => (
              <tr key={r.key} style={{ height: 30 }}>
                <td className={`${TD} text-center font-bold font-mono`}>{r.key}</td>
                <td className={`${TD} font-bold`}>{r.row.type}</td>
                <td className={TD}>{r.row.color}</td>
                <td className={`${TD} font-mono`}>
                  {rowCountLabel(r.row).text}
                  {r.denier && <span className="block text-[10px] text-slate-600 leading-tight">{countTriple(r.denier)}</span>}
                </td>
                <td className={`${TD} font-mono`}>{r.row.twist}</td>
                <td className={`${TD} text-right font-mono`}>{r.row.weightG}</td>
                <td className={`${TD} text-right font-mono font-bold`}>{r.pct != null ? `${fmt(r.pct, 1)}%` : ''}</td>
                <td className={`${TD} text-right font-mono`}>{r.gyd != null ? fmt(r.gyd, 1) : ''}</td>
                <td className={`${TD} text-right font-mono`}>{r.loop ? fmt(r.loop, 2) : r.draftEst ? <span className="text-[10px]">드래프트 {fmt(r.draftEst, 2)}</span> : ''}</td>
                <td className={`${TD} text-[10px]`}>{r.row.memo}</td>
              </tr>
            ))}
            <tr className="bg-slate-50">
              <td className={`${TD} text-center font-bold`} colSpan={5}>합계</td>
              <td className={`${TD} text-right font-mono font-bold`}>{t.weightTotal > 0 ? fmt(t.weightTotal, 3) : ''}</td>
              <td className={`${TD} text-right font-mono font-bold`}>{t.pctTotal > 0 ? `${fmt(t.pctTotal, 1)}%` : ''}</td>
              <td className={`${TD} text-right font-mono font-bold`}>{t.totalGyd && t.pctTotal > 0 ? fmt(t.totalGyd * t.pctTotal / 100, 1) : ''}</td>
              <td className={TD} colSpan={2} />
            </tr>
          </tbody>
        </table>

        {/* 실 풀어 재기 — 엑셀 아래 '원사 길이 · 중량 → 번수 · Denier' 칸 (원사마다 · 손으로 적을 빈 줄도) */}
        {strandRows.length > 0 && (<>
        <Head right="번수 = 가닥 수 × 한 가닥 길이 ÷ 무게 · 검산 = 사중량 ÷ 번수 ÷ 한 코스 길이 → 몇 코스">실 풀어 재기</Head>
        <table className="w-full border-collapse text-[11px]">
          <thead>
            <tr>
              <th className={`${TH} w-[30px] text-center`}>사번</th>
              <th className={`${TH} text-right w-[44px]`}>가닥</th>
              <th className={`${TH} text-right w-[70px]`}>한 가닥 cm</th>
              <th className={`${TH} text-right w-[64px]`}>무게 g</th>
              <th className={TH}>실측 번수 (D · Nm · Ne)</th>
              <th className={`${TH} w-[96px]`}>가까운 시판</th>
              <th className={TH}>검산</th>
            </tr>
          </thead>
          <tbody>
            {strandRows.map(r => {
              const m = r.measured;
              return (
                <tr key={r.key} style={{ height: 24 }}>
                  <td className={`${TD} text-center font-bold font-mono`}>{r.key}</td>
                  <td className={`${TD} text-right font-mono`}>{has(r.row.measureStrands) ? r.row.measureStrands : (m ? '1' : '')}</td>
                  <td className={`${TD} text-right font-mono`}>{r.row.measureLengthCm}</td>
                  <td className={`${TD} text-right font-mono`}>{r.row.measureWeightG}</td>
                  <td className={`${TD} font-mono`}>{m ? m.triple : ''}{m && r.spandex ? <span className="text-[10px]"> (스판 — 참고)</span> : ''}</td>
                  <td className={`${TD} font-mono`}>{m?.standard ? `${m.standard.text}` : m ? formatCount(m.denier, m.unit) : ''}</td>
                  <td className={`${TD} text-[10px]`}>{r.check ? `${fmt(r.check.share * 100, 0)}% · ${r.check.text}` : ''}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        </>)}

        {/* 특기사항 · 스와치 */}
        <div className="grid grid-cols-[1fr_230px] gap-3 mt-3">
          <div>
            <h2 className="text-[12px] font-black text-slate-900 mb-1">특기사항</h2>
            <div className={`${B} px-2 py-1.5 text-[11px] whitespace-pre-wrap`} style={{ minHeight: plans.length ? 90 : 150 }}>{a.notes}</div>
          </div>
          <div>
            <h2 className="text-[12px] font-black text-slate-900 mb-1">스와치</h2>
            <div className="border-2 border-dashed border-slate-400 flex items-center justify-center text-[10px] text-slate-500" style={{ height: plans.length ? 90 : 150 }}>
              스와치 붙이는 곳
            </div>
          </div>
        </div>

        {/* 설계안 (번수 바꿔보기) */}
        {plans.length > 0 && (
          <>
            <Head right={PLAN_ASSUMPTION}>번수 바꿔보기 — 설계안</Head>
            {plans.map(({ plan, res }) => (
              <table key={plan.id} className="w-full border-collapse text-[10.5px] mb-1.5">
                <thead>
                  <tr>
                    <th className={`${TH} w-[64px]`}>{plan.name}</th>
                    {res.rows.map(r => <th key={r.key} className={TH}>{r.key} {r.type}</th>)}
                    <th className={`${TH} text-right`}>합계</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th className={TH}>번수</th>
                    {res.rows.map(r => {
                      const change = planRowChangeText(r, plan.rows?.[r.key]);
                      return (
                        <td key={r.key} className={`${TD} font-mono`}>
                          {change ? <b>{change}</b> : <span className="text-slate-500">{r.oldCountLabel || '—'} (그대로)</span>}
                        </td>
                      );
                    })}
                    <td className={`${TD} text-right text-[10px]`}>{plan.memo}</td>
                  </tr>
                  <tr>
                    <th className={TH}>g/yd · %</th>
                    {res.rows.map(r => (
                      <td key={r.key} className={`${TD} font-mono`}>{[r.newGyd != null ? `${fmt(r.newGyd, 1)}g` : '', r.newPct != null ? `${fmt(r.newPct, 1)}%` : ''].filter(Boolean).join(' · ')}</td>
                    ))}
                    <td className={`${TD} text-right font-mono font-bold`}>{res.newTotal != null ? `${fmt(res.newTotal, 1)} g/yd` : ''}{res.newGsm != null ? ` · ${fmt(res.newGsm, 0)} GSM` : ''}</td>
                  </tr>
                  <tr>
                    <th className={TH}>혼용률</th>
                    <td className={TD} colSpan={res.rows.length + 1}>{res.oldComposition} → <b>{res.newComposition}</b></td>
                  </tr>
                </tbody>
              </table>
            ))}
          </>
        )}

        <p className="mt-2 text-[10px] text-slate-500 text-right">GRUBIG · 인쇄 {new Date().toLocaleDateString('ko-KR')}</p>
      </div>
    </div>,
    document.body,
  );
};
