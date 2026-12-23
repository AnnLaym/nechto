'use strict'
const { test, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const { createGame, disposeGames } = require('../../kit/game.cjs')

afterEach(disposeGames)

// Стол с пустыми местами: игроки сидят через несколько слотов.
const SEATS = [['p1', 0], ['p2', 2], ['p3', 5], ['p4', 7]]

// Может ли p1 сыграть карту «на соседа» на этого игрока.
const neighbour = ({ dead = [] } = {}, user) => {
    const h = createGame()
    for (const [player, slot] of SEATS) {
        h.join(player)
        h.seat(player, slot)
    }
    h.game.room.hostId = 'p1'
    h.start()
    h.fresh({ hands: { p1: ['analiz', 'analiz', 'analiz', 'analiz'] } })
    for (const player of dead) {
        // выбывший вне хода: так выглядит игрок, которого убили раньше
        delete h.game.state.playerHand[h.slot(player)]
        h.game.state.umerChelovekom.push(h.slot(player))
    }
    h.draw('p1')
    h.act('p1', 'play-card', 1, h.slot(user))
    return h.common().action === 'analiz'
}

test('Места: соседи считаются по живым игрокам в обе стороны, пустые слоты пропускаются', () => {
    assert.equal(neighbour({}, 'p2'), true, 'p2 — сосед по ходу')
    assert.equal(neighbour({}, 'p4'), true, 'p4 — сосед против хода')
    assert.equal(neighbour({}, 'p3'), false, 'p3 — через два места')
})

test('Места: выбывшие пропускаются, соседом становится следующий живой', () => {
    assert.equal(neighbour({ dead: ['p2'] }, 'p3'), true)
    assert.equal(neighbour({ dead: ['p2'] }, 'p4'), true)
})

test('Места: очередь хода и обмен идут по живым соседям', () => {
    const h = createGame()
    for (const [user, slot] of SEATS) {
        h.join(user)
        h.seat(user, slot)
    }
    h.game.room.hostId = 'p1'
    h.start()
    h.fresh({ deck: ['podozrenie', 'analiz', 'topor', 'viski', 'strah'] })
    delete h.game.state.playerHand[2]
    assert.deepEqual(h.order(), ['p1', 'p3', 'p4'])
    h.toExchange()
    assert.equal(h.common().phase, 3)
    assert.equal(h.userAt(h.common().target), 'p3')
})
