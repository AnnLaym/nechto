'use strict'
const { test, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const { atPanic, target } = require('./scenario.cjs')
const { disposeGames } = require('../../kit/game.cjs')

afterEach(disposeGames)

test('«Старые верёвки»: сняты все карантины, затем обмен', () => {
    const h = atPanic('starieVerevki')
    h.quarantine('p2', 2)
    h.quarantine('p3', 1)
    h.door('p3', 'p4')
    h.panic('p1')
    assert.deepEqual(h.common().karantin, {})
    assert.equal(h.discardIds().filter(id => id === 'karantin').length, 2)
    assert.equal(h.hasDoor('p3', 'p4'), true)
    assert.equal(h.common().currentPanika, null)
    assert.equal(h.common().phase, 3)
    assert.equal(target(h), 'p2')
})

test('«Старые верёвки»: в сброс возвращается по карте «Карантин» на каждый действующий карантин', () => {
    const h = atPanic('starieVerevki')
    h.quarantine('p2', 2)
    // Так выглядит слот, чей карантин уже снялся: запись с нулём остаётся в комнате.
    h.game.room.karantin[h.slot('p3')] = 0
    h.panic('p1')
    assert.equal(h.discardIds().filter(id => id === 'karantin').length, 1)
})

test('«Три, четыре»: сняты все двери, затем обмен', () => {
    const h = atPanic('triChetyre')
    h.door('p1', 'p2')
    h.door('p3', 'p4')
    h.quarantine('p3', 1)
    h.panic('p1')
    assert.deepEqual(h.game.room.dveri, [])
    assert.equal(h.discardIds().filter(id => id === 'zakolchennayDver').length, 2)
    assert.equal(h.common().karantin[h.slot('p3')], 1)
    assert.equal(h.common().currentPanika, null)
    assert.equal(h.common().phase, 3)
    assert.equal(target(h), 'p2')
})
