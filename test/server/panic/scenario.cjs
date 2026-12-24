'use strict'
// Общая расстановка для тестов «Паники»: p1 вытянул карту «Паники», она ждёт хода.
const assert = require('node:assert/strict')
const { createGame, players } = require('../../kit/game.cjs')

const HANDS = {
    p2: ['analiz', 'viski', 'glyadiPoStoronam', 'mimo'],
    p3: ['podozrenie', 'karantin', 'smativayUdochki', 'strah'],
    p4: ['podozrenie', 'karantin', 'smativayUdochki', 'strah'],
}
const current = (h) => h.userAt(h.common().currentPlayer)
const target = (h) => h.userAt(h.common().target)
// Карты, показанные лично игроку.
const shown = (h, user) => (h.view(user).chekCards ?? []).map(item => item.id)

// Колода после «Паники»: deck — верхние карты, дальше немые доборы.
const atPanic = (panic, { hands = {}, roles, deck = [], count = 4, settings } = {}) => {
    const h = createGame(settings)
    h.table(players(count)).start()
    h.fresh({ hands: { ...HANDS, ...hands }, roles, deck: [panic, ...deck, 'podozrenie', 'analiz', 'topor', 'viski'] })
    h.draw('p1')
    assert.equal(h.common().currentPanika.id, panic)
    return h
}

module.exports = { atPanic, HANDS, current, target, shown }
