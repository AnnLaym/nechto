'use strict'
const { test, describe, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const { createGame, disposeGames, players } = require('../../kit/game.cjs')
const { atPanic } = require('../panic/scenario.cjs')

afterEach(disposeGames)

const started = () => createGame().table(players(4)).start()
const current = (h) => h.userAt(h.common().currentPlayer)

test('Пересадка: игрок забирает с собой руку и роль, цвет сохраняется', () => {
    const h = started().fresh({ hands: { p1: ['smativayUdochki', 'topor', 'viski', 'analiz'] }, roles: { infected: ['p1'] } })
    const hand = ['topor', 'viski', 'analiz', 'strah']
    h.toPlay()
    h.play('p1', 'smativayUdochki', 'p3')
    h.ok('p3')
    assert.equal(h.slot('p1'), 2)
    assert.equal(h.slot('p3'), 0)
    assert.deepEqual(h.hand('p1'), hand)
    assert.equal(h.isInfected('p1'), true)
    assert.equal(h.isInfected('p3'), false)
    assert.equal(h.common().startSlotColor.p1, 0)
    assert.equal(h.common().startSlotColor.p3, 2)
    // цвета мест поехали вместе с игроками: p3 привёз коричневый на место 0, p1 — розовый на место 2
    assert.deepEqual(h.common().slotColors.slice(0, 4), [2, 1, 0, 3])
})

test('Пересадка: следующий ход считается от нового места', () => {
    const h = started().fresh({ hands: { p1: ['smativayUdochki', 'topor', 'viski', 'analiz'] } })
    h.toPlay()
    h.play('p1', 'smativayUdochki', 'p3')
    h.ok('p3')
    assert.equal(current(h), 'p1')
    // на новом месте соседом по ходу стал p4
    assert.equal(h.userAt(h.common().target), 'p4')
    h.put('p1', 'topor')
    h.answer('p4', 'podozrenie')
    assert.equal(current(h), 'p4')
})

test('Пересадка: отметка полученной в обмене карты едет вместе с игроком', () => {
    const h = started().fresh({
        hands: { p1: ['smativayUdochki', 'topor', 'viski', 'analiz'], p2: ['analiz', 'viski', 'glyadiPoStoronam', 'uups'] },
    })
    h.toExchange()
    h.put('p1', 'topor')
    h.answer('p2', 'uups')
    assert.deepEqual(h.view('p1').receivedCard, { index: 1, exchange: 1 })
    assert.equal(h.view('p3').receivedCard, null)
    // p3 получил карту в обмене раньше: отметка задаётся напрямую, как руки и роли; игроку состояние уходит при входе
    h.game.state.receivedCard[h.slot('p3')] = { index: 3, exchange: 2 }
    h.join('p3')
    assert.deepEqual(h.view('p3').receivedCard, { index: 3, exchange: 2 })

    // следующий ход p1: пересаживается на место p3
    h.turn('p1')
    h.toPlay()
    h.play('p1', 'smativayUdochki', 'p3')
    h.ok('p3')
    assert.equal(h.slot('p1'), 2)
    assert.equal(h.slot('p3'), 0)
    // после пересадки сразу начался обмен ходящего: p1 на новом месте снова выбирает карту — его отметка не видна.
    // p3 в этом обмене не участвует: на месте p1 подсвечена его же карта, а не карта p1
    assert.equal(h.view('p1').receivedCard, null)
    assert.deepEqual(h.view('p3').receivedCard, { index: 3, exchange: 2 })
})

test('Пересадка: дверь остаётся между местами и с игроком не переезжает', () => {
    // «Убирайся прочь» пересаживает через дверь — она дверей не считает
    const h = atPanic('ubiraysyaProch')
    h.door('p1', 'p2')
    h.panic('p1', { target: 'p2' })
    assert.equal(h.slot('p1'), 1)
    assert.equal(h.slot('p2'), 0)
    assert.equal(h.hasDoor('p2', 'p1'), true)
    assert.equal(h.hasDoor('p1', 'p3'), false)
})

// Цвет игрока — место, где он начал партию: после пересадки плашка остаётся своего цвета, а цвет места едет вместе с ним.
// Он нужен только самой партии. В лобби стул красит его позиция, поэтому с концом партии цвета сбрасываются: иначе после
// партии стулья стоят с цветами её старта, и пересадка в лобби цвет плашки не меняет.
describe('Цвет игрока после конца партии', () => {
    const colors = (h) => Object.fromEntries(players(4).map((user) => [user, h.common().startSlotColor[user]]))
    const noColors = { p1: undefined, p2: undefined, p3: undefined, p4: undefined }
    const seatColors = (h) => h.common().slotColors.slice(0, 4)

    test('партия прервана: в лобби стул красит позиция игрока, пересадка цвет не приносит', () => {
        const h = started().fresh({ hands: { p1: ['smativayUdochki', 'topor', 'viski', 'analiz'] } })
        h.toPlay()
        h.play('p1', 'smativayUdochki', 'p3')
        h.ok('p3')
        assert.equal(h.slot('p1'), 2)
        assert.equal(h.common().startSlotColor.p1, 0)
        h.act('p1', 'abort-game')
        assert.equal(h.phase(), 0)
        assert.deepEqual(colors(h), noColors)
        assert.deepEqual(h.common().slotColors, [])
        h.act('p1', 'toggle-lock')
        h.seat('p1', 5)
        h.act('p1', 'shuffle-players')
        assert.deepEqual(colors(h), noColors)
        assert.deepEqual(h.common().slotColors, [])
        // новая партия: цвет игрока — снова место, где он начал её, цвета мест — по местам
        h.start()
        assert.deepEqual(colors(h), { p1: h.slot('p1'), p2: h.slot('p2'), p3: h.slot('p3'), p4: h.slot('p4') })
        assert.deepEqual(seatColors(h), [0, 1, 2, 3])
    })

    test('игрок пересел и встал из-за стола: его пустой стул остаётся его цвета до конца партии', () => {
        const h = started().fresh({ hands: { p1: ['smativayUdochki', 'topor', 'viski', 'analiz'] } })
        h.toPlay()
        h.play('p1', 'smativayUdochki', 'p3')
        h.ok('p3')
        // p1 (розовый) переехал на место 2: место 2 теперь розовое, место 0 — коричневое, цвета p3
        assert.deepEqual(seatColors(h), [2, 1, 0, 3])
        // хост снял замок мест, и p1 встал в зрители: партия продолжает ходить по его месту
        h.act('p1', 'toggle-lock')
        h.act('p1', 'spectators-join')
        assert.equal(h.userAt(2), null)
        assert.deepEqual(seatColors(h), [2, 1, 0, 3])
        // сел обратно — на тот же цвет
        h.seat('p1', 2)
        assert.equal(h.userAt(2), 'p1')
        assert.deepEqual(seatColors(h), [2, 1, 0, 3])
        h.act('p1', 'abort-game')
        assert.equal(h.phase(), 0)
        assert.deepEqual(h.common().slotColors, [])
        assert.deepEqual(colors(h), noColors)
    })

    test('партия сыграна до конца: в лобби стул красит позиция игрока', () => {
        const h = started().fresh({ hands: { p1: ['ognemet', 'analiz', 'topor', 'viski'] }, roles: { nechto: 'p2' } })
        h.toPlay()
        h.play('p1', 'ognemet', 'p2')
        h.ok('p2')
        assert.equal(h.common().winner, 'ebanati')
        assert.deepEqual(colors(h), noColors)
        assert.deepEqual(h.common().slotColors, [])
    })
})
