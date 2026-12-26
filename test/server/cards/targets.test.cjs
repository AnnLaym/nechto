'use strict'
const { test, describe, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const { createGame, disposeGames, players } = require('../../kit/game.cjs')

afterEach(disposeGames)

const HANDS = {
    p2: ['analiz', 'viski', 'glyadiPoStoronam', 'mimo'],
    p3: ['podozrenie', 'karantin', 'smativayUdochki', 'strah'],
    p4: ['podozrenie', 'karantin', 'smativayUdochki', 'strah'],
    p5: ['analiz', 'viski', 'glyadiPoStoronam', 'mimo'],
    p6: ['podozrenie', 'karantin', 'smativayUdochki', 'strah'],
}
// Партия, в которой p1 держит карту и может её сыграть.
const atPlay = (card, { count = 4 } = {}) => {
    const h = createGame()
    h.table(players(count))
    h.act('p1', 'set-promo', true, true, true)
    h.start()
    h.fresh({ hands: { ...HANDS, p1: [card, 'topor', 'viski', 'analiz'] } })
    h.toPlay()
    return h
}
const kill = (h, ...users) => {
    for (const user of users) {
        const slot = h.slot(user)
        delete h.game.state.playerHand[slot]
        h.game.state.umerChelovekom.push(slot)
    }
}
// Сыграть карту p1 на игрока; число — прямой номер слота, например пустого места.
const play = (h, card, victim) => {
    if (typeof victim === 'number') h.act('p1', 'play-card', 0, victim)
    else h.play('p1', card, victim)
}

for (const card of ['ognemet', 'analiz', 'podozrenie', 'menyaemsyaMestami']) {
    const startsWaiting = (prepare, victim) => {
        const h = atPlay(card)
        prepare?.(h)
        play(h, card, victim)
        return h.common().action === card
    }

    test(`«${card}»: соседей выбрать можно, с себя и через место — нельзя`, () => {
        assert.equal(startsWaiting(undefined, 'p2'), true, 'сосед по ходу')
        assert.equal(startsWaiting(undefined, 'p4'), true, 'сосед против хода')
        assert.equal(startsWaiting(undefined, 'p1'), false, 'сам')
        assert.equal(startsWaiting(undefined, 'p3'), false, 'через место')
        assert.equal(startsWaiting(undefined, 9), false, 'пустое место')
    })

    test(`«${card}»: сосед на карантине, за дверью и выбывший целью быть не могут`, () => {
        assert.equal(startsWaiting(h => h.quarantine('p2'), 'p2'), false, 'на карантине')
        assert.equal(startsWaiting(h => h.door('p1', 'p2'), 'p2'), false, 'за дверью')
        assert.equal(startsWaiting(h => kill(h, 'p2'), 'p2'), false, 'выбывший')
    })

    test(`«${card}»: на месте погибшего соседа соседом становится следующий живой`, () => {
        assert.equal(startsWaiting(h => kill(h, 'p2'), 'p3'), true)
    })
}

describe('«Карантин»: себя или соседа', () => {
    const put = (prepare, victim) => {
        const h = atPlay('karantin')
        prepare?.(h)
        play(h, 'karantin', victim)
        return h.game.room.karantin[h.slot(victim)] === 2
    }

    test('себя и соседей выбрать можно', () => {
        assert.equal(put(undefined, 'p1'), true, 'сам')
        assert.equal(put(undefined, 'p2'), true, 'сосед по ходу')
        assert.equal(put(undefined, 'p4'), true, 'сосед против хода')
    })

    test('через место, на уже сидящего на карантине, за дверью, выбывшего и пустое место — нельзя', () => {
        assert.equal(put(undefined, 'p3'), false, 'через место')
        assert.equal(put(h => h.quarantine('p2', 1), 'p2'), false, 'уже на карантине')
        assert.equal(put(h => h.door('p1', 'p2'), 'p2'), false, 'за дверью')
        assert.equal(put(h => kill(h, 'p2'), 'p2'), false, 'выбывший')
        const h = atPlay('karantin')
        const before = h.digest()
        play(h, 'karantin', 9)
        assert.equal(h.digest(), before, 'пустое место')
    })
})

describe('«Топор»', () => {
    test('снимает дверь с соседа и карантин с соседа', () => {
        const door = atPlay('topor')
        door.door('p1', 'p2')
        play(door, 'topor', 'p2')
        assert.equal(door.hasDoor('p1', 'p2'), false)
        assert.equal(door.discardIds().includes('zakolchennayDver'), true)

        const quarantine = atPlay('topor')
        quarantine.quarantine('p2', 1)
        play(quarantine, 'topor', 'p2')
        assert.equal(quarantine.game.room.karantin[quarantine.slot('p2')], undefined)
        assert.equal(quarantine.discardIds().includes('karantin'), true)
    })

    test('когда снимать нечего, карта не играется', () => {
        const h = atPlay('topor')
        const before = h.digest()
        play(h, 'topor', 'p2')
        assert.equal(h.digest(), before)
        assert.equal(h.hand('p1').includes('topor'), true)
    })

    test('себя и игрока через место выбрать нельзя', () => {
        for (const victim of ['p1', 'p3']) {
            const h = atPlay('topor')
            const before = h.digest()
            play(h, 'topor', victim)
            assert.equal(h.digest(), before, victim)
        }
    })
})

describe('«Заколоченная дверь»', () => {
    test('ставится к соседу с любой стороны, в том числе к соседу на карантине', () => {
        const forward = atPlay('zakolchennayDver')
        play(forward, 'zakolchennayDver', 'p2')
        assert.equal(forward.hasDoor('p1', 'p2'), true)

        const backward = atPlay('zakolchennayDver')
        play(backward, 'zakolchennayDver', 'p4')
        assert.equal(backward.hasDoor('p4', 'p1'), true)

        const isolated = atPlay('zakolchennayDver')
        isolated.quarantine('p2', 1)
        play(isolated, 'zakolchennayDver', 'p2')
        assert.equal(isolated.hasDoor('p1', 'p2'), true)
    })

    test('вторая дверь с той же стороны не ставится', () => {
        const h = atPlay('zakolchennayDver')
        h.door('p1', 'p2')
        const before = h.digest()
        play(h, 'zakolchennayDver', 'p2')
        assert.equal(h.digest(), before)
        assert.equal(h.hand('p1').includes('zakolchennayDver'), true)
    })

    test('себя и игрока через место выбрать нельзя', () => {
        for (const victim of ['p1', 'p3']) {
            const h = atPlay('zakolchennayDver')
            const before = h.digest()
            play(h, 'zakolchennayDver', victim)
            assert.equal(h.digest(), before, victim)
        }
    })
})

for (const card of ['soblazn', 'smativayUdochki', 'lovecraft', 'necronomicon']) {
    test(`«${card}»: цель — любой другой игрок не на карантине`, () => {
        const startsWaiting = (prepare, victim) => {
            const h = atPlay(card, { count: 6 })
            prepare?.(h)
            const before = h.digest()
            play(h, card, victim)
            return h.digest() !== before && h.common().action === card
        }
        assert.equal(startsWaiting(undefined, 'p2'), true, 'сосед')
        assert.equal(startsWaiting(undefined, 'p5'), true, 'далёкий игрок')
        assert.equal(startsWaiting(undefined, 'p1'), false, 'сам')
        assert.equal(startsWaiting(h => h.quarantine('p3'), 'p3'), false, 'на карантине')
        assert.equal(startsWaiting(h => kill(h, 'p3'), 'p3'), false, 'выбывший')
        assert.equal(startsWaiting(undefined, 9), false, 'пустое место')
    })
}

describe('«Динамит»', () => {
    test('цель — только второй игрок в любую сторону', () => {
        const startsWaiting = (prepare, victim) => {
            const h = atPlay('dynamite', { count: 6 })
            prepare?.(h)
            const before = h.digest()
            play(h, 'dynamite', victim)
            return h.digest() !== before && h.common().action === 'dynamite'
        }
        assert.equal(startsWaiting(undefined, 'p3'), true, 'второй по ходу')
        assert.equal(startsWaiting(undefined, 'p5'), true, 'второй против хода')
        assert.equal(startsWaiting(undefined, 'p2'), false, 'сосед')
        assert.equal(startsWaiting(undefined, 'p4'), false, 'напротив')
        assert.equal(startsWaiting(undefined, 'p1'), false, 'сам')
        assert.equal(startsWaiting(h => h.quarantine('p3'), 'p3'), false, 'на карантине')
    })
})

test('Карты без цели играются на себя, цель в команде их не смущает', () => {
    for (const [card, check] of [
        ['viski', h => h.common().action === 'viski'],
        ['uporstvo', h => h.common().action === 'uporstvo'],
        ['glyadiPoStoronam', h => h.common().invertDirection === true],
    ]) {
        const h = atPlay(card)
        play(h, card, 'p3')
        assert.equal(check(h), true, card)
        assert.equal(h.view('p3').chekCards, null, `${card}: чужому игроку ничего не показалось`)
    }
})
