import React, { useState } from 'react';
import { Wand2, ChevronDown, ChevronRight, AlertTriangle } from 'lucide-react';
import { INPUT, LABEL, Chip, Section } from './RequestParts';
import { toggleFormCheck } from '../../utils/buyerForms';

// ============================================================
// 시험 의뢰서 창 — 등록된 바이어 양식 칸 (코오롱스포츠 시험분석신청서 등 — 2026-11-30)
//  양식 칸 지도(utils/buyerForms/<양식>.js)대로 그려짐 — 새 양식을 넣어도 이 화면은 그대로
//  · ② 신청 정보: 바이어 · 제시 혼용율(섬유 혼용률) · 양식 글자 칸 · 신청자(의뢰자 정보에서)
//  · ③ 시료 줄: '모든 줄' 칸(한 번 적으면 모든 시료에) + 시료마다 다르면 그 줄에 (비우면 '모든 줄' 값)
//  · ④ 체크: 양식 칸 묶음 그대로 — 하나만 고르는 묶음은 고르면 다른 걸 끔 · 기능성 · KC 등은 처음엔 접힘(고른 게 있으면 펼침)
//  props: form · rec · setRec · ctx { settings, fabric } · blend(섬유 혼용률 제안)
// ============================================================

const str = (v) => String(v ?? '');

export const BuyerFormSections = ({ form, rec, setRec, ctx = {}, blend = '' }) => {
  const rq = rec.request || {};
  const data = rq.buyerForm || { checks: [], fields: {}, common: {} };
  const checks = new Set(data.checks || []);
  const fx = { ...ctx, articleNo: rec.articleNo };
  const [openSections, setOpenSections] = useState({});
  const [openGroups, setOpenGroups] = useState({});

  const setData = (fn) => setRec(prev => {
    const cur = prev.request.buyerForm || { id: form.id, checks: [], fields: {}, common: {} };
    return { ...prev, request: { ...prev.request, buyerForm: { ...cur, ...fn(cur) } } };
  });
  const toggle = (key) => setData(d => ({ checks: toggleFormCheck(form, d.checks, key) }));
  const cleanPut = (obj, k, v) => { const next = { ...(obj || {}) }; if (str(v) === '') delete next[k]; else next[k] = v; return next; };
  const setField = (k, v) => setData(d => ({ fields: cleanPut(d.fields, k, v) }));
  const setCommon = (k, v) => setData(d => ({ common: cleanPut(d.common, k, v) }));
  const setRow = (idx, k, v) => setRec(prev => ({
    ...prev,
    samples: (prev.samples || []).map((s, i) => {
      if (i !== idx) return s;
      const formRow = cleanPut(s.formRow, k, v);
      const { formRow: _drop, ...rest } = s;
      return Object.keys(formRow).length ? { ...rest, formRow } : rest;
    }),
  }));

  const fieldInput = (f) => {
    if (f.showIf && !checks.has(f.showIf) && !str(data.fields?.[f.key])) return null;
    const ph = f.placeholderOf ? f.placeholderOf(fx) : (f.placeholder || '');
    return (
      <div key={f.key}>
        <label className={LABEL}>{f.label}{f.placeholderOf && ph && <span className="font-normal text-slate-400"> — 비우면 {ph}</span>}</label>
        <input value={str(data.fields?.[f.key])} onChange={e => setField(f.key, e.target.value)} placeholder={ph} className={INPUT} />
      </div>
    );
  };
  const fieldsOf = (section) => form.fields.filter(f => f.section === section);

  const groupBlock = (g) => {
    const n = g.items.filter(it => checks.has(it.key)).length;
    const folded = g.fold && !n && !openGroups[g.key];
    return (
      <div key={g.key} className="space-y-1">
        {g.fold ? (
          <button type="button" onClick={() => setOpenGroups(p => ({ ...p, [g.key]: !p[g.key] }))} className="flex items-center gap-1 text-[11px] font-bold text-slate-600 hover:text-teal-700">
            {folded ? <ChevronRight className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}{g.title}{n > 0 && <span className="text-teal-700">· {n}개</span>}
          </button>
        ) : (
          <div className="text-[11px] font-bold text-slate-600">{g.title}{g.one && <span className="font-normal text-slate-400"> (하나만)</span>}</div>
        )}
        {!folded && (
          <div className="flex flex-wrap gap-1">
            {g.items.map(it => <Chip key={it.key} on={checks.has(it.key)} onClick={() => toggle(it.key)}>{it.label}</Chip>)}
          </div>
        )}
      </div>
    );
  };

  const sectionBlock = (sec) => {
    const groups = form.groups.filter(g => g.section === sec.key);
    const n = groups.reduce((acc, g) => acc + g.items.filter(it => checks.has(it.key)).length, 0);
    const foldable = groups.every(g => g.fold);
    const folded = foldable && !n && !openSections[sec.key];
    const fields = fieldsOf(sec.key).map(fieldInput).filter(Boolean);
    if (foldable) {
      return (
        <div key={sec.key} className="border border-slate-200 rounded-lg">
          <button type="button" onClick={() => setOpenSections(p => ({ ...p, [sec.key]: !p[sec.key] }))}
            className="w-full flex items-center gap-1 px-2 py-1.5 text-[12px] font-extrabold text-slate-700 bg-slate-50 rounded-lg hover:bg-slate-100">
            {folded ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}{sec.title}
            {n > 0 ? <span className="ml-1 text-teal-700">· {n}개 고름</span> : <span className="ml-1 font-normal text-slate-400">— 필요할 때만</span>}
          </button>
          {!folded && (
            <div className="p-2 space-y-2">
              {groups.map(g => groupBlock({ ...g, fold: false }))}
              {fields.length > 0 && <div className="grid grid-cols-2 gap-2">{fields}</div>}
            </div>
          )}
        </div>
      );
    }
    return (
      <div key={sec.key} className="border border-slate-200 rounded-lg p-2 space-y-2">
        <div className="text-[12px] font-extrabold text-slate-700">{sec.title}</div>
        {groups.map(groupBlock)}
        {fields.length > 0 && <div className="grid grid-cols-2 gap-2">{fields}</div>}
      </div>
    );
  };

  const co = ctx.settings?.company || {};
  const missingCo = [['주소', co.address], ['담당자', co.manager], ['이메일', co.email]].filter(([, v]) => !str(v).trim()).map(([l]) => l);

  return (
    <>
      <Section title="② 신청 정보 (양식 위쪽 칸)">
        <div className="grid grid-cols-2 gap-2">
          <div><label className={LABEL}>바이어명</label><input value={rec.buyerName || ''} onChange={e => setRec(prev => ({ ...prev, buyerName: e.target.value }))} className={INPUT} /></div>
          {fieldsOf('info').slice(0, 1).map(fieldInput)}
          <div className="col-span-2">
            <label className={LABEL}>제시 혼용율</label>
            <input value={rq.composition || ''} onChange={e => setRec(prev => ({ ...prev, request: { ...prev.request, composition: e.target.value } }))} placeholder="예: 59%Merino Wool 37%Nylon 4%PU" className={INPUT} />
            {blend && blend !== rq.composition && (
              <button type="button" onClick={() => setRec(prev => ({ ...prev, request: { ...prev.request, composition: blend } }))} className="mt-1 text-[10px] font-bold text-violet-700 bg-violet-50 border border-violet-200 rounded px-1.5 py-0.5 hover:bg-violet-100 inline-flex items-center gap-1">
                <Wand2 className="w-3 h-3" /> 섬유 혼용률로 채우기 → {blend}
              </button>
            )}
          </div>
          {fieldsOf('info').slice(1).map(fieldInput)}
        </div>
        <p className="mt-2 text-[10px] text-slate-500">
          신청자 칸(업체명 · 주소 · 담당자 · 전화 · 이메일)은 [의뢰자 정보]에서 찍혀요 — {[co.name, co.manager, co.hp || co.tel].filter(Boolean).join(' · ') || '비어 있음'}
        </p>
        {missingCo.length > 0 && <p className="mt-0.5 text-[10px] text-amber-700 flex items-center gap-1"><AlertTriangle className="w-3 h-3" /> 의뢰자 정보에 {missingCo.join(' · ')}이(가) 비어 있어요 — 목록 위 [의뢰자 정보]에서 넣어 주세요</p>}
      </Section>

      <Section title={`③ 시료 줄 (양식 ${form.maxSamples}줄 — 비운 칸은 '모든 줄' 값)`} className="lg:col-span-2">
        <div className="overflow-x-auto">
          <table className="w-full text-[11px]">
            <thead><tr className="text-slate-500">
              <th className="text-left px-1 py-1 w-16">시료</th>
              {form.rowFields.map(f => <th key={f.key} className="text-left px-1 py-1 whitespace-nowrap">{f.label}</th>)}
            </tr></thead>
            <tbody>
              <tr className="bg-teal-50/60">
                <td className="px-1 py-1 font-bold text-teal-800 whitespace-nowrap">모든 줄</td>
                {form.rowFields.map(f => (
                  <td key={f.key} className="px-1 py-1">
                    {f.fromSample ? <span className="text-slate-400">시료마다</span> : (
                      <input value={str(data.common?.[f.key])} onChange={e => setCommon(f.key, e.target.value)}
                        placeholder={f.autoOf ? `비우면 ${f.autoOf(fx) || '-'}` : (f.placeholder || '')}
                        className="w-full min-w-[72px] border border-teal-200 rounded px-1.5 py-0.5 bg-white" />
                    )}
                  </td>
                ))}
              </tr>
              {(rec.samples || []).map((s, i) => (
                <tr key={`${s.key}_${s.colorId || i}`} className="border-t border-slate-100">
                  <td className="px-1 py-1 font-bold text-slate-600 whitespace-nowrap">{i + 1} · {s.key}</td>
                  {form.rowFields.map(f => (
                    <td key={f.key} className="px-1 py-1">
                      {f.fromSample ? <span className="font-bold text-slate-800">{s.colorName || <span className="text-slate-300">컬러 없음</span>}</span> : (
                        <input value={str(s.formRow?.[f.key])} onChange={e => setRow(i, f.key, e.target.value)}
                          placeholder={str(data.common?.[f.key]) || (f.autoOf ? f.autoOf(fx) : '')}
                          className="w-full min-w-[72px] border border-slate-200 rounded px-1.5 py-0.5" />
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section title={`④ ${form.short} 양식 체크`} className="lg:col-span-2">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
          {form.sections.map(sectionBlock)}
        </div>
      </Section>
    </>
  );
};
