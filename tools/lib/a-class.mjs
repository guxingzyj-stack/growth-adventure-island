// A 类（可自动修）与 B 类（必须人工）的判定规则。
//
// 单独抽成模块，是为了让两处用同一套判据：
//   tools/autofix.mjs —— 照着它去改文件
//   tools/regress.mjs  —— 照着它给错误打标记（A 类 / B 类）
// 两边判定不一致是最危险的情况：一边说能修，另一边说报错。
//
// 核心边界：
//   A 类 = 「标注与事实对不上」，修法唯一（变式的 type 标记、options 的形状）
//   B 类 = 「内容本身对不对」，需要人来判断（答案选得对不对、题干措辞、解析）
//
// 特别注意：即使判出 A 类，也只允许改 type 和 options 两个字段。
// 「把答案 ACD 改成 AC」是替人做内容判断，永远属于 B 类。

export const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];
export const BLANK_RE = /_{4,}|（\s*）|\(\s*\)/g;

/**
 * 判断一个变式「应该是什么题型」，判据唯一。
 * 返回 null 表示无法唯一判定（那属于 B 类，不自动改）。
 */
export function inferVariantType(v) {
  const hasOptions = Array.isArray(v.options) && v.options.length >= 2;
  const ans = v.answer;
  if (hasOptions && typeof ans === 'string' && /^[A-F]+$/.test(ans)) {
    return ans.length === 1 ? 'choice' : 'multi';
  }
  if (!hasOptions && Array.isArray(ans) && ans.length) return 'fill';
  if (!hasOptions && typeof ans === 'string' && ans.length >= 4) return 'short';
  return null;
}

/**
 * 检查一题的变式，返回：
 *   fixes  —— 可自动修的改动 [{kind, field, before, after, why}]
 *   manual —— 需人工看的提示   [{kind:'B', why}]
 */
export function analyzeVariant(q) {
  const fixes = [];
  const manual = [];
  const v = q.variant;
  if (!v || typeof v !== 'object') return { fixes, manual };

  // A2：options 被 | 粘在一起
  // 两种形态：整个 options 是字符串；或 options 是只有一个元素的数组、该元素内含 |
  if (typeof v.options === 'string' || (Array.isArray(v.options) && v.options.length === 1 && String(v.options[0]).includes('|'))) {
    const raw = typeof v.options === 'string' ? v.options : String(v.options[0]);
    const parts = raw.split('|').map(s => s.trim()).filter(Boolean);
    if (parts.length >= 2) {
      fixes.push({
        kind: 'A2',
        field: 'options',
        before: v.options,
        after: parts,
        why: `选项被 | 粘成了一项（应拆成 ${parts.length} 项），拆开`
      });
      v.__inferOptions = parts; // 供后续推断使用
    } else {
      manual.push({ kind: 'B', why: `变式 options 里带 | 但拆不开，需要人工看：${raw.slice(0, 40)}` });
    }
  }

  // 计算「有效选项数」与「有效题型」
  const effOptions = Array.isArray(v.options) ? v.options : (v.__inferOptions || null);
  const hasOptions = Array.isArray(effOptions) && effOptions.length >= 2;
  const ans = v.answer;
  const ansIsLetters = typeof ans === 'string' && /^[A-F]+$/.test(ans);

  // A1 / A3：题型标记
  const curType = v.type;               // undefined 表示没写
  const effType = curType || (q.type);  // 变式缺 type 时继承原题
  let wantType = null;
  if (hasOptions && ansIsLetters) {
    wantType = ans.length === 1 ? 'choice' : 'multi';
  } else if (!hasOptions && Array.isArray(ans) && ans.length) {
    wantType = 'fill';
  } else if (!hasOptions && typeof ans === 'string' && ans.length >= 4) {
    wantType = 'short';
  }

  if (wantType && curType !== wantType) {
    // 只有「继承原题类型」或「显式写错」才改；不判定答案对错
    const inherited = !curType;
    if (inherited && wantType !== effType) {
      // 继承原题类型，但答案形态说明它是别的题型 → 加显式 type 标记
      fixes.push({
        kind: 'A1',
        field: 'type',
        before: null,
        after: wantType,
        why: `变式没写题型，答案形态（${ansIsLetters ? ans.length + ' 个字母' : Array.isArray(ans) ? '答案数组' : '文本'}）唯一确定为 ${wantType}，原题是 ${q.type}，加显式标记`
      });
    } else if (!inherited) {
      // 显式写错了题型：答案字母数唯一决定题型
      const letterCount = ansIsLetters ? ans.length : null;
      fixes.push({
        kind: 'A3',
        field: 'type',
        before: curType,
        after: wantType,
        why: `变式标了 ${curType}，但答案有 ${letterCount} 个字母，题型只能是 ${wantType}（只改标注，不动答案）`
      });
    }
  }

  // B 类提醒：题干缺空位标记
  const wantTypeFinal = wantType || effType;
  if (wantTypeFinal === 'fill') {
    const blanks = (String(v.stem || '').match(BLANK_RE) || []).length;
    if (blanks === 0) {
      manual.push({ kind: 'B', why: '变式是填空题但题干里没有空位标记——补在哪里、怎么措辞是内容判断，需人工改' });
    }
  }

  // B 类提醒：答案字母超出选项范围（说明答案本身选错了）
  if (hasOptions && ansIsLetters) {
    for (const k of ans) {
      if (LETTERS.indexOf(k) >= effOptions.length) {
        manual.push({ kind: 'B', why: `变式答案里的 ${k} 超出选项范围——答案本身选错了，需人工判断哪个选项才对` });
      }
    }
  }

  delete v.__inferOptions;
  return { fixes, manual };
}

/**
 * 判断一条回归错误属于 A 类还是 B 类。
 * 规则：只有「变式的题型标记 / 选项形状」类错误才是 A 类。
 * 凡是涉及答案内容、题干措辞、解析、知识点、难度的一律 B 类。
 */
export function classifyError(errText) {
  const t = String(errText);
  if (!t.includes('变式')) return 'B';
  if (/缺少选项|选项不足|选项缺失|不是数组/.test(t)) return 'A';
  if (/题型标记|答案格式非法|只能 1 个字母|至少 2 个字母|与答案不符/.test(t)) return 'A';
  return 'B';
}
