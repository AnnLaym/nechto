'use strict'
const { test, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const { createGame, disposeGames, players, NO_PERSONAL_STATE } = require('../../kit/game.cjs')

afterEach(disposeGames)

test('Лобби: меньше 4 игроков — «старт» не работает, комната остаётся в лобби', () => {
    const h = createGame().table(players(3))
    h.unchanged('p1', 'start-game')
    assert.equal(h.common().phase, 0)
})

test('Старт: 4 игрока — игра началась, у каждого 4 карты, первый ход за первым местом', () => {
    const h = createGame().table(players(4)).start()
    assert.equal(h.common().phase, 1)
    for (const user of players(4)) assert.equal(h.hand(user).length, 4)
    assert.equal(h.userAt(h.common().currentPlayer), 'p1')
    assert.equal(h.common().invertDirection, false)
})

test('Старт: 12 игроков — то же на полном столе', () => {
    const h = createGame().table(players(12)).start()
    assert.equal(h.common().phase, 1)
    for (const user of players(12)) assert.equal(h.hand(user).length, 4)
    assert.equal(h.common().currentPlayer, 0)
})

test('Лобби: зритель не получает карт и не ходит', () => {
    const h = createGame().table(players(4))
    h.watch('p5')
    h.start()
    assert.equal(h.hand('p5').length, 0)
    assert.deepEqual(h.last('p5', 'player-state'), NO_PERSONAL_STATE)
    h.unchanged('p5', 'grab-card')
    assert.equal(h.common().phase, 1)
})

test('Остановка игры в лобби: стираются роли и итоги прошлой партии', () => {
    const h = createGame().table(players(4))
    h.roles({ nechto: 'p1', infected: ['p2'] })
    h.game.state.umerChelovekom = [h.slot('p3')]
    h.game.room.winner = 'ebanati'
    h.act('p1', 'abort-game')
    assert.equal(h.common().phase, 0)
    assert.equal(h.common().winner, null)
    assert.equal(h.view('p1').nechto, null)
    assert.deepEqual(h.view('p1').zarajennie, [])
    assert.deepEqual(h.view('p1').umerChelovekom, [])
})

test('Остановка игры во время партии: партия кончается без победителя, игроки остаются на местах', () => {
    const h = createGame().table(players(4)).start()
    h.fresh({ roles: {} })
    h.act('p1', 'abort-game')
    assert.equal(h.common().phase, 0)
    assert.equal(h.common().winner, null)
    assert.deepEqual(h.common().playerSlots, [...players(4), ...Array(8).fill(null)])
})
