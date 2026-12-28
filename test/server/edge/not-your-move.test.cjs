'use strict'
const { test, describe, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const { createGame, disposeGames, players } = require('../../kit/game.cjs')
const { atPanic } = require('../panic/scenario.cjs')

afterEach(disposeGames)

const started = () => createGame().table(players(4)).start()
const kill = (h, ...users) => {
    for (const user of users) {
        const slot = h.slot(user)
        delete h.game.state.playerHand[slot]
        h.game.state.umerChelovekom.push(slot)
    }
}
const FOUR = { index: 0, index1: 1, index2: 2, index3: 3 }

describe('Команды не из своей фазы', () => {
    // Партия, в которой ход p1 дошёл до розыгрыша.
  const atPlay = () => createGame().table(players(4)).start().fresh({ hands: { p1: ['karantin', 'topor', 'viski', 'analiz'] } }).toPlay()

    test('в розыгрыше нельзя ответить на обмен, в обмене нельзя сыграть или сбросить карту', () => {
        const h = atPlay()
        h.unchanged('p2', 'resolve-obmen', 0)
        h.act('p1', 'drop-card', 4)
        assert.equal(h.common().phase, 3)
        h.unchanged('p1', 'play-card', 0, h.slot('p2'))
        h.unchanged('p1', 'drop-card', 0)
    })

    test('положить карту на обмен можно только в фазе обмена', () => {
        const h = atPlay()
        const before = h.digest()
        h.act('p1', 'vilojit-kartu-na-obmen', 0)
        assert.equal(h.digest(), before, 'в фазе розыгрыша команда не должна ничего менять')
    })
})

describe('«Время признаний»', () => {
    test('повторный показ в свой ход ничего не меняет', () => {
        const h = atPanic('vremyaPriznaniy')
        h.panic('p1')
        h.panic('p1', FOUR)
        const before = h.digest()
        h.panic('p1', FOUR)
        assert.equal(h.digest(), before)
    })

    test('показать чужую руку нельзя: показывает только тот, чей сейчас ход', () => {
        const h = atPanic('vremyaPriznaniy')
        h.panic('p1')
        h.panic('p1', FOUR)
        // показ закрывают остальные, посмотрев его: ни «ок», ни пас показавшего круг не двигают
        h.unchanged('p1', 'confirm-view')
        h.unchanged('p1', 'resolve-pass-action')
        for (const user of ['p2', 'p3', 'p4']) h.seen(user)
        assert.equal(h.common().vremyaPriznaniySlot, h.slot('p2'))
        const before = h.digest()
        h.panic('p1', FOUR)
        assert.equal(h.digest(), before, 'p1 уже показал и не может показать руку p2')
        h.panic('p3', FOUR)
        assert.equal(h.digest(), before, 'p3 не может показать руку p2')
    })
})

describe('«Цепная реакция»', () => {
    test('после выбора карту менять нельзя', () => {
        const first = atPanic('tsepnayaReaksia')
        first.panic('p1', { index: 1 })
        const before = first.digest()
        first.panic('p1', { index: 2 })
        assert.equal(first.digest(), before, 'выбрана карта №1')

        const zero = atPanic('tsepnayaReaksia')
        zero.panic('p1', { index: 0 })
        const was = zero.digest()
        zero.panic('p1', { index: 2 })
        assert.equal(zero.digest(), was, 'выбрана карта №0')
    })
})

describe('«Давай дружить»: порядок действий', () => {
    test('цель отвечает только после того, как инициатор выбрал карту и игрока', () => {
        const h = atPanic('davaiDrujit')
        h.unchanged('p3', 'panic-action', h.slot('p3'), 0, null, null, null)
        h.panic('p1', { target: 'p3', index: 0 })
        h.unchanged('p1', 'panic-action', h.slot('p3'), 1, null, null, null)
        h.panic('p3', { index: 2 })
        assert.equal(h.common().phase, 3)
    })

    test('без цели и без карты обмен не начинается', () => {
        const h = atPanic('davaiDrujit')
        h.unchanged('p1', 'panic-action', null, 0, null, null, null)
        h.unchanged('p1', 'panic-action', h.slot('p3'), null, null, null, null)
        assert.equal(h.common().currentPanika.id, 'davaiDrujit')
    })
})

describe('«Давай дружить»: цель', () => {
    test('выбывший игрок целью быть не может: иначе обмен невозможно завершить', () => {
        const h = atPanic('davaiDrujit')
        kill(h, 'p3')
        h.unchanged('p1', 'panic-action', h.slot('p3'), 0, null, null, null)
    })

    test('пустое место целью быть не может', () => {
        const h = atPanic('davaiDrujit')
        h.unchanged('p1', 'panic-action', 9, 0, null, null, null)
    })
})

describe('«Соблазн»: порядок действий', () => {
    // Партия, в которой p1 сыграл «Соблазн» на p3.
  const atSeduction = () => {
        const h = createGame()
        h.table(players(4)).start()
        h.fresh({ hands: { p1: ['soblazn', 'topor', 'viski', 'analiz'] } })
        h.toPlay()
        h.play('p1', 'soblazn', 'p3')
        return h
    }

    test('цель отвечает только после того, как инициатор выбрал карту; третий игрок не отвечает вовсе', () => {
        const h = atSeduction()
        h.unchanged('p3', 'resolve-soblazn', 0)
        h.respond('p1', 'topor')
        h.unchanged('p4', 'resolve-soblazn', 0)
        h.act('p3', 'resolve-soblazn', 1)
        assert.equal(h.common().phase, 1)
    })
})

describe('«Паника» с выбором места', () => {
    for (const panic of ['razDva', 'ubiraysyaProch']) {
        test(`«${panic}»: на себя, на карантин, на выбывшего и на пустое место не пересесть`, () => {
            for (const [prepare, slot] of [[undefined, 0], [h => h.quarantine('p4'), 3], [h => kill(h, 'p4'), 3], [undefined, 9]]) {
                const h = atPanic(panic)
                prepare?.(h)
                const before = h.digest()
                h.act('p1', 'panic-action', slot, null, null, null, null)
                assert.equal(h.digest(), before, `слот ${slot}`)
                assert.equal(h.slot('p1'), 0)
            }
        })
    }
})

describe('«Панику» разыгрывает только тот, кто её вытянул', () => {
    const COMMANDS = [
        ['ubiraysyaProch', (h, user) => h.act(user, 'panic-action', h.slot('p3'), null, null, null, null)],
        ['razDva', (h, user) => h.act(user, 'panic-action', h.slot('p4'), null, null, null, null)],
        ['tolkoMejduNami', (h, user) => h.act(user, 'panic-action', h.slot('p2'), null, null, null, null)],
        ['svidanieVSlepuyu', (h, user) => h.act(user, 'panic-action', null, 0, null, null, null)],
        ...['iViEtoNazivaeteVecherinkoy', 'starieVerevki', 'triChetyre', 'uups', 'vremyaPriznaniy'].map(panic => [panic, (h, user) => h.act(user, 'panic-action')]),
    ]
    for (const [panic, command] of COMMANDS) {
        test(`«${panic}»: чужая команда ничего не делает, а своя — разыгрывает`, () => {
            const stranger = atPanic(panic)
            const before = stranger.digest()
            command(stranger, 'p3')
            assert.equal(stranger.digest(), before, 'p3 не вытянул эту «Панику»')
            assert.equal(stranger.errors.length, 0)

            const owner = atPanic(panic)
            command(owner, 'p1')
            assert.notEqual(owner.digest(), before, 'команда вытянувшего работает')
        })
    }
})

describe('Мелкие проверки', () => {
    test('Промокарты: недостающие флаги превращаются в «выключено», а не в пустоту', () => {
        const h = createGame().table(players(4))
        h.act('p1', 'set-promo', true)
        assert.deepEqual({ ...h.game.room.promo }, { lovecraft: true, necronomicon: false, dynamite: false })
        h.act('p1', 'set-promo', 'yes', 0)
        assert.deepEqual({ ...h.game.room.promo }, { lovecraft: true, necronomicon: false, dynamite: false })
    })

    test('Сесть за стол можно только по номеру слота', () => {
        const h = createGame().table(players(4))
        h.join('p5')
        h.unchanged('p5', 'players-join', '4')
        h.unchanged('p5', 'players-join', 4.5)
        h.seat('p5', 4)
        assert.equal(h.common().playerSlots[4], 'p5')
    })

    test('«Убирайся прочь»: цель строкой отклоняется', () => {
        const h = atPanic('ubiraysyaProch')
        h.unchanged('p1', 'panic-action', '2', null, null, null, null)
        assert.equal(h.slot('p1'), 0)
    })

    test('Снимок отсутствует или пуст — комната не ломается', () => {
        const h = createGame().table(players(4)).start()
        const phase = h.game.room.phase
        h.game.setSnapshot(null)
        h.game.setSnapshot({})
        assert.equal(h.game.room.phase, phase)
        h.act('p1', 'abort-game')
        h.act('p1', 'start-game')
        assert.equal(h.game.room.phase, 1)
    })

    test('Перетасовка, когда перекладывать нечего, не пишет в журнал', () => {
        const h = started().fresh({ deck: [], discard: [] })
        const entries = h.game.room.gameLog.length
        h.draw('p1')
        assert.equal(h.game.room.gameLog.filter(entry => entry.action === 'reshuffle').length, 0)
        assert.ok(h.game.room.gameLog.length >= entries)
    })

    test('Карантин выбывшего возвращается в сброс', () => {
        const four = [['zarajenie', 0], ['zarajenie', 1], ['zarajenie', 2], ['zarajenie', 3]]
        const h = started().fresh({ hands: { p2: four } })
        h.quarantine('p2', 2)
        // обмен с сидящим на карантине не состоётся, ход заканчивается — и p2 выбывает
        h.toExchange()
        assert.equal(h.game.room.karantin[h.slot('p2')], undefined)
        assert.equal(h.discardIds().includes('karantin'), true)
    })

    test('Защитная карта при пустой колоде не возвращается в руку', () => {
        const h = started().fresh({ hands: { p2: ['netUjSpasibo', 'analiz', 'viski', 'mimo'] }, deck: ['podozrenie'] })
        h.toExchange()
        // колода и сброс пусты: взять взамен нечего
        h.deck([])
        h.discard([])
        h.put('p1', 'topor')
        h.respond('p2', 'netUjSpasibo')
        assert.equal(h.errors.length, 0)
        assert.deepEqual(h.hand('p2'), ['analiz', 'viski', 'mimo'])
        assert.equal(h.discardIds().includes('netUjSpasibo'), true)
        // «Нет уж спасибо!» — отказ от обмена: ход переходит дальше
        assert.equal(h.common().phase, 1)
    })

    test('«Забывчивость»: заражённый не может скинуть последнюю карту «Заражение»', () => {
        const h = atPanic('zabivchivost', {
            hands: { p1: [['zarajenie', 0], 'topor', 'viski', 'analiz'] },
            deck: ['strah', 'mimo', 'karantin'],
            roles: { infected: ['p1'] },
        })
        const before = h.digest()
        h.panic("p1", { index1: 0, index2: 1, index3: 2 })
        assert.equal(h.digest(), before)
        h.panic('p1', { index1: 1, index2: 2, index3: 3 })
        assert.deepEqual(h.hand('p1').filter(id => id === 'zarajenie').length, 1)
        assert.equal(h.hand('p1').length, 4)
    })
})
