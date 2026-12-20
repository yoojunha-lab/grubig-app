// ============================================================
// 원사 번수 — 읽기 · 바꾸기 (D · Nm · Ne · tex · dtex) — 공용 (2026-12-20 분석표 · 번수 바꿔보기)
//  대표님 요청: "번수 Nm Ne D 자주 쓰니깐 원사를 쓰면 자동으로 계산"
//  속으로는 모두 데니어(D)로 바꿔서 계산 — 단위가 달라도(75D → 2/48Nm) 그대로 비교 · 계산
//
//  · D (데니어)  = 9,000m 의 g
//  · Nm (메트릭) = 1g 의 m          → D = 9000 ÷ Nm
//  · Ne (면 번수 · '수' · 'S') = 1파운드(453.59g)에 840야드 타래 수 → Nm = Ne × 1.6934
//  · tex = 1,000m 의 g (D = tex × 9) · dtex = 10,000m 의 g (D = dtex × 0.9)
//  · 합사: Nm · Ne 는 합 수로 나눔(2/48Nm = 24Nm) · D · tex 는 곱함(2/75D = 150D)
//  · 75D/72F 의 72F 는 필라멘트 수 (번수 아님)
//  화면 · 계산은 이 파일만 씀 (나중에 원사 라이브러리 · 설계서도 같이 쓰게) — 순수 함수
// ============================================================

const str = (v) => String(v ?? '').trim();
const pos = (v) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : null; };

/** 1 Ne 의 Nm (840yd = 768.096m / 1lb = 453.59237g) */
export const NE_TO_NM = 768.096 / 453.59237;

/** 단위 목록 — 고르는 칸 차례 */
export const COUNT_UNITS = [
  { key: 'D', label: 'D', help: '데니어 — 9,000m 무게(g)' },
  { key: 'Nm', label: 'Nm', help: '메트릭 번수 — 1g 길이(m)' },
  { key: 'Ne', label: 'Ne', help: "면 번수 — '수' · 'S' (30수 = 30Ne)" },
  { key: 'dtex', label: 'dtex', help: '10,000m 무게(g)' },
  { key: 'tex', label: 'tex', help: '1,000m 무게(g)' },
];
const UNIT_KEYS = COUNT_UNITS.map(u => u.key);
export const isCountUnit = (u) => UNIT_KEYS.includes(u);

/** 숫자 + 단위 → 데니어 */
export const toDenier = (value, unit) => {
  const v = pos(value);
  if (!v) return null;
  switch (unit) {
    case 'D': return v;
    case 'Nm': return 9000 / v;
    case 'Ne': return 9000 / (v * NE_TO_NM);
    case 'tex': return v * 9;
    case 'dtex': return v * 0.9;
    default: return null;
  }
};

/** 데니어 → 그 단위 숫자 */
export const fromDenier = (denier, unit) => {
  const d = pos(denier);
  if (!d) return null;
  switch (unit) {
    case 'D': return d;
    case 'Nm': return 9000 / d;
    case 'Ne': return 9000 / d / NE_TO_NM;
    case 'tex': return d / 9;
    case 'dtex': return d / 0.9;
    default: return null;
  }
};

// 보기 좋은 자리수 — 큰 수는 정수, 작은 수는 소수 첫째 · 둘째 자리
const roundNice = (n) => {
  if (!Number.isFinite(n)) return '';
  const a = Math.abs(n);
  const digits = a >= 100 ? 0 : a >= 10 ? 1 : 2;
  const f = 10 ** digits;
  return String(Math.round(n * f) / f);
};

/** '375D' · '24Nm' · '14.17Ne' 처럼 */
export const formatCount = (denier, unit = 'D') => {
  const v = fromDenier(denier, unit);
  return v == null ? '' : `${roundNice(v)}${unit}`;
};

/** 데니어 하나 → D · Nm · Ne 한 줄 ('375D · 24Nm · 14.2Ne') */
export const countTriple = (denier) => (pos(denier)
  ? ['D', 'Nm', 'Ne'].map(u => formatCount(denier, u)).join(' · ')
  : '');

// ── 글자 읽기 ──
// 합사 짝 (a/b): 작은 쪽(6 이하)이 합 수 — 2/48 · 48/2 · 40/2 · 1/60. 아니면 첫 숫자를 합 수로 (드묾 — 뜻 글자로 보여 줌)
const plyPair = (a, b) => {
  const x = pos(a);
  const y = pos(b);
  if (!x || !y) return null;
  if (x <= 6 && y > x) return { ply: x, count: y };
  if (y <= 6 && x > y) return { ply: y, count: x };
  if (x === 1) return { ply: 1, count: y };
  return { ply: x, count: y, unsure: true };
};

// 단위 글자 → 단위 키
const unitOfToken = (t) => {
  const u = str(t).toUpperCase().replace(/[’']/g, '');
  if (u === 'D' || u === 'DEN' || u === 'DENIER' || u === '데니어') return 'D';
  if (u === 'NM') return 'Nm';
  if (u === 'NE' || u === 'S' || u === '수') return 'Ne';
  if (u === 'DTEX') return 'dtex';
  if (u === 'TEX') return 'tex';
  return null;
};

const NUM = '(\\d+(?:\\.\\d+)?)';
// 단위가 숫자 뒤에: [합/]숫자 단위 [/합 | /필라멘트F]
//  · 단위 바로 뒤가 글자면 단위가 아님 (D 다음 TY 만 허용 — 75DTY)
const SUFFIX_RE = new RegExp(
  `(?:${NUM}\\s*\\/\\s*)?${NUM}\\s*(DTEX|TEX|DENIER|DEN|D|NM|NE|['’]?S|수|데니어)(?=$|[^A-Z가-힣]|TY)(?:\\s*\\/\\s*${NUM}\\s*(F|FIL)?(?![A-Z]))?`,
  'i',
);
// 단위가 숫자 앞에: NM 2/48 · NE30/2
const PREFIX_RE = new RegExp(`\\b(NM|NE)\\s*${NUM}(?:\\s*\\/\\s*${NUM})?`, 'i');
// 데니어/필라멘트 (단위 없이): 75/72F
const FIL_RE = new RegExp(`${NUM}\\s*\\/\\s*${NUM}\\s*F(?![A-Z])`, 'i');
// 단위 없는 숫자 (글자 전체가 번수 모양일 때만 — 원사 이름 속 '87/13' 같은 비율을 번수로 읽지 않게)
const BARE_RE = new RegExp(`^${NUM}(?:\\s*\\/\\s*${NUM})?$`);
// 원사 이름 속 단위 없는 합사 짝 (2/48 WOOL) — 합 수가 6 이하인 짝만
const NAME_PAIR_RE = new RegExp(`(?:^|[^\\d.])${NUM}\\s*\\/\\s*${NUM}(?![\\d.]|\\s*[=%])`);

// 읽은 결과 만들기
const result = ({ unit, count, ply = 1, filament = null, source, unsure = false }) => {
  const single = toDenier(count, unit);
  if (!single) return { ok: false, error: '번수 숫자를 읽지 못했어요' };
  const isLength = unit === 'Nm' || unit === 'Ne'; // 길이 번수 — 합사는 나눔
  const denier = single * ply;
  const resultant = isLength ? count / ply : count * ply;
  const plyText = ply > 1 ? `${roundNice(ply)}합 ` : '';
  const unitText = `${roundNice(count)}${unit}`;
  const head = ply > 1 ? `${plyText}${unitText} → ${roundNice(resultant)}${unit}` : unitText;
  const filText = filament ? ` · ${roundNice(filament)}필라멘트` : '';
  return {
    ok: true, unit, count, ply, filament, resultant, denier, source, unsure,
    // 뜻 글자 — 칸 밑에 보여 줌 (잘못 읽으면 바로 보이게)
    //  D 는 이미 데니어라 '= ○D'를 안 붙임 (2/75D → 150D)
    meaning: `${head}${filText}${unit === 'D' ? '' : ` = ${formatCount(denier, 'D')}`}`,
  };
};

/**
 * 번수 글자 → { ok, denier, unit, count, ply, filament, resultant, meaning, source, error }
 *  text: '150D' · '75D/72F' · '2/48Nm' · 'NM 2/48' · '30Ne' · '30S' · "30'S" · '30수' · '40/2수' · '167dtex' · '2/48'
 *  defaultUnit: 단위가 안 적혔을 때 쓸 단위 ('D' · 'Nm' · 'Ne' · 'tex' · 'dtex') — 없으면 단위 없는 글자는 못 읽음
 *  source: 'unit'(글자에 단위) · 'default'(고른 단위)
 */
export const parseYarnCount = (text, defaultUnit = '') => {
  const raw = str(text);
  if (!raw) return { ok: false, empty: true, error: '' };
  const s = raw.replace(/[，]/g, ',').replace(/\s+/g, ' ');

  const suf = s.match(SUFFIX_RE);
  if (suf) {
    const [, pre, n, unitTok, post, fil] = suf;
    const unit = unitOfToken(unitTok);
    if (unit) {
      if (fil) {
        // 75D/72F — 뒤는 필라멘트
        const pair = pre ? plyPair(pre, n) : null;
        return result({ unit, count: pair ? pair.count : Number(n), ply: pair ? pair.ply : 1, filament: Number(post), source: 'unit', unsure: !!pair?.unsure });
      }
      if (pre) {
        const pair = plyPair(pre, n);
        if (pair) return result({ unit, ...pair, source: 'unit' });
      }
      if (post) {
        const pair = plyPair(n, post);
        if (pair) return result({ unit, ...pair, source: 'unit' });
      }
      return result({ unit, count: Number(n), source: 'unit' });
    }
  }
  const pre = s.match(PREFIX_RE);
  if (pre) {
    const [, unitTok, a, b] = pre;
    const unit = unitOfToken(unitTok);
    if (b) {
      const pair = plyPair(a, b);
      if (pair) return result({ unit, ...pair, source: 'unit' });
    }
    return result({ unit, count: Number(a), source: 'unit' });
  }
  const fil = s.match(FIL_RE);
  if (fil) return result({ unit: 'D', count: Number(fil[1]), filament: Number(fil[2]), source: 'unit' });

  const unit = isCountUnit(defaultUnit) ? defaultUnit : '';
  const bare = s.match(BARE_RE);
  if (bare) {
    if (!unit) return { ok: false, error: '단위를 골라 주세요 (D · Nm · Ne)' };
    const [, a, b] = bare;
    if (b) {
      const pair = plyPair(a, b);
      if (pair) return result({ unit, ...pair, source: 'default' });
    }
    return result({ unit, count: Number(a), source: 'default' });
  }
  return { ok: false, error: '번수를 읽지 못했어요 — 예: 150D · 2/48Nm · 30수' };
};

/** 원사 분류(또는 섬유 이름) → 단위가 안 적힌 번수의 단위 (소모 · 방모 · 울 → Nm · 화섬 · 스판 · 나일론 · 폴리 → D · 면방 · 면 → Ne · 린넨 → Nm)
 *  섬유 이름도 받아요 — 'Merino Wool' → Nm · 'Cotton' → Ne · 'Nylon' → D (번수 바꿔보기 직접 적은 원사, 2026-12-20 디버깅) */
export const unitOfYarnCategory = (category) => {
  const c = str(category).toUpperCase();
  if (!c) return '';
  if (/소모|방모|울|WOOL|CASHMERE|캐시미어|ALPACA|MOHAIR|ANGORA|CAMEL|YAK/.test(c)) return 'Nm';
  if (/화섬|SPAN|스판|POLY|NYLON|나일론|폴리|ELASTANE|LYCRA|CREORA|ROICA|(^|[^A-Z])PU([^A-Z]|$)/.test(c)) return 'D';
  if (/면|COTTON/.test(c)) return 'Ne';
  if (/린넨|LINEN/.test(c)) return 'Nm';
  return '';
};

/**
 * 원사 라이브러리 원사 → 번수 (이름에서 읽음 — 'POLY 75D' · '2/48 WOOL' · 'CM 30S' · 'F/60Nm SW/N 87/13')
 *  단위가 안 적힌 이름은 분류로 단위를 짐작 (2/48 WOOL + 소모 → 2합 48Nm). 못 읽으면 { ok:false }
 */
//  fallbackUnit: 이름에 단위가 없고 분류로도 모를 때 쓸 단위 (번수 바꿔보기 직접 적은 원사 — 분석 번수 단위, 2026-12-20 3차)
export const yarnCountOfLibraryYarn = (yarn, fallbackUnit = '') => {
  const name = str(yarn?.name);
  if (!name) return { ok: false, error: '원사 이름이 없어요' };
  const direct = parseYarnCount(name, '');
  if (direct.ok) return direct;
  const unit = unitOfYarnCategory(yarn?.category) || (isCountUnit(fallbackUnit) ? fallbackUnit : '');
  if (!unit) return { ok: false, error: '이름에서 번수를 못 읽었어요 — 번수 칸에 직접 써 주세요' };
  const pair = name.match(NAME_PAIR_RE);
  if (pair) {
    const p = plyPair(pair[1], pair[2]);
    if (p && !p.unsure) return result({ unit, ...p, source: 'default' });
  }
  return { ok: false, error: '이름에서 번수를 못 읽었어요 — 번수 칸에 직접 써 주세요' };
};

/**
 * 직접 적은 원사 이름 → 번수 (번수 바꿔보기 설계 원사 — 원사 라이브러리에 없는 원사)
 *  원사 라이브러리 원사처럼 읽고('MERINO 1/60Nm' · 'CASHMERE 2/60'), 못 읽으면 이름에 숫자가 하나뿐일 때 그 숫자를 번수로
 *  ('NYLON 40' · 'ROICA 30' — 단위는 fallbackUnit). '87/13' 같은 비율 · '%'가 붙은 숫자는 번수로 안 읽음 (2026-12-20 디버깅)
 *  원사 라이브러리 원사는 이 규칙을 안 씀 ('SUPER 120' 같은 품질 이름을 번수로 읽지 않게)
 */
export const yarnCountOfTypedName = (name, fallbackUnit = '') => {
  const c = yarnCountOfLibraryYarn({ name }, fallbackUnit);
  if (c.ok || !isCountUnit(fallbackUnit)) return c;
  const nums = str(name).match(/\d+(?:\.\d+)?(?:\s*\/\s*\d+(?:\.\d+)?)?\s*%?/g) || [];
  if (nums.length !== 1 || /[/%]/.test(nums[0])) return c;
  const lone = parseYarnCount(nums[0].trim(), fallbackUnit);
  return lone.ok ? lone : c;
};

/**
 * 실을 풀어서 잰 길이 · 무게 → 데니어 (엑셀 분석표 '원사' 칸: 번수 = 길이 ÷ 무게 ÷ 100 → Nm, Denier = 9000 ÷ Nm)
 *  lengthCm: 한 가닥 길이 (cm — 여러 가닥이면 평균) · weightG: 가닥 전부 무게 (g) · strands: 가닥 수 (안 주면 1)
 *  Nm = (가닥 수 × 한 가닥 길이 m) ÷ 무게 g — 가닥 수 칸 (2026-12-20 2차: 예전엔 한 가닥 길이 + 여러 가닥 무게를 넣으면 10배 틀림)
 */
export const measuredDenier = (lengthCm, weightG, strands = 1) => {
  const l = pos(lengthCm);
  const w = pos(weightG);
  const n = pos(strands) || 1;
  if (!l || !w) return null;
  const nm = (n * l / 100) / w;
  return 9000 / nm;
};

// ── 가까운 시판 번수 (실측 번수를 원래 번수로 맞출 때 — 염색 · 가공 · 수분 · 늘어남으로 조금씩 달라서) ──
//  한 합(가닥 하나) 번수 목록 — 단위마다. dtex · tex 는 D 목록으로
const STANDARD_COUNTS = {
  D: [10, 12, 15, 20, 25, 30, 40, 50, 70, 75, 100, 120, 140, 150, 200, 210, 250, 300, 420, 450, 600],
  Nm: [10, 12, 14, 16, 18, 20, 24, 26, 28, 30, 32, 34, 36, 40, 44, 48, 52, 56, 60, 64, 68, 72, 80, 90, 100, 120],
  Ne: [6, 7, 8, 10, 12, 14, 16, 18, 20, 21, 24, 26, 28, 30, 32, 34, 36, 40, 45, 50, 60, 70, 80, 100],
};
/** 시판 번수로 볼 차이 (±12% 안) */
export const STANDARD_COUNT_TOLERANCE = 0.12;

/**
 * 데니어 → 가까운 시판 번수 { text: '2/48Nm', denier, diffPct(잰 값이 시판보다 몇 % 굵은지) } | null
 *  unit: 'D' · 'Nm' · 'Ne' (그 단위 목록에서) · ply: 합 수 (2/48 처럼 합사면 합 하나 번수로 찾고 '2/' 붙임)
 */
export const nearestStandardCount = (denier, unit = 'D', ply = 1) => {
  const d = pos(denier);
  if (!d) return null;
  const u = STANDARD_COUNTS[unit] ? unit : 'D';
  const p = Math.max(1, Math.round(pos(ply) || 1));
  const single = fromDenier(d / p, u); // 합 하나 번수
  let best = null;
  STANDARD_COUNTS[u].forEach((x) => {
    const gap = Math.abs(Math.log(x / single));
    if (!best || gap < best.gap) best = { x, gap };
  });
  if (!best) return null;
  const stdDenier = toDenier(best.x, u) * p;
  const diff = d / stdDenier - 1;
  if (Math.abs(diff) > STANDARD_COUNT_TOLERANCE) return null;
  const text = p > 1 ? `${p}/${best.x}${u}` : `${best.x}${u}`;
  return { text, denier: stdDenier, diffPct: diff * 100, unit: u, ply: p };
};

/** 데니어 → 그 단위로 쓴 번수 글자 (설계 번수 칸에 넣을 때 — '118D' · '76.3Nm') */
export const countTextOf = (denier, unit = 'D') => formatCount(denier, isCountUnit(unit) ? unit : 'D');

/**
 * 번수 글자 + 번수 단위 (화면 · 인쇄에 '어느 번수인지' 보이게 — 대표님 2026-12-20 '번수에 Nm인지 Ne인지 써 줘')
 *  '2/48' + 단위 Nm → { text: '2/48Nm', unit: 'Nm' } · '40수' → { text: '40수', unit: 'Ne' } · '75D/72F' → { text: '75D/72F', unit: 'D' }
 *  글자에 단위가 없고 고른 단위로 읽었을 때만 글자 뒤에 단위를 붙임. 못 읽으면 { text: 적은 글자, unit: '' }
 */
export const countLabelOf = (text, defaultUnit = '') => {
  const raw = str(text);
  if (!raw) return { text: '', unit: '', parsed: null };
  const parsed = parseYarnCount(raw, defaultUnit);
  if (!parsed.ok) return { text: raw, unit: '', parsed };
  return { text: parsed.source === 'default' ? `${raw}${parsed.unit}` : raw, unit: parsed.unit, parsed };
};

/** 번수 단위 칸 빈 칸 글자 — 글자에서 읽은 단위('Ne') · 따라오는 단위('Nm (분석)') · 없으면 '단위' */
export const unitAutoLabel = (text, inheritUnit = '', inheritTag = '') => {
  const raw = str(text);
  if (raw) {
    const p = parseYarnCount(raw, '');
    if (p.ok) return p.unit;
  }
  return inheritUnit ? `${inheritUnit}${inheritTag ? ` (${inheritTag})` : ''}` : '단위';
};
