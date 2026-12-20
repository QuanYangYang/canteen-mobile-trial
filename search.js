/* 收货列表本地搜索：保留品名/编号直搜，增加拼音首字母（含多音字词组）和每项自己的别名。
 * 纯本地、同步、无网络请求；不依赖 IndexedDB 结构。由 vendor/pinyin-pro.min.js 提供拼音。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(root);
  else root.CanteenSearch = factory(root);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  const MAX_ALIASES = 12;
  const MAX_ALIAS_LENGTH = 24;
  const pinyin = root.pinyinPro && typeof root.pinyinPro.pinyin === 'function'
    ? root.pinyinPro.pinyin
    : null;
  const initialCache = new Map();

  function normalize(value) {
    return String(value === null || value === undefined ? '' : value)
      .normalize('NFKC')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  }

  function compact(value) {
    return normalize(value).replace(/\s+/g, '');
  }

  function aliasesOf(item) {
    return item && Array.isArray(item.aliases)
      ? item.aliases.filter((a) => typeof a === 'string' && a.trim()).map((a) => a.trim())
      : [];
  }

  /* 按词取每个字的拼音首字母；词组交给 pinyin-pro，长豆角→cdj、重庆小面→cqxm。 */
  function initialsOf(value) {
    const key = compact(value);
    if (!key || !pinyin) return '';
    if (initialCache.has(key)) return initialCache.get(key);
    let initials = '';
    try {
      const chars = pinyin(key, { pattern: 'first', toneType: 'none', type: 'array' });
      initials = (Array.isArray(chars) ? chars.join('') : String(chars || '')).replace(/\s+/g, '');
    } catch (err) {
      initials = '';
    }
    if (initialCache.size >= 2000) initialCache.clear();
    initialCache.set(key, initials);
    return initials;
  }

  function fieldMatches(token, item) {
    if (compact(item.name).includes(token)) return true;
    if (compact(item.code).includes(token)) return true;
    if (compact(item.lineNo).includes(token)) return true;
    const aliases = aliasesOf(item);
    for (const alias of aliases) {
      if (compact(alias).includes(token)) return true;
    }
    /* 字母输入再看首字母；同一项的自定义中文别名也支持打首字母。 */
    if (/^[a-z]+$/.test(token)) {
      if (initialsOf(item.name).includes(token)) return true;
      for (const alias of aliases) {
        if (initialsOf(alias).includes(token)) return true;
      }
    }
    return false;
  }

  /* 空格分词，全部词都要命中。空查询显示全部，保持原列表行为。 */
  function matches(item, query) {
    if (!item) return false;
    const q = normalize(query);
    if (!q) return true;
    return q.split(' ').every((token) => fieldMatches(token, item));
  }

  /* 用户可输入空格、逗号、顿号等分隔多个叫法；保存前去重并限长限量。 */
  function normalizeAliases(input) {
    const parts = Array.isArray(input)
      ? input
      : String(input === null || input === undefined ? '' : input).split(/[\s,，、;；/|]+/);
    const aliases = [];
    const dropped = [];
    const seen = new Set();
    for (const part of parts) {
      const label = normalize(part);
      if (!label || seen.has(label)) continue;
      if (Array.from(label).length > MAX_ALIAS_LENGTH || aliases.length >= MAX_ALIASES) {
        dropped.push(label);
        continue;
      }
      seen.add(label);
      aliases.push(label);
    }
    return { aliases, dropped };
  }

  return {
    matches,
    initialsOf,
    normalizeAliases,
    aliasesOf,
    MAX_ALIASES,
    MAX_ALIAS_LENGTH,
  };
});
