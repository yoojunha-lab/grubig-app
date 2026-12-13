import React from 'react';
import { createPortal } from 'react-dom';
import { todayLocalISO } from '../../utils/helpers';
import { FDS_GENERAL_FIELDS, FDS_ORDER_FIELDS, normalizeFdsDoc, fdsCareLines } from '../../utils/fdsModel';

// ============================================================
// FDS 인쇄 — 그루빅 DATASHEET 'PRODUCT INFORMATION' 모양 (공유 드라이브 FDS/PW1012 DATASHEET 등 — B3, 2026-11-29)
//  1. GENERAL SPECIFICATIONS · 2. ORDER INFORMATION (MOQ · MCQ · LEAD TIME — 2026-12-13)
//  3. TECHNICAL DATA (컬러 그룹 · TESTED BY 줄) · 4. CARE INSTRUCTIONS · 5. CAUTIONS (주의사항 — 있을 때만)
//  바이어에게 가는 종이 — 원가 · 판매가 · 편직처 · 염색소는 칸이 없음 (utils/fdsModel)
//  .sheet-print-root + body.printing-sheet (설계서 · 시험 의뢰서 인쇄와 같은 방식). 로고는 public/logo.png
// ============================================================

const has = (v) => String(v ?? '').trim() !== '';

const Head = ({ no, title, right }) => (
  <div className="flex items-end justify-between mt-4 mb-1">
    <h2 className="text-[13px] font-black text-slate-900 tracking-wide">{no}. {title}</h2>
    {right && <span className="text-[11px] font-extrabold text-slate-700 border border-slate-400 px-2 py-0.5">{right}</span>}
  </div>
);

// 칸 · 값 · Remark 표 (GENERAL · ORDER 공용) — 값이 있거나 늘 두는 줄(always)만
const SpecTable = ({ fields, values, remarks }) => {
  const rows = fields.filter(f => has(values[f.key]) || f.always);
  if (!rows.length) return null;
  return (
    <table className="w-full border-collapse text-[11px]">
      <thead>
        <tr className="bg-slate-800 text-white">
          <th className="border border-slate-800 px-2 py-1 text-left w-[28%]">Item</th>
          <th className="border border-slate-800 px-2 py-1 text-left">Description</th>
          <th className="border border-slate-800 px-2 py-1 text-left w-[22%]">Remark</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(f => (
          <tr key={f.key}>
            <td className="border border-slate-400 px-2 py-1 font-bold">{f.label}</td>
            <td className="border border-slate-400 px-2 py-1 whitespace-pre-wrap">{values[f.key] || ''}</td>
            <td className="border border-slate-400 px-2 py-1 text-slate-600">{remarks[f.key] || ''}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
};

export const FdsPrintSheet = ({ doc: raw }) => {
  if (!raw) return null;
  const doc = normalizeFdsDoc(raw);
  const remarks = doc.generalRemarks || {};
  const tech = (doc.rows || []).filter(r => has(r.method) || has(r.result));
  const hasRemark = tech.some(r => has(r.remark));
  const hasOrder = FDS_ORDER_FIELDS.some(f => has(doc.order?.[f.key]));
  const cautions = (doc.cautions || []).filter(has);
  const care = fdsCareLines(doc).filter(has); // 아이템 CARE 먼저 · FDS 에만 더 적는 줄 (2026-12-13 CARE 합침)
  let no = 0;

  return createPortal(
    <div className="sheet-print-root" style={{ position: 'fixed', top: 0, left: '-99999px', width: '794px', margin: 0, padding: 0, backgroundColor: '#fff', zIndex: 9996, boxSizing: 'border-box' }}>
      <div className="pdf-render-inner font-sans text-slate-900" style={{ width: '794px', padding: '24px 40px', boxSizing: 'border-box', backgroundColor: '#fff' }}>
        <div className="flex items-center justify-between border-b-2 border-slate-900 pb-3">
          <img src="/logo.png" alt="GRUBIG" className="h-[46px] object-contain" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
          <div className="text-right">
            <h1 className="text-[24px] font-black tracking-[0.12em]">PRODUCT INFORMATION</h1>
            <p className="text-[10px] text-slate-500">Fabric Data Sheet</p>
          </div>
        </div>
        <p className="mt-3 text-[16px] font-black">ARTICLE: {doc.articleNo}</p>

        <Head no={++no} title="GENERAL SPECIFICATIONS" />
        <SpecTable fields={FDS_GENERAL_FIELDS} values={doc.general || {}} remarks={remarks} />
        {has(doc.note) && <p className="mt-1.5 text-[10px] italic text-slate-500 whitespace-pre-wrap">{doc.note}</p>}

        {hasOrder && (
          <>
            <Head no={++no} title="ORDER INFORMATION" />
            <SpecTable fields={FDS_ORDER_FIELDS} values={doc.order || {}} remarks={remarks} />
          </>
        )}

        <Head no={++no} title="TECHNICAL DATA" right={doc.colorGroup} />
        <table className="w-full border-collapse text-[11px]">
          <thead>
            <tr className="bg-slate-800 text-white">
              <th className="border border-slate-800 px-2 py-1 text-left w-[40%]">Method</th>
              <th className="border border-slate-800 px-2 py-1 text-left">Detail</th>
              <th className="border border-slate-800 px-2 py-1 text-left w-[18%]">Average Results</th>
              {hasRemark && <th className="border border-slate-800 px-2 py-1 text-left w-[15%]">Remark</th>}
            </tr>
          </thead>
          <tbody>
            {tech.length ? tech.map((r, i) => {
              const [name, ...method] = String(r.method || '').split('\n');
              return (
                <tr key={r.id || i} className="align-top">
                  <td className="border border-slate-400 px-2 py-1">
                    <div className="font-bold">{name}</div>
                    {method.length > 0 && <div className="text-[10px] text-slate-600">{method.join(' ')}</div>}
                  </td>
                  <td className="border border-slate-400 px-2 py-1 whitespace-pre-wrap">{r.detail}</td>
                  <td className="border border-slate-400 px-2 py-1 font-bold whitespace-pre-wrap">{r.result}</td>
                  {hasRemark && <td className="border border-slate-400 px-2 py-1 text-slate-600 whitespace-pre-wrap">{r.remark}</td>}
                </tr>
              );
            }) : (
              <tr><td colSpan={hasRemark ? 4 : 3} className="border border-slate-400 px-2 py-3 text-center text-slate-400">-</td></tr>
            )}
          </tbody>
        </table>
        {has(doc.testedBy) && <p className="mt-1 text-[10px] text-slate-600 font-mono">{doc.testedBy}</p>}

        {care.length > 0 && (
          <>
            <Head no={++no} title="CARE INSTRUCTIONS" />
            <div className="border border-slate-400 px-3 py-2 text-[11px] font-bold leading-relaxed">
              {care.map((c, i) => <div key={i}>{c}</div>)}
            </div>
          </>
        )}

        {cautions.length > 0 && (
          <>
            <Head no={++no} title="CAUTIONS" />
            <ul className="border border-slate-400 px-3 py-2 text-[11px] leading-relaxed list-disc pl-6">
              {cautions.map((c, i) => <li key={i}>{c}</li>)}
            </ul>
          </>
        )}

        <div className="mt-5 pt-2 border-t border-slate-300 flex justify-between text-[10px] text-slate-500">
          <span>GRUBIG TRADING CO., LTD. · 3211, 126 Beolmal-ro, Dongan-gu, Anyang-si, Gyeonggi-do, Korea · T +82-31-389-2312</span>
          {/* 이 PC 날짜로 (ISO 글자를 그냥 자르면 UTC 라 오전 9시 전 저장은 전날 — 리팩토링 · 디버깅 2026-11-30) · 보낸 기록 인쇄는 보낸 날 */}
          <span>{/^\d{4}-\d{2}-\d{2}$/.test(String(doc.updatedAt || '')) ? doc.updatedAt : doc.updatedAt ? todayLocalISO(new Date(doc.updatedAt)) : todayLocalISO()}</span>
        </div>
      </div>
    </div>,
    document.body,
  );
};
