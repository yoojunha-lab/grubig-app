import React from 'react';
import { ClipboardList, FileText, Info, X } from 'lucide-react';
import { DESIGN_SHEET_STAGES, DEV_REQ_STAGES } from '../../utils/devRowModel';

// ============================================================
// 개발/설계 현황 — '단계 안내' (제목 줄 [더보기 ▾]에서 열고 닫음 — 2026-12-30 DevStatusPage 에서 나눔)
//  단계 이름 · 설명은 utils/devRowModel (줄의 단계 고르기 칸과 같은 목록)
// ============================================================

const GROUPS = [
  { key: 'dev', icon: ClipboardList, label: '개발 의뢰 단계', stages: DEV_REQ_STAGES, box: 'border-purple-100', head: 'text-purple-700',
    desc: '바이어에게 받은 개발 건을 할 수 있는지(원사 · 편직기 · 단가) 알아봐요.' },
  { key: 'sheet', icon: FileText, label: '설계서 단계', stages: DESIGN_SHEET_STAGES, box: 'border-indigo-100', head: 'text-indigo-700',
    desc: '개발하기로 정한 의뢰(또는 자체개발)를 설계서로 쓰고, EZ-TEX 번호를 등록하면 생산 현황(샘플)에서 진행해요.' },
];

export const DevGuidePanel = ({ onClose }) => (
  <div className="mb-2 bg-white border border-slate-200 rounded-lg overflow-hidden">
    <div className="px-3 py-1.5 flex items-center justify-between border-b border-slate-200">
      <span className="text-sm font-extrabold text-slate-800 flex items-center gap-1.5"><Info className="w-4 h-4 text-indigo-600" /> 단계 안내 — 개발 의뢰 → 설계서 → 생산 현황(샘플)</span>
      <button type="button" onClick={onClose} aria-label="단계 안내 닫기" title="닫기" className="p-1 rounded text-slate-500 hover:bg-slate-100"><X className="w-4 h-4" /></button>
    </div>
    <div className="p-3 grid grid-cols-1 md:grid-cols-2 gap-3 bg-slate-50/40">
      {GROUPS.map(({ key, icon: Icon, label, stages, box, head, desc }) => (
        <div key={key} className={`bg-white rounded-lg border p-3 ${box}`}>
          <div className={`text-xs font-extrabold flex items-center gap-1.5 ${head}`}><Icon className="w-3.5 h-3.5" /> {label} ({stages.length})</div>
          <p className="text-[11px] text-slate-500 mt-1 mb-2 leading-relaxed">{desc}</p>
          <ol className="space-y-1.5">
            {stages.map((s, i) => (
              <li key={s.key} className="flex items-start gap-2 text-[11px]">
                <span className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${s.dot}`} aria-hidden="true" />
                <div className="flex-1"><b className="text-slate-800">{i + 1}. {s.label}</b><div className="text-slate-500 leading-snug">{s.desc}</div></div>
              </li>
            ))}
          </ol>
        </div>
      ))}
    </div>
  </div>
);
