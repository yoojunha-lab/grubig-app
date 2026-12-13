import {
  articleKey, worstResultsOf, TEST_CATALOG, catalogOf, compositionOf, gradeNumber, byRecentRecord, fabricOfArticle,
} from './testReportModel';
import { calculateGYd, num, todayLocalISO } from './helpers';
import { fabricLotQty, findLinkedSheet } from '../components/fabric/fabricRowModel';
import { normalizeCare } from './hangerSticker';

// ============================================================
// FDS (그루빅 DATASHEET — 'PRODUCT INFORMATION') — 바이어에게 주는 원단 자료
//  처음: 생산 ▾ 시험성적서 (2026-11-29 — docs/test-report.md)
//  넓힘: 설계서 '성적서 · FDS' 칸 (대표님 요청 2026-12-13 "설계서에 FDS를 첨부 · MOQ, MCQ, ARTICLE SPEC, 주의사항" → "추천대로 시작")
//   1. GENERAL SPECIFICATIONS (ARTICLE SPEC) — 설계서 · 원단에서 따라옴 (원본과 다르면 '다름' + [맞추기])
//   2. ORDER INFORMATION — MOQ · MCQ (견적서와 같은 원가 엔진 값) · 서차지 한 줄 · LEAD TIME
//   3. TECHNICAL DATA — 성적서 결과 (가장 낮은 등급 · 재투입으로 다시 합격한 컬러의 예전 불합격 값은 뺌 · 성적서마다 빼기)
//   4. CARE — 위 칸 = 아이템 'TAG · 부가 정보' CARE (헹거 스티커 · SWATCH TAG 와 같은 값 · 'TAG 목록 설정' 목록 하나 — 대표님 "합쳐 줘" 2026-12-13)
//      FDS 에서는 잠금 (설계서 TAG 칸에서 고침 · 다르면 '다름' + [맞추기]) + 아래 'FDS 에만 더 적는 줄'(careExtra — 바이어용 자세한 세탁 설명)
//   5. CAUTIONS (주의사항 — [⚙ FDS 설정] 목록에서 고름, 섬유 · 시험 결과로 추천)
//   + 바이어 전달 기록 — 보낸 때 FDS 내용을 그대로 묶어 둠 (나중에 고쳐도 그때 것을 다시 인쇄 · '보낸 뒤 바뀜')
//  바이어에게 가는 종이라 원가 · 판매가 · 편직처 · 염색소 이름은 칸이 없음 (게이지만 고르면 넣음)
//  Firestore fabricDataSheets — Article 마다 하나 (id fds_<ARTICLE>)
// ============================================================

const str = (v) => String(v ?? '');
const s = (v) => str(v).trim();
const squash = (v) => str(v).replace(/\s+/g, '');
const uid = (p) => `${p}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const clone = (v) => JSON.parse(JSON.stringify(v ?? null));
const cleanLines = (xs) => (Array.isArray(xs) ? xs : []).map(x => s(x)).filter(Boolean);

//  (예전 새 FDS 기본 CARE 4줄 'MACHINE WASH COLD · DO NOT BLEACH · IRON ON LOW TEMPERATURE · DRY FLAT'은 없앰 — 2026-12-13 CARE 합침.
//   CARE 는 아이템 TAG CARE, 자세한 설명은 'FDS 에만 더 적는 줄' — 마지막 FDS 의 그 줄로 시작)
export const FDS_COLOR_GROUPS = ['MEDIUM COLORS', 'LIGHT COLORS', 'DARK COLORS', 'ALL COLORS'];
export const FDS_NOTE = 'The following data is for general reference only.\nExact specifications to be confirmed at time of order.';
/** 서차지 한 줄 — 견적서 약관 'UPCHARGE APPLIES FOR ORDERS BELOW MCQ/MOQ'와 같은 뜻 */
export const FDS_SURCHARGE_TEXT = 'SURCHARGE APPLIES FOR ORDERS BELOW MOQ/MCQ';
//  예전 FDS '최소 수량' 기본 글자 — 그대로면 지움 (MOQ · MCQ 칸이 대신), 고친 글자면 'MINIMUM QUANTITY' 줄로 남김
const OLD_DEFAULT_MIN_QTY = '1,000YD Total / 400 yd per colour';
//  세액판정(세탁견뢰도 세탁액 오염)은 FDS 에 안 넣음
const FDS_SKIP_DETAILS = new Set(['liquor']);

// ── 칸 ──
//  src: 설계서 · 원단에서 따라오는 칸 ('다름' · [맞추기]) / always: 비어도 인쇄 줄을 둠
//  optional: 새 FDS 에 저절로 안 넣고, 비어 있으면 '다름'으로 안 봄 ([넣기]) — 게이지
//  legacy: 예전 FDS 에서 넘어온 값이 있을 때만 보임
export const FDS_GENERAL_FIELDS = [
  { key: 'fiberContent', label: 'FIBER CONTENT', src: true, always: true, ph: '예: 59%Merino Wool 37%Nylon 4%PU' },
  { key: 'description', label: 'DESCRIPTION', src: true, ph: '예: Wool French Terry' },
  { key: 'construction', label: 'CONSTRUCTION', src: true, ph: '예: Single Jersey' },
  { key: 'width', label: 'WIDTH', src: true, always: true, ph: '예: 52/54"' },
  { key: 'weight', label: 'WEIGHT', src: true, always: true, ph: '예: 245 g/m² (305 g/yd · 7.2 oz/yd²)' },
  { key: 'density', label: 'DENSITY (FINISHED)', src: true, ph: '예: 56 courses x 42 wales /inch' },
  { key: 'dyeMethod', label: 'DYEING', src: true, ph: 'PIECE DYED / YARN DYED' },
  { key: 'gauge', label: 'MACHINE GAUGE', src: true, optional: true, ph: '예: 28G × 30"' },
  { key: 'certifications', label: 'CERTIFICATIONS', ph: '예: Woolmark Blend, RWS(SPECIAL ORDER)' },
  { key: 'origin', label: 'COUNTRY OF ORIGIN', ph: 'KOREA' },
];
export const FDS_ORDER_FIELDS = [
  { key: 'moq', label: 'MOQ', src: true, always: true, ph: '예: 700 YD PER ARTICLE' },
  { key: 'mcq', label: 'MCQ', src: true, always: true, ph: '예: 300 YD PER COLOR' },
  { key: 'smallLot', label: 'SMALL LOT', ph: FDS_SURCHARGE_TEXT },
  { key: 'leadTime', label: 'LEAD TIME', ph: '예: LAB-DIP 7 DAYS / BULK 6-8 WEEKS AFTER L/D APPROVAL' },
  { key: 'minQty', label: 'MINIMUM QUANTITY', legacy: true },
];
const ALL_FIELDS = [...FDS_GENERAL_FIELDS.map(f => ({ ...f, section: 'general' })), ...FDS_ORDER_FIELDS.map(f => ({ ...f, section: 'order' }))];

/** FDS 문서 id — Article 마다 하나 */
export const fdsIdOf = (articleNo) => `fds_${articleKey(articleNo).replace(/[^A-Z0-9-]/g, '') || 'NOART'}`;

// ============================================================
// 원본 값 (설계서 · 원단 · 원가 엔진) — FDS 칸이 따라가는 값
// ============================================================
/** g/m² → oz/yd² (1 g/m² = 0.0294935 oz/yd²) — 바이어 양식(Ten Thousand)이 oz 로 물음 */
export const ozPerSqYd = (gsm) => (Number(gsm) > 0 ? (Number(gsm) * 0.0294935).toFixed(1) : '');

/**
 * FDS 칸의 원본 값 — 설계서가 있으면 설계서 값 먼저(원단 관리 합침 이후 설계서 있는 원단은 설계서에서 고침), 없으면 원단
 *  calc: 원가 엔진 결과 (설계서 창 getDesignCost · 원단 calculateCost) — MOQ · MCQ 는 견적서 · 원단 관리와 같은 값 (fabricLotQty)
 */
export const fdsSourceOf = ({ fabric = null, sheet = null, calc = null, yarnLibrary = [] } = {}) => {
  const ci = sheet?.costInput || {};
  const pick = (a, b) => (s(a) !== '' ? a : b);
  const cut = Number(pick(ci.widthCut, fabric?.widthCut)) || 0;
  const full = Number(pick(ci.widthFull, fabric?.widthFull)) || 0;
  const gsm = Number(pick(ci.gsm, fabric?.gsm)) || 0;
  const gyd = Number(pick(ci.costGYd, fabric?.costGYd)) || (gsm && full ? calculateGYd(gsm, full) : 0);
  const oz = ozPerSqYd(gsm);
  const knit = sheet?.knitting || {};
  const dye = sheet?.dyeing || {};
  const fin = sheet?.finishing || {};
  const cpi = s(fin.coursesPerInch);
  const wpi = s(fin.walesPerInch);
  const q = calc ? fabricLotQty(calc) : null;
  const yarns = Array.isArray(sheet?.yarns) && sheet.yarns.some(y => s(y?.yarnId) || s(y?.tempName)) ? sheet.yarns : fabric?.yarns;
  //  CARE = 아이템 TAG · 부가 정보 (설계서 → 없으면 원단 — 저장할 때 서로 옮기는 같은 값)
  const sheetCare = normalizeCare(sheet?.tagInfo?.care);
  return {
    fiberContent: compositionOf({ yarns }, yarnLibrary),
    description: s(pick(sheet?.fabricName, fabric?.itemName)),
    construction: s(knit.structure),
    width: cut && full ? `${cut}/${full}"` : cut ? `Minimum Cuttable ${cut} inch` : '',
    weight: gsm ? `${gsm} g/m² (${[gyd ? `${gyd} g/yd` : '', oz ? `${oz} oz/yd²` : ''].filter(Boolean).join(' · ')})` : '',
    density: cpi || wpi ? `${[cpi && `${cpi} courses`, wpi && `${wpi} wales`].filter(Boolean).join(' x ')} /inch` : '',
    dyeMethod: dye.dyeMethod === 'yarn' ? 'YARN DYED' : dye.dyeMethod === 'piece' ? 'PIECE DYED' : '',
    gauge: s(knit.gauge) ? `${s(knit.gauge).replace(/G$/i, '')}G${s(knit.machineInch) ? ` × ${s(knit.machineInch).replace(/"$/, '')}"` : ''}` : '',
    // 생지 러닝 아이템 (원단 관리 [생지 러닝] 체크 — 2026-12-13 7차)은 MOQ 없음 — 바이어 견적서 'NO MOQ'와 같은 말
    moq: q?.greigeRunning ? 'NO MOQ (RUNNING ITEM)' : q?.moqYd ? `${num(q.moqYd)} YD PER ARTICLE` : '',
    mcq: q?.mcqYd ? `${num(q.mcqYd)} YD PER COLOR` : '',
    care: sheetCare.length ? sheetCare : normalizeCare(fabric?.tagInfo?.care),
  };
};

/** 이 Article 의 설계서 — 원단에 이어진 설계서(양쪽 연결) → 없으면 Article 이 같은 설계서 (Drop 은 뺌) */
export const sheetOfArticle = (designSheets, fabric, articleNo) => {
  const linked = fabric ? findLinkedSheet(fabric, designSheets) : null;
  if (linked) return linked;
  const k = articleKey(articleNo);
  return k ? (designSheets || []).find(sh => sh?.status !== 'dropped' && articleKey(sh.articleNo) === k) || null : null;
};

// ============================================================
// 성적서 → TECHNICAL DATA
// ============================================================
/** 이 Article 의 시험 기록 (최근 것부터) */
export const fdsRecordsOf = (records, articleNo) => {
  const k = articleKey(articleNo);
  return k ? (records || []).filter(r => articleKey(r.articleNo) === k).sort(byRecentRecord) : [];
};

/**
 * 재투입으로 다시 시험한 컬러의 예전 불합격 값 — FDS 에서 뺌 (worstResultsOf opts.skip 모양)
 *  재투입 기록(request.retestOf.id · ids)이 성적서를 받았으면 → 예전 성적서에서 그 재투입에 들어간 컬러의 불합격 항목 값
 *  불합격 항목의 시료는 SUMMARY 비고 '(B)'로 가림 (비고에 시료가 없으면 그 성적서의 불합격 시료 모두)
 *  반환 Map(예전 기록 id → Map(항목 key → Set(시료 key)))
 */
export const retestSkipsOf = (records) => {
  const received = (records || []).filter(r => r.status === 'received' && r.report);
  const skip = new Map();
  const colorOf = (smp) => (smp.colorId ? `id:${smp.colorId}` : `n:${squash(smp.colorName || smp.reportColor).toUpperCase()}`);
  received.forEach(rt => {
    const ro = rt.request?.retestOf;
    if (!ro) return;
    const retestColors = new Set((rt.samples || []).map(colorOf));
    [...new Set([ro.id, ...(ro.ids || [])].filter(Boolean))].forEach(id => {
      const src = received.find(r => r.id === id);
      if (!src) return;
      const allKeys = (src.samples || []).map(x => x.key);
      const failed = (src.samples || []).filter(x => x.verdict === 'fail' && retestColors.has(colorOf(x))).map(x => x.key);
      if (!failed.length) return;
      const m = skip.get(src.id) || new Map();
      (src.report.summary || []).filter(r => r.verdict === 'fail').forEach(r => {
        const named = [...str(r.remark).matchAll(/\(([A-Z])\)/g)].map(x => x[1]).filter(k => allKeys.includes(k));
        const keys = named.length ? named.filter(k => failed.includes(k)) : failed;
        if (!keys.length) return;
        const cat = catalogOf(r.name);
        const key = cat?.key || `x_${squash(r.name)}`;
        const cur = m.get(key) || new Set();
        keys.forEach(k => cur.add(k));
        m.set(key, cur);
      });
      if (m.size) skip.set(src.id, m);
    });
  });
  return skip;
};

/** FDS 에 쓰는 성적서 (받은 것 · 빼기로 한 것 제외) */
export const fdsUsedRecords = (records, doc) => {
  const out = new Set(doc?.excludeRecordIds || []);
  return (records || []).filter(r => r.status === 'received' && r.report && !out.has(r.id));
};

/** FDS 결과 — 가장 낮은 등급 (재투입으로 다시 합격한 컬러의 예전 불합격 값은 뺌) */
export const fdsResultsOf = (records, doc) => worstResultsOf(fdsUsedRecords(records, doc), { skip: retestSkipsOf(records) });

//  바이어에게 가는 종이라 한글 줄 이름('시험결과' 같은 — 영어 이름이 없는 줄)은 Detail 에 안 씀 (2026-12-13)
const fdsDetailLabel = (label) => (/[가-힣]/.test(label || '') ? '' : label);

/** 성적서 결과 → FDS 'TECHNICAL DATA' 줄 (FDS 에 넣는 항목만, FDS 순서대로) */
export const fdsRowsFromResults = (results) => {
  const order = TEST_CATALOG.filter(t => t.fds).map(t => t.key);
  return (results || [])
    .filter(r => order.includes(r.key))
    .sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key))
    .map(r => ({
      id: uid('fr'),
      key: r.key,
      method: `${r.en}${r.method ? `\n(${r.method})` : ''}`,
      detail: r.details.filter(d => !FDS_SKIP_DETAILS.has(d.key)).map(d => fdsDetailLabel(d.label)).filter(Boolean).join(' / ') || (r.unit === '%' ? '%' : ''),
      result: r.details.filter(d => !FDS_SKIP_DETAILS.has(d.key)).map(d => d.value).filter(Boolean).join(' / '),
      remark: '',
    }));
};

/** 'TESTED BY KOTITI · REPORT NO. … · ISSUED 2026-11-20' — FDS 에 쓴 성적서 (가장 최근 발행일) */
export const fdsTestedByText = (records, doc) => {
  const used = fdsUsedRecords(records, doc).sort(byRecentRecord);
  if (!used.length) return '';
  const inst = [...new Set(used.map(r => s(r.report.institute) || 'KOTITI'))];
  const nos = [...new Set(used.map(r => s(r.report.reportNo)).filter(Boolean))];
  const issued = used.map(r => s(r.report.issuedDate)).filter(Boolean).sort().pop() || '';
  return [`TESTED BY ${inst.join(', ')}`, nos.length ? `REPORT NO. ${nos.join(', ')}` : '', issued ? `ISSUED ${issued}` : ''].filter(Boolean).join(' · ');
};

// ============================================================
// 주의사항 (CAUTIONS) — [⚙ FDS 설정] 목록 (settings/general.fdsSettings) · 섬유 · 시험 결과로 추천
// ============================================================
export const FDS_CAUTION_RULES = [
  { key: 'always', label: '늘 추천' },
  { key: 'wool', label: '울이 들어가면' },
  { key: 'spandex', label: '스판이 들어가면' },
  { key: 'pilling', label: '필링 3급 이하' },
  { key: 'crocking', label: '마찰 견뢰 3급 이하' },
  { key: 'skew', label: '사행도 · 토킹 ±5% 이상' },
  { key: 'none', label: '추천 안 함 (직접 체크)' },
];
export const DEFAULT_FDS_CAUTIONS = [
  { id: 'c_lot', rule: 'always', text: 'SLIGHT SHADE VARIATION MAY OCCUR BETWEEN DYE LOTS. PLEASE CHECK LOT SHADE BEFORE CUTTING.' },
  { id: 'c_relax', rule: 'always', text: 'RELAX FABRIC FOR 24 HOURS BEFORE CUTTING.' },
  { id: 'c_wool', rule: 'wool', text: 'CONTAINS WOOL: AVOID HOT WATER AND TUMBLE DRYING TO PREVENT FELTING AND SHRINKAGE.' },
  { id: 'c_span', rule: 'spandex', text: 'CONTAINS SPANDEX: AVOID CHLORINE BLEACH AND HIGH HEAT (OVER 150°C) IN PRESSING OR BONDING.' },
  { id: 'c_pill', rule: 'pilling', text: 'PILLING MAY OCCUR IN AREAS OF FRICTION.' },
  { id: 'c_crock', rule: 'crocking', text: 'DARK COLORS MAY TRANSFER COLOR WHEN WET. PLEASE CHECK WITH LIGHT-COLORED PARTS.' },
  { id: 'c_skew', rule: 'skew', text: 'ALLOW FOR SKEW / SPIRALITY IN PATTERN LAYOUT.' },
];
export const resolveFdsSettings = (raw) => ({
  cautions: Array.isArray(raw?.cautions)
    ? raw.cautions.filter(c => s(c?.text)).map((c, i) => ({ id: s(c.id) || `c_${i}`, text: s(c.text), rule: FDS_CAUTION_RULES.some(r => r.key === c.rule) ? c.rule : 'none' }))
    : DEFAULT_FDS_CAUTIONS.map(c => ({ ...c })),
  leadTime: s(raw?.leadTime),
});

/** 추천에 맞는 규칙 — fiberContent: 섬유 혼용률 글자 · results: FDS 결과(fdsResultsOf) */
//  섬유는 FIBER CONTENT 로 보고, 비었으면 DESCRIPTION(원단명 'Wool Jersey' 같은)으로 (원사 섬유 조성을 아직 안 넣은 설계서 — 2026-12-13)
export const cautionRuleHits = ({ fiberContent = '', description = '', results = [] } = {}) => {
  const hits = new Set(['always']);
  const fc = str(fiberContent) || str(description);
  if (/WOOL|MERINO|CASHMERE|ALPACA|MOHAIR/i.test(fc)) hits.add('wool');
  if (/SPANDEX|ELASTANE|LYCRA|POLYURETHANE|(^|[^A-Z])PU([^A-Z]|$)/i.test(fc)) hits.add('spandex');
  const grades = (key) => (results.find(r => r.key === key)?.details || []).map(d => gradeNumber(d.value)).filter(g => g != null);
  if (grades('pilling').some(g => g <= 3)) hits.add('pilling');
  if (grades('rub').some(g => g <= 3)) hits.add('crocking');
  const pct = ['skew', 'torque'].flatMap(k => (results.find(r => r.key === k)?.details || []).map(d => Number.parseFloat(str(d.value).replace(/[^\d.+-]/g, ''))));
  if (pct.some(p => Number.isFinite(p) && Math.abs(p) >= 5)) hits.add('skew');
  return hits;
};
/** 추천 주의사항 글자 (설정 목록 순서) */
export const recommendedCautions = (settings, hits) => resolveFdsSettings(settings).cautions
  .filter(c => c.rule !== 'none' && hits.has(c.rule)).map(c => c.text);

// ============================================================
// 문서
// ============================================================
/** 새 FDS (Article · 원본 값 · 성적서 · 앞서 저장한 FDS 의 'FDS 에만 더 적는 CARE 줄' · FDS 설정) */
export const makeFdsDoc = ({ articleNo, fabric = null, source = null, records = [], lastCareExtra = null, settings = null }) => {
  const src = source || fdsSourceOf({ fabric });
  const st = resolveFdsSettings(settings);
  const doc = {
    id: fdsIdOf(articleNo),
    articleNo: articleKey(articleNo),
    fabricId: fabric?.id || null,
    general: {
      ...Object.fromEntries(FDS_GENERAL_FIELDS.map(f => [f.key, f.src && !f.optional ? src[f.key] || '' : ''])),
      origin: 'KOREA',
    },
    generalRemarks: {},
    order: { moq: src.moq || '', mcq: src.mcq || '', smallLot: FDS_SURCHARGE_TEXT, leadTime: st.leadTime, minQty: '' },
    colorGroup: 'MEDIUM COLORS',
    rows: [],
    testedBy: '',
    excludeRecordIds: [],
    care: [...(src.care || [])],
    careExtra: cleanLines(lastCareExtra),
    cautions: [],
    note: FDS_NOTE,
    sends: [],
    updatedAt: '',
  };
  const results = fdsResultsOf(records, doc);
  doc.rows = fdsRowsFromResults(results);
  doc.testedBy = fdsTestedByText(records, doc);
  doc.cautions = recommendedCautions(st, cautionRuleHits({ fiberContent: doc.general.fiberContent, description: doc.general.description, results }));
  return doc;
};

/**
 * 저장된 FDS → 지금 모양 (예전 FDS 는 ORDER INFORMATION · 주의사항 · 전달 기록 칸이 없음)
 *  source 를 주면 예전 FDS 의 MOQ · MCQ 를 원본 값으로 채움 (열 때 저절로 — 헛 '저장할까요?'가 안 나게 창의 처음 값도 이것)
 */
export const normalizeFdsDoc = (raw, source = null) => {
  const d = clone(raw) || {};
  d.general = { ...(d.general || {}) };
  const legacy = !d.order;
  if (legacy) {
    const oldMin = s(d.general.minQty);
    d.order = {
      moq: source?.moq || '', mcq: source?.mcq || '', smallLot: FDS_SURCHARGE_TEXT, leadTime: '',
      minQty: oldMin && oldMin !== OLD_DEFAULT_MIN_QTY ? oldMin : '',
    };
  } else {
    d.order = { ...d.order };
  }
  delete d.general.minQty;
  d.generalRemarks = { ...(d.generalRemarks || {}) };
  d.rows = Array.isArray(d.rows) ? d.rows : [];
  //  CARE (2026-12-13 합침) — careExtra 가 없는 예전 FDS: 적혀 있던 줄은 'FDS 에만 더 적는 줄'로, 위 칸은 아이템 CARE
  if (!Array.isArray(d.careExtra)) {
    d.careExtra = cleanLines(d.care);
    d.care = [...(source?.care || [])];
  } else {
    d.care = normalizeCare(d.care);
  }
  d.cautions = Array.isArray(d.cautions) ? d.cautions : [];
  d.excludeRecordIds = Array.isArray(d.excludeRecordIds) ? d.excludeRecordIds : [];
  d.sends = Array.isArray(d.sends) ? d.sends : [];
  d.testedBy = str(d.testedBy);
  d.note = d.note == null ? FDS_NOTE : str(d.note);
  d.colorGroup = str(d.colorGroup);
  return d;
};

const careText = (list) => normalizeCare(list).join(' · ');
/**
 * 원본과 다른 칸 [{ key, label, section, value, src }] — 원본이 비었거나, 고르는 칸(게이지)이 비었으면 안 셈
 *  CARE(위 칸)는 FDS 에서 못 고치는 칸이라 원본이 비어도 다르면 셈 (아이템 CARE 를 다 뺐으면 [맞추기]로 비움)
 */
export const fdsDiffs = (doc, source) => {
  if (!doc || !source) return [];
  const out = ALL_FIELDS.filter(f => f.src).map(f => {
    const value = s(doc[f.section]?.[f.key]);
    const src = s(source[f.key]);
    return { key: f.key, label: f.label, section: f.section, value, src };
  }).filter(x => x.src && x.value !== x.src && !(ALL_FIELDS.find(f => f.key === x.key)?.optional && !x.value));
  const careValue = careText(doc.care);
  const careSrc = careText(source.care);
  if (careValue !== careSrc) out.push({ key: 'care', label: 'CARE', section: 'care', value: careValue, src: careSrc });
  return out;
};
/** 다른 칸을 원본 값으로 (keys 를 주면 그 칸만) */
export const applyFdsSource = (doc, source, keys = null) => {
  const next = { ...doc, general: { ...doc.general }, order: { ...doc.order } };
  ALL_FIELDS.filter(f => f.src && (!keys || keys.includes(f.key))).forEach(f => {
    const v = s(source?.[f.key]);
    if (v) next[f.section][f.key] = v;
  });
  if (!keys || keys.includes('care')) next.care = normalizeCare(source?.care);
  return next;
};
/** 인쇄 CARE 줄 — 아이템 CARE 먼저, 그 아래 FDS 에만 더 적는 줄 */
export const fdsCareLines = (doc) => [...normalizeCare(doc?.care), ...cleanLines(doc?.careExtra)];

/**
 * 저장된 결과 줄이 지금 성적서 결과와 다른지 — 새 성적서를 받았거나 성적서를 넣고 뺐을 때 '[성적서 결과로 다시 채우기]' 안내
 *  반환 { rows: [다른 항목 이름], testedBy: 성적서 줄이 다른지, stale: 둘 중 하나라도 }
 *  손으로 넣은 줄(key 없음) · 지금 결과에 없는 줄은 안 봄
 */
export const fdsStaleInfo = (doc, records) => {
  if (!doc) return { rows: [], testedBy: false, stale: false };
  const fresh = fdsRowsFromResults(fdsResultsOf(records, doc));
  const mine = new Map((doc.rows || []).filter(r => r.key).map(r => [r.key, s(r.result)]));
  const rows = fresh.filter(r => !mine.has(r.key) || mine.get(r.key) !== s(r.result)).map(r => str(r.method).split('\n')[0]);
  const testedBy = s(doc.testedBy) !== fdsTestedByText(records, doc);
  return { rows, testedBy, stale: rows.length > 0 || testedBy };
};

// ── 내용 비교 · 전달 기록 ──
/** FDS 내용만 (인쇄에 나오는 것) — 저장할 모양 · 비교 · 전달 기록에 묶어 두는 모양 */
export const fdsContentOf = (doc) => ({
  articleNo: articleKey(doc?.articleNo),
  general: Object.fromEntries(FDS_GENERAL_FIELDS.map(f => [f.key, s(doc?.general?.[f.key])])),
  order: Object.fromEntries(FDS_ORDER_FIELDS.map(f => [f.key, s(doc?.order?.[f.key])])),
  generalRemarks: Object.fromEntries(ALL_FIELDS.map(f => [f.key, s(doc?.generalRemarks?.[f.key])]).filter(([, v]) => v)),
  colorGroup: s(doc?.colorGroup),
  rows: (doc?.rows || []).map(r => ({ key: str(r.key), method: str(r.method).trim(), detail: s(r.detail), result: s(r.result), remark: s(r.remark) }))
    .filter(r => r.method || r.result),
  testedBy: s(doc?.testedBy),
  care: normalizeCare(doc?.care),
  careExtra: cleanLines(doc?.careExtra),
  cautions: cleanLines(doc?.cautions),
  note: str(doc?.note).trim(),
});
export const fdsContentKey = (doc) => JSON.stringify(fdsContentOf(doc));

/** 바이어 전달 기록 한 줄 — 그때 내용(snapshot)을 묶어 둠 */
export const makeFdsSend = ({ doc, buyer = '', date = '', memo = '', user = null }) => ({
  id: uid('fs'),
  buyer: s(buyer),
  date: s(date) || todayLocalISO(),
  memo: s(memo),
  snapshot: { ...fdsContentOf(doc), updatedAt: str(doc?.updatedAt) },
  at: new Date().toISOString(),
  by: user?.email || '',
});
/** 보낸 뒤 FDS 가 바뀌었는지 */
export const fdsChangedSince = (send, doc) => !!send?.snapshot && fdsContentKey(send.snapshot) !== fdsContentKey(doc);
/** 전달 기록 → 인쇄할 문서 (그때 내용 · 날짜는 보낸 날) */
export const fdsDocOfSend = (send) => ({ ...send.snapshot, updatedAt: send.date || send.snapshot?.updatedAt || '' });

/**
 * FDS 창 열기 — 저장된 FDS 는 지금 모양으로, 없으면 새 FDS
 *  ctx: { articleNo, fdsDocs, records, fabrics, designSheets, fabric?, sheet?, calc?, calcOf?(fabric), yarnLibrary, settings }
 *  반환 { doc, isNew, records(이 Article 기록), source(원본 값), fabric, sheet }
 */
export const fdsEditorStateFor = ({ articleNo, fdsDocs = [], records = [], fabrics = [], designSheets = [], fabric = undefined, sheet = undefined, calc = undefined, calcOf = null, yarnLibrary = [], settings = null }) => {
  const art = articleKey(articleNo);
  const fab = fabric !== undefined ? fabric : fabricOfArticle(fabrics, art);
  const sh = sheet !== undefined ? sheet : sheetOfArticle(designSheets, fab, art);
  const c = calc !== undefined ? calc : (fab && typeof calcOf === 'function' ? calcOf(fab) : null);
  const source = fdsSourceOf({ fabric: fab, sheet: sh, calc: c, yarnLibrary });
  const recs = fdsRecordsOf(records, art);
  const saved = (fdsDocs || []).find(d => d.id === fdsIdOf(art));
  if (saved) return { doc: normalizeFdsDoc(saved, source), isNew: false, records: recs, source, fabric: fab, sheet: sh };
  //  'FDS 에만 더 적는 CARE 줄'은 마지막에 고친 FDS 것으로 시작 (예전 FDS 면 적혀 있던 CARE 줄)
  const last = [...(fdsDocs || [])].sort((a, b) => str(b.updatedAt).localeCompare(str(a.updatedAt)))[0];
  const lastCareExtra = last ? normalizeFdsDoc(last).careExtra : null;
  return { doc: makeFdsDoc({ articleNo: art, fabric: fab, source, records: recs, lastCareExtra, settings }), isNew: true, records: recs, source, fabric: fab, sheet: sh };
};
