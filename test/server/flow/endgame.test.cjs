'use strict'
const { test, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const { createGame, disposeGames, players } = require('../../kit/game.cjs')

afterEach(disposeGames)

const started = () => createGame().table(players(4)).start()
// Выбывший вне хода: так выглядит игрок, которого убили раньше.
const kill = (h, ...users) => {
    for (const user of users) {
        const slot = h.slot(user)
        delete h.game.state.playerHand[slot]
        h.game.state.umerChelovekom.push(slot)
    }
}
const slotOf = (h, ...users) => users.map(user => h.slot(user))

test('Выбывание: «Огнемёт» — сосед без защиты выбывает, рука уходит в сброс, ходы к нему не переходят', () => {
    const h = started().fresh({ hands: { p1: ['ognemet', 'analiz', 'topor', 'viski'], p2: ['viski', 'uups', 'mimo', 'strah'] } })
    h.toPlay()
    h.play('p1', 'ognemet', 'p2')
    assert.equal(h.common().action, 'ognemet')
    assert.equal(h.userAt(h.common().target), 'p2')
    h.ok('p2')
    assert.deepEqual(h.alive(), ['p1', 'p3', 'p4'])
    assert.equal(h.common().umerSlots.includes(h.slot('p2')), true)
    for (const id of ['viski', 'uups', 'mimo', 'strah']) assert.equal(h.discardIds().includes(id), true, id)
    finishExchange(h)
    assert.equal(h.userAt(h.common().currentPlayer), 'p3')
})

const finishExchange = (h) => {
    h.act('p1', 'vilojit-kartu-na-obmen', 1)
    h.act(h.nextOf('p1'), 'resolve-obmen', 0)
}

test('Выбывание: дверь на месте выбывшего остаётся между его соседями', () => {
    const h = started().fresh({ hands: { p1: ['ognemet', 'analiz', 'topor', 'viski'] } })
    h.door('p2', 'p3')
    h.toPlay()
    h.play('p1', 'ognemet', 'p2')
    h.ok('p2')
    assert.equal(h.hasDoor('p1', 'p3'), true)
    assert.equal(h.common().dveriClient[h.slot('p3')].prev, true)
})

test('Выбывание: человек с 4 картами «Заражение» выбывает, Нечто с 4 картами — нет', () => {
    const four = [['zarajenie', 0], ['zarajenie', 1], ['zarajenie', 2], ['zarajenie', 3]]
    // Ход в обратную сторону: p1 меняется с p4, а p2 с четырьмя «Заражениями» в обмене не участвует.
    const play = (roles) => {
        const h = started().fresh({ hands: { p2: four }, roles, direction: 'ccw' })
        h.toExchange()
        h.put('p1', 'topor')
        h.act(h.nextOf('p1'), 'resolve-obmen', 0)
        return h
    }
    const human = play({})
    assert.equal(human.isAlive('p2'), false)
    assert.deepEqual(human.game.state.umerChelovekom, [human.slot('p2')])
    const nechto = play({ nechto: 'p2' })
    assert.equal(nechto.isAlive('p2'), true)
})

test('Победа Нечто: последний незаражённый заразился — игра окончена', () => {
    const h = started().fresh({
        hands: { p1: ['nechto', ['zarajenie', 3], 'topor', 'viski'] },
        roles: { nechto: 'p1' },
    })
    kill(h, 'p3', 'p4')
    h.toExchange()
    h.put('p1', 'zarajenie')
    h.answer('p2', 'analiz')
    assert.equal(h.common().phase, 0)
    assert.equal(h.common().winner, 'nechto and team')
})

test('Победа людей: Нечто убито «Огнемётом»', () => {
    const h = started().fresh({ hands: { p1: ['ognemet', 'analiz', 'topor', 'viski'] }, roles: { nechto: 'p2' } })
    h.toPlay()
    h.play('p1', 'ognemet', 'p2')
    h.ok('p2')
    assert.equal(h.common().phase, 0)
    assert.equal(h.common().winner, 'ebanati')
})

test('Без победителя: остался один игрок, а Нечто в игре не появилось', () => {
    const h = started().fresh({ hands: { p1: ['ognemet', 'analiz', 'topor', 'viski'] }, roles: {} })
    kill(h, 'p3', 'p4')
    h.toPlay()
    h.play('p1', 'ognemet', 'p2')
    h.ok('p2')
    assert.equal(h.common().phase, 0)
    assert.equal(h.common().winner, null)
    assert.deepEqual(h.alive(), ['p1'])
})

test('Конец партии: новые ходы не принимаются', () => {
    const h = started().fresh({ hands: { p1: ['ognemet', 'analiz', 'topor', 'viski'] }, roles: { nechto: 'p2' } })
    h.toPlay()
    h.play('p1', 'ognemet', 'p2')
    h.ok('p2')
    h.unchanged('p3', 'grab-card')
    h.unchanged('p3', 'drop-card', 0)
    assert.equal(h.common().phase, 0)
})

test('Конец партии: итоги верны — кто выжил человеком, кто умер заражённым, кто человеком', () => {
    const hand = ['ognemet', 'analiz', 'topor', 'viski']
    const h = started().fresh({
        hands: { p1: hand },
        roles: { nechto: 'p2', infected: ['p4'] },
        deck: Array(9).fill('podozrenie'),
    })
    // Сжигать можно только соседей: сначала p4, потом p3, потом Нечто.
    const burn = (victim) => {
        h.give('p1', hand)
        h.draw('p1')
        h.play('p1', 'ognemet', victim)
        h.ok(victim)
        h.act('p1', 'vilojit-kartu-na-obmen', 1)
        h.act(h.nextOf('p1'), 'resolve-obmen', 0)
    }
    burn('p4')
    h.turn('p1')
    burn('p3')
    h.turn('p1')
    burn('p2')
    assert.equal(h.common().winner, 'ebanati')
    assert.deepEqual(h.common().survivors, slotOf(h, 'p1'))
    assert.deepEqual(h.view('p1').umerZarajennim, slotOf(h, 'p4'))
    assert.deepEqual(h.view('p1').umerChelovekom, slotOf(h, 'p3'))
})
