'use strict'
const { test, describe, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const { createGame, disposeGames, players } = require('../../kit/game.cjs')

afterEach(disposeGames)

const DEFENCE = ['strah', 'mimo', 'netUjSpasibo', 'mneIZdesNePloha', 'nikakogoShahlika']
// Партия, в которой p1 сыграл карту на p2 и ждёт ответа.
const underAttack = (card, answer, { count = 4, victim = 'p2' } = {}) => {
    const h = createGame()
    h.table(players(count))
    h.act('p1', 'set-promo', true, true, true)
    h.start()
    h.fresh({ hands: { p1: [card, 'topor', 'viski', 'analiz'], p2: [answer, 'analiz', 'viski', 'mimo'] } })
    h.toPlay()
    h.play('p1', card, victim)
    assert.equal(h.common().action, card)
    return h
}

test('Карты-ответы в свой ход как обычные не играются', () => {
    for (const card of DEFENCE) {
        for (const victim of ['p2', undefined]) {
            const h = createGame()
            h.table(players(4)).start()
            h.fresh({ hands: { p1: [card, 'topor', 'viski', 'analiz'] } })
            h.toPlay()
            const before = h.digest()
            h.play('p1', card, victim)
            assert.equal(h.digest(), before, `${card}${victim ? ' на ' + victim : ''}`)
            assert.equal(h.hand('p1').includes(card), true)
        }
    }
})

test('С «Огнемёта» спасает только «Никакого шашлыка!»', () => {
    for (const answer of DEFENCE.filter(card => card !== 'nikakogoShahlika')) {
        const h = underAttack('ognemet', answer)
        const before = h.digest()
        h.respond('p2', answer)
        assert.equal(h.digest(), before, answer)
    }
    const saved = underAttack('ognemet', 'nikakogoShahlika')
    saved.respond('p2', 'nikakogoShahlika')
    assert.equal(saved.isAlive('p2'), true)
})

test('От «Динамита» и «Некрономикона» не спасает ни одна карта-ответ', () => {
    for (const attack of ['dynamite', 'necronomicon']) {
        for (const answer of DEFENCE) {
            const h = underAttack(attack, answer, { count: 6, victim: attack === 'dynamite' ? 'p3' : 'p2' })
            const before = h.digest()
            h.respond('p2', answer)
            assert.equal(h.digest(), before, `${attack}: ${answer}`)
        }
    }
})

test('От пересадки спасает только «Мне и здесь неплохо»', () => {
    for (const attack of ['menyaemsyaMestami', 'smativayUdochki']) {
        for (const answer of DEFENCE.filter(card => card !== 'mneIZdesNePloha')) {
            const h = underAttack(attack, answer)
            const before = h.digest()
            h.respond('p2', answer)
            assert.equal(h.digest(), before, `${attack}: ${answer}`)
            assert.equal(h.slot('p2'), 1)
        }
        const stayed = underAttack(attack, 'mneIZdesNePloha')
        stayed.respond('p2', 'mneIZdesNePloha')
        assert.equal(stayed.slot('p2'), 1)
        assert.equal(stayed.slot('p1'), 0)
    }
})

describe('Ответ на «Соблазн»', () => {
    test('цель может отказаться «Нет уж спасибо!»', () => {
        const h = underAttack('soblazn', 'netUjSpasibo')
        h.respond('p1', 'topor')
        h.respond('p2', 'netUjSpasibo')
        assert.equal(h.common().phase, 1)
        assert.equal(h.hand('p1').includes('topor'), true)
        assert.equal(h.hand('p2').includes('topor'), false)
    })

    test('цель может испугаться «Страхом»: обмена нет, предложенную карту цель видела', () => {
        const h = underAttack('soblazn', 'strah')
        h.respond('p1', 'topor')
        h.respond('p2', 'strah')
        assert.equal(h.view('p2').chekCards.map(item => item.id)[0], 'topor')
        h.ok('p2')
        assert.equal(h.common().phase, 1)
        assert.equal(h.hand('p1').includes('topor'), true)
    })

    test('«Мимо!» переводит обмен на следующего за целью', () => {
        const h = underAttack('soblazn', 'mimo')
        h.respond('p1', 'viski')
        h.respond('p2', 'mimo')
        assert.equal(h.common().action, 'soblazn')
        assert.equal(h.userAt(h.common().target), 'p3')
        h.act('p3', 'resolve-soblazn', h.indexOf('p3', 'topor'))
        assert.equal(h.hand('p3').includes('viski'), true, 'p3 получил карту p1')
        assert.equal(h.hand('p2').length, 4, 'p2 в обмене не участвовал')
    })

    test('остальные карты-ответы вместо обмена не играются', () => {
        for (const answer of ['karantin', 'nikakogoShahlika', 'mneIZdesNePloha']) {
            const h = underAttack('soblazn', answer)
            h.respond('p1', 'topor')
            const before = h.digest()
            h.respond('p2', answer)
            assert.equal(h.digest(), before, answer)
            assert.equal(h.common().action, 'soblazn')
        }
    })
})

describe('Ответы и пас — только у того, кого это касается', () => {
    test('под «Огнемётом»: защита и пас третьего игрока и пас инициатора ничего не делают', () => {
        const h = underAttack('ognemet', 'viski')
        h.give('p3', ['nikakogoShahlika', 'analiz', 'viski', 'mimo'])
        const before = h.digest()
        h.respond('p3', 'nikakogoShahlika')
        h.ok('p3')
        h.ok('p1')
        assert.equal(h.digest(), before)
        assert.equal(h.common().action, 'ognemet')
    })

    test('пас за цель — это смерть цели, и только сама цель может сыграть защиту', () => {
        const h = underAttack('ognemet', 'nikakogoShahlika')
        h.give('p3', ['strah', 'analiz', 'viski', 'mimo'])
        h.unchanged('p3', 'resolve-action', 0)
        h.respond('p2', 'nikakogoShahlika')
        assert.equal(h.isAlive('p2'), true)
    })
})

describe('Обмен: кто что может', () => {
    // Партия, в которой ход дошёл до обмена.
    const atExchange = () => {
        const h = createGame()
        h.table(players(4)).start()
        h.fresh()
        h.toExchange()
        return h
    }

    test('цель не отвечает раньше инициатора, инициатор не отвечает на свой обмен', () => {
        const h = atExchange()
        h.unchanged('p2', 'resolve-obmen', 0)
        h.put('p1', 'topor')
        h.unchanged('p1', 'resolve-obmen', 0)
        h.answer('p2', 'analiz')
        assert.equal(h.common().phase, 1)
    })

    test('пока сосед не ответил, инициатор может заменить карту', () => {
        const h = atExchange()
        h.put('p1', 'topor')
        h.put('p1', 'viski')
        assert.equal(h.common().isObmenReady, true)
        h.answer('p2', 'analiz')
        assert.equal(h.hand('p1').includes('topor'), true, 'первая карта осталась у инициатора')
        assert.equal(h.hand('p2').includes('viski'), true, 'ушла вторая')
    })
})
