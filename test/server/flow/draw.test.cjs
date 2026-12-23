'use strict'
const { test, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const { createGame, disposeGames, players } = require('../../kit/game.cjs')

afterEach(disposeGames)

const started = () => createGame().table(players(4)).start()

test('Взятие: верхняя карта колоды приходит в руку, колода уменьшается', () => {
    const h = started().fresh({ deck: ['viski', 'analiz'] })
    const before = h.game.state.deck.length
    h.draw('p1')
    assert.deepEqual(h.hand('p1'), ['podozrenie', 'analiz', 'topor', 'viski', 'viski'])
    assert.equal(h.common().deckSize, before - 1)
    assert.equal(h.common().phase, 2)
})

test('Взятие: вытянутая «Паника» разыгрывается сразу — в руке её нет, она в сбросе, текущая паника назначена', () => {
    const h = started().fresh({ deck: ['triChetyre', 'analiz'] })
    h.draw('p1')
    assert.equal(h.common().currentPanika.id, 'triChetyre')
    assert.equal(h.common().phase, 2)
    assert.equal(h.hand('p1').length, 4)
    assert.equal(h.hand('p1').includes('triChetyre'), false)
    assert.deepEqual(h.discardIds(), ['triChetyre'])
})

test('Взятие: вытянутая карта «Нечто» — игрок становится Нечто', () => {
    const h = started().fresh({ deck: ['nechto', 'analiz'], roles: {} })
    h.draw('p1')
    assert.equal(h.isNechto('p1'), true)
    assert.equal(h.view('p1').nechto, h.slot('p1'))
    assert.equal(h.hand('p1').includes('nechto'), true)
})

test('Взятие: вытянутое «Заражение» не заражает — игрок остаётся человеком, карта лежит в руке', () => {
    const h = started().fresh({ deck: [['zarajenie', 5], 'analiz'], roles: {} })
    h.draw('p1')
    assert.equal(h.isInfected('p1'), false)
    assert.equal(h.view('p1').zarajennie, null)
    assert.equal(h.hand('p1').includes('zarajenie'), true)
})

test('Взятие: колода закончилась — сброс перетасовывается в колоду, карта берётся', () => {
    const h = started().fresh({ deck: [], discard: ['viski', 'analiz'] })
    h.draw('p1')
    assert.equal(h.hand('p1')[4], 'viski')
    assert.equal(h.common().deckSize, 1)
    assert.equal(h.common().discardSize, 0)
})

test('Добор: «Паника» при доборе не разыгрывается, а уходит в сброс', () => {
    const h = started().fresh({
        hands: { p2: ['netUjSpasibo', 'analiz', 'viski', 'uups'] },
        deck: ['podozrenie', 'triChetyre', 'analiz', 'viski'],
    })
    h.toExchange()
    h.put('p1', 'topor')
    h.respond('p2', 'netUjSpasibo')
    assert.deepEqual(h.hand('p2'), ['analiz', 'viski', 'uups', 'analiz'])
    assert.equal(h.common().currentPanika, null)
    assert.equal(h.discardIds().includes('triChetyre'), true)
})

test('Добор: вытянутая при доборе «Нечто» делает игрока Нечто', () => {
    const h = started().fresh({
        hands: { p2: ['netUjSpasibo', 'analiz', 'viski', 'uups'] },
        deck: ['podozrenie', 'nechto', 'analiz', 'viski'],
        roles: {},
    })
    h.toExchange()
    h.put('p1', 'topor')
    h.respond('p2', 'netUjSpasibo')
    assert.equal(h.isNechto('p2'), true)
    assert.equal(h.hand('p2').includes('nechto'), true)
})
