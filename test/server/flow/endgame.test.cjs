'use strict'
const { test, describe, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const { createGame, disposeGames, players, infections, withInfections, LETHAL_INFECTIONS_VARIANTS } = require('../../kit/game.cjs')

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
    // Смертельное число карт зависит от режима комнаты, а его исходное значение — от настройки модуля.
    // Оба варианта прогоняются одними тестами; режим, включённый хостом, проверен отдельным тестом ниже.
    for (const { deathFromThreeInfections, lethal, cards, fewer } of LETHAL_INFECTIONS_VARIANTS) {
        const flag = deathFromThreeInfections ? 'фичафлаг включён' : 'фичафлаг выключен'

        describe(`смерть с ${cards} карт (${flag})`, () => {
            const start = () => createGame({ deathFromThreeInfections }).table(players(4)).start()
            const infectionCount = (h, user) => h.hand(user).filter(id => id === 'zarajenie').length
            // Ход в обратную сторону: p1 меняется с p4, а p2 с «Заражениями» в обмене не участвует.
            const play = (roles, hand) => {
                const h = start().fresh({ hands: { p2: hand }, roles, direction: 'ccw' })
                h.toExchange()
                h.put('p1', 'topor')
                h.act(h.nextOf('p1'), 'resolve-obmen', 0)
                return h
            }

            test(`${cards} карты «Заражение» в руке убивают всех, кроме Нечто; ${fewer} не убивают`, () => {
                assert.equal(play({}, infections(lethal - 1)).isAlive('p2'), true, `${fewer} карты не смертельны`)

                const human = play({}, infections(lethal))
                assert.equal(human.isAlive('p2'), false)
                assert.deepEqual(human.game.state.umerChelovekom, [human.slot('p2')])

                const nechto = play({ nechto: 'p2' }, infections(lethal + 1))
                assert.equal(nechto.isAlive('p2'), true, 'Нечто не выбывает')
            })

            test('игрок, набравший смертельное число карт в свой ход, пропускает обмен и выбывает в конце хода', () => {
                // В руке на одну «Заражение» меньше смертельного числа, недостающая приходит из колоды.
                const neighbourHand = ['analiz', 'strah', 'mimo', 'karantin']
                const h = start().fresh({ hands: { p1: withInfections(lethal - 1, 'topor'), p2: neighbourHand }, deck: [['zarajenie', lethal - 1]] })
                h.toPlay()
                assert.equal(h.isAlive('p1'), true, 'смертельное число карт во время розыгрыша ещё не убивает')
                h.drop('p1', 'topor')
                assert.equal(h.isAlive('p1'), false)
                assert.deepEqual(h.hand('p2'), neighbourHand, 'обмена не было')
                assert.equal(h.common().phase, 1)
                assert.equal(h.userAt(h.common().currentPlayer), 'p2')
            })

            test('заражённый, получивший от Нечто смертельную карту «Заражение», выбывает как заражённый', () => {
                // У цели на две карты меньше смертельного числа: первый обмен даёт одну, второй доводит до смертельного.
                const h = start().fresh({
                    hands: { p1: [['zarajenie', 0], ['zarajenie', 1], 'topor', 'viski'], p2: withInfections(lethal - 2, 'analiz', 'strah') },
                    roles: { nechto: 'p1', infected: ['p2'] },
                })
                h.toExchange()
                h.put('p1', 'zarajenie')
                h.answer('p2', 'analiz')
                assert.equal(h.isAlive('p2'), true, 'на одну карту меньше — не убивает')

                h.turn('p1')
                h.give('p1', [['zarajenie', 2], ['zarajenie', 3], 'topor', 'viski'])
                h.toExchange()
                h.put('p1', 'zarajenie')
                h.answer('p2', 'strah')
                assert.equal(h.isAlive('p2'), false)
                assert.deepEqual(h.game.state.umerZarajennim, [h.slot('p2')])
                assert.equal(h.common().phase, 1, 'партия продолжается')
            })

            test('Нечто не выбывает ни с каким числом карт «Заражение» и обмен не теряет', () => {
                const neighbour = 'p2'
                const h = start().fresh({
                    hands: { p1: infections(4), p2: [['zarajenie', 4], ['zarajenie', 5], 'analiz', 'strah'] },
                    roles: { nechto: 'p1', infected: ['p2'] },
                    deck: [['zarajenie', 6], 'podozrenie', 'analiz', 'topor', 'viski', 'karantin'],
                })
                h.draw('p1')
                assert.equal(infectionCount(h, 'p1'), 5)
                assert.equal(h.isAlive('p1'), true, 'пять карт в руке во время хода')
                h.act('p1', 'drop-card', 4)
                assert.equal(h.common().phase, 3, 'допущен до обмена')
                h.put('p1', 'zarajenie')
                h.answer(neighbour, 'zarajenie')
                assert.equal(infectionCount(h, 'p1'), 4)
                assert.equal(h.isAlive('p1'), true)
                assert.equal(h.common().phase, 1, 'партия продолжается')
            })

            test('обмен: цель, не бывшая заражённой, получила от Нечто смертельную карту «Заражение» — заражается и выбывает', () => {
                const h = start().fresh({ hands: { p1: [['zarajenie', 0], 'analiz', 'topor', 'viski'], p2: withInfections(lethal - 1, 'strah') }, roles: { nechto: 'p1' } })
                const neighbour = h.nextOf('p1')
                h.toExchange()
                h.put('p1', 'zarajenie')
                h.answer(neighbour, 'strah')
                assert.equal(h.isAlive(neighbour), false)
                assert.deepEqual(h.game.state.umerZarajennim, [h.slot(neighbour)])
                assert.deepEqual(h.alive(), ['p1', 'p3', 'p4'])
                assert.equal(h.userAt(h.common().currentPlayer), 'p3')
            })

            test('обмен: ходящий, получивший от Нечто смертельную карту «Заражение», выбывает, ход уходит следующему', () => {
                const h = start().fresh({ hands: { p1: withInfections(lethal - 1, 'topor'), p2: [['zarajenie', 5], 'analiz', 'strah', 'mimo'] }, roles: { nechto: 'p2' } })
                h.toExchange()
                h.put('p1', 'topor')
                h.answer('p2', 'zarajenie')
                assert.equal(h.isAlive('p1'), false)
                assert.deepEqual(h.game.state.umerZarajennim, [h.slot('p1')])
                assert.deepEqual(h.alive(), ['p2', 'p3', 'p4'])
                assert.equal(h.userAt(h.common().currentPlayer), 'p2')
            })

            test('смертельную карту «Заражение» из колоды можно сбросить: игрок жив и допущен до обмена', () => {
                const h = start().fresh({ hands: { p1: withInfections(lethal - 1, 'topor') }, deck: [['zarajenie', lethal - 1], 'podozrenie', 'analiz', 'topor', 'viski', 'karantin'] })
                h.toPlay()
                assert.equal(infectionCount(h, 'p1'), lethal)
                assert.equal(h.isAlive('p1'), true, 'во время своего хода со смертельным числом карт ещё жив')
                h.act('p1', 'drop-card', 4)
                assert.equal(infectionCount(h, 'p1'), lethal - 1)
                assert.equal(h.common().phase, 3, 'допущен до обмена')
                h.put('p1', 'topor')
                h.answer(h.nextOf('p1'), 'analiz')
                assert.equal(h.isAlive('p1'), true)
            })

            test('смертельную карту «Заражение» из «Упорства» можно сбросить: заражённый игрок жив и допущен до обмена', () => {
                const h = start().fresh({
                    hands: { p1: withInfections(lethal - 1, 'uporstvo') },
                    roles: { infected: ['p1'] },
                    deck: ['karantin', ['zarajenie', lethal - 1], 'podozrenie', 'analiz', 'topor', 'viski'],
                })
                h.toPlay()
                h.play('p1', 'uporstvo')
                h.choose('p1', 0)
                assert.equal(infectionCount(h, 'p1'), lethal)
                assert.equal(h.isAlive('p1'), true, 'во время своего хода со смертельным числом карт ещё жив')
                h.act('p1', 'drop-card', 4)
                assert.equal(infectionCount(h, 'p1'), lethal - 1)
                assert.equal(h.common().phase, 3, 'допущен до обмена')
                h.put('p1', 'karantin')
                h.answer(h.nextOf('p1'), 'analiz')
                assert.equal(h.isAlive('p1'), true)
            })
        })
    }
})

// Ход до конца обмена: p1 меняется с p4, а p2 с тремя «Заражениями» в обмене не участвует.
const threeInfectionsTurn = (h) => {
    h.fresh({ hands: { p2: withInfections(3) }, roles: { infected: ['p2'] }, direction: 'ccw' })
    h.toExchange()
    h.put('p1', 'topor')
    h.act(h.nextOf('p1'), 'resolve-obmen', 0)
    return h
}

test('Смерть с трёх «Заражений»: режим, включённый хостом, действует в партии; выключенный — три карты не убивают', () => {
    // Обе комнаты создаются с выключенным режимом: настройка модуля на тест не влияет.
    const off = threeInfectionsTurn(createGame({ deathFromThreeInfections: false }).table(players(4)).start())
    assert.equal(off.isAlive('p2'), true)

    const on = createGame({ deathFromThreeInfections: false }).table(players(4))
    on.act('p1', 'toggle-death-from-three')
    on.start()
    threeInfectionsTurn(on)
    assert.equal(on.isAlive('p2'), false)
    assert.deepEqual(on.game.state.umerZarajennim, [on.slot('p2')])
    assert.equal(on.common().phase, 1, 'партия продолжается')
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
