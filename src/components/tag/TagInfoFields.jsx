import React, { useEffect, useRef, useState } from 'react';
import { Tag, Upload, Loader2, Settings2, Download, Printer } from 'lucide-react';
import { tagInfoForm } from '../../utils/tagInfo';
import { normalizeQrInput, eztexQrNumber, orderCare, STICKER_TYPE_SUGGESTIONS, STICKER_CARE_MAX_LINES } from '../../utils/hangerSticker';
import { readQrFromImage } from '../../utils/hangerStickerQr';

// ============================================================
// 'TAG · 부가 정보' 칸 — 설계서 '정보' 탭 (대표님 요청 2026-12-13 · 원가 계산기는 2026-12-18 설계서로 합침)
//  · EZ-TEX '원단 정보 관리'의 TAG 정보(CONTENT · FABRICATION · REMARK) + 부가 정보(CATEGORY · WEIGHT 구분 · CARE · FUNCTION) + QR
//  · 원단 하나에 한 값 — 설계서에서 고치면 저장할 때 원단에도 (원단 비고와 같은 방식)
//  · 목록(CATEGORY · WEIGHT 구분 · CARE · FUNCTION)은 TAG 목록 설정 [⚙ 목록 고치기] (헹거 스티커 설정과 같은 목록)
//  · QR: EZ-TEX QR 그림을 올리면(파일 · 끌어 놓기 · 붙여 넣기) 안의 주소를 읽음. 번호만 넣어도 주소로 (헹거 스티커와 같음)
//  · [SWATCH TAG 엑셀] [헹거 스티커 엑셀] — 지금 화면 값으로 이 원단 하나
// ============================================================

const inputCls = 'w-full bg-white border border-slate-300 rounded px-2 py-1 text-xs outline-none focus:ring-2 ring-teal-200';
const labelCls = 'block text-[11px] font-bold text-slate-600 mb-0.5';
// 칸 이름 — 한국어 먼저, EZ-TEX · TAG · 스티커에 찍히는 영어 이름은 옆에 작게 (2026-12-30 — 예전엔 영어가 먼저라 무슨 칸인지 바로 안 보였음)
const Name = ({ ko, en, hint }) => <>{ko} <span className="font-semibold text-slate-500">{en}</span>{hint && <span className="font-medium text-slate-500"> — {hint}</span>}</>;
const btnCls = 'text-[11px] font-bold rounded px-2 py-1 border flex items-center gap-1 disabled:opacity-50 whitespace-nowrap';

// 체크해서 고르는 칸 (CARE · FUNCTION) — 설정에서 지운 예전 값도 보이게
const CheckChips = ({ ko, en, hint, items = [], picked = [], onToggle }) => {
  const choices = [...items, ...picked.filter(v => !items.includes(v))];
  return (
    <div>
      <span className={labelCls}><Name ko={ko} en={en} hint={hint} /></span>
      <div className="flex flex-wrap gap-1" role="group" aria-label={ko}>
        {choices.map(item => {
          const on = picked.includes(item);
          return (
            <label key={item} className={`flex items-center gap-1 px-2 py-1 rounded border text-[11px] font-bold cursor-pointer select-none ${on ? 'bg-teal-50 border-teal-300 text-teal-900' : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-50'}`}>
              <input type="checkbox" checked={on} onChange={() => onToggle(item)} className="w-3 h-3 accent-teal-600" />
              {item}
              {!items.includes(item) && <span className="text-[10px] font-medium text-slate-500">(설정에 없음)</span>}
            </label>
          );
        })}
        {choices.length === 0 && <span className="text-[11px] text-slate-500">목록이 비어 있어요 — [목록 고치기]에서 넣어 주세요</span>}
      </div>
    </div>
  );
};

// 고르는 칸 (CATEGORY · WEIGHT 구분) — 설정에 없는 예전 값도 보이게
const PickSelect = ({ ko, en, value, items = [], onChange }) => (
  <label className="block">
    <span className={labelCls}><Name ko={ko} en={en} /></span>
    <select value={value || ''} onChange={e => onChange(e.target.value)} className={`${inputCls} ${value ? 'font-bold text-slate-800' : 'text-slate-400'}`}>
      <option value="">고르기</option>
      {items.map(c => <option key={c} value={c} className="text-slate-800">{c}</option>)}
      {value && !items.includes(value) && <option value={value} className="text-slate-800">{value} (설정에 없음)</option>}
    </select>
  </label>
);

// QR — 주소 · 번호 칸 + QR 그림 올리기
const TagQrField = ({ value, onChange }) => {
  const [reading, setReading] = useState(false);
  const [note, setNote] = useState(null); // { type: 'ok' | 'warn' | 'error', text }
  const fileRef = useRef(null);
  const qrNumber = eztexQrNumber(value);

  const readFile = async (file) => {
    if (!file) return;
    if (!String(file.type || '').startsWith('image/')) {
      setNote({ type: 'error', text: '그림 파일(PNG·JPG)을 올려 주세요.' });
      return;
    }
    setReading(true);
    setNote(null);
    try {
      const text = await readQrFromImage(file);
      if (!text) {
        setNote({ type: 'error', text: '그림에서 QR을 찾지 못했어요. QR이 잘 보이는 그림을 올리거나 번호를 직접 넣어 주세요.' });
        return;
      }
      const qr = normalizeQrInput(text);
      onChange(qr);
      const no = eztexQrNumber(qr);
      setNote(no
        ? { type: 'ok', text: `QR을 읽었어요 — EZ-TEX ${no}번` }
        : { type: 'warn', text: 'QR을 읽었어요. EZ-TEX 주소가 아니에요 — 맞는 QR인지 확인해 주세요.' });
    } catch (e) {
      setNote({ type: 'error', text: e?.message || 'QR을 읽지 못했어요.' });
    } finally {
      setReading(false);
    }
  };
  const onPaste = (e) => {
    const file = [...(e.clipboardData?.files || [])].find(f => String(f.type || '').startsWith('image/'));
    if (!file) return; // 글자는 그대로 붙여 넣음
    e.preventDefault();
    readFile(file);
  };

  return (
    <div onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); readFile(e.dataTransfer?.files?.[0]); }}>
      <span className={labelCls}>QR <span className="font-medium text-slate-500">— EZ-TEX QR 그림을 올리면 주소를 읽어요 (끌어 놓기 · 붙여 넣기도 돼요)</span></span>
      <div className="flex gap-1.5">
        <input type="text" value={value || ''} onChange={e => onChange(e.target.value)} onBlur={() => { const v = normalizeQrInput(value); if (v !== (value || '')) onChange(v); }}
          onPaste={onPaste} aria-label="QR 주소 또는 EZ-TEX 번호" placeholder="QR 주소 또는 EZ-TEX 번호 (예: 4383)" className={`${inputCls} font-mono placeholder:font-sans`} />
        <button type="button" onClick={() => fileRef.current?.click()} disabled={reading}
          className={`${btnCls} text-teal-800 bg-teal-50 border-teal-200 hover:bg-teal-100 shrink-0`}>
          {reading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />} QR 그림 올리기
        </button>
        <input ref={fileRef} type="file" accept="image/*" className="hidden"
          onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; readFile(f); }} />
      </div>
      <p className={`text-[11px] mt-0.5 ${note?.type === 'error' ? 'text-red-600 font-bold' : note?.type === 'warn' ? 'text-amber-700 font-bold' : note ? 'text-emerald-700 font-bold' : 'text-slate-500'}`}>
        {note?.text || (qrNumber ? `EZ-TEX QR ${qrNumber}번` : value ? 'EZ-TEX 주소가 아니에요 — 맞는 QR인지 확인해 주세요.' : 'QR이 없으면 SWATCH TAG · 헹거 스티커에서 QR 자리를 비워요.')}
      </p>
    </div>
  );
};

/**
 * @param {object} props
 * @param {object} props.value 지금 TAG 정보 (원단 · 설계서 tagInfo — 없으면 빈 칸)
 * @param {(next: object) => void} props.onChange
 * @param {{ categories, weightClasses, careItems, functions }} props.options TAG 목록 설정
 * @param {() => void} [props.onOpenSettings] [⚙ 목록 고치기]
 * @param {{ complete, label }} [props.fiberBlend] 원사 섬유 조성으로 만든 혼용률 (있으면 [섬유 혼용률로 채우기])
 * @param {() => void} [props.onDownloadSwatch] [SWATCH TAG 엑셀]
 * @param {() => void} [props.onDownloadHanger] [헹거 스티커 엑셀]
 * @param {string} [props.footnote] 칸 아래 안내 (예: '저장하면 원단에도 같이 들어가요')
 */
export const TagInfoFields = ({ value, onChange, options, onOpenSettings, fiberBlend, onDownloadSwatch, onDownloadHanger, footnote }) => {
  const t = tagInfoForm(value);
  // 늘 지금 값에 얹음 — QR 그림 읽기처럼 기다렸다 고치는 칸이 그사이 고친 다른 칸을 되돌리지 않게 (디버깅 2026-12-14)
  const latestRef = useRef(t);
  useEffect(() => { latestRef.current = t; });
  const patch = (fields) => onChange({ ...latestRef.current, ...fields });
  const toggle = (key, item, order) => {
    const list = t[key] || [];
    const next = list.includes(item) ? list.filter(v => v !== item) : [...list, item];
    patch({ [key]: key === 'care' ? orderCare(next, order) : [...order.filter(v => next.includes(v)), ...next.filter(v => !order.includes(v))] });
  };
  const o = options || { categories: [], weightClasses: [], careItems: [], functions: [] };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
          <Tag className="w-3.5 h-3.5 text-teal-600" /> TAG · 부가 정보
          <span className="text-[11px] font-medium text-slate-500">SWATCH TAG · 헹거 스티커에 들어가요</span>
        </h3>
        <div className="flex flex-wrap items-center gap-1.5">
          {onOpenSettings && (
            <button type="button" onClick={onOpenSettings} className={`${btnCls} text-slate-600 bg-white border-slate-300 hover:bg-slate-50`}>
              <Settings2 className="w-3.5 h-3.5" /> 목록 고치기
            </button>
          )}
          {onDownloadSwatch && (
            <button type="button" onClick={onDownloadSwatch} title="지금 화면 값으로 이 원단 SWATCH TAG 엑셀 (EZ-TEX TAG 양식 그대로)"
              className={`${btnCls} text-teal-800 bg-teal-50 border-teal-300 hover:bg-teal-100`}>
              <Download className="w-3.5 h-3.5" /> SWATCH TAG 엑셀
            </button>
          )}
          {onDownloadHanger && (
            <button type="button" onClick={onDownloadHanger} title="지금 화면 값으로 이 원단 헹거 스티커 엑셀 (기타 ▾ 헹거 스티커와 같은 양식)"
              className={`${btnCls} text-amber-800 bg-amber-50 border-amber-300 hover:bg-amber-100`}>
              <Printer className="w-3.5 h-3.5" /> 헹거 스티커 엑셀
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
        <PickSelect ko="분류" en="CATEGORY" value={t.category} items={o.categories} onChange={v => patch({ category: v })} />
        <PickSelect ko="무게 구분" en="WEIGHT" value={t.weightClass} items={o.weightClasses} onChange={v => patch({ weightClass: v })} />
        <div className="sm:col-span-2">
          <label className="block">
            <span className={labelCls}><Name ko="원단 구조" en="FABRICATION" hint="헹거 스티커 TYPE" /></span>
            <input type="text" list="tag-fabrication-list" value={t.fabrication} onChange={e => patch({ fabrication: e.target.value.toUpperCase() })}
              placeholder="예: SINGLE SPAN" className={`${inputCls} uppercase placeholder:normal-case`} />
          </label>
          <datalist id="tag-fabrication-list">{STICKER_TYPE_SUGGESTIONS.map(v => <option key={v} value={v} />)}</datalist>
        </div>
        <div className="sm:col-span-4">
          <label className="block">
            <span className={labelCls}><Name ko="혼용률" en="CONTENT" /></span>
            <input type="text" value={t.content} onChange={e => patch({ content: e.target.value })}
              placeholder="예: 79%Merino Wool(17.5mic) 16%Nylon 5%PU" className={inputCls} />
          </label>
          {/* 섬유 혼용률 (원사 섬유 조성 × 원사 비율 — 설계서 '섬유 혼용률'과 같은 값). 누를 때만 채움 */}
          {fiberBlend?.complete && fiberBlend.label !== String(t.content || '').trim() && (
            <button type="button" onClick={() => patch({ content: fiberBlend.label })}
              className="mt-1 text-[11px] font-bold text-violet-700 bg-violet-50 border border-violet-200 rounded px-1.5 py-0.5 hover:bg-violet-100">
              섬유 혼용률로 채우기 → {fiberBlend.label}
            </button>
          )}
        </div>
        <label className="block sm:col-span-4">
          <span className={labelCls}><Name ko="설명" en="REMARK" hint="SWATCH TAG 위쪽 글 (한글 · 영문, Enter로 줄 바꿈)" /></span>
          <textarea value={t.remark} onChange={e => patch({ remark: e.target.value })} rows={3}
            placeholder="예: AEGIS CORE 방적 기술을 적용한 … / A Single Span fabric developed with …" className={`${inputCls} resize-y leading-relaxed`} />
        </label>
        <div className="sm:col-span-2">
          <CheckChips ko="세탁" en="CARE" hint="헹거 스티커 · SWATCH TAG · FDS 같이" items={o.careItems} picked={t.care} onToggle={item => toggle('care', item, o.careItems)} />
          {/* 헹거 스티커 CARE 칸은 2줄 — 넘치면 잘림. 자세한 세탁 설명은 FDS 'FDS에만 더 적는 줄'에 (CARE 합침 2026-12-13) */}
          {t.care.length > STICKER_CARE_MAX_LINES && (
            <p className="mt-1 text-[11px] text-amber-700">
              헹거 스티커 CARE 칸은 {STICKER_CARE_MAX_LINES}줄까지라 {t.care.length}개면 잘릴 수 있어요 — 자세한 세탁 설명은 FDS 'FDS에만 더 적는 줄'에 적어 주세요.
            </p>
          )}
        </div>
        <div className="sm:col-span-2">
          <CheckChips ko="기능" en="FUNCTION" hint="SWATCH TAG 오른쪽" items={o.functions} picked={t.functions} onToggle={item => toggle('functions', item, o.functions)} />
        </div>
        <div className="sm:col-span-4">
          <TagQrField value={t.qr} onChange={qr => patch({ qr })} />
        </div>
      </div>
      {footnote && <p className="text-[11px] text-slate-500">{footnote}</p>}
    </div>
  );
};
