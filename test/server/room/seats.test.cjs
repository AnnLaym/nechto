'use strict'
const { test, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const { createGame, disposeGames, players } = require('../../kit/game.cjs')

afterEach(disposeGames)

const lobby = () => createGame().table(players(4))

test('Места: сесть можно только на свободный слот', () => {
    const h = lobby()
    h.join('p5')
    h.unchanged('p5', 'players-join', 0)
    h.seat('p5', 4)
    assert.equal(h.common().playerSlots[4], 'p5')
    assert.equal(h.common().spectators.includes('p5'), false)
})

test('Места: пересевший игрок освобождает старый слот', () => {
    const h = lobby()
    h.seat('p1', 6)
    assert.equal(h.common().playerSlots[0], null)
    assert.equal(h.common().playerSlots[6], 'p1')
})

test('Места: замок слотов — нельзя сесть, встать со слота или пересесть', () => {
    const h = lobby()
    h.join('p5')
    h.act('p1', 'toggle-lock')
    h.unchanged('p5', 'players-join', 4)
    h.unchanged('p1', 'players-join', 6)
    h.unchanged('p1', 'spectators-join')
    // замок снимает только хост
    h.unchanged('p2', 'toggle-lock')
    h.act('p1', 'toggle-lock')
    h.seat('p5', 4)
    assert.equal(h.common().playerSlots[4], 'p5')
})

test('Места: игрок может встать в зрители, его слот освобождается', () => {
    const h = lobby()
    h.act('p2', 'spectators-join')
    assert.equal(h.common().playerSlots[1], null)
    assert.equal(h.common().spectators.includes('p2'), true)
})

test('Места: после старта партии садиться и вставать нельзя', () => {
    const h = lobby().start()
    h.join('p5')
    h.unchanged('p5', 'players-join', 4)
    h.start()
})
