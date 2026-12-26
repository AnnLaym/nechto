'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const utils = require('../../../utils.cjs')

const OFF = { lovecraft: false, necronomicon: false, dynamite: false }
const ON = { lovecraft: true, necronomicon: true, dynamite: true }
const NUMBERS = [4, 5, 6, 7, 8, 9, 10, 11, 12]

// Количество каждой карты по числу игроков: с 4 до 12, промокарты выключены.
const COUNTS = {
    ognemet: [2, 2, 3, 3, 3, 4, 4, 5, 5],
    analiz: [0, 1, 2, 2, 2, 3, 3, 3, 3],
    topor: [1, 1, 1, 1, 1, 2, 2, 2, 2],
    podozrenie: [4, 4, 4, 5, 6, 7, 8, 8, 8],
    viski: [1, 1, 2, 2, 2, 2, 3, 3, 3],
    uporstvo: [2, 2, 3, 3, 3, 4, 5, 5, 5],
    glyadiPoStoronam: [1, 1, 1, 1, 1, 2, 2, 2, 2],
    menyaemsyaMestami: [2, 2, 2, 3, 3, 4, 4, 5, 5],
    smativayUdochki: [2, 2, 2, 3, 3, 4, 4, 5, 5],
    soblazn: [2, 2, 3, 4, 5, 5, 6, 7, 7],
    strah: [0, 1, 2, 2, 3, 3, 3, 4, 4],
    mneIZdesNePloha: [1, 1, 2, 2, 2, 2, 2, 3, 3],
    netUjSpasibo: [1, 1, 2, 2, 3, 3, 3, 4, 4],
    mimo: [1, 1, 2, 2, 2, 2, 2, 3, 3],
    nikakogoShahlika: [1, 1, 2, 2, 2, 2, 2, 3, 3],
    karantin: [0, 1, 1, 1, 1, 2, 2, 2, 2],
    zakolchennayDver: [1, 1, 1, 2, 2, 2, 2, 3, 3],
    iViEtoNazivaeteVecherinkoy: [0, 1, 1, 1, 1, 2, 2, 2, 2],
    razDva: [0, 1, 1, 1, 1, 2, 2, 2, 2],
    ubiraysyaProch: [0, 1, 1, 1, 1, 1, 1, 1, 1],
    starieVerevki: [0, 0, 1, 1, 1, 2, 2, 2, 2],
    tolkoMejduNami: [0, 0, 0, 1, 1, 2, 2, 2, 2],
    davaiDrujit: [0, 0, 0, 1, 1, 2, 2, 2, 2],
    vremyaPriznaniy: [0, 0, 0, 0, 1, 1, 1, 1, 1],
    tsepnayaReaksia: [0, 1, 1, 1, 1, 2, 2, 2, 2],
    triChetyre: [0, 1, 1, 1, 1, 2, 2, 2, 2],
    uups: [0, 0, 0, 0, 0, 0, 0, 1, 1],
    svidanieVSlepuyu: [0, 1, 1, 1, 1, 1, 2, 2, 2],
    zabivchivost: [0, 1, 1, 1, 1, 1, 1, 1, 1],
    zarajenie: [8, 8, 9, 12, 13, 15, 17, 20, 20],
    nechto: [1, 1, 1, 1, 1, 1, 1, 1, 1],
}
const PROMO = { lovecraft: [0, 0, 1, 1, 1, 1, 1, 1, 1], dynamite: [0, 0, 0, 0, 1, 1, 1, 1, 1], necronomicon: [0, 0, 0, 0, 0, 0, 1, 1, 1] }

const deck = (players, promo = OFF, startWithNechto = true) => utils.createDeck(players, startWithNechto, promo)
const tally = (cards) => cards.reduce((result, item) => ({ ...result, [item.id]: (result[item.id] ?? 0) + 1 }), {})
const first = (cards, count) => cards.slice(0, count)

for (const players of NUMBERS) {
    test(`Колода на ${players} игроков: состав совпадает с таблицей`, () => {
        const actual = tally(deck(players))
        const expected = Object.keys(COUNTS).filter(id => COUNTS[id][players - 4] > 0)
        assert.deepEqual(Object.keys(actual).sort(), expected.sort())
        for (const id of Object.keys(COUNTS)) assert.equal(actual[id] ?? 0, COUNTS[id][players - 4], id)
    })

    test(`Колода на ${players} игроков: одна «Нечто», у каждой карты «Заражение» картинка из папки, пока картинок хватает — номера не повторяются`, () => {
        const cards = deck(players)
        assert.equal(cards.filter(item => item.id === 'nechto').length, 1)
        const pictures = utils.infectionPictures()
        assert.ok(pictures.length >= 2, 'в папке карт должно быть не меньше двух картинок «Заражения»')
        const numbers = cards.filter(item => item.id === 'zarajenie').map(item => item.zNumber)
        assert.equal(numbers.length, COUNTS.zarajenie[players - 4])
        assert.equal(numbers.every(number => pictures.includes(number)), true)
        assert.equal(new Set(numbers).size, Math.min(numbers.length, pictures.length))
    })

    test(`Колода на ${players} игроков: у каждой карты есть картинка в public/cards`, () => {
        const pictures = new Set(fs.readdirSync(path.join(__dirname, '..', '..', '..', 'public', 'cards')))
        for (const item of deck(players, ON)) {
            const name = item.id === 'zarajenie' ? `z${item.zNumber}` : item.type === 'panika' ? 'panika' : item.id
            assert.equal(pictures.has(`${name}.png`), true, `нет картинки для карты ${item.id}`)
        }
    })

    test(`Колода на ${players} игроков, «старт с Нечто»: среди первых четырёх карт на игрока нет «Заражения» и «Паники», а «Нечто» там есть`, () => {
        const start = first(deck(players), players * 4)
        assert.equal(start.filter(item => item.id === 'nechto').length, 1)
        assert.equal(start.some(item => item.id === 'zarajenie' || item.type === 'panika'), false)
    })

    test(`Колода на ${players} игроков, старт без «Нечто» в руках: среди первых четырёх карт на игрока нет «Нечто», «Заражения» и «Паники»`, () => {
        const start = first(deck(players, OFF, false), players * 4)
        assert.equal(start.some(item => ['nechto', 'zarajenie'].includes(item.id) || item.type === 'panika'), false)
    })

    test(`Колода на ${players} игроков с промокартами: добавляются только те, которым хватает игроков`, () => {
        const actual = tally(deck(players, ON))
        const expected = { ...actual }
        for (const id of Object.keys(PROMO)) {
            assert.equal(actual[id] ?? 0, PROMO[id][players - 4], id)
            delete expected[id]
        }
        assert.deepEqual(expected, tally(deck(players)))
    })
}

test('Колода: 3 и 13 игроков, не число — ошибка, колода на такое число игроков не рассчитана', () => {
    assert.throws(() => deck(3), RangeError)
    assert.throws(() => deck(13), RangeError)
    assert.throws(() => deck('8'), RangeError)
})

test('Колода: промокарты по умолчанию выключены', () => {
    const actual = tally(deck(6))
    assert.equal(Object.keys(actual).some((id) => PROMO[id]), false)
    assert.deepEqual(actual, tally(deck(6, OFF, {})))
})

test('Тестовая колода: 32 карты вперемешку — по восемь «Динамит», «Заражение», «Топор» и «Заколоченная дверь», — затем «Анализ», «Нечто» и четыре «Заражения» с картинками', () => {
    const cards = utils.createDeck(5, true, OFF, true)
    assert.equal(cards.length, 38)
    assert.deepEqual(tally(cards.slice(0, 32)), { dynamite: 8, zarajenie: 8, topor: 8, zakolchennayDver: 8 })
    assert.deepEqual(cards.slice(32).map(item => item.id), ['analiz', 'nechto', 'zarajenie', 'zarajenie', 'zarajenie', 'zarajenie'])
    assert.deepEqual(cards.slice(34).map(item => item.zNumber), [0, 1, 2, 3])
    // Число игроков и промокарты на тестовую колоду не влияют.
    assert.deepEqual(tally(utils.createDeck(12, false, ON, true)), tally(cards))
})

// Картинки «Заражения»: пул — файлы z<число>.png из папки карт. Новый файл (например, z999.png) попадает в пул сам.
const PICTURE_NAME = /^z(0|[1-9]\d*)\.png$/
const pictureNumbers = (folder) => fs.readdirSync(folder)
    .flatMap(name => {
        const match = PICTURE_NAME.exec(name)
        return match ? [Number(match[1])] : []
    })
    .sort((a, b) => a - b)

test('Картинки «Заражения»: пул — файлы z<число>.png из папки карт', () => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'nechto-cards-'))
    try {
        for (const name of ['z0.png', 'z999.png', 'z1.png', 'panika.png', 'z.png', 'z01.png', 'z-1.png', 'z1.jpg', 'zz3.png']) {
            fs.writeFileSync(path.join(folder, name), '')
        }
        assert.deepEqual(utils.infectionPictures(folder), [0, 1, 999])
    } finally {
        fs.rmSync(folder, { recursive: true, force: true })
    }
})

test('Картинки «Заражения»: без указанной папки пул — файлы public/cards (после сборки их отдаёт dist/cards)', () => {
    const expected = pictureNumbers(path.join(__dirname, '..', '..', '..', 'public', 'cards'))
    const actual = utils.infectionPictures()
    assert.ok(expected.length >= 2, 'в public/cards должно быть не меньше двух картинок «Заражения»')
    assert.deepEqual(actual, expected, 'собранный dist/cards отличается от public/cards — пересоберите проект (npm run build)')
})

test('Картинки «Заражения»: новый файл в папке (z999) попадает в колоду сам, правка кода не нужна', () => {
    const numbers = utils.createDeck(12, true, OFF, false, [0, 1, 999]).filter(item => item.id === 'zarajenie').map(item => item.zNumber)
    // на 12 игроков «Заражений» 20: все три картинки в деле
    assert.deepEqual([...new Set(numbers)].sort((a, b) => a - b), [0, 1, 999])
    assert.equal(new Set(numbers).size, 3)
})

test('Картинки «Заражения»: каждый круг — все картинки пула по одному разу, соседние карты не повторяются', () => {
    for (const size of [2, 3, 5, 8]) {
        const pictures = Array.from({ length: size }, (_, number) => number * 7 + 3)
        for (let round = 0; round < 50; round++) {
            const count = size * 3 + (round % size)
            const sequence = utils.pictureSequence(pictures, count)
            assert.equal(sequence.length, count)
            assert.equal(sequence.some((number, index) => index > 0 && number === sequence[index - 1]), false, 'две одинаковые картинки подряд')
            for (let start = 0; start + size <= count; start += size) {
                assert.deepEqual([...sequence.slice(start, start + size)].sort((a, b) => a - b), pictures)
            }
        }
    }
})

test('Картинки «Заражения»: новый круг перемешивается заново и не начинается с картинки, закрывавшей прошлый круг', () => {
    // Подставная случайность: два малых числа дают один порядок круга, два больших — другой,
    // где круг начался бы с той же картинки, какой кончился прошлый (она меняется местами с последней);
    // дальше случайность снова средняя — и круг снова не начинается с повтора.
    const script = [0.1, 0.1, 0.9, 0.9]
    let calls = 0
    const real = Math.random
    Math.random = () => script[calls++] ?? 0.5
    try {
        assert.deepEqual(utils.pictureSequence([0, 1, 2], 9), [1, 2, 0, 2, 1, 0, 1, 2, 0])
    } finally {
        Math.random = real
    }
})

test('Колода: перемешивание не теряет и не дублирует карты', () => {
    const source = Array.from({ length: 52 }, (_, index) => index)
    for (let round = 0; round < 50; round++) {
        const mixed = utils.shuffleArray([...source])
        assert.deepEqual([...mixed].sort((a, b) => a - b), source)
    }
})

test('Колода: каждый раз порядок разный', () => {
    const orders = new Set()
    for (let round = 0; round < 20; round++) orders.add(tallyOrder(deck(8)))
    assert.ok(orders.size > 1)
})

function tallyOrder(cards) {
    return cards.map(item => item.id).join(',')
}
