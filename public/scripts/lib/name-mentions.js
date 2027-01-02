const KEYCAP_SEQUENCE = '[0-9#*]\\uFE0F?\\u20E3';
const BASE_CHAR = `(?!${KEYCAP_SEQUENCE})[\\p{L}\\p{N}_]`;
// Emoji variation selectors and the keycap mark belong to an emoji, not to a word.
const WORD_MARK = '(?![\\uFE00-\\uFE0F\\u20E3])\\p{M}';

// Scripts written without spaces between words, plus Hangul, where particles attach to the name.
const UNSPACED_SCRIPTS = ['Hani', 'Hira', 'Kana', 'Hang', 'Thai', 'Laoo', 'Khmr', 'Mymr'];
const UNSPACED_SCRIPT = `[${UNSPACED_SCRIPTS.map(script => `\\p{scx=${script}}`).join('')}]`;
const UNSPACED_UNIT = `(?=${BASE_CHAR})${UNSPACED_SCRIPT}${WORD_MARK}*`;
const SPACED_UNIT = `(?!${UNSPACED_SCRIPT})${BASE_CHAR}${WORD_MARK}*`;

const WORDS_REGEX = new RegExp(`(?:${UNSPACED_UNIT})+|(?:${SPACED_UNIT})+`, 'gu');
const UNSPACED_PHRASE_REGEX = new RegExp(`(?:${UNSPACED_UNIT})+(?:\\s+(?:${UNSPACED_UNIT})+)+`, 'gu');
const UNSPACED_BASE_REGEX = new RegExp(`^(?=${BASE_CHAR})${UNSPACED_SCRIPT}`, 'u');
const SPACED_BASE_REGEX = new RegExp(`^(?!${UNSPACED_SCRIPT})${BASE_CHAR}`, 'u');
const SINGLE_UNSPACED_WORD_REGEX = new RegExp(`^${UNSPACED_UNIT}$`, 'u');
const SCRIPT_BASE_REGEXES = UNSPACED_SCRIPTS.map(script => new RegExp(`^(?=${BASE_CHAR})\\p{scx=${script}}`, 'u'));
const MARK_REGEX = /^\p{M}/u;

/**
 * Extracts words from a string. Text in a script without spaces is one word up to the next space,
 * punctuation mark or letter of another script group.
 * @param {string} value The string to extract words from.
 * @returns {string[]} The extracted words in lower case.
 * @example
 * extractAllWords('Hello, world!'); // ['hello', 'world']
 */
export function extractAllWords(value) {
    return value ? String(value).normalize().toLowerCase().match(WORDS_REGEX) ?? [] : [];
}

/**
 * Extracts candidate mention terms from a character name, including compact and space-normalized
 * forms when a name in an unspaced script is written with spaces between its parts.
 * @param {string} name
 * @returns {string[]}
 */
function extractNameTerms(name) {
    if (!name) {
        return [];
    }
    const normalized = String(name).normalize().toLowerCase();
    const terms = new Set(normalized.match(WORDS_REGEX) ?? []);
    for (const phrase of normalized.match(UNSPACED_PHRASE_REGEX) ?? []) {
        terms.add(phrase);
        terms.add(phrase.replace(/\s+/g, ''));
        terms.add(phrase.replace(/\s+/g, ' '));
    }
    return [...terms];
}

/**
 * Steps back one full Unicode code point from `index` in a UTF-16 string.
 * @param {string} text
 * @param {number} index
 * @returns {number}
 */
function prevCodePointIndex(text, index) {
    const low = text.charCodeAt(index - 1);
    if (low >= 0xDC00 && low <= 0xDFFF && index >= 2) {
        const high = text.charCodeAt(index - 2);
        if (high >= 0xD800 && high <= 0xDBFF) {
            return index - 2;
        }
    }
    return index - 1;
}

/**
 * Returns the slice starting at the preceding base character (skipping attached combining marks) up to `start`.
 * @param {string} text
 * @param {number} start
 * @returns {string}
 */
function graphemeBefore(text, start) {
    if (start <= 0) {
        return '';
    }
    let pos = prevCodePointIndex(text, start);
    while (pos > 0 && MARK_REGEX.test(text.slice(pos, start))) {
        pos = prevCodePointIndex(text, pos);
    }
    return text.slice(pos, start);
}

/**
 * Checks that a matched term is not just a fragment of a longer word in the text.
 * @param {string} text Normalized lower-case text being searched
 * @param {string} word Candidate term found in the text
 * @param {number} start UTF-16 start index of the match
 * @returns {boolean} Whether the match counts as a mention
 */
function isMention(text, word, start) {
    const after = text.slice(start + word.length);
    if (MARK_REGEX.test(after)) {
        return false;
    }
    const before = graphemeBefore(text, start);
    if (UNSPACED_BASE_REGEX.test(word)) {
        if (!SINGLE_UNSPACED_WORD_REGEX.test(word)) {
            return true;
        }
        return !SCRIPT_BASE_REGEXES.some(scriptRegex =>
            scriptRegex.test(word) && (scriptRegex.test(before) || scriptRegex.test(after)),
        );
    }
    return !SPACED_BASE_REGEX.test(before) && !SPACED_BASE_REGEX.test(after);
}

/**
 * Finds the names that are mentioned in a text. Any word of a name is enough.
 * If several names have the same word, it stands for the first of them.
 * @param {string} text Text to search
 * @param {string[]} names Names to look for
 * @param {string} [excludedName] Name that is not returned. It still counts when names overlap.
 * @returns {number[]} Indexes of the mentioned names, in the order of their first mention
 */
export function findMentionedNames(text, names, excludedName) {
    const haystack = String(text ?? '').normalize().toLowerCase();
    if (!haystack || !Array.isArray(names) || names.length === 0) {
        return [];
    }

    const normalizedExcluded = typeof excludedName === 'string' && excludedName.length > 0
        ? excludedName.normalize().toLowerCase()
        : undefined;

    const owners = new Map();
    const addWords = (name, index) => {
        for (const word of extractNameTerms(name)) {
            if (!owners.has(word)) {
                owners.set(word, index);
            }
        }
    };
    names.forEach((name, index) => {
        if (name && String(name).normalize().toLowerCase() !== normalizedExcluded) {
            addWords(name, index);
        }
    });
    if (normalizedExcluded) {
        addWords(excludedName, -1);
    }

    const mentions = [];
    // Longest first, because a mention of 安娜贝尔 is not a mention of 安娜.
    for (const word of [...owners.keys()].sort((a, b) => b.length - a.length)) {
        for (let start = haystack.indexOf(word); start !== -1; start = haystack.indexOf(word, start + 1)) {
            const end = start + word.length;
            if (isMention(haystack, word, start) && !mentions.some(other => other.start < end && start < other.end)) {
                mentions.push({ start, end, index: owners.get(word) });
            }
        }
    }
    mentions.sort((a, b) => a.start - b.start);
    return [...new Set(mentions.map(mention => mention.index))].filter(index => index !== -1);
}
