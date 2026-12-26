'use strict'
const { test, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const { createGame, disposeGames, players } = require('../../kit/game.cjs')

afterEach(disposeGames)

// Методы комнаты, которые видит платформа: вход, выход, счётчики, время активности.
test('Платформа: вход и выход игрока обновляют списки подключённых и зрителей', () => {
    const h = createGame().table(players(4))
    h.join('p5')
    assert.equal(h.game.getActivePlayerCount(), 5)
    assert.equal(h.common().spectators.includes('p5'), true)
    h.leave('p5')
    assert.equal(h.game.getActivePlayerCount(), 4)
    assert.equal(h.common().spectators.includes('p5'), false)
    h.leave('p2')
    assert.equal(h.game.getActivePlayerCount(), 3)
    assert.equal(h.common().playerSlots[1], 'p2')
})

test('Платформа: число игроков считается по всем, кто входил в комнату', () => {
    const h = createGame().table(players(4))
    assert.equal(h.game.getPlayerCount(), 4)
    h.join('p5')
    assert.equal(h.game.getPlayerCount(), 5)
    h.leave('p5')
    assert.equal(h.game.getPlayerCount(), 4)
})

test('Платформа: время последней активности обновляется при любой команде', () => {
    const h = createGame().table(players(4))
    const first = h.game.getLastInteraction().getTime()
    h.tick(3000)
    h.act('p1', 'update-avatar', 1)
    assert.equal(h.game.getLastInteraction().getTime() - first, 3000)
})

test('Платформа: после смены имени игроки получают общее состояние со служебными полями игры', () => {
    const h = createGame().table(players(4)).start().fresh()
    // Смена имени — обработчик самой платформы, а не модуля.
    h.act('p2', 'change-name', 'renamed')
    assert.equal(h.common().playerNames.p2, 'renamed')
    for (const user of players(4)) {
        const state = h.last(user, 'state')
        const fields = ({ deckSize, discardSize, umerSlots, survivors, dveriClient, isNextCardPanika, isPrevCardPanika }) =>
            ({ deckSize, discardSize, umerSlots, survivors, dveriClient, isNextCardPanika, isPrevCardPanika })
        assert.deepEqual(fields(state), fields(h.common()), user)
        assert.equal(state.deckSize, h.game.state.deck.length, user)
        assert.equal(state.discardSize, h.game.state.discard.length, user)
    }
})
