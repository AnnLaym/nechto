'use strict'
const { test, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const { atPanic, current, target } = require('./scenario.cjs')
const { disposeGames } = require('../../kit/game.cjs')

afterEach(disposeGames)

test('«И это вы называете вечеринкой?»: сняты все карантины и двери, игроки пересажены по кругу парами, затем обмен', () => {
    const h = atPanic('iViEtoNazivaeteVecherinkoy')
    h.door('p1', 'p2')
    h.quarantine('p3', 1)
    h.quarantine('p4', 2)
    h.panic('p1')
    assert.deepEqual(h.game.room.dveri, [])
    assert.deepEqual(h.common().karantin, {})
    assert.deepEqual(h.common().playerSlots.slice(0, 4), ['p2', 'p1', 'p4', 'p3'])
    assert.equal(h.discardIds().filter(id => id === 'zakolchennayDver').length, 1)
    assert.equal(h.discardIds().filter(id => id === 'karantin').length, 2)
    assert.equal(h.common().currentPanika, null)
    assert.equal(h.common().phase, 3)
    assert.equal(current(h), 'p1')
    assert.equal(target(h), 'p4')
})

test('«И это вы называете вечеринкой?» на пятерых: пары меняются, пятый остаётся на месте', () => {
    const h = atPanic('iViEtoNazivaeteVecherinkoy', { count: 5 })
    h.panic('p1')
    assert.deepEqual(h.common().playerSlots.slice(0, 5), ['p2', 'p1', 'p4', 'p3', 'p5'])
})

test('«Раз, два»: пересадка с третьим игроком слева или справа', () => {
    const left = atPanic('razDva')
    left.panic('p1', { target: 'p2' })
    assert.equal(left.slot('p2'), 0)
    assert.equal(left.slot('p1'), 1)
    assert.equal(left.common().phase, 3)

    const right = atPanic('razDva')
    right.panic('p1', { target: 'p4' })
    assert.equal(right.slot('p4'), 0)
    assert.equal(right.slot('p1'), 3)
    assert.equal(right.common().phase, 3)
})

test('«Раз, два»: другая цель отклоняется, цель на карантине — тоже', () => {
    const h = atPanic('razDva')
    h.unchanged('p1', 'panic-action', h.slot('p3'), null, null, null, null)
    h.quarantine('p4')
    h.unchanged('p1', 'panic-action', h.slot('p4'), null, null, null, null)
    assert.equal(h.common().currentPanika.id, 'razDva')
})

test('«Убирайся прочь»: пересадка на место любого игрока не на карантине, затем обмен', () => {
    const h = atPanic('ubiraysyaProch')
    h.unchanged('p1', 'panic-action', h.slot('p1'), null, null, null, null)
    h.quarantine('p2')
    h.unchanged('p1', 'panic-action', h.slot('p2'), null, null, null, null)
    h.panic('p1', { target: 'p3' })
    assert.equal(h.slot('p1'), 2)
    assert.equal(h.slot('p3'), 0)
    assert.equal(h.common().currentPanika, null)
    assert.equal(h.common().phase, 3)
    assert.equal(target(h), 'p4')
})
