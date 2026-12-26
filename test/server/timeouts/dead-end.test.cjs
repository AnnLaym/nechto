'use strict'
const { test, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const { createGame, disposeGames, players } = require('../../kit/game.cjs')
const { atPanic } = require('../panic/scenario.cjs')

afterEach(disposeGames)

// Рука, из которой нечего отдать: человек не может расстаться с «Заражением».
const NOTHING_TO_OFFER = [['zarajenie', 0], ['zarajenie', 1]]
const HANDS = { p1: ['soblazn', 'topor', 'viski', 'analiz'], p2: NOTHING_TO_OFFER }

// Партия кончилась непредвиденно: без победителя, с записями «сервер не разобрал ход» и «конец партии».
const endedUnexpectedly = (h) => {
    assert.equal(h.common().phase, 0)
    assert.equal(h.common().winner, null)
    assert.deepEqual(h.common().gameLog.slice(-2).map(entry => entry.action), ['pizdets', 'end-game'])
}
const handsNow = (h) => Object.fromEntries(players(4).map(user => [user, h.hand(user)]))

test('Таймер: «Цепная реакция» — молчуну нечего передать, партия кончается без победителя, карты не переходят', () => {
    for (const [title, p3, roles] of [
        ['человек, в руке одни «Заражения»', NOTHING_TO_OFFER, {}],
        ['Нечто, в руке одна карта «Нечто»', ['nechto'], { nechto: 'p3' }],
    ]) {
        const h = atPanic('tsepnayaReaksia', { hands: { p3 }, roles })
        for (const user of ['p1', 'p2', 'p4']) h.panic(user, { index: 0 })
        const before = handsNow(h)
        h.tick(35000)
        endedUnexpectedly(h)
        assert.deepEqual(handsNow(h), before, title)
    }
})

test('Таймер: в обмене игроку наугад нечего положить — партия кончается без победителя', () => {
    for (const user of ['p1', 'p2']) {
        const h = createGame().table(players(4)).start().fresh()
        h.toExchange()
        if (user === 'p1') h.give('p1', NOTHING_TO_OFFER)
        else {
            h.put('p1', 'topor')
            h.give('p2', NOTHING_TO_OFFER)
        }
        const before = handsNow(h)
        h.tick(35000)
        endedUnexpectedly(h)
        assert.deepEqual(handsNow(h), before, user)
        assert.equal(h.game.room.isObmenReady, false, user)
    }
})

test('Таймер: «Соблазн» и «Давай дружить» — цели нечего ответить, партия кончается без победителя', () => {
    const soblazn = createGame().table(players(4)).start().fresh({ hands: { ...HANDS, p3: NOTHING_TO_OFFER } })
    soblazn.toPlay()
    soblazn.play('p1', 'soblazn', 'p3')
    soblazn.tick(35000)
    assert.equal(soblazn.common().isObmenReady, true)
    const beforeSoblazn = handsNow(soblazn)
    soblazn.tick(35000)
    endedUnexpectedly(soblazn)
    assert.deepEqual(handsNow(soblazn), beforeSoblazn)

    // Целью «Давай дружить» по таймеру становится первый возможный игрок — p2.
    const friend = atPanic('davaiDrujit', { hands: HANDS })
    friend.tick(35000)
    assert.equal(friend.userAt(friend.common().target), 'p2')
    assert.equal(friend.common().isObmenReady, true)
    const beforeFriend = handsNow(friend)
    friend.tick(35000)
    endedUnexpectedly(friend)
    assert.deepEqual(handsNow(friend), beforeFriend)
})

test('Таймер: сбросить и поменять нечего — Нечто с одной картой «Нечто», партия кончается без победителя', () => {
    const drop = createGame().table(players(4)).start()
    drop.fresh({ hands: { p1: ['nechto'] }, roles: { nechto: 'p1' }, deck: [] })
    drop.toPlay()
    assert.deepEqual(drop.hand('p1'), ['nechto'])
    drop.tick(35000)
    endedUnexpectedly(drop)
    assert.deepEqual(drop.hand('p1'), ['nechto'])
    assert.deepEqual(drop.discardIds(), [])

    const blind = atPanic('svidanieVSlepuyu', { hands: { p1: ['nechto'] }, roles: { nechto: 'p1' } })
    const deckBefore = blind.deckIds()
    blind.tick(35000)
    endedUnexpectedly(blind)
    assert.deepEqual(blind.hand('p1'), ['nechto'])
    assert.deepEqual(blind.deckIds(), deckBefore)
})

test('Таймер: ошибка внутри хода по таймеру пишется в лог и не покидает таймер', () => {
    const h = createGame().table(players(4)).start().fresh().allowErrors()
    // Испорченная колода: взятие карты по таймеру падает.
    h.game.state.deck = { length: 1, shift() { throw new Error('колода испорчена') } }
    assert.doesNotThrow(() => h.tick(15000))
    assert.equal(h.errors.includes('колода испорчена'), true, 'ошибка записана в лог платформы')
})
