'use strict'
const { test, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const { createGame, disposeGames, players } = require('../../kit/game.cjs')
const { atPanic } = require('../panic/scenario.cjs')

afterEach(disposeGames)

const kill = (h, ...users) => {
    for (const user of users) {
        const slot = h.slot(user)
        delete h.game.state.playerHand[slot]
        h.game.state.umerChelovekom.push(slot)
    }
}

test('Места: «Раз, два» — пересадка с третьим игроком в обе стороны, остальные цели отклоняются', () => {
    const h = atPanic('razDva', { count: 7 })
    for (const user of ['p2', 'p3', 'p6', 'p7']) {
        h.unchanged('p1', 'panic-action', h.slot(user), null, null, null, null)
    }
    h.panic('p1', { target: 'p4' })
    assert.equal(h.slot('p4'), 0)
})

test('Места: «Раз, два» — третьи игроки считаются по живым', () => {
    const h = atPanic('razDva', { count: 7 })
    kill(h, 'p2')
    h.unchanged('p1', 'panic-action', h.slot('p4'), null, null, null, null)
    h.panic('p1', { target: 'p5' })
    assert.equal(h.slot('p5'), 0)
})

// Партия на семерых, где p1 может сыграть «Динамит».
const atDynamite = ({ dead = [] } = {}) => {
    const h = createGame()
    h.table(players(7))
    h.act('p1', 'set-promo', true, true, true)
    h.start()
    h.fresh({ hands: { p1: ['dynamite', 'dynamite', 'viski', 'analiz'] } })
    for (const user of dead) kill(h, user)
    h.toPlay()
    return h
}
// Достаёт ли «Динамит» p1 до этого игрока.
const reach = ({ dead = [] } = {}, user) => {
    const h = atDynamite({ dead })
    h.act('p1', 'play-card', h.indexOf('p1', 'dynamite'), h.slot(user))
    return h.common().action === 'dynamite'
}

test('Места: «Динамит» достаёт только до второго игрока в обе стороны', () => {
    assert.equal(reach({}, 'p3'), true)
    assert.equal(reach({}, 'p6'), true)
    assert.equal(reach({}, 'p2'), false)
    assert.equal(reach({}, 'p4'), false)
    assert.equal(reach({}, 'p5'), false)
    assert.equal(reach({}, 'p7'), false)
})

test('Места: «Динамит» — вторые игроки считаются по живым', () => {
    assert.equal(reach({ dead: ['p2'] }, 'p4'), true)
    assert.equal(reach({ dead: ['p2'] }, 'p6'), true)
    assert.equal(reach({ dead: ['p2'] }, 'p3'), false)
})
