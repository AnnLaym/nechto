'use strict'
const { test, describe, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const { createGame, disposeGames, players } = require('../../kit/game.cjs')
const { atPanic } = require('../panic/scenario.cjs')

afterEach(disposeGames)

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
        h.ok('p1')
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
        const before = h.digest()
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
