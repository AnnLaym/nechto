'use strict'
const { test, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const { atPanic, current, target } = require('./scenario.cjs')
const { disposeGames } = require('../../kit/game.cjs')

afterEach(disposeGames)

const HAND = ['topor', 'viski', 'analiz', 'mimo']
const DRAW = ['strah', 'mneIZdesNePloha', 'netUjSpasibo', 'glyadiPoStoronam']

test('«Свидание в слепую»: карта уходит на верх колоды, игрок получает прежнюю верхнюю, ход заканчивается', () => {
    const h = atPanic('svidanieVSlepuyu', { hands: { p1: HAND }, deck: DRAW })
    h.panic('p1', { index: 0 })
    assert.deepEqual(h.hand('p1'), ['viski', 'analiz', 'mimo', 'strah'])
    assert.equal(h.deckIds()[0], 'topor')
    assert.equal(h.common().isNextCardPanika, false)
    assert.equal(h.common().currentPanika, null)
    assert.equal(h.common().phase, 1)
    assert.equal(current(h), 'p2')
})

test('«Свидание в слепую»: можно выбрать любую карту, кроме запретной', () => {
    const h = atPanic('svidanieVSlepuyu', { hands: { p1: HAND }, deck: DRAW })
    h.panic('p1', { index: 3 })
    assert.deepEqual(h.hand('p1'), ['topor', 'viski', 'analiz', 'strah'])
    assert.equal(h.deckIds()[0], 'mimo')
})

test('«Свидание в слепую»: карту «Нечто» и единственную карту «Заражение» отдать нельзя', () => {
    const nechto = atPanic('svidanieVSlepuyu', { hands: { p1: ['nechto', ...HAND.slice(1)] }, deck: DRAW, roles: { nechto: 'p1' } })
    nechto.unchanged('p1', 'panic-action', null, 0, null, null, null)
    assert.equal(nechto.common().currentPanika.id, 'svidanieVSlepuyu')

    const infected = atPanic('svidanieVSlepuyu', { hands: { p1: [['zarajenie', 0], ...HAND.slice(1)] }, deck: DRAW, roles: { infected: ['p1'] } })
    infected.unchanged('p1', 'panic-action', null, 0, null, null, null)

    // лишнюю карту «Заражение» отдать можно
    const extra = atPanic('svidanieVSlepuyu', { hands: { p1: [['zarajenie', 0], ['zarajenie', 1], 'analiz', 'mimo'] }, deck: DRAW, roles: { infected: ['p1'] } })
    extra.panic('p1', { index: 1 })
    assert.deepEqual(extra.hand('p1'), ['zarajenie', 'analiz', 'mimo', 'strah'])
})

test('«Забывчивость»: сброшено 3 карты, взято 3, затем обычный обмен', () => {
    const h = atPanic('zabivchivost', { hands: { p1: HAND }, deck: DRAW })
    h.panic('p1', { index1: 0, index2: 2, index3: 3 })
    assert.deepEqual(h.discardIds().slice(-3), ['topor', 'analiz', 'mimo'])
    assert.deepEqual(h.hand('p1'), ['viski', 'strah', 'mneIZdesNePloha', 'netUjSpasibo'])
    assert.equal(h.common().currentPanika, null)
    assert.equal(h.common().phase, 3)
    assert.equal(target(h), 'p2')
})

test('«Забывчивость»: карту «Нечто» сбросить нельзя', () => {
    const h = atPanic('zabivchivost', { hands: { p1: ['nechto', 'topor', 'viski', 'analiz'] }, deck: DRAW, roles: { nechto: 'p1' } })
    h.unchanged('p1', 'panic-action', null, null, 0, 1, 2, null)
    h.panic('p1', { index1: 1, index2: 2, index3: 3 })
    assert.equal(h.hand('p1').includes('nechto'), true)
    assert.equal(h.hand('p1').length, 4)
})

test('«Забывчивость»: заражённый выбирает, какие карты сбросить, — лишь бы осталась одна карта «Заражение»', () => {
    const h = atPanic('zabivchivost', {
        hands: { p1: [['zarajenie', 0], ['zarajenie', 1], 'topor', 'viski'] },
        deck: DRAW,
        roles: { infected: ['p1'] },
    })
    // игрок оставляет вторую карту «Заражение» и сбрасывает первую
    h.panic('p1', { index1: 0, index2: 2, index3: 3 })
    const left = h.handCards('p1').filter(item => item.id === 'zarajenie')
    assert.equal(left.length, 1)
    assert.equal(left[0].zNumber, 1, 'на руке должна остаться та карта, которую игрок выбрал')
    assert.equal(h.deckIds()[0], 'glyadiPoStoronam', 'взяты ровно три карты')
})
