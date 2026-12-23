'use strict'
const { test, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const { createGame, disposeGames, players } = require('../../kit/game.cjs')
const { atPanic } = require('../panic/scenario.cjs')

afterEach(disposeGames)

const started = () => createGame().table(players(4)).start()
// Партия, в которой ход p1 дошёл до обмена.
const atExchange = () => started().fresh().toExchange()
// Партия, в которой ход p1 дошёл до розыгрыша.
const atPlay = () => started().fresh({ hands: { p1: ['analiz', 'soblazn', 'topor', 'viski'] } }).toPlay()
// В руке пять карт, но выбирать можно только первые четыре.
const BAD_INDEXES = [-1, 4, 5, 99, 1.5, '0', '1', null, undefined, {}, NaN]
// В фазе розыгрыша пятое место действительно доступно.
const BAD_INDEXES_IN_PLAY = BAD_INDEXES.filter(index => index !== 4)
const BAD_TARGETS = [-1, 12, 99, 'x', {}, NaN]
const kill = (h, ...users) => {
    for (const user of users) {
        const slot = h.slot(user)
        delete h.game.state.playerHand[slot]
        h.game.state.umerChelovekom.push(slot)
    }
}

test('Край: неверный номер карты не меняет состояние ни в одной команде', () => {
    for (const index of BAD_INDEXES) {
        const h = atExchange()
        h.unchanged('p1', 'vilojit-kartu-na-obmen', index)
        h.put('p1', 'topor')
        h.unchanged('p2', 'resolve-obmen', index)
        h.put('p1', 'topor')
        h.unchanged('p2', 'resolve-action', index)
        assert.equal(h.common().phase, 3)
    }
    for (const index of BAD_INDEXES_IN_PLAY) {
        const h = atPlay()
        h.unchanged('p1', 'drop-card', index)
        h.unchanged('p1', 'play-card', index, h.slot('p2'))
        h.unchanged('p1', 'resolve-action', index)
        assert.equal(h.common().phase, 2)
        assert.equal(h.hand('p1').length, 5)
    }
})

test('Край: пятое место в руке там, где разрешены только четыре, не выбирается', () => {
    const h = atExchange()
    h.give('p1', ['analiz', 'topor', 'viski', 'strah', 'mimo'])
    h.unchanged('p1', 'vilojit-kartu-na-obmen', 4)
    h.act('p1', 'vilojit-kartu-na-obmen', 3)
    h.unchanged('p2', 'resolve-obmen', 4)
    h.act('p2', 'resolve-obmen', 3)
    assert.equal(h.common().phase, 1)
    assert.equal(h.hand('p1').includes('mimo'), true)
})

test('Край: неверная цель отклоняется', () => {
    for (const target of BAD_TARGETS) {
        const h = atPlay()
        h.unchanged('p1', 'play-card', h.indexOf('p1', 'analiz'), target)
        h.unchanged('p1', 'play-card', h.indexOf('p1', 'soblazn'), target)
    }
    for (const target of BAD_TARGETS) {
        const h = atPanic('ubiraysyaProch')
        h.act('p1', 'panic-action', target, null, null, null, null)
        assert.equal(h.slot('p1'), 0)
    }
})

test('Край: сесть можно только на настоящий свободный слот', () => {
    const h = createGame().table(players(4))
    h.join('p5')
    for (const slot of [-1, 12, 'x', null, undefined, {}, NaN]) h.unchanged('p5', 'players-join', slot)
    h.unchanged('p5', 'players-join', 0)
    h.unchanged('p1', 'players-join', 0)
    h.act('p5', 'players-join', 4)
    assert.equal(h.common().playerSlots[4], 'p5')
})

test('Край: команды с недостающими и лишними аргументами', () => {
    const h = atPlay()
    h.unchanged('p1', 'play-card')
    h.unchanged('p1', 'drop-card')
    h.unchanged('p1', 'resolve-action')
    h.act('p1', 'play-card', h.indexOf('p1', 'analiz'), h.slot('p2'), 'лишний', 5, null)
    assert.equal(h.common().action, 'analiz')
    h.ok('p1', 'лишний')
    assert.equal(h.common().phase, 3)
})

test('Край: неизвестное событие и пустое имя события игнорируются', () => {
    const h = atPlay()
    h.unchanged('p1', 'nonsense')
    h.unchanged('p1', '')
    h.unchanged('p1', undefined)
    h.unchanged('p1', '__proto__')
    h.unchanged('p1', 'constructor')
})

test('Край: команда от несуществующего пользователя, зрителя и выбывшего не меняет состояние', () => {
    const h = atExchange()
    h.watch('p5')
    for (const user of ['ghost', 'p5', 'p3']) {
        h.unchanged(user, 'grab-card')
        h.unchanged(user, 'drop-card', 0)
        h.unchanged(user, 'play-card', 0, 0)
        h.unchanged(user, 'vilojit-kartu-na-obmen', 0)
        h.unchanged(user, 'resolve-obmen', 0)
        h.unchanged(user, 'resolve-action', 0)
        h.unchanged(user, 'resolve-soblazn', 0)
        h.unchanged(user, 'resolve-pass-action')
        h.unchanged(user, 'panic-action', 0, 0, 0, 0, 0)
        h.unchanged(user, 'start-game')
        h.unchanged(user, 'toggle-lock')
        h.unchanged(user, 'give-host', 'p1')
    }
    kill(h, 'p2')
    h.unchanged('p2', 'grab-card')
    h.unchanged('p2', 'drop-card', 0)
    h.unchanged('p2', 'play-card', 0, 1)
})

test('Край: «Панику» без выбора запускает только тот, кто её вытянул', () => {
    for (const panic of ['iViEtoNazivaeteVecherinkoy', 'starieVerevki', 'triChetyre']) {
        const h = atPanic(panic)
        h.unchanged('p3', 'panic-action')
        assert.equal(h.common().currentPanika.id, panic)
    }
})

test('Край: после неверного ввода обычный ход проходит', () => {
    const h = atExchange()
    for (const index of BAD_INDEXES) h.act('p1', 'vilojit-kartu-na-obmen', index)
    h.act('p1', 'vilojit-kartu-na-obmen', 0)
    for (const index of BAD_INDEXES) h.act('p2', 'resolve-obmen', index)
    h.act('p2', 'resolve-obmen', 0)
    assert.equal(h.common().phase, 1)
    assert.equal(h.userAt(h.common().currentPlayer), 'p2')
})

test('Край: несколько партий подряд в одной комнате', () => {
    const h = started()
    h.act('p1', 'abort-game')
    h.act('p1', 'abort-game')
    h.unchanged('p1', 'abort-game')
    h.act('p1', 'start-game')
    h.unchanged('p1', 'start-game')
    assert.equal(h.common().phase, 1)
    for (const user of players(4)) assert.equal(h.hand(user).length, 4)
    assert.equal(Object.keys(h.game.state.playerHand).length, 4)
    // третья партия — тоже полноценная
    h.act('p1', 'abort-game')
    h.act('p1', 'start-game')
    for (const user of players(4)) assert.equal(h.hand(user).length, 4)
})
