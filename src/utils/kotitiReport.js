// ============================================================
// KOTITI 성적서 PDF 읽기 — 글자 조각(위치 포함) → 성적서 내용 (대표님 요청 2026-11-29 — 시험 의뢰서 → 성적서 → FDS, B2)
//  · 입력: pages = [{ items: [{ str, x, y, w }] }] (pdfjs getTextContent 의 글자 조각 — utils/kotitiPdf 가 만듦)
//  · 순수 함수 (브라우저 · node 둘 다) — node 시험: 공유 드라이브 '시험 성적서' 폴더 PDF 전부로 확인 (docs/test-report.md)
//  · KOTITI 국문 성적서(QPF-16-05) · 영문 성적서(QPF-16-06 — Date In/Out · Test Conducted/Test Results/Requirements) 둘 다:
//    1쪽 표지 — KOTITI No. · 의뢰자 · 접수일 · 발행일 · OVERALL RATING(PASS/FAIL/N/A 에 V) · 시료 · 시료명 · Buyer · Brand Name
//           · Style Number · PO Number · 이전 시험 성적서 번호 · 색상 '(A)CHC(CHARCOAL),(B)BEI(GOLD BEIGE)'
//    SUMMARY — 시험 항목 · 합격/불합격 칸에 V · 비고((A) (B) = 그 시료만)
//    항목 쪽 — '이름, 단위' 줄 → '(시험 방법)' 줄 → '구분 시험결과 기준' → '(A) (B)' → 결과 줄(구분 · 값 · 기준) → '주)' 메모
//  · 못 읽은 칸은 빈 값 — 화면에서 고쳐서 저장 (자동 읽기는 '채워 주기'일 뿐)
// ============================================================

const str = (v) => String(v ?? '');
const squash = (s) => str(s).replace(/\s+/g, '');

// ── 1. 글자 조각 → 줄 → 칸(segment) ──
//  같은 높이(±2)를 한 줄로, 줄 안에서 가까운 조각끼리 한 칸으로 (틈 ≤ 1.5 붙임 · ≤ 9 띄어 붙임 · 그보다 멀면 다른 칸)
export const toLines = (items) => {
  const list = (items || [])
    .filter(i => str(i.str).trim())
    .map(i => ({ s: str(i.str), x: Number(i.x) || 0, y: Number(i.y) || 0, w: Number(i.w) || 0 }))
    .sort((a, b) => b.y - a.y || a.x - b.x);
  const lines = [];
  list.forEach(it => {
    const ln = lines.find(l => Math.abs(l.y - it.y) <= 2.5);
    if (ln) ln.items.push(it); else lines.push({ y: it.y, items: [it] });
  });
  lines.sort((a, b) => b.y - a.y);
  return lines.map(l => {
    const items = l.items.sort((a, b) => a.x - b.x);
    const segs = [];
    items.forEach(it => {
      const last = segs[segs.length - 1];
      const gap = last ? it.x - last.end : Infinity;
      if (last && gap <= 1.5) { last.text += it.s; last.end = Math.max(last.end, it.x + it.w); }
      else if (last && gap <= 9) { last.text += ` ${it.s}`; last.end = Math.max(last.end, it.x + it.w); }
      else segs.push({ text: it.s, x: it.x, end: it.x + it.w });
    });
    segs.forEach(sg => { sg.text = sg.text.replace(/\s+/g, ' ').trim(); });
    return { y: l.y, segs, text: segs.map(sg => sg.text).join(' ') };
  });
};

const isFooter = (line) => /QPF-?16|KOTITITesting|기술상담이나|PrimaryContact|ContactInformation|PAGE\d+OF/i.test(squash(line.text))
  || /^\d{10,}PAGE/i.test(squash(line.text));

// '2 0 2 6 . 0 4 . 1 5' → '2026-04-15' · 'AUG18,2025' → '2025-08-18'
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const toYmd = (s) => {
  const flat = squash(s);
  const m = /(\d{4})\.?(\d{1,2})\.?(\d{1,2})/.exec(flat);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  const e = /([A-Z]{3})[A-Z]*\.?(\d{1,2}),?(\d{4})/i.exec(flat);
  const mon = e ? MONTHS.indexOf(e[1].toUpperCase()) : -1;
  return mon >= 0 ? `${e[3]}-${String(mon + 1).padStart(2, '0')}-${e[2].padStart(2, '0')}` : '';
};

// ── 2. 표지 ──
const COVER_FIELDS = [
  ['sampleType', /^(시료|SampleDescription)$/i],
  ['sampleName', /^시료명$/],
  ['itemName', /^Item$/i],
  ['buyer', /^Buyer$/i],
  ['brand', /^BrandName$/i],
  ['styleNo', /^StyleNumber$/i],
  ['poNo', /^PONumber$/i],
  ['prevReportNo', /^이전시험성적서번호$/],
  ['colorText', /^(색상|Colou?r)$/i],
  ['composition', /^SubmittedFiberComposition$/i],
  ['care', /^SubmittedCareInstruction$/i],
];
const NOT_GIVEN = /^(제시하지않음|N\/S|N\/A|-)$/i;

const parseCover = (lines) => {
  const out = { reportNo: '', applicant: '', receivedDate: '', issuedDate: '', overall: '' };
  lines.forEach((ln, idx) => {
    const flat = squash(ln.text);
    const no = /KOTITINo\.?(\d{8,})/i.exec(flat);
    if (no && !out.reportNo) out.reportNo = no[1];
    if (/^(의뢰자|Applicant)/i.test(flat) && !out.applicant) out.applicant = flat.replace(/^(의뢰자|Applicant)/i, '');
    if (/접수일/.test(flat)) {
      const recv = /접수일([\d.]+)/.exec(flat);
      const issued = /발행일([\d.]+)/.exec(flat);
      if (recv) out.receivedDate = toYmd(recv[1]);
      if (issued) out.issuedDate = toYmd(issued[1]);
    }
    if (/^DateIn/i.test(flat)) {
      const recv = /DateIn(.+?)(DateOut|$)/i.exec(flat);
      const issued = /DateOut(.+)$/i.exec(flat);
      if (recv) out.receivedDate = toYmd(recv[1]);
      if (issued) out.issuedDate = toYmd(issued[1]);
    }
    // OVERALL RATING — PASS / FAIL / N/A 줄 중 V 가 있는 줄
    if (/^OVERALLRATING/i.test(flat)) {
      for (let k = idx + 1; k < Math.min(idx + 5, lines.length); k++) {
        const f = squash(lines[k].text);
        const hasV = lines[k].segs.some(sg => /^V$/i.test(sg.text.trim())) || /(PASS|FAIL|N\/A)V$/i.test(f);
        if (!hasV) continue;
        if (/^PASS/i.test(f)) out.overall = 'pass';
        else if (/^FAIL/i.test(f)) out.overall = 'fail';
        else if (/^N\/?A/i.test(f)) out.overall = 'na';
        break;
      }
    }
    const label = squash(ln.segs[0]?.text || '');
    const hit = COVER_FIELDS.find(([, re]) => re.test(label));
    if (hit && ln.segs.length > 1) {
      const value = ln.segs.slice(1).map(s => s.text).join(' ').trim();
      if (!out[hit[0]]) out[hit[0]] = NOT_GIVEN.test(squash(value)) ? '' : value;
    }
  });
  return out;
};

/**
 * 색상 칸 → 시료 목록 '(A)CHC(CHARCOAL),(B)BEI(GOLD BEIGE)' → [{ key: 'A', name: 'CHC(CHARCOAL)' }, …]
 *  (A)(B) 표시가 없으면 [{ key: 'A', name: 글자 전체 }]
 */
export const parseSampleColors = (text) => {
  const s = str(text).trim();
  if (!s) return [];
  const parts = [...s.matchAll(/\(([A-Z])\)\s*([^]*?)(?=,?\s*\([A-Z]\)|$)/g)];
  if (!parts.length) return [{ key: 'A', name: s }];
  return parts.map(m => ({ key: m[1], name: m[2].replace(/[,\s]+$/, '').trim() }));
};

// ── 3. SUMMARY ──
const parseSummary = (pages) => {
  for (const lines of pages) {
    const hi = lines.findIndex(l => /시험항목/.test(squash(l.text)) && /합격/.test(l.text) && /불합격/.test(l.text));
    if (hi < 0) continue;
    const head = lines[hi];
    const passSeg = head.segs.find(sg => /^합격$/.test(squash(sg.text)));
    const failSeg = head.segs.find(sg => /^불합격$/.test(squash(sg.text)));
    const remarkSeg = head.segs.find(sg => /^비고$/.test(squash(sg.text)));
    if (!passSeg || !failSeg) continue;
    const passX = passSeg.x + 6;
    const failX = failSeg.x + 8;
    const remarkX = remarkSeg ? remarkSeg.x - 60 : failX + 30;
    const rows = [];
    for (let k = hi + 1; k < lines.length; k++) {
      const ln = lines[k];
      if (isFooter(ln)) break;
      const name = ln.segs.filter(sg => sg.x < passX - 30).map(sg => sg.text).join(' ').trim();
      if (!name) continue;
      let verdict = '';
      ln.segs.forEach(sg => {
        if (!/^(V|O|○|-)$/i.test(sg.text.trim())) return;
        const mark = sg.text.trim();
        const near = Math.abs(sg.x - passX) < Math.abs(sg.x - failX) ? 'pass' : 'fail';
        if (mark === '-') { if (!verdict) verdict = 'na'; return; }
        verdict = near;
      });
      const remark = ln.segs.filter(sg => sg.x >= remarkX).map(sg => sg.text).join(' ').trim();
      rows.push({ name, verdict, remark });
    }
    return rows;
  }
  return [];
};

// ── 4. 항목 쪽 ──
const isHeaderLine = (ln) => {
  const f = squash(ln.text);
  return (/^구분/.test(f) && /시험결과/.test(f) && /기준/.test(f)) || (/^TestConducted/i.test(f) && /TestResults?/i.test(f));
};
const isSampleHeader = (ln) => ln.segs.length > 0 && ln.segs.every(sg => /^\(([A-Z])\)(\s*\+\s*\(([A-Z])\))*$/.test(squash(sg.text)));
const isNoteLine = (ln) => /^(주\)|검출안됨:|\(-\)부호|※|Note\)|Minus\(-\)|\*)/i.test(squash(ln.text));

// '세탁 치수변화율, %' → { name: '세탁 치수변화율', unit: '%' }
const splitTitle = (text) => {
  const t = str(text).trim();
  const m = /^(.*?)\s*,\s*([^,]{1,12})$/.exec(t);
  return m ? { name: m[1].trim(), unit: m[2].trim() } : { name: t, unit: '' };
};

const parseSections = (pages) => {
  const sections = [];
  let cur = null;
  let mode = '';       // 'method' | 'rows'
  let cols = null;     // { samples: [{ key, x }], stdX, labelMax }
  let pendingLabel = '';
  const finish = () => { if (cur) sections.push(cur); cur = null; mode = ''; cols = null; pendingLabel = ''; };

  pages.forEach((lines) => {
    lines.forEach((ln, idx) => {
      if (isFooter(ln)) return;
      const flat = squash(ln.text);
      const first = ln.segs[0];
      const next = lines[idx + 1];
      // 새 항목 — 제목 줄(조금 들여 쓴 글자) 바로 다음이 '(' 로 시작하는 시험 방법 줄
      const nextIsMethod = next && /^\(/.test(squash(next.text)) && !isSampleHeader(next) && Math.abs((next.segs[0]?.x ?? 0) - (first?.x ?? -99)) <= 6;
      if (first && first.x >= 84 && first.x <= 100 && !/^\(/.test(flat) && nextIsMethod && !isNoteLine(ln)) {
        finish();
        const { name, unit } = splitTitle(ln.text);
        cur = { name, unit, method: '', samples: [], rows: [], notes: [] };
        mode = 'method';
        return;
      }
      if (!cur) return;
      if (mode === 'method') {
        if (isHeaderLine(ln)) {
          const stdSeg = ln.segs.find(sg => /(기준|Requirements?)$/i.test(squash(sg.text))) || ln.segs[ln.segs.length - 1];
          const divSeg = ln.segs.find(sg => /^(구분|TestConducted)/i.test(squash(sg.text)));
          //  구분 칸 = 줄 맨 앞에서 시작하는 글자 ('구분' 머리글보다 왼쪽에서 시작) — 값은 그보다 오른쪽에서 시작
          cols = { samples: [], stdX: stdSeg ? stdSeg.x - 12 : Infinity, labelMax: divSeg ? divSeg.x - 10 : 130 };
          cur.method = cur.method.replace(/^\(|\)$/g, '').trim();
          mode = 'rows';
          return;
        }
        cur.method = `${cur.method}${cur.method ? ' ' : ''}${ln.text}`.trim();
        return;
      }
      // mode === 'rows'
      if (isHeaderLine(ln)) return;
      //  시료 머리줄 — (A)(B) 다음에 (C)(D) 블록이 또 오면 그 아래 줄은 새 머리줄의 시료로 (리팩토링 · 디버깅 2026-11-30)
      if (isSampleHeader(ln)) {
        cols.samples = ln.segs.map(sg => ({ key: squash(sg.text).replace(/[()]/g, ''), x: sg.x }));
        cols.samples.forEach(sp => { if (!cur.samples.includes(sp.key)) cur.samples.push(sp.key); });
        cols.labelMax = Math.min(cols.labelMax, cols.samples[0].x - 40);
        return;
      }
      if (isNoteLine(ln)) { cur.notes.push(ln.text); return; }
      if (/시험결과기록완료|EndofReport|-End-/i.test(flat)) { finish(); return; }
      const labelSegs = ln.segs.filter(sg => sg.x < cols.labelMax);
      const stdSegs = ln.segs.filter(sg => sg.x >= cols.stdX);
      const valSegs = ln.segs.filter(sg => sg.x >= cols.labelMax && sg.x < cols.stdX);
      const label = labelSegs.map(sg => sg.text).join(' ').trim();
      const standard = stdSegs.map(sg => sg.text).join(' ').replace(/\s+/g, '').trim();
      if (!valSegs.length) {
        // 값이 없는 줄 — 앞 줄 구분이 이어지는 글자 '(101-77-9)' 거나, 다음 줄 구분의 앞부분
        if (label && /^\(/.test(label) && cur.rows.length && !cur.rows[cur.rows.length - 1].labelDone) {
          cur.rows[cur.rows.length - 1].label += ` ${label}`;
          cur.rows[cur.rows.length - 1].labelDone = true;
        } else if (label) pendingLabel = `${pendingLabel} ${label}`.trim();
        return;
      }
      const values = {};
      if (cols.samples.length) {
        valSegs.forEach(sg => {
          const near = cols.samples.reduce((best, sp) => (Math.abs(sp.x - sg.x) < Math.abs(best.x - sg.x) ? sp : best), cols.samples[0]);
          values[near.key] = `${values[near.key] ? `${values[near.key]} ` : ''}${sg.text}`.trim();
        });
      } else {
        values.result = valSegs.map(sg => sg.text).join(' ').trim();
      }
      Object.keys(values).forEach(k => { values[k] = values[k].replace(/(\d)\s+\.\s*(\d)/g, '$1.$2').replace(/\s*-\s*/g, (m) => (m.trim() === '-' ? '-' : m)); });
      cur.rows.push({ label: `${pendingLabel} ${label}`.trim(), values, standard, labelDone: false });
      pendingLabel = '';
    });
  });
  finish();
  return sections.map(sc => ({
    ...sc,
    rows: sc.rows.map(({ labelDone: _labelDone, ...r }) => r),
  }));
};

/**
 * KOTITI 성적서 읽기 — pages: [{ items }] → {
 *   ok(KOTITI 성적서로 보이는지), reportNo, applicant, receivedDate, issuedDate, overall('pass'|'fail'|'na'|''),
 *   sampleType, sampleName, buyer, brand, styleNo, poNo, prevReportNo, colorText,
 *   samples: [{ key, name }], summary: [{ name, verdict, remark }],
 *   sections: [{ name, unit, method, samples: ['A','B'], rows: [{ label, values: { A, B } | { result }, standard }], notes }]
 * }
 */
export const parseKotitiReport = (pages) => {
  const linesByPage = (pages || []).map(p => toLines(p.items));
  const all = linesByPage.flat();
  const cover = parseCover(linesByPage[0] || []);
  const summary = parseSummary(linesByPage);
  const sections = parseSections(linesByPage.slice(1));
  const ok = !!cover.reportNo || all.some(l => /KOTITI/i.test(l.text));
  return {
    ok,
    ...cover,
    samples: parseSampleColors(cover.colorText),
    summary,
    sections,
  };
};

// ── 5. 시료별 판정 ──
/**
 * SUMMARY → 시료마다 합격/불합격 — 불합격 항목의 비고에 '(A)' 처럼 시료가 적혀 있으면 그 시료만, 비어 있으면 모든 시료
 *  반환 { A: 'pass' | 'fail', … } (SUMMARY 가 없으면 종합 판정으로)
 */
//  · 합격은 확실할 때만 — 종합 판정이 FAIL · N/A 거나, 판정을 못 읽은 줄이 있으면 불합격이 아닌 시료는 빈칸 (사람이 고름)
//    (리팩토링 · 디버깅 2026-11-30 — 예전엔 SUMMARY 가 있으면 일단 모두 '합격'이라 FAIL 성적서도 합격으로 저장될 수 있었음)
export const sampleVerdicts = (parsed) => {
  const keys = (parsed?.samples || []).map(s => s.key);
  const list = keys.length ? keys : ['A'];
  const overall = parsed?.overall || '';
  const rows = parsed?.summary || [];
  if (!rows.length) return Object.fromEntries(list.map(k => [k, overall === 'fail' || overall === 'pass' ? overall : '']));
  const out = Object.fromEntries(list.map(k => [k, '']));
  const failRows = rows.filter(r => r.verdict === 'fail');
  failRows.forEach(r => {
    const named = [...str(r.remark).matchAll(/\(([A-Z])\)/g)].map(m => m[1]).filter(k => list.includes(k));
    (named.length ? named : list).forEach(k => { out[k] = 'fail'; });
  });
  const allRead = rows.every(r => r.verdict === 'pass' || r.verdict === 'fail' || r.verdict === 'na');
  const sure = allRead && overall !== 'na' && !(overall === 'fail' && !failRows.length);
  if (sure) list.forEach(k => { if (!out[k]) out[k] = 'pass'; });
  return out;
};
