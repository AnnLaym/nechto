'use strict'
const { test, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const { createGame, disposeGames, players } = require('../../kit/game.cjs')

afterEach(disposeGames)

const HANDS = {
    p2: ['analiz', 'viski', 'glyadiPoStoronam', 'mimo'],
    p3: ['podozrenie', 'karantin', 'smativayUdochki', 'strah'],
    p4: ['podozrenie', 'karantin', 'smativayUdochki', 'strah'],
}
const DECK = ['podozrenie', 'viski', 'glyadiPoStoronam', 'karantin', 'analiz', 'mimo']
// Партия, в которой ход p1 дошёл до розыгрыша: в руке 5 карт, последняя — взятая только что.
const atPlay = ({ hands = {}, roles, deck = DECK } = {}) => {
    const h = createGame()
    h.table(players(4)).start()
    h.fresh({ hands: { ...HANDS, ...hands }, roles, deck })
    h.toPlay()
    return h
}
const current = (h) => h.userAt(h.common().currentPlayer)
const target = (h) => h.userAt(h.common().target)
const turnsLeft = (h, user) => h.game.room.karantin[h.slot(user)]

test('«Карантин» на соседа: ставится на 2 хода, обмен в этот ход пропускается', () => {
    const h = atPlay({ hands: { p1: ['karantin', 'topor', 'viski', 'analiz'] } })
    h.play('p1', 'karantin', 'p2')
    assert.deepEqual(h.common().karantin, { [h.slot('p2')]: 2 })
    assert.equal(h.discardIds().includes('karantin'), false)
    assert.equal(h.common().phase, 1)
    assert.equal(current(h), 'p2')
})

test('«Карантин»: сосед два своих хода не играет карты, не меняется, а потом карантин снимается и карта возвращается в сброс', () => {
    const h = atPlay({ hands: { p1: ['karantin', 'topor', 'viski', 'analiz'], p2: ['ognemet', 'analiz', 'mimo', 'strah'] } })
    h.play('p1', 'karantin', 'p2')

    h.draw('p2')
    assert.equal(h.hand('p2').length, 5)
    h.unchanged('p2', 'play-card', h.indexOf('p2', 'ognemet'), h.slot('p3'))
    h.drop('p2', 'strah')
    assert.equal(turnsLeft(h, 'p2'), 1)
    assert.equal(h.common().phase, 1)

    h.turn('p2')
    h.draw('p2')
    h.unchanged('p2', 'play-card', h.indexOf('p2', 'ognemet'), h.slot('p3'))
    h.drop('p2', 'mimo')
    assert.equal(turnsLeft(h, 'p2'), undefined, 'карантин снят')
    assert.equal(h.discardIds().includes('karantin'), true)

    // карантина больше нет: карту события снова можно сыграть
    h.turn('p2')
    h.draw('p2')
    h.play('p2', 'ognemet', 'p3')
    assert.equal(h.common().action, 'ognemet')
})

test('«Карантин»: игрок на карантине не бывает целью карт', () => {
    const h = atPlay({ hands: { p1: ['ognemet', 'analiz', 'topor', 'viski'] } })
    h.quarantine('p2')
    h.unchanged('p1', 'play-card', h.indexOf('p1', 'ognemet'), h.slot('p2'))
    h.unchanged('p1', 'play-card', h.indexOf('p1', 'analiz'), h.slot('p2'))
    assert.equal(h.isAlive('p2'), true)
})

test('«Карантин» на себя: действует два следующих своих хода, обмен в текущий ход пропускается', () => {
    const h = atPlay({ hands: { p1: ['karantin', 'topor', 'viski', 'analiz'] } })
    h.play('p1', 'karantin', 'p1')
    assert.equal(turnsLeft(h, 'p1'), 2)
    assert.equal(h.common().phase, 1)
    assert.equal(current(h), 'p2')

    h.turn('p1')
    h.draw('p1')
    h.unchanged('p1', 'play-card', 1, h.slot('p2'))
    h.drop('p1', 'analiz')
    assert.equal(turnsLeft(h, 'p1'), 1)

    h.turn('p1')
    h.draw('p1')
    h.drop('p1', 'topor')
    assert.equal(turnsLeft(h, 'p1'), undefined, 'карантин снят')
    assert.equal(h.discardIds().includes('karantin'), true)
})

test('«Карантин» нельзя поставить на соседа за дверью, на уже сидящего на карантине и на несоседа', () => {
    const h = atPlay({ hands: { p1: ['karantin', 'karantin', 'karantin', 'analiz'] } })
    h.door('p1', 'p2')
    h.unchanged('p1', 'play-card', h.indexOf('p1', 'karantin'), h.slot('p2'))
    h.quarantine('p3')
    h.unchanged('p1', 'play-card', h.indexOf('p1', 'karantin'), h.slot('p3'))
    h.unchanged('p1', 'play-card', h.indexOf('p1', 'karantin'), 5)
})

test('«Заколоченная дверь»: в эту сторону обмена в этот ход нет, «Огнемёт» через неё не действует', () => {
    const h = atPlay({ hands: { p1: ['zakolchennayDver', 'ognemet', 'topor', 'viski'] } })
    h.play('p1', 'zakolchennayDver', 'p2')
    assert.equal(h.hasDoor('p1', 'p2'), true)
    assert.equal(h.common().dveriClient[h.slot('p2')].prev, true)
    assert.equal(h.common().phase, 1)
    assert.equal(current(h), 'p2')

    h.turn('p1')
    h.draw('p1')
    h.unchanged('p1', 'play-card', h.indexOf('p1', 'ognemet'), h.slot('p2'))
    h.drop('p1', 'topor')
    assert.equal(h.common().phase, 1)
    assert.equal(current(h), 'p2')
})

test('«Заколоченная дверь»: дверь с одной стороны не мешает обмену с другой', () => {
    const h = atPlay({ hands: { p1: ['zakolchennayDver', 'ognemet', 'topor', 'viski'] } })
    h.play('p1', 'zakolchennayDver', 'p4')
    assert.equal(h.hasDoor('p4', 'p1'), true)
    assert.equal(h.hasDoor('p1', 'p2'), false)
    assert.equal(h.common().phase, 3)
    assert.equal(target(h), 'p2')
    // а вот сжечь p4 через дверь уже нельзя
    h.turn('p1')
    h.give('p1', ['ognemet', 'topor', 'viski', 'analiz'])
    h.draw('p1')
    h.unchanged('p1', 'play-card', h.indexOf('p1', 'ognemet'), h.slot('p4'))
})

test('«Заколоченная дверь» при обратном ходе: стоит между теми же соседями, «Топор» её сносит', () => {
    const h = atPlay({ hands: { p1: ['zakolchennayDver', 'topor', 'viski', 'analiz'], p2: ['topor', 'analiz', 'mimo', 'strah'] } })
    h.turn('p1', 'ccw')
    h.play('p1', 'zakolchennayDver', 'p2')
    // p2 для p1 теперь сосед позади: дверь видна с его стороны, обмена она не касается
    assert.equal(h.common().dveriClient[h.slot('p2')].prev, true)
    assert.equal(h.hasDoor('p1', 'p2'), true)
    assert.equal(h.hasDoor('p1', 'p4'), false)
    assert.equal(target(h), 'p4')

    h.put('p1', 'analiz')
    h.answer('p4', 'podozrenie')
    h.turn('p2', 'ccw')
    h.draw('p2')
    h.play('p2', 'topor', 'p1')
    assert.equal(h.hasDoor('p1', 'p2'), false)
    assert.equal(h.discardIds().includes('zakolchennayDver'), true)
})
