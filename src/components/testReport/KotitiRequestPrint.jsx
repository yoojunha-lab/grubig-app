import React from 'react';
import { createPortal } from 'react-dom';
import {
  KOTITI_ITEM_GROUPS, STANDARDS, SPEEDS, RESULT_BY, KC_TARGETS, KC_ITEMS, SAMPLE_KEYS, sampleColorText,
} from '../../utils/testReportModel';

// ============================================================
// KOTITI 시험 의뢰서 (일반/KC) 인쇄 — KOTITI 기본 양식 칸 그대로 A4 한 장 (대표님 요청 2026-11-29, B1)
//  · 약관(뒷면)은 안 찍음 — 의뢰서 앞장만
//  · 체크 = ☑ / 빈칸 = ☐ · 시험 항목 '시료수'는 적은 수(없으면 v) · 시험 방법은 고른 칸(기계/손 …) + 적은 글자
//  · body 직속 포털 + .sheet-print-root — body.printing-sheet 일 때만 보임 (index.css — 설계서 인쇄와 같은 방식)
//  record: testReports 한 건 · settings: resolveTestSettings 결과
// ============================================================

const box = (on) => (on ? '☑' : '☐');
const fmtDate = (ymd) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || ''));
  return m ? `${m[1]}. ${Number(m[2])}. ${Number(m[3])}.` : '20   .      .      .';
};

const TD = ({ children, className = '', ...rest }) => (
  <td {...rest} className={`border border-slate-700 px-1.5 py-[3px] align-middle ${className}`}>{children}</td>
);
const TH = ({ children, className = '', ...rest }) => (
  <td {...rest} className={`border border-slate-700 px-1 py-[3px] align-middle text-center font-bold bg-slate-100 whitespace-nowrap ${className}`}>{children}</td>
);

// 시험 항목 한쪽 표 (왼쪽: 조성 · 견뢰도 · 치수변화율 · 완제품 · 다운 · 기능성 · 기타 / 오른쪽: 물성 · KC)
const ItemTable = ({ groups, items, extraItems = [], side }) => (
  <table className="w-full border-collapse text-[9.5px] leading-tight">
    <thead>
      <tr>
        <TH colSpan={2} className="w-[52%]">시 험 항 목</TH>
        <TH className="w-[12%]">시료수</TH>
        <TH>시 험 방 법</TH>
      </tr>
    </thead>
    <tbody>
      {groups.map(g => {
        if (g.checkOnly) {
          return (
            <tr key={g.group}>
              <TH className="w-[18%]">{g.group}</TH>
              <TD colSpan={3}>{g.items.map(it => `${box(items[it.key]?.on)}${it.label}`).join('  ')}</TD>
            </tr>
          );
        }
        return g.items.map((it, i) => {
          const v = items[it.key] || {};
          const opts = it.options ? it.options.map(o => `${box(v.on && v.option === o)}${o}`).join(' / ') : '';
          const method = [opts, v.method].filter(Boolean).join('  ');
          return (
            <tr key={it.key}>
              {i === 0 && <TH rowSpan={g.items.length} className="w-[18%] whitespace-normal">{g.group}</TH>}
              <TD>{v.on ? <b>{it.label}</b> : it.label}</TD>
              <TD className="text-center font-bold">{v.on ? (String(v.count || '').trim() || 'v') : ''}</TD>
              <TD>{method}</TD>
            </tr>
          );
        });
      })}
      {side === 'left' && (
        <tr>
          <TH>기타 항목</TH>
          <TD colSpan={3} className="h-[64px] align-top">
            <div className="text-[8.5px] text-slate-500">► 이외의 시험항목은 수기로 기재</div>
            {(extraItems || []).filter(t => String(t).trim()).map((t, i) => <div key={i} className="font-bold">{t}</div>)}
          </TD>
        </tr>
      )}
    </tbody>
  </table>
);

export const KotitiRequestPrint = ({ record, settings }) => {
  if (!record?.request) return null;
  const rq = record.request;
  const c = settings?.company || {};
  const inv = settings?.invoice || {};
  const items = rq.items || {};
  const left = KOTITI_ITEM_GROUPS.filter(g => g.side === 'left');
  const right = KOTITI_ITEM_GROUPS.filter(g => g.side === 'right');
  const colorText = sampleColorText(record.samples) || '';
  const samples = SAMPLE_KEYS.map(k => (record.samples || []).find(s => s.key === k) || null);

  return createPortal(
    <div className="sheet-print-root" style={{ position: 'fixed', top: 0, left: '-99999px', width: '794px', margin: 0, padding: 0, backgroundColor: '#fff', zIndex: 9996, boxSizing: 'border-box' }}>
      <div className="pdf-render-inner font-sans text-slate-900" style={{ width: '794px', padding: '18px 26px', boxSizing: 'border-box', backgroundColor: '#fff' }}>
        <div className="flex items-end justify-between mb-1.5">
          <div className="text-[9px] text-slate-500">KOTITI 시험연구원</div>
          <h1 className="text-[22px] font-black tracking-[0.4em] text-center flex-1">시 험 의 뢰 서 <span className="text-[14px] tracking-normal">(일반/ KC)</span></h1>
          <div className="text-[10px] font-bold whitespace-nowrap">신청일: {fmtDate(rq.requestDate)}</div>
        </div>

        {/* 신청자 · 세금계산서 · 시료 */}
        <table className="w-full border-collapse text-[10px] leading-tight mb-1">
          <tbody>
            <tr>
              <TH rowSpan={4} className="w-[5%]">신<br />청<br />자</TH>
              <TH className="w-[10%]">회 사 명</TH><TD className="w-[22%] font-bold">{c.name}</TD>
              <TH className="w-[9%]">대 표 자</TH><TD className="w-[14%]">{c.ceo}</TD>
              <TH rowSpan={5} className="w-[5%]">세<br />금<br />계<br />산<br />서</TH>
              <TH className="w-[10%]">회 사 명</TH><TD>{inv.name}</TD>
            </tr>
            <tr>
              <TH>담 당 자</TH><TD>{c.manager}</TD>
              <TH>H.P.</TH><TD>{c.hp}</TD>
              <TH>사업자번호</TH><TD>{inv.bizNo}</TD>
            </tr>
            <tr>
              <TH>TEL</TH><TD>{c.tel}</TD>
              <TH>FAX</TH><TD>{c.fax}</TD>
              <TH>담 당 자</TH><TD>{inv.manager}</TD>
            </tr>
            <tr>
              <TH>E-mail</TH><TD colSpan={3}>{c.email}</TD>
              <TH>E-mail</TH><TD>{inv.email}</TD>
            </tr>
            <tr>
              <TH colSpan={2}>시 료 명</TH><TD colSpan={3} className="font-bold text-[12px]">{rq.sampleName}</TD>
              <TH>H.P</TH><TD>{inv.hp}</TD>
            </tr>
            <tr>
              <TH colSpan={2}>바이어명</TH><TD>{record.buyerName}</TD>
              <TH>브랜드명</TH><TD>{rq.brandName}</TD>
              <TH rowSpan={2} colSpan={1}>결과<br />수령</TH>
              <TD rowSpan={2} colSpan={2}>{RESULT_BY.map(o => `${box(rq.resultBy === o.key)} ${o.label}`).join('   ')}</TD>
            </tr>
            <tr>
              <TH colSpan={2}>조성섬유</TH><TD colSpan={3} className="font-bold">{rq.composition}</TD>
            </tr>
            <tr>
              <TH colSpan={2}>스타일번호</TH><TD colSpan={3}>{rq.styleNo}</TD>
              <TH rowSpan={2}>시료<br />반환</TH>
              <TD rowSpan={2} colSpan={2}>{box(rq.returnSample === 'card')} 결과 카드(시험시편) 반환<br />{box(rq.returnSample === 'rest')} 잔여 시료 반환</TD>
            </tr>
            <tr>
              <TH colSpan={2}>색    상</TH><TD colSpan={3} className="font-bold">{colorText}</TD>
            </tr>
            <tr>
              <TD colSpan={8} className="text-[9px]">* 본인은 개인정보 수집∙이용 동의사항에 동의합니다. <span className="ml-24">신청인:</span><span className="ml-20">(서 명)</span></TD>
            </tr>
            <tr>
              <TH colSpan={2}>KC 대상</TH>
              <TD colSpan={3}>{KC_TARGETS.map(o => `${box(rq.kcTarget === o.key)}${o.label}`).join('  ')}</TD>
              <TH colSpan={2}>KC 적용품목</TH>
              <TD>{KC_ITEMS.map(o => `${box((rq.kcItems || []).includes(o.key))}${o.label}`).join(' ')}</TD>
            </tr>
            <tr>
              <TH colSpan={2}>시험규격</TH>
              <TD colSpan={4}>{STANDARDS.map(o => `${box((rq.standards || []).includes(o))} ${o}`).join('   ')}</TD>
              <TD colSpan={2}>{box(rq.kolas)} KOLAS성적서</TD>
            </tr>
            <tr>
              <TH colSpan={2}>성적서 발급<br />(접수일 제외)</TH>
              <TD colSpan={6}>{SPEEDS.map(o => `${box(rq.speed === o.key)} ${o.label}`).join('     ')}</TD>
            </tr>
            <tr>
              <TH colSpan={2}>성적서 원본</TH>
              <TD colSpan={3}>{[['ko', '국문'], ['zh', '중문'], ['en', '영문'], ['ja', '일문']].map(([k, l]) => `${box((rq.originals || []).includes(k))} ${l}`).join('   ')}</TD>
              <TH colSpan={2}>성적서 부본수</TH>
              <TD>{[['ko', '국문'], ['zh', '중문'], ['en', '영문'], ['ja', '일문']].map(([k, l]) => `${l}(${rq.copies?.[k] || '  '})`).join(' ')}</TD>
            </tr>
          </tbody>
        </table>

        {/* 시험 항목 — 왼쪽 · 오른쪽 */}
        <div className="grid grid-cols-2 gap-1 mb-1">
          <ItemTable groups={left} items={items} extraItems={rq.extraItems} side="left" />
          <ItemTable groups={right} items={items} side="right" />
        </div>

        {/* 시료 부착 · 결재 */}
        <table className="w-full border-collapse text-[9.5px] mb-1">
          <tbody>
            <tr>
              {samples.map((sp, i) => (
                <TD key={SAMPLE_KEYS[i]} className="w-[15%] h-[92px] align-top text-center">
                  <div className="font-black text-[13px]">{SAMPLE_KEYS[i]}</div>
                  <div className="text-[8.5px] text-slate-500">시료 부착 (표면체크필수)</div>
                  {sp?.colorName && <div className="mt-1 font-bold text-[10px]">{sp.colorName}</div>}
                </TD>
              ))}
              <TD className="w-[25%] align-top p-0">
                <div className="text-center font-bold border-b border-slate-700 py-0.5">결재 (서명)</div>
                <div className="grid grid-cols-2 text-[8.5px] text-slate-500">
                  <div className="border-r border-b border-slate-700 h-[34px] px-1">접수 담당</div>
                  <div className="border-b border-slate-700 h-[34px] px-1">접수 확인</div>
                  <div className="border-r border-slate-700 h-[34px] px-1">결과 담당</div>
                  <div className="h-[34px] px-1">결과 팀장</div>
                </div>
              </TD>
            </tr>
          </tbody>
        </table>

        <div className="text-[8.5px] leading-snug text-slate-700">
          <p>※ 혼용률, 유해물질 시험 등은 시험 결과에 따라 추가 수수료가 발생될 수도 있습니다 ※ 용도가 KOLAS용이 아닌 경우 KS Q ISO/IEC 17025 및 KOLAS 인정과 무관함을 알려드립니다</p>
          <p>※ 본 신청서의 기입내용을 허위로 작성하여 발생한 문제에 대해서는 의뢰자에게 책임이 있음을 알려드립니다. ※ 뒷면의 약관을 충분하게 숙지하여 주시기 바랍니다.</p>
          <p>※ KOLAS 인정항목에 대한 "적합성 진술"을 원하는 경우 체크해 주시기 바랍니다. ({box(rq.conformity === 'need')} 필요 {box(rq.conformity === 'noneed')} 불필요)</p>
        </div>
        <div className="mt-1 flex justify-between text-[8px] text-slate-400">
          <span>GRUBIG ERP — {record.orderNo ? `오더 ${record.orderNo} · ` : ''}{record.articleNo}</span>
          <span>KOTITI_Test_request_form_basic_KC</span>
        </div>
      </div>
    </div>,
    document.body,
  );
};
