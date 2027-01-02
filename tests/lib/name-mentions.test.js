// tests/lib/name-mentions.test.js
import { describe, test, expect } from '@jest/globals';
import { extractAllWords, findMentionedNames } from '../../public/scripts/lib/name-mentions.js';

describe('lib/name-mentions', () => {
    test.each([
        ['Hello, world! snake_case x2', ['hello', 'world', 'snake_case', 'x2']],
        ['Mary-Jane O\'Brien', ['mary', 'jane', 'o', 'brien']],
        ['Zoë E\u0301ric', ['zoë', 'éric']],
        ['Анна-Мария', ['анна', 'мария']],
        ['爱丽丝·卡罗尔', ['爱丽丝', '卡罗尔']],
        ['Dice 2️⃣ ❤️', ['dice']],
        ['  \u0301 \uFE0F \u20E3  ', []],
        ['  ...  ', []],
        ['', []],
        [null, []],
        [undefined, []],
        [42, ['42']],
    ])('extractAllWords(%j)', (text, words) => {
        expect(extractAllWords(text)).toEqual(words);
    });

    test.each([
        // Spaced-script names match whole words across script boundaries
        ['Hey ALICE, what now?', ['Bob', 'Alice'], ['Alice']],
        ['Bob, then alice and Bob', ['Alice', 'Bob'], ['Bob', 'Alice']],
        ['Malice, Alices, Alice_2', ['Alice'], []],
        ['Where is John?', ['John Smith', 'John Doe'], ['John Smith']],
        ['Mary said so', ['Mary-Jane', 'Jane'], ['Mary-Jane']],
        ['让Alice说', ['Alice'], ['Alice']],
        // Accented letters form word boundaries with ASCII and non-ASCII letters alike
        ['Hey Éric!', ['Ric'], []],
        ['Hey Éric!', ['Ric', 'Éric'], ['Éric']],
        ['Hasta mañana!', ['Ana'], []],
        ['Pokémon battle', ['Mon'], []],
        ['Ask François', ['Fran'], []],
        ['No, I\'m fine, I\'ve eaten', ['Noël', 'Måns', 'Ève'], []],
        ['noël et JOSE\u0301', ['José García', 'Noël'], ['Noël', 'José García']],
        ['Привет, АННА!', ['Борис', 'Анна'], ['Анна']],
        ['Это Аннамария', ['Анна'], []],
        // Unspaced scripts, Hangul particles, and Japanese honorifics or spaced full names
        ['爱丽丝你怎么看？鲍勃呢', ['鲍勃', '爱丽丝', '卡罗尔'], ['爱丽丝', '鲍勃']],
        ['昨日アリスに会った', ['アリス'], ['アリス']],
        ['민수야, 안녕', ['지은', '민수'], ['민수']],
        ['진아야, 안녕', ['진아'], ['진아']],
        ['김진아, 안녕', ['김 진'], ['김 진']],
        ['凛ちゃん、どう思う？', ['凛'], ['凛']],
        ['昨日は凛が来た', ['凛'], ['凛']],
        ['橘凛ちゃん、どう思う？', ['橘 真琴', '橘 凛'], ['橘 凛']],
        ['凛ちゃん、どう思う？', ['橘 真琴', '橘 凛'], ['橘 凛']],
        ['让橘 凛来说', ['橘 真琴', '橘 凛'], ['橘 凛']],
        // Thai combining marks must not be split mid-grapheme
        ['ถามนิดาสิ', ['นิดา'], ['นิดา']],
        ['ถามนิดสิ', ['นิด'], ['นิด']],
        ['ถามนิด้าสิ', ['นิด'], []],
        // Overlapping matches resolve longest-first without activating partially overlapping spans
        ['安娜贝尔来了', ['安娜', '安娜贝尔'], ['安娜贝尔']],
        ['安娜贝尔和安娜', ['安娜', '安娜贝尔'], ['安娜贝尔', '安娜']],
        ['安娜贝尔来了', ['安娜贝', '娜贝尔'], ['安娜贝']],
        // Single-character unspaced names do not match inside same-script words, including surrogate pairs
        ['丹，你怎么看？', ['丹'], ['丹']],
        ['问问 丹', ['丹'], ['丹']],
        ['他在炼丹', ['丹'], []],
        ['凛冽な風', ['凛'], []],
        ['ปูนแห้ง', ['ปู'], []],
        ['𠮷田さんが来た', ['田'], []],
        ['田𠮷さんが来た', ['田'], []],
        ['𠮷田さんが来た', ['𠮷田'], ['𠮷田']],
        ['問う 𠮷', ['𠮷'], ['𠮷']],
        // Emoji variation selectors and keycap sequences do not leak bare digits or block adjacent names
        ['Thanks everyone ❤️ 1️⃣ 2️⃣', ['Luna ❤️', 'Dice 2️⃣'], []],
        ['Wait 2 minutes', ['Dice 2️⃣'], []],
        ['Press 2️⃣ now', ['2'], []],
        ['❤️Noël!', ['Noël'], ['Noël']],
        ['2️⃣Alice!', ['Alice'], ['Alice']],
        // Empty or nullish inputs
        ['', ['Alice', '爱丽丝'], []],
        [null, ['Alice', '爱丽丝'], []],
        ['Alice', ['', null, '...'], []],
    ])('findMentionedNames(%j, %j)', (text, names, expected) => {
        expect(findMentionedNames(text, names).map(index => names[index])).toEqual(expected);
    });

    test.each([
        ['安娜贝尔笑了笑。', ['安娜', '安娜贝尔'], '安娜贝尔', []],
        ['安娜贝尔看着安娜。', ['安娜', '安娜贝尔'], '安娜贝尔', ['安娜']],
        ['橘凛笑了。', ['橘 真琴', '橘 凛'], '橘 凛', []],
        ['John, Smith and Alice', ['John Smith', 'John Doe', 'Alice'], 'John Smith', ['John Doe', 'Alice']],
        ['Hey Éric!', ['Éric'], 'e\u0301ric', []],
        ['Alice', ['Alice'], undefined, ['Alice']],
    ])('findMentionedNames(%j, %j) without %j', (text, names, excludedName, expected) => {
        expect(findMentionedNames(text, names, excludedName).map(index => names[index])).toEqual(expected);
    });
});
