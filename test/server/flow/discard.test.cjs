'use strict'
const { test, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const { createGame, disposeGames, players } = require('../../kit/game.cjs')

afterEach(disposeGames)

// Партия, в которой ход p1 дошёл до розыгрыша: в руке 5 карт, последняя — взятая только что.
const atPlay = ({ hand, roles } = {}) => {
    const h = createGame()
    h.table(players(4)).start()
    h.fresh({ hands: { p1: hand }, roles })
    h.toPlay()
    return h
}

test('Сброс: Нечто не может сбросить карту «Нечто», другую карту может', () => {
    const h = atPlay({ hand: ['nechto', 'topor', 'viski', 'analiz'], roles: { nechto: 'p1' } })
    h.unchanged('p1', 'drop-card', 0)
    assert.equal(h.common().phase, 2)
    h.drop('p1', 'topor')
    assert.equal(h.common().phase, 3)
    assert.equal(h.hand('p1').includes('nechto'), true)
})

test('Сброс: заражённый не может сбросить единственную карту «Заражение»', () => {
    const h = atPlay({ hand: [['zarajenie', 0], 'topor', 'viski', 'analiz'], roles: { infected: ['p1'] } })
    h.unchanged('p1', 'drop-card', 0)
    assert.equal(h.common().phase, 2)
    assert.equal(h.hand('p1').length, 5)
})

test('Сброс: заражённый может сбросить одну из двух карт «Заражение»', () => {
    const h = atPlay({ hand: [['zarajenie', 0], ['zarajenie', 1], 'topor', 'viski'], roles: { infected: ['p1'] } })
    h.drop('p1', 'zarajenie')
    assert.equal(h.common().phase, 3)
    assert.deepEqual(h.hand('p1'), ['zarajenie', 'topor', 'viski', 'strah'])
})

test('Сброс: человек может сбросить любую карту, включая «Заражение»', () => {
    const h = atPlay({ hand: [['zarajenie', 0], 'topor', 'viski', 'analiz'], roles: {} })
    h.drop('p1', 'zarajenie')
    assert.equal(h.common().phase, 3)
    assert.deepEqual(h.discardIds().slice(-1), ['zarajenie'])
})
