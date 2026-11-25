// Small, local-only card games. They never create assessment/BKT observations.
export function normalizeTypedAnswer(value) {
  // Stress marks (U+0301) are a hint for reading, not part of the answer.
  return String(value ?? '').normalize('NFD').replace(/\u0301/g, '').normalize('NFC').trim().toLocaleLowerCase('uk-UA')
    .replace(/[‘’`´ʼ]/g, "'").replace(/\s+/g, ' ');
}

export function typedAnswerMatches(expected, actual) {
  const accepted = String(expected ?? '').split(';').map(normalizeTypedAnswer).filter(Boolean);
  const response = normalizeTypedAnswer(actual);
  return Boolean(response) && accepted.includes(response);
}

const escapeRegExp = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Find the word or a regular inflected form in a sentence: increase → increased,
 * develop → develops, decide → deciding, study → studies, stop → stopped.
 * Returns {index, length} of the first match or null.
 */
export function findWordForm(sentence, word) {
  const base = String(word).trim();
  if (!base) return null;
  const stems = new Set([base]);
  if (/e$/i.test(base)) stems.add(base.slice(0, -1));
  if (/[^aeiou]y$/i.test(base)) stems.add(`${base.slice(0, -1)}i`);
  if (/[^aeiou][aeiou][bdgmnprt]$/i.test(base)) stems.add(base + base.slice(-1));
  const suffixes = '(?:s|es|ed|d|ing|ies|ied)?';
  const pattern = new RegExp(`(?<![\\p{L}'’-])(?:${[...stems].map(escapeRegExp).join('|')})${suffixes}(?![\\p{L}'’-])`, 'iu');
  const found = pattern.exec(sentence);
  return found ? {index: found.index, length: found[0].length} : null;
}

export function buildVocabCloze(card, vocabulary, seed = 'cloze') {
  if (!card?.vocabWord || !Array.isArray(vocabulary)) return null;
  const word = String(card.front || '');
  const match = word ? findWordForm(String(card.example_sentence || ''), word) : null;
  if (!match) return null;
  const candidates = vocabulary.filter(item => item.vocabWord && !item.reverse && item.id !== card.id && item.vocabTopic === card.vocabTopic && item.front !== word);
  if (candidates.length < 3) return null;
  const distractors = deterministicSample(candidates, `${seed}:${card.id}`, 3).map(item => item.front);
  const options = deterministicSample([word, ...distractors], `${seed}:options`, 4);
  const sentence = String(card.example_sentence);
  return {answer: word, sentence: `${sentence.slice(0, match.index)}________${sentence.slice(match.index + match.length)}`, options};
}

/** 32-bit FNV-1a hash: turns any seed text into a stable PRNG state. */
export function seedHash(seed) {
  return [...String(seed)].reduce((n, char) => Math.imul(n ^ char.charCodeAt(0), 16777619), 2166136261) >>> 0;
}

/** Stable shuffle-and-take. Numeric seeds keep their value; text seeds are hashed
 * (previously every text seed collapsed to the same state, so all cards got the
 * same option order). */
export function deterministicSample(items, seed, count) {
  const pool = [...items];
  const numeric = typeof seed === 'number' ? seed : NaN;
  let state = (Number.isFinite(numeric) ? numeric >>> 0 : seedHash(seed)) || 1;
  const random = () => { state = (1664525 * state + 1013904223) >>> 0; return state / 4294967296; };
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, Math.max(0, Math.min(pool.length, Number(count) || 0)));
}

export function pairMatchScore(cards, selectedIds) {
  if (selectedIds.length !== 2 || selectedIds[0] === selectedIds[1]) return false;
  const [a, b] = selectedIds.map(id => cards.find(card => card.flashId === id));
  return Boolean(a && b && a.familyId === b.familyId && a.flashId !== b.flashId);
}

export function dailyChallengeCards(cards, dateKey, limit = 5) {
  return deterministicSample(cards, seedHash(dateKey), limit);
}
