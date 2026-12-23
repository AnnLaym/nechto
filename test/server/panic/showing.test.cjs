'use strict'
const { test, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const { atPanic, shown } = require('./scenario.cjs')
const { disposeGames } = require('../../kit/game.cjs')

afterEach(disposeGames)

test('«Только между нами»: свою руку видит один выбранный сосед, другой сосед её не видит', () => {
    const h = atPanic('tolkoMejduNami', { hands: { p1: ['topor', 'viski', 'analiz', 'mimo'] } })
    h.unchanged('p1', 'panic-action', h.slot('p3'), null, null, null, null)
    h.panic('p1', { target: 'p2' })
    assert.deepEqual(shown(h, 'p2'), ['topor', 'viski', 'analiz', 'mimo'])
    assert.equal(h.view('p4').chekCards, null)
    assert.equal(h.common().waitMoveSlot, h.slot('p2'))
    h.ok('p2')
    assert.deepEqual(shown(h, 'p2'), [])
    assert.equal(h.common().currentPanika, null)
    assert.equal(h.common().phase, 3)
})

test('«Только между нами»: соседа можно выбрать и с другой стороны', () => {
    const h = atPanic('tolkoMejduNami')
    h.panic('p1', { target: 'p4' })
    assert.deepEqual(shown(h, 'p4'), ['podozrenie', 'analiz', 'topor', 'viski'])
    assert.equal(h.view('p2').chekCards, null)
})

test('«Уупс»: руку видят все; показ держится, пока не выйдет время', () => {
    const h = atPanic('uups', { hands: { p1: ['topor', 'viski', 'analiz', 'mimo'] } })
    h.panic('p1')
    assert.deepEqual(h.common().showAllHand.map(item => item.id), ['topor', 'viski', 'analiz', 'mimo'])
    assert.deepEqual(h.last('p3', 'state').showAllHand.map(item => item.id), ['topor', 'viski', 'analiz', 'mimo'])
    assert.equal(h.common().fullTimer, 15000)
})

test('«Время признаний»: игроки по кругу показывают карты или пасуют, после полного круга идёт обмен', () => {
    const h = atPanic('vremyaPriznaniy')
    h.panic('p1')
    assert.equal(h.common().vremyaPriznaniySlot, h.slot('p1'))

    h.panic('p1', { index: 0, index1: 1, index2: 2, index3: 3 })
    assert.deepEqual(h.common().showAllHand.map(item => item.id), ['podozrenie', 'analiz', 'topor', 'viski'])
    h.ok('p1')
    assert.equal(h.common().vremyaPriznaniySlot, h.slot('p2'))

    h.ok('p2')
    assert.equal(h.common().vremyaPriznaniySlot, h.slot('p3'))
    h.ok('p3')
    assert.equal(h.common().vremyaPriznaniySlot, h.slot('p4'))

    h.panic('p4', { index: 0, index1: 1, index2: 2, index3: 3 })
    assert.equal(h.common().phase, 2)
    h.ok('p4')
    assert.equal(h.common().vremyaPriznaniySlot, null)
    assert.equal(h.common().currentPanika, null)
    assert.equal(h.common().phase, 3)
})

test('«Время признаний»: показ «Заражения» останавливает круг', () => {
    const h = atPanic('vremyaPriznaniy', { hands: { p2: [['zarajenie', 2], 'analiz', 'viski', 'mimo'] }, roles: { infected: ['p2'] } })
    h.panic('p1')
    h.panic('p1', { index: 0, index1: 1, index2: 2, index3: 3 })
    h.ok('p1')
    h.panic('p2', { index: 0 })
    assert.deepEqual(h.common().showAllHand.map(item => item.id), ['zarajenie'])
    h.ok('p2')
    assert.equal(h.common().currentPanika, null)
    assert.equal(h.common().phase, 3)
    // круг закончен: p3 показать карту уже не может
    h.unchanged('p3', 'panic-action', null, 0, 1, 2, 3)
})

test('«Время признаний»: без «Заражения» показывают не меньше 4 карт, с «Заражением» — хотя бы одну такую', () => {
    const human = atPanic('vremyaPriznaniy')
    human.panic('p1')
    human.panic('p1', { index: 0, index1: 1, index2: 2, index3: 3 })
    human.ok('p1')
    human.unchanged('p2', 'panic-action', null, 0, 1, 2, null)
    human.panic('p2', { index: 0, index1: 1, index2: 2, index3: 3 })
    assert.equal(human.common().vremyaPriznaniySlot, human.slot('p2'))

    const infected = atPanic('vremyaPriznaniy', { hands: { p2: [['zarajenie', 2], 'analiz', 'viski', 'mimo'] }, roles: { infected: ['p2'] } })
    infected.panic('p1')
    infected.panic('p1', { index: 0, index1: 1, index2: 2, index3: 3 })
    infected.ok('p1')
    // три карты без «Заражения» — не считается
    infected.unchanged('p2', 'panic-action', null, 1, 2, 3, null)
    infected.panic('p2', { index: 0 })
    assert.deepEqual(infected.common().showAllHand.map(item => item.id), ['zarajenie'])
})
