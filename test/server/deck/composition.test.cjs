'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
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

    test(`Колода на ${players} игроков: одна «Нечто», у каждой карты «Заражение» номер от 0 до 7`, () => {
        const cards = deck(players)
        assert.equal(cards.filter(item => item.id === 'nechto').length, 1)
        const numbers = cards.filter(item => item.id === 'zarajenie').map(item => item.zNumber)
        assert.equal(numbers.length, COUNTS.zarajenie[players - 4])
        // картинок у «Заражения» 8: пока карт не больше, номера не повторяются
        assert.equal(new Set(numbers).size, Math.min(numbers.length, 8))
        assert.equal(numbers.every(number => Number.isInteger(number) && number >= 0 && number <= 7), true)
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

test('Тестовая колода: 24 немые карты вперемешку, затем «Анализ», «Нечто» и четыре «Заражения» с картинками', () => {
    const cards = utils.createDeck(5, true, OFF, true)
    assert.equal(cards.length, 30)
    assert.deepEqual(tally(cards.slice(0, 24)), { podozrenie: 8, lovecraft: 8, necronomicon: 8 })
    assert.deepEqual(cards.slice(24).map(item => item.id), ['analiz', 'nechto', 'zarajenie', 'zarajenie', 'zarajenie', 'zarajenie'])
    assert.deepEqual(cards.slice(26).map(item => item.zNumber), [0, 1, 2, 3])
    // Число игроков и промокарты на тестовую колоду не влияют.
    assert.deepEqual(tally(utils.createDeck(12, false, ON, true)), tally(cards))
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
