// ============================================================
// 바이어 양식 ① 코오롱스포츠 시험분석신청서 (양식 날짜 24.07.15 — 대표님이 주신 'KS 시험의뢰서(24.07.15).xlsx', 2026-11-30)
//  양식 파일: src/assets/buyer-forms/kolon-sport-test-request.xlsx (원본 그대로 — 첫 시트 'Sheet1')
//  제출처: 코오롱인더스트리 ㈜ FnC부문 코오롱스포츠 (양식에 이미 찍혀 있음)
//
//  칸 지도 (양식 칸 주소 · 체크박스 번호 shapeId — 양식이 바뀌면 여기만 고침)
//   · 글자 칸: L2 신청일 · C4 업체명 · C5 주소 · C9 담당자 · C10 전화 · C11 이메일 · C12 참조
//             L9 결제업체 · L10 제시 혼용율 · L12 제시중량(g/㎡ — N12 단위는 양식에 있음) · L14 기타
//             H30 부본 '( n ) 부' · M40 '4. 선택' 기타 내용 · B60 'II. 기능성' 기타
//   · 시료 줄: 18~25행 (시료 번호 1~8) — C 제품 코드 · E 컬러 · F 차수 · G 자재코드 · I PO No. · L 자재명 · M 코팅여부 · N 부위
//   · 체크박스 123개 중 122개 (30행 N칸 이름 없는 체크박스 1227은 양식 실수로 보고 안 씀)
//  다운 조성혼합률(L11 '솜털 ( ) , 깃털 ( )') · 접수번호(L7 — 시험소가 적음)는 안 채움
// ============================================================

/** 양식 칸 묶음 — one: 하나만 고름 · test: 시험 항목(하나는 골라야 저장) · fold: 처음엔 접힘(고른 게 있으면 펼침) */
const GROUPS = [
  // ── 발급 조건 ──
  { key: 'lab', section: 'basic', title: '분석의뢰처', one: true, items: [
    ['kotiti', 'KOTITI', 1094], ['fiti', 'FITI', 1093], ['katri', 'KATRI', 1095], ['other', 'OTHER', 1126],
  ] },
  { key: 'speed', section: 'basic', title: '발급 소요 시간', one: true, items: [
    ['normal', '보통', 1217], ['express', '지급', 1218], ['urgent', '즉시', 1219],
  ] },
  { key: 'lang', section: 'basic', title: '성적서 구분', items: [['ko', '국문', 1220], ['en', '영문', 1221]] },
  { key: 'send', section: 'basic', title: '성적서 발송', items: [
    ['email', 'E-MAIL', 1225], ['visit', '방문수령', 1222], ['fax', 'FAX', 1223], ['courier', '택배(착불)', 1224], ['mail', '우편', 1226],
  ] },
  // ── I. 이화학 검사 ──
  { key: 'inspect', section: 'chem', title: '1. 검사 구분', one: true, test: true, items: [
    ['fabric', '원단 이화학', 1026], ['product', '완제품 이화학', 1049], ['retest', '재검사', 1191],
  ] },
  { key: 'wash', section: 'chem', title: '2. 세탁 방법', items: [
    ['machine', '손세탁/기계세탁', 1025], ['dry', '드라이클리닝', 1028],
    ['washing', '워싱 (자연&텀블건조) — 원단만', 1216], ['garment', '가먼트다잉 (92℃/텀블건조) — 원단만', 1238],
  ] },
  { key: 'wear', section: 'chem', title: '3-1. 품종 — 의류', items: [
    ['tshirt', '티셔츠류 (TB, TC, TA)', 1167], ['shirt', '셔츠류 (SC, SX)', 1168], ['sweater', '스웨터류 (WA)', 1171],
    ['inner', '내의류 (IB, IC, ID)', 1091], ['fleece', '플리스류 (JF)', 1208], ['pants', '바지류 (PN, PO)', 1166],
    ['jacket', '재킷(베스트)류 (JJ, VA)', 1162], ['down', '다운 재킷(베스트)류 (JD, VD)', 1163],
    ['gore', '고어, 전문 재킷류 (JG, JZ)', 1164], ['wind', '윈드 재킷류 (JW)', 1165], ['leather', '가죽', 1080],
  ] },
  { key: 'gear', section: 'chem', title: '3-2. 품종 — 장비 / 신발 / 잡화', fold: true, items: [
    ['tent', '텐트 (XB)', 1070], ['sleeping', '침낭 (XD)', 1069], ['mattress', '매트리스, 의자, 해먹 (XA)', 1071],
    ['shoes', '신발류 (2~5)', 1066], ['muffler', '머플러 (AJ)', 1209], ['scarf', '스카프 (AL)', 1210],
    ['warmer', '넥워머, 이어워머, 바라클라바, 팔토시', 1211], ['spats', '스패츠, 무릎보호대', 1212],
    ['bag', '가방류 (BB, BD)', 1055], ['glove', '장갑류 (HA, HF)', 1213], ['socks', '양말류 (LA)', 1059],
    ['cap', '모자류 (RA)', 1237], ['mask', '마스크류 (AL)', 1065],
  ] },
  { key: 'option', section: 'chem', title: '4. 선택 (해당시)', items: [
    ['lining', '안감', 1034], ['light', '경량원단 (20D 이하)', 1129], ['stretch', '메케니컬 스트레치 원단', 1188],
    ['sea', '해수견뢰도', 1189], ['sublim', '승화견뢰도', 1190], ['etc', '기타', 1206],
  ] },
  { key: 'retest', section: 'chem', title: '재검사 항목 (불합격 항목만 — 수입원단은 인열강도 · 실미끄럼저항 · 박리강도 재검사 안 됨)', items: [
    ['dim', '치수변화율', 1144], ['wash', '세탁견뢰도', 1146], ['water', '물견뢰도', 1156], ['rub', '마찰견뢰도', 1157],
    ['persp', '땀견뢰도', 1154], ['light', '일광견뢰도', 1145], ['perspLight', '땀·일광복합견뢰도', 1149],
    ['pilling', '필링', 1160], ['fiber', '혼용율', 1158], ['weight', '중량', 1159], ['tear', '인열강도(국내원단)', 1161],
  ] },
  // ── II. 기능성 검사 (품종 칸마다) ──
  { key: 'fTB', section: 'func', title: 'TB, TC (티셔츠)', test: true, fold: true, items: [
    ['all', '전체', 1204], ['drying', '건조속도', 1116], ['wicking', '흡수속도', 1117], ['uv', '자외선차단지수', 1119], ['repel', '발수도', 1241],
  ] },
  { key: 'fIB', section: 'func', title: 'IB, IC, ID (내의)', test: true, fold: true, items: [
    ['all', '전체', 1249], ['drying', '건조속도', 1247], ['wicking', '흡수속도', 1248],
  ] },
  { key: 'fSX', section: 'func', title: 'SX, SC (셔츠)', test: true, fold: true, items: [
    ['all', '전체', 1205], ['repel', '발수도', 1197], ['uv', '자외선차단지수', 1198],
  ] },
  { key: 'fPN', section: 'func', title: 'PN, PO (바지)', test: true, fold: true, items: [
    ['all', '전체', 1203], ['repel', '발수도', 1180], ['hydro', '내수압', 1181], ['mvtr', '투습도', 1242],
  ] },
  { key: 'fJJ', section: 'func', title: 'JJ, VA (재킷)', test: true, fold: true, items: [
    ['all', '전체', 1200], ['repel', '발수도', 1099], ['hydro', '내수압', 1250], ['mvtr', '투습도', 1101], ['air', '공기투과도', 1251], ['uv', '자외선차단지수', 1252],
  ] },
  { key: 'fJG', section: 'func', title: 'JG, JZ, JW (고어 · 윈드)', test: true, fold: true, items: [
    ['all', '전체', 1202], ['repel', '발수도', 1194], ['hydro', '내수압', 1195], ['mvtr', '투습도', 1245], ['air', '공기투과도', 1196],
  ] },
  { key: 'fJD', section: 'func', title: 'JD, VA (다운)', test: true, fold: true, items: [
    ['all', '전체', 1201], ['repel', '발수도', 1182], ['hydro', '내수압', 1183], ['mvtr', '투습도', 1184],
    ['downProof', '깃 솜털 투과성', 1123], ['air', '공기투과도', 1124], ['mix', '조성혼합률', 1125], ['feather', '우모혼합률', 1257],
    ['turbidity', '탁도', 1112], ['odor', '냄새', 1111], ['oxygen', '산소가', 1113],
  ] },
  // ── III. KC 검사 ──
  { key: 'kcFabric', section: 'kc', title: '2. 원단 KC', test: true, fold: true, items: [
    ['outer', '외의류', 1232], ['middle', '중의류', 1233], ['inner', '내의류', 1234], ['child', '아동용', 1235],
    ['leather', '가죽제품', 1236], ['mask', '마스크류', 1254], ['resin', '합성수지제품', 1256],
  ] },
  { key: 'kcProduct', section: 'kc', title: '1. 완제품 KC', test: true, fold: true, items: [
    ['outer', '외의류', 1076], ['middle', '중의류', 1077], ['inner', '내의류', 1078], ['child', '아동용', 1079],
    ['leather', '가죽제품', 1185], ['mask', '마스크류', 1253], ['resin', '합성수지제품', 1255],
  ] },
  { key: 'kcRetest', section: 'kc', title: '3. 재검사', test: true, fold: true, items: [['ph', 'pH (타 항목은 재검사 불가)', 1081]] },
  // ── IV. 유해물질 · V. 중국 GB ──
  { key: 'harmful', section: 'harmful', title: '특별관리 유해물질 (Blue Sign · Oeko Tex 등 검증 원단 업체 제외)', test: true, fold: true, items: [
    ['pfoa', '과불소화합물 (PFOA/PFOS)', 1258], ['pfhxs', '과불소화합물 (PFHxS)', 1082],
    ['ap', '알킬페놀 (AP/APEO)', 1259], ['amine', 'Aromatic Amines (방향족 아민)', 1087],
  ] },
  { key: 'gb', section: 'gb', title: '중국 수출 제품', test: true, fold: true, items: [
    ['adult', 'GB 18401 (성인용)', 1088], ['child', 'GB 31701-2015 (아동용)', 1089], ['b', 'B류 (피부직접접촉)', 1097], ['c', 'C류 (피부간접접촉)', 1098],
  ] },
].map(g => ({ ...g, items: g.items.map(([key, label, shape]) => ({ key: `${g.key}:${key}`, label, shape })) }));

const SECTIONS = [
  { key: 'basic', title: '발급 조건' },
  { key: 'chem', title: 'I. 이화학 검사' },
  { key: 'func', title: 'II. 기능성 검사' },
  { key: 'kc', title: 'III. KC 검사' },
  { key: 'harmful', title: 'IV. 코오롱스포츠 특별관리 유해물질' },
  { key: 'gb', title: 'V. 중국 GB 검사' },
];

/** 의뢰마다 적는 글자 칸 — remember: 다음 코오롱 의뢰에 그대로 / showIf: 그 체크가 있을 때만 보임 */
const FIELDS = [
  { key: 'payer', section: 'info', label: '결제업체', cell: 'L9', remember: true, placeholderOf: (ctx) => ctx.settings?.company?.name || '' },
  { key: 'ref', section: 'info', label: '참조', cell: 'C12', remember: true, placeholder: '예: 코오롱스포츠 담당자' },
  { key: 'weight', section: 'info', label: '제시중량 (g/㎡)', cell: 'L12', placeholderOf: (ctx) => (ctx.fabric?.gsm ? String(ctx.fabric.gsm) : '') },
  { key: 'note', section: 'info', label: '기타', cell: 'L14', placeholder: '양식 오른쪽 위 \'기타\' 칸' },
  { key: 'otherLab', section: 'basic', label: 'OTHER 의뢰처 이름', showIf: 'lab:other', placeholder: '예: KTR' },
  { key: 'copies', section: 'basic', label: '부본 수', cell: 'H30', placeholder: '예: 1', format: (v) => `( ${v} ) 부` },
  { key: 'optionNote', section: 'chem', label: '4. 선택 — 기타 내용', cell: 'M40', showIf: 'option:etc' },
  { key: 'funcNote', section: 'func', label: '기능성 기타', cell: 'B60', placeholder: '양식 II. 기능성 아래 \'기타\' 줄' },
];

/** 시료 줄 칸 (18~25행) — auto: 비우면 이 값 / fromSample: 시료 컬러 그대로 */
const ROW_FIELDS = [
  { key: 'productCode', label: '제품 코드', col: 'C', placeholder: '코오롱 스타일' },
  { key: 'color', label: '컬러', col: 'E', fromSample: true },
  { key: 'round', label: '차수', col: 'F' },
  { key: 'materialCode', label: '자재코드', col: 'G' },
  { key: 'poNo', label: 'PO No.', col: 'I', placeholder: '당사공급원단만' },
  { key: 'materialName', label: '자재명', col: 'L', autoOf: (ctx) => ctx.articleNo || '' },
  { key: 'coating', label: '코팅여부', col: 'M', placeholder: 'PU/피그먼트' },
  { key: 'part', label: '부위', col: 'N' },
];
const FIRST_ROW = 18;
const MAX_SAMPLES = 8;

const DEFAULT_CHECKS = ['lab:kotiti', 'speed:normal', 'lang:ko', 'send:email', 'inspect:fabric', 'wash:machine'];
// 다음 의뢰에 가져오지 않는 체크 (재검사는 그때만)
const NOT_REMEMBERED = (key) => key.startsWith('retest:') || key === 'inspect:retest' || key === 'kcRetest:ph';

// 성적서 항목(testReportModel TEST_CATALOG key) → 재검사 체크
const RETEST_OF_CATALOG = {
  dimWash: 'retest:dim', dimIron: 'retest:dim', wash: 'retest:wash', water: 'retest:water', rub: 'retest:rub',
  persp: 'retest:persp', light: 'retest:light', perspLight: 'retest:perspLight', pilling: 'retest:pilling',
  fiber: 'retest:fiber', weight: 'retest:weight', tear: 'retest:tear', ph: 'kcRetest:ph',
};
// 성적서 항목 → 기능성 칸 체크 이름 (지난 의뢰에서 체크했던 품종 칸만 다시)
const FUNC_OF_CATALOG = { drying: 'drying', wicking: 'wicking', uv: 'uv', mvtr: 'mvtr' };
const GROUP_OF_KEY = new Map(GROUPS.flatMap(g => g.items.map(it => [it.key, g])));
const RETEST_NOTE = '재검사 (양식에 없는 항목): ';

const str = (v) => String(v ?? '');

export const KOLON_SPORT_FORM = {
  id: 'kolonSport',
  name: '코오롱스포츠 시험분석신청서',
  short: '코오롱스포츠',
  version: '24.07.15',
  buyerMatch: /코오롱|KOLON/i,
  fileName: '코오롱스포츠_시험분석신청서',
  maxSamples: MAX_SAMPLES,
  sections: SECTIONS,
  groups: GROUPS,
  fields: FIELDS,
  rowFields: ROW_FIELDS,

  /** 새 의뢰 칸 — last: 지난 코오롱 의뢰(재검사 아닌 것) · articleNo */
  makeData: ({ last = null, articleNo = '' } = {}) => {
    const lf = last?.request?.buyerForm || null;
    const sameArticle = !!lf && str(last.articleNo).toUpperCase() === str(articleNo).toUpperCase() && !!str(articleNo).trim();
    return {
      id: 'kolonSport',
      checks: lf ? (lf.checks || []).filter(k => !NOT_REMEMBERED(k)) : [...DEFAULT_CHECKS],
      fields: Object.fromEntries(FIELDS.filter(f => f.remember && lf?.fields?.[f.key]).map(f => [f.key, lf.fields[f.key]])),
      common: {
        coating: str(lf?.common?.coating), part: str(lf?.common?.part),
        materialCode: sameArticle ? str(lf?.common?.materialCode) : '',
      },
    };
  },

  /** 저장 전 확인 — 문제가 있으면 알림 글자 */
  error: (data) => {
    const checks = new Set(data?.checks || []);
    const inGroup = (g) => GROUPS.find(x => x.key === g).items.some(it => checks.has(it.key));
    if (!inGroup('lab')) return '분석의뢰처(KOTITI · FITI · KATRI · OTHER)를 골라 주세요.';
    if (checks.has('lab:other') && !str(data?.fields?.otherLab).trim()) return 'OTHER 의뢰처 이름을 적어 주세요.';
    if (!GROUPS.filter(g => g.test).some(g => inGroup(g.key))) return '시험을 하나 이상 골라 주세요 — 원단 이화학 · 재검사 · 기능성 · KC ….';
    if (checks.has('inspect:retest') && !inGroup('retest')) return '재검사 항목(불합격 받은 항목)을 골라 주세요.';
    return '';
  },

  /**
   * 재투입 — 불합격 항목(성적서 항목 key) → '재검사' + 재검사 항목 체크
   *  · 발급 조건 · 세탁 방법 · 품종 · 선택은 지난 의뢰 그대로, 시험(검사 구분 · 기능성 · KC · 유해물질 · GB)은 불합격 항목만
   *  · 기능성 불합격(건조속도 · 흡수속도 · 자외선 · 투습도)은 지난 의뢰에서 체크했던 품종 칸만 다시 ('전체'를 체크했던 칸이면 그 항목)
   *  · 양식에 없는 항목은 '기타' 칸 글자로 — 다시 할 시험이 하나도 안 남으면(파열강도 · 스낵성만 불합격 등) 지난 검사 구분 그대로
   *    (리팩토링 · 디버깅 2026-11-30 — 예전엔 '전체' 칸의 건조속도가 '양식에 없는 항목'으로 가고, 양식에 없는 항목만이면 저장이 막혔음)
   */
  retestPatch: (data, failed = []) => {
    const before = data?.checks || [];
    const isTest = (k) => { const g = GROUP_OF_KEY.get(k); return !!g && (g.test || g.key === 'retest'); };
    const keep = before.filter(k => !isTest(k));
    const mapped = [...new Set(failed.map(f => RETEST_OF_CATALOG[f.key]).filter(Boolean))];
    const chem = mapped.filter(k => k.startsWith('retest:'));
    const kc = mapped.filter(k => !k.startsWith('retest:'));
    // 기능성 — 지난번에 체크한 품종 칸(그 항목 또는 '전체')에서 그 항목만
    const funcWant = new Set(failed.map(f => FUNC_OF_CATALOG[f.key]).filter(Boolean));
    const funcGroups = [...new Set(before.map(k => GROUP_OF_KEY.get(k)).filter(g => g?.section === 'func'))];
    const func = funcGroups.flatMap(g => g.items
      .filter(it => funcWant.has(it.key.split(':')[1]) && (before.includes(it.key) || before.includes(`${g.key}:all`)))
      .map(it => it.key));
    const funcDone = new Set(func.map(k => k.split(':')[1]));
    const unmapped = failed.filter(f => !RETEST_OF_CATALOG[f.key] && !funcDone.has(FUNC_OF_CATALOG[f.key])).map(f => f.name);
    const note = unmapped.length ? `${RETEST_NOTE}${unmapped.join(', ')}` : '';
    const oldNote = str(data?.fields?.note).split(' / ').filter(s => s.trim() && !s.startsWith(RETEST_NOTE)).join(' / '); // 지난 재투입 글자는 빼고
    const tests = [...(chem.length ? ['inspect:retest', ...chem] : []), ...kc, ...func];
    const fallback = tests.length ? [] : before.filter(k => k.startsWith('inspect:') && k !== 'inspect:retest');
    return {
      ...data,
      checks: [...keep, ...tests, ...(fallback.length ? fallback : (tests.length ? [] : ['inspect:fabric']))],
      fields: { ...(data?.fields || {}), note: [note, oldNote].filter(Boolean).join(' / ') },
    };
  },

  /**
   * 엑셀에 넣을 것 — rec(기록) · ctx { settings(의뢰자 정보), fabric }
   *  반환 { cells: { 'C4': '…' }, checks: [shapeId] }
   */
  toFill: (rec, ctx = {}) => {
    const rq = rec?.request || {};
    const data = rq.buyerForm || {};
    const co = ctx.settings?.company || {};
    const fx = { ...ctx, articleNo: rec?.articleNo || rq.sampleName || '' };
    const f = data.fields || {};
    const cells = {
      L2: str(rq.requestDate),
      C4: co.name, C5: co.address, C9: co.manager, C10: co.hp || co.tel, C11: co.email,
      L10: str(rq.composition),
    };
    FIELDS.filter(d => d.cell).forEach(d => {
      const v = str(f[d.key]).trim() || (d.placeholderOf ? d.placeholderOf(fx) : ''); // 결제업체 → 회사명 · 제시중량 → 원단 g/㎡
      if (v) cells[d.cell] = d.format ? d.format(v) : v;
    });
    if (str(f.otherLab).trim() && (data.checks || []).includes('lab:other')) {
      cells.L14 = [`의뢰처: ${str(f.otherLab).trim()}`, cells.L14].filter(Boolean).join(' / ');
    }
    //  컬러도 그 줄 칸도 없는 빈 시료는 빼고 위에서부터 (리팩토링 · 디버깅 2026-11-30 — 예전엔 빈 시료 줄에 자재명만 찍혔음)
    const rows = (rec?.samples || []).filter(s => str(s.colorName).trim() || Object.values(s.formRow || {}).some(v => str(v).trim()));
    rows.slice(0, MAX_SAMPLES).forEach((s, i) => {
      const row = FIRST_ROW + i;
      ROW_FIELDS.forEach(d => {
        const v = d.fromSample ? str(s.colorName)
          : (str(s.formRow?.[d.key]).trim() || str(data.common?.[d.key]).trim() || (d.autoOf ? d.autoOf(fx) : ''));
        if (v) cells[`${d.col}${row}`] = v;
      });
    });
    const shapeOf = new Map(GROUPS.flatMap(g => g.items.map(it => [it.key, it.shape])));
    const checks = (data.checks || []).map(k => shapeOf.get(k)).filter(Boolean);
    return { cells, checks };
  },
};
