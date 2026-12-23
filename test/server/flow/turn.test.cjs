'use strict'
const { test, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const { createGame, disposeGames, players } = require('../../kit/game.cjs')

afterEach(disposeGames)

const started = (count = 4) => {
    const h = createGame()
    h.table(players(count)).start()
    return h
}
const current = (h) => h.userAt(h.common().currentPlayer)
const dropDrawn = (h, user) => h.act(user, 'drop-card', 4)
const finishTurn = (h, user) => {
    h.draw(user)
    dropDrawn(h, user)
    h.act(user, 'vilojit-kartu-na-obmen', 0)
    h.act(h.nextOf(user), 'resolve-obmen', 0)
}
// Выбывший вне хода: так выглядит игрок, которого убили раньше.
const kill = (h, user) => {
    const slot = h.slot(user)
    delete h.game.state.playerHand[slot]
    h.game.state.umerChelovekom.push(slot)
}

test('Ход: фазы идут по кругу — взятие, розыгрыш, обмен, следующий игрок', () => {
    const h = started().fresh({ deck: Array(8).fill('podozrenie') })
    for (const user of ['p1', 'p2', 'p3', 'p4', 'p1']) {
        assert.equal(current(h), user)
        assert.equal(h.common().phase, 1)
        h.draw(user)
        assert.equal(h.common().phase, 2)
        dropDrawn(h, user)
        assert.equal(h.common().phase, 3)
        h.act(user, 'vilojit-kartu-na-obmen', 0)
        h.act(h.nextOf(user), 'resolve-obmen', 0)
    }
    assert.equal(current(h), 'p2')
})

test('Ход: в фазе взятия карту берёт только текущий игрок', () => {
    const h = started().fresh()
    h.unchanged('p2', 'grab-card')
    assert.equal(h.common().phase, 1)
    assert.equal(h.hand('p2').length, 4)
})

test('Ход: в фазе взятия нельзя сыграть карту, в фазе розыгрыша нельзя взять вторую', () => {
    const h = started().fresh()
    h.unchanged('p1', 'play-card', 0, h.slot('p2'))
    h.draw('p1')
    h.unchanged('p1', 'grab-card')
    assert.equal(h.hand('p1').length, 5)
})

test('Ход: размер руки — 4, после взятия 5, после розыгрыша 4, после обмена 4', () => {
    const h = started().fresh()
    assert.equal(h.hand('p1').length, 4)
    h.draw('p1')
    assert.equal(h.hand('p1').length, 5)
    dropDrawn(h, 'p1')
    assert.equal(h.hand('p1').length, 4)
    h.put('p1', 'topor')
    h.answer('p2', 'analiz')
    assert.equal(h.hand('p1').length, 4)
    assert.equal(h.hand('p2').length, 4)
})

test('Ход: очередь пропускает пустые слоты и выбывших', () => {
    const h = createGame()
    for (const [user, slot] of [['p1', 0], ['p2', 2], ['p3', 5], ['p4', 7]]) {
        h.join(user)
        h.seat(user, slot)
    }
    h.game.room.hostId = 'p1'
    h.start()
    h.fresh({ deck: Array(8).fill('podozrenie') })
    kill(h, 'p3')
    assert.deepEqual(h.order(), ['p1', 'p2', 'p4'])
    finishTurn(h, 'p1')
    assert.equal(current(h), 'p2')
    finishTurn(h, 'p2')
    assert.equal(current(h), 'p4')
    finishTurn(h, 'p4')
    assert.equal(current(h), 'p1')
})

test('Ход: игрок на карантине берёт карту, не может сыграть карту события, может сбросить и в обмене не участвует', () => {
    const h = started().fresh()
    h.quarantine('p1')
    h.draw('p1')
    assert.equal(h.hand('p1').length, 5)
    h.unchanged('p1', 'play-card', 0, h.slot('p2'))
    dropDrawn(h, 'p1')
    assert.equal(h.common().phase, 1)
    assert.equal(current(h), 'p2')
    assert.equal(h.game.room.karantin[h.slot('p1')], 1)
})

test('Ход: сброс карты заканчивает розыгрыш и ведёт к обмену', () => {
    const h = started().fresh()
    h.draw('p1')
    h.drop('p1', 'topor')
    assert.equal(h.common().phase, 3)
    assert.equal(h.userAt(h.common().target), 'p2')
    assert.deepEqual(h.discardIds().slice(-1), ['topor'])
})
