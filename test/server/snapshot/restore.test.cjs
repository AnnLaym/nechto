'use strict'
const { test, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const { createGame, disposeGames, players, utils } = require('../../kit/game.cjs')

afterEach(disposeGames)

// Снимок в том виде, в каком платформа хранит его у себя.
const snapshotOf = (h) => JSON.parse(JSON.stringify(h.game.getSnapshot()))
// Новая комната с теми же игроками, куда восстановили снимок.
const restoredFrom = (snapshot, settings) => {
    const h = createGame(settings).table(players(4))
    h.game.setSnapshot(snapshot)
    return h
}

test('Снимок: игра, восстановленная из снимка, продолжается — роли, руки, колода и очередь на месте', () => {
    const original = createGame().table(players(4)).start()
    original.fresh({
        hands: { p1: ['ognemet', ['zarajenie', 2], 'topor', 'viski'] },
        roles: { nechto: 'p1', infected: ['p3'] },
        deck: ['strah', 'mimo', 'netUjSpasibo'],
        discard: ['uups'],
    })
    original.toExchange()
    original.quarantine('p4', 1)
    original.door('p3', 'p4')

    const h = restoredFrom(snapshotOf(original))
    assert.equal(h.game.getActivePlayerCount(), 0)
    for (const user of players(4)) h.join(user)
    h.sync()

    assert.equal(h.common().phase, 3)
    assert.equal(h.userAt(h.common().currentPlayer), 'p1')
    assert.equal(h.common().hostId, 'p1')
    for (const user of players(4)) assert.deepEqual(h.hand(user), original.hand(user), user)
    assert.equal(h.isNechto('p1'), true)
    assert.equal(h.isInfected('p3'), true)
    assert.deepEqual(h.deckIds(), ['mimo', 'netUjSpasibo'])
    assert.deepEqual(h.discardIds(), ['uups', 'strah'])
    assert.equal(h.game.room.karantin[h.slot('p4')], 1)
    assert.equal(h.hasDoor('p3', 'p4'), true)
    assert.equal(h.common().hostId, 'p1')

    // партия доигрывается
    h.put('p1', 'topor')
    h.answer('p2', 'analiz')
    assert.equal(h.common().phase, 1)
    assert.equal(h.userAt(h.common().currentPlayer), 'p2')
})

test('Снимок: восстановление посреди розыгрыша — разыгранная карта продолжает ждать ответа', () => {
    const original = createGame().table(players(4)).start()
    original.fresh({ hands: { p1: ['ognemet', 'topor', 'viski', 'analiz'] } })
    original.toPlay()
    original.play('p1', 'ognemet', 'p2')

    const h = restoredFrom(snapshotOf(original))
    for (const user of players(4)) h.join(user)
    h.sync()
    assert.equal(h.common().action, 'ognemet')
    assert.equal(h.userAt(h.common().target), 'p2')
    h.ok('p2')
    assert.equal(h.isAlive('p2'), false)
})

test('Снимок: после восстановления список подключённых пуст, пока игроки не вернулись', () => {
    const original = createGame().table(players(4)).start()
    const h = restoredFrom(snapshotOf(original))
    assert.equal(h.game.getActivePlayerCount(), 0)
    h.join('p3')
    assert.equal(h.game.getActivePlayerCount(), 1)
})

test('Снимок: отметка полученной в обмене карты восстанавливается вместе с партией; следующий обмен — не снова первый', () => {
    const original = createGame().table(players(4)).start()
    original.fresh({ hands: { p2: ['analiz', 'viski', 'glyadiPoStoronam', 'uups'] } })
    original.toExchange()
    original.put('p1', 'analiz')
    original.answer('p2', 'glyadiPoStoronam')
    assert.deepEqual(original.view('p1').receivedCard, { index: 1, exchange: 1 })

    const h = restoredFrom(snapshotOf(original))
    for (const user of players(4)) h.join(user)
    h.sync()
    assert.deepEqual(h.view('p1').receivedCard, { index: 1, exchange: 1 })
    assert.deepEqual(h.view('p2').receivedCard, { index: 2, exchange: 1 })

    // обмены считаются дальше: этот в восстановленной партии — второй, а не снова первый
    h.turn('p1')
    h.toExchange('p1')
    h.put('p1', 'glyadiPoStoronam')
    h.answer('p2', 'uups')
    assert.deepEqual(h.view('p1').receivedCard, { index: 1, exchange: 2 })
    assert.deepEqual(h.view('p2').receivedCard, { index: 3, exchange: 2 })
})

test('Снимок: пустой снимок и снимок другой партии не роняют игру', () => {
    const h = createGame().table(players(3))
    h.game.setSnapshot({})
    assert.equal(h.common().phase, 0)
    const other = createGame().table(players(6)).start()
    h.game.setSnapshot(snapshotOf(other))
    assert.equal(h.game.room.phase, 1)
    assert.equal(Object.keys(h.game.state.playerHand).length, 6)
})

test('Снимок: режим «смерть с трёх «Заражений»» восстанавливается вместе с комнатой; в старом снимке его нет — остаётся режим новой комнаты', () => {
    const original = createGame({ deathFromThreeInfections: false }).table(players(4))
    original.act('p1', 'toggle-death-from-three')
    assert.equal(restoredFrom(snapshotOf(original)).game.room.deathFromThreeInfections, true)

    const old = snapshotOf(original)
    delete old.room.deathFromThreeInfections
    assert.equal(restoredFrom(old, { deathFromThreeInfections: false }).game.room.deathFromThreeInfections, false)
})

test('Снимок: список картинок «Заражения» восстанавливается вместе с комнатой; в старом снимке его нет — игрокам уходят картинки из папки', () => {
    const original = createGame().table(players(4)).start()
    assert.deepEqual(restoredFrom(snapshotOf(original)).game.room.infectionPictures, original.game.room.infectionPictures)

    const old = snapshotOf(original)
    delete old.room.infectionPictures
    const h = restoredFrom(old)
    for (const user of players(4)) h.join(user)
    h.sync()
    assert.deepEqual(h.common().infectionPictures, utils.infectionPictures())
})
