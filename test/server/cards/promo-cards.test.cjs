'use strict'
const { test, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const { createGame, disposeGames, players, card } = require('../../kit/game.cjs')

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
const atPlay = ({ hands = {}, roles, count = 6, direction } = {}) => {
    const h = createGame()
    h.table(players(count))
    h.act('p1', 'set-promo', true, true, true)
    h.start()
    h.fresh({ hands: { ...HANDS, ...hands }, roles, deck: DECK, direction })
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

// Четверо в игре: для p1 цель «Динамита» p3 — второй игрок и слева, и справа. Бросок доходит через p2 или через p4.
// Направление хода задаёт тест: слева и справа — стороны стола, от направления они не зависят.
const DIRECTIONS = ['cw', 'ccw']
const atFour = (direction) => {
    const h = atPlay({ hands: { p1: ['dynamite', 'topor', 'viski', 'analiz'] }, count: 8, direction })
    kill(h, 'p5', 'p6', 'p7', 'p8')
    return h
}
const doorCardsInDiscard = (h) => h.discardIds().filter(id => id === 'zakolchennayDver').length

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

test('«Динамит»: цель — второй с обеих сторон, дверей нет — бросок наугад, без выбора', () => {
    for (const direction of DIRECTIONS) {
        const h = atFour(direction)
        h.play('p1', 'dynamite', 'p3')
        assert.equal(h.common().dynamiteChoice, null, direction)
        assert.equal(h.common().waitMoveSlot, h.slot('p3'), direction)
        assert.equal(doorCardsInDiscard(h), 0, direction)
        h.ok('p3')
        assert.equal(h.isAlive('p3'), false, direction)
        assert.equal(h.common().phase, 3, direction)
    }
})

test('«Динамит»: цель — второй с обеих сторон, на пути есть дверь — инициатор выбирает, через кого летит бросок', () => {
    for (const direction of DIRECTIONS) {
        const h = atFour(direction)
        h.door('p1', 'p2')
        h.play('p1', 'dynamite', 'p3')
        // выбор открыт: ход остаётся у инициатора, дверь ещё стоит, цель жива
        assert.deepEqual(h.common().dynamiteChoice, { left: h.slot('p2'), right: h.slot('p4') }, direction)
        assert.equal(h.common().waitMoveSlot, h.slot('p1'), direction)
        assert.equal(h.hasDoor('p1', 'p2'), true, direction)
        assert.equal(doorCardsInDiscard(h), 0, direction)

        h.act('p1', 'throw-dynamite', h.slot('p2'))
        assert.equal(h.common().dynamiteChoice, null, direction)
        assert.equal(h.hasDoor('p1', 'p2'), false, direction)
        assert.equal(doorCardsInDiscard(h), 1, direction)
        // дверь снесена — цель отвечает как обычно
        assert.equal(h.common().waitMoveSlot, h.slot('p3'), direction)
        assert.equal(h.isAlive('p3'), true, direction)
        h.ok('p3')
        assert.equal(h.isAlive('p3'), false, direction)
        assert.equal(h.common().phase, 3, direction)
    }
})

test('«Динамит»: сносятся двери только на выбранном пути', () => {
    const h = atFour()
    h.door('p1', 'p2')
    h.door('p2', 'p3')
    h.door('p3', 'p4')
    h.play('p1', 'dynamite', 'p3')
    h.act('p1', 'throw-dynamite', h.slot('p4'))
    assert.equal(h.hasDoor('p3', 'p4'), false)
    assert.equal(h.hasDoor('p1', 'p2'), true)
    assert.equal(h.hasDoor('p2', 'p3'), true)
    assert.equal(doorCardsInDiscard(h), 1)
})

test('«Динамит»: пока инициатор выбирает сторону, пас цели не принимается', () => {
    const h = atFour()
    h.door('p1', 'p2')
    h.play('p1', 'dynamite', 'p3')
    h.unchanged('p3', 'resolve-pass-action')
    assert.equal(h.isAlive('p3'), true)
    assert.equal(h.hasDoor('p1', 'p2'), true)
})

test('«Динамит»: сторону выбирает только инициатор, только соседа и только пока выбор открыт', () => {
    const h = atFour()
    h.door('p1', 'p2')
    // выбора ещё нет
    h.unchanged('p1', 'throw-dynamite', h.slot('p2'))
    h.play('p1', 'dynamite', 'p3')
    // не инициатор
    h.unchanged('p2', 'throw-dynamite', h.slot('p2'))
    h.unchanged('p3', 'throw-dynamite', h.slot('p2'))
    // не сосед: цель и пустое место
    h.unchanged('p1', 'throw-dynamite', h.slot('p3'))
    h.unchanged('p1', 'throw-dynamite', h.slot('p5'))
    // выбор закрыт
    h.act('p1', 'throw-dynamite', h.slot('p2'))
    h.unchanged('p1', 'throw-dynamite', h.slot('p4'))
    assert.equal(doorCardsInDiscard(h), 1)
})

test('«Динамит»: остановка партии закрывает выбор стороны', () => {
    const h = atFour()
    h.door('p1', 'p2')
    h.play('p1', 'dynamite', 'p3')
    h.act('p1', 'abort-game')
    assert.equal(h.common().dynamiteChoice, null)
    assert.equal(h.common().phase, 0)
})

// Запись журнала о броске «Динамита»: карта, кто кинул и сторона — без имени цели.
const throwEntry = (user, side) => ({ card: card('dynamite'), actors: [user], side })

test('«Динамит»: журнал пишет сторону броска — по часовой стрелке (сосед слева) или против (справа), без имени цели', () => {
    for (const direction of DIRECTIONS) {
        for (const [neighbour, side] of [['p2', 'left'], ['p4', 'right']]) {
            const h = atFour(direction)
            h.door('p1', 'p2')
            h.play('p1', 'dynamite', 'p3')
            h.act('p1', 'throw-dynamite', h.slot(neighbour))
            assert.deepEqual(h.newLog(), [throwEntry('p1', side)], `${direction}, через ${neighbour}`)
        }
    }
})

test('«Динамит» без выбора стороны: в журнале одна запись — со стороной наугад', () => {
    for (const direction of DIRECTIONS) {
        const h = atFour(direction)
        h.play('p1', 'dynamite', 'p3')
        assert.deepEqual(h.newLog(), [throwEntry('p1', 'left')], direction)
    }
})

test('«Динамит»: цель — второй только с одной стороны: в журнале эта сторона', () => {
    // При ходе против часовой для p1 игрок p5 — второй справа, p3 — второй слева.
    const far = atPlay({ hands: { p1: ['dynamite', 'topor', 'viski', 'analiz'] }, direction: 'ccw' })
    far.play('p1', 'dynamite', 'p5')
    assert.equal(far.common().dynamiteChoice, null)
    assert.deepEqual(far.newLog(), [throwEntry('p1', 'right')])

    const near = atPlay({ hands: { p1: ['dynamite', 'topor', 'viski', 'analiz'] }, direction: 'ccw' })
    near.play('p1', 'dynamite', 'p3')
    assert.equal(near.common().dynamiteChoice, null)
    assert.deepEqual(near.newLog(), [throwEntry('p1', 'left')])
})

test('Таймер: инициатор не выбрал, куда кинуть «Динамит», — в журнале запись о броске наугад', () => {
    const h = atFour()
    h.door('p1', 'p2')
    h.play('p1', 'dynamite', 'p3')
    h.tick(35000)
    assert.deepEqual(h.newLog(), [throwEntry('p1', 'left')])
    assert.equal(h.hasDoor('p1', 'p2'), false)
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
