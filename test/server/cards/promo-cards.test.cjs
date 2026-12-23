'use strict'
const { test, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const { createGame, disposeGames, players } = require('../../kit/game.cjs')

afterEach(disposeGames)

const HANDS = {
    p2: ['analiz', 'viski', 'glyadiPoStoronam', 'mimo'],
    p3: ['podozrenie', 'karantin', 'smativayUdochki', 'strah'],
    p4: ['podozrenie', 'karantin', 'smativayUdochki', 'strah'],
    p5: ['analiz', 'viski', 'glyadiPoStoronam', 'mimo'],
    p6: ['podozrenie', 'karantin', 'smativayUdochki', 'strah'],
}
const DECK = ['podozrenie', 'viski', 'glyadiPoStoronam', 'karantin', 'analiz', 'mimo']
// Партия на шестерых с включёнными промокартами, ход p1 дошёл до розыгрыша.
const atPlay = ({ hands = {}, roles, count = 6 } = {}) => {
    const h = createGame()
    h.table(players(count))
    h.act('p1', 'set-promo', true, true, true)
    h.start()
    h.fresh({ hands: { ...HANDS, ...hands }, roles, deck: DECK })
    h.toPlay()
    return h
}
const shown = (h, user) => (h.view(user).chekCards ?? []).map(item => item.id)
const kill = (h, ...users) => {
    for (const user of users) {
        const slot = h.slot(user)
        delete h.game.state.playerHand[slot]
        h.game.state.umerChelovekom.push(slot)
    }
}

test('«Лавкрафт»: игрок видит руку любого выбранного, тот его руку не видит; после подтверждения идёт обмен', () => {
    const h = atPlay({ hands: { p1: ['lovecraft', 'topor', 'viski', 'analiz'] } })
    h.play('p1', 'lovecraft', 'p4')
    assert.deepEqual(shown(h, 'p1'), HANDS.p4)
    assert.equal(h.view('p4').chekCards, null)
    h.ok('p1')
    assert.deepEqual(shown(h, 'p1'), [])
    assert.equal(h.common().phase, 3)
})

test('«Лавкрафт»: на себя и на цель на карантине не играется', () => {
    const h = atPlay({ hands: { p1: ['lovecraft', 'lovecraft', 'topor', 'viski'] } })
    h.unchanged('p1', 'play-card', h.indexOf('p1', 'lovecraft'), h.slot('p1'))
    h.quarantine('p4')
    h.unchanged('p1', 'play-card', h.indexOf('p1', 'lovecraft'), h.slot('p4'))
    assert.equal(h.view('p4').chekCards, null)
})

test('«Некрономикон»: выбранный игрок выбывает, защиты нет; после — обмен', () => {
    const h = atPlay({ hands: { p1: ['necronomicon', 'topor', 'viski', 'analiz'] } })
    h.play('p1', 'necronomicon', 'p4')
    assert.equal(h.common().action, 'necronomicon')
    assert.equal(h.common().waitMoveSlot, h.slot('p4'))
    // у цели нет хода, который спас бы: любая карта-ответ молча отклоняется
    h.unchanged('p4', 'resolve-action', 0)
    h.ok('p4')
    assert.equal(h.isAlive('p4'), false)
    assert.equal(h.common().phase, 3)
    assert.equal(h.userAt(h.common().target), 'p2')
})

test('«Динамит»: выбывает второй игрок, двери между ним и инициатором снесены', () => {
    const h = atPlay({ hands: { p1: ['dynamite', 'topor', 'viski', 'analiz'] } })
    h.door('p1', 'p2')
    h.door('p2', 'p3')
    h.play('p1', 'dynamite', 'p3')
    h.ok('p3')
    assert.equal(h.isAlive('p3'), false)
    assert.equal(h.hasDoor('p1', 'p2'), false)
    assert.equal(h.discardIds().filter(id => id === 'zakolchennayDver').length, 2)
    assert.equal(h.common().phase, 3)
})

test('«Динамит»: цель — только второй игрок в любую сторону и не на карантине', () => {
    const h = atPlay({ hands: { p1: ['dynamite', 'dynamite', 'dynamite', 'analiz'] } })
    h.unchanged('p1', 'play-card', h.indexOf('p1', 'dynamite'), h.slot('p2'))
    h.unchanged('p1', 'play-card', h.indexOf('p1', 'dynamite'), h.slot('p4'))
    h.quarantine('p6')
    h.unchanged('p1', 'play-card', h.indexOf('p1', 'dynamite'), h.slot('p6'))
    h.play('p1', 'dynamite', 'p3')
    assert.equal(h.common().action, 'dynamite')
})

test('«Динамит» при трёх выживших: цель — любой из двух остальных, сносится дверь между ними', () => {
    const h = atPlay({ hands: { p1: ['dynamite', 'topor', 'viski', 'analiz'] } })
    kill(h, 'p4', 'p5', 'p6')
    h.door('p2', 'p3')
    h.play('p1', 'dynamite', 'p3')
    h.ok('p3')
    assert.equal(h.isAlive('p3'), false)
    assert.equal(h.discardIds().includes('zakolchennayDver'), true)
})

test('Промокарты не действуют на цель на карантине', () => {
    const h = atPlay({ hands: { p1: ['necronomicon', 'lovecraft', 'topor', 'viski'] } })
    h.quarantine('p4')
    h.unchanged('p1', 'play-card', h.indexOf('p1', 'necronomicon'), h.slot('p4'))
    assert.equal(h.isAlive('p4'), true)
})

test('Нечто убито «Некрономиконом» — победа людей', () => {
    const h = atPlay({ hands: { p1: ['necronomicon', 'topor', 'viski', 'analiz'] }, roles: { nechto: 'p4' } })
    h.play('p1', 'necronomicon', 'p4')
    h.ok('p4')
    assert.equal(h.common().phase, 0)
    assert.equal(h.common().winner, 'ebanati')
})

test('Нечто убито «Динамитом» — победа людей', () => {
    const h = atPlay({ hands: { p1: ['dynamite', 'topor', 'viski', 'analiz'] }, roles: { nechto: 'p3' } })
    h.play('p1', 'dynamite', 'p3')
    h.ok('p3')
    assert.equal(h.common().phase, 0)
    assert.equal(h.common().winner, 'ebanati')
})
