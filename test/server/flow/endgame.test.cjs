'use strict'
const { test, describe, afterEach } = require('node:test')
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

describe('Выбывание от «Заражения»', () => {
    const z = (number) => ['zarajenie', number]
    // Ход в обратную сторону: p1 меняется с p4, а p2 с «Заражениями» в обмене не участвует.
    const play = (roles, hand) => {
        const h = started().fresh({ hands: { p2: hand }, roles, direction: 'ccw' })
        h.toExchange()
        h.put('p1', 'topor')
        h.act(h.nextOf('p1'), 'resolve-obmen', 0)
        return h
    }

    test('три карты «Заражение» в руке убивают всех, кроме Нечто; две не убивают', () => {
        assert.equal(play({}, [z(0), z(1)]).isAlive('p2'), true, 'две карты не смертельны')

        const human = play({}, [z(0), z(1), z(2)])
        assert.equal(human.isAlive('p2'), false)
        assert.deepEqual(human.game.state.umerChelovekom, [human.slot('p2')])

        const nechto = play({ nechto: 'p2' }, [z(0), z(1), z(2), z(3)])
        assert.equal(nechto.isAlive('p2'), true, 'Нечто не выбывает')
    })

    test('игрок, набравший три «Заражения» в свой ход, пропускает обмен и выбывает в конце хода', () => {
        const h = started().fresh({ hands: { p1: [z(0), z(1), 'topor', 'viski'], p2: ['analiz', 'strah', 'mimo', 'karantin'] }, deck: [z(2)] })
        h.toPlay()
        assert.equal(h.isAlive('p1'), true, 'три карты в руке во время розыгрыша ещё не убивают')
        h.drop('p1', 'topor')
        assert.equal(h.isAlive('p1'), false)
        assert.deepEqual(h.hand('p2'), ['analiz', 'strah', 'mimo', 'karantin'], 'обмена не было')
        assert.equal(h.common().phase, 1)
        assert.equal(h.userAt(h.common().currentPlayer), 'p2')
    })

    test('заражённый, получивший от Нечто третью карту «Заражение», выбывает как заражённый', () => {
        const h = started().fresh({ hands: { p1: [z(0), z(1), 'topor', 'viski'], p2: [z(0), 'analiz', 'strah', 'mimo'] }, roles: { nechto: 'p1', infected: ['p2'] } })
        h.toExchange()
        h.put('p1', 'zarajenie')
        h.answer('p2', 'analiz')
        assert.equal(h.isAlive('p2'), true, 'две карты не убивают')

        h.turn('p1')
        h.give('p1', [z(2), z(3), 'topor', 'viski'])
        h.toExchange()
        h.put('p1', 'zarajenie')
        h.answer('p2', 'strah')
        assert.equal(h.isAlive('p2'), false)
        assert.deepEqual(h.game.state.umerZarajennim, [h.slot('p2')])
        assert.equal(h.common().phase, 1, 'партия продолжается')
    })

    test('Нечто с тремя «Заражениями» в руке не выбывает и не теряет обмен', () => {
        const h = started().fresh({ hands: { p1: [z(0), z(1), z(2), 'topor'] }, roles: { nechto: 'p1' } })
        const neighbour = h.nextOf('p1')
        h.toExchange()
        h.put('p1', 'zarajenie')
        h.answer(neighbour, 'analiz')
        assert.equal(h.isAlive('p1'), true)
        assert.equal(h.isInfected(neighbour), true, 'обмен прошёл: сосед получил «Заражение» от Нечто')
    })

    test('обмен: цель, не бывшая заражённой, получила от Нечто третью карту «Заражение» — заражается и выбывает', () => {
        const h = started().fresh({ hands: { p1: [z(0), 'analiz', 'topor', 'viski'], p2: [z(1), z(2), 'strah', 'mimo'] }, roles: { nechto: 'p1' } })
        const neighbour = h.nextOf('p1')
        h.toExchange()
        h.put('p1', 'zarajenie')
        h.answer(neighbour, 'strah')
        assert.equal(h.isAlive(neighbour), false)
        assert.deepEqual(h.game.state.umerZarajennim, [h.slot(neighbour)])
        assert.deepEqual(h.alive(), ['p1', 'p3', 'p4'])
        assert.equal(h.userAt(h.common().currentPlayer), 'p3')
    })

    test('обмен: ходящий, получивший от Нечто третью карту «Заражение», выбывает, ход уходит следующему', () => {
        const h = started().fresh({ hands: { p1: [z(0), z(1), 'topor', 'viski'], p2: [z(2), 'analiz', 'strah', 'mimo'] }, roles: { nechto: 'p2' } })
        h.toExchange()
        h.put('p1', 'topor')
        h.answer('p2', 'zarajenie')
        assert.equal(h.isAlive('p1'), false)
        assert.deepEqual(h.game.state.umerZarajennim, [h.slot('p1')])
        assert.deepEqual(h.alive(), ['p2', 'p3', 'p4'])
        assert.equal(h.userAt(h.common().currentPlayer), 'p2')
    })

    test('Нечто с четырьмя «Заражениями» в руке не выбывает', () => {
        const h = started().fresh({ hands: { p1: [z(0), z(1), z(2), z(3)], p2: [z(4), z(5), 'analiz', 'strah'] }, roles: { nechto: 'p1', infected: ['p2'] } })
        h.toExchange()
        h.put('p1', 'zarajenie')
        h.answer('p2', 'zarajenie')
        assert.equal(h.hand('p1').filter(id => id === 'zarajenie').length, 4)
        assert.equal(h.isAlive('p1'), true)
        assert.equal(h.common().phase, 1, 'партия продолжается')
    })

    test('третью «Заражение» из колоды можно сбросить: игрок жив и допущен до обмена', () => {
        const h = started().fresh({ hands: { p1: [z(0), z(1), 'topor', 'viski'] }, deck: [z(2), 'podozrenie', 'analiz', 'topor', 'viski', 'karantin'] })
        h.toPlay()
        assert.deepEqual(h.hand('p1'), ['zarajenie', 'zarajenie', 'topor', 'viski', 'zarajenie'])
        assert.equal(h.isAlive('p1'), true, 'во время своего хода с тремя картами ещё жив')
        h.act('p1', 'drop-card', 4)
        assert.deepEqual(h.hand('p1'), ['zarajenie', 'zarajenie', 'topor', 'viski'])
        assert.equal(h.common().phase, 3, 'допущен до обмена')
        h.put('p1', 'topor')
        h.answer(h.nextOf('p1'), 'analiz')
        assert.equal(h.isAlive('p1'), true)
    })

    test('третью «Заражение» из «Упорства» можно сбросить: заражённый игрок жив и допущен до обмена', () => {
        const h = started().fresh({ hands: { p1: [z(0), z(1), 'topor', 'uporstvo'] }, roles: { infected: ['p1'] }, deck: ['karantin', z(2), 'podozrenie', 'analiz', 'topor', 'viski'] })
        h.toPlay()
        h.play('p1', 'uporstvo')
        h.choose('p1', 0)
        assert.deepEqual(h.hand('p1'), ['zarajenie', 'zarajenie', 'topor', 'karantin', 'zarajenie'])
        assert.equal(h.isAlive('p1'), true, 'во время своего хода с тремя картами ещё жив')
        h.act('p1', 'drop-card', 4)
        assert.deepEqual(h.hand('p1'), ['zarajenie', 'zarajenie', 'topor', 'karantin'])
        assert.equal(h.common().phase, 3, 'допущен до обмена')
        h.put('p1', 'topor')
        h.answer(h.nextOf('p1'), 'analiz')
        assert.equal(h.isAlive('p1'), true)
    })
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
