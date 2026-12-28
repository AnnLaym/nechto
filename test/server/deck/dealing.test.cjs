'use strict'
const { test, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const utils = require('../../../utils.cjs')
const { createGame, disposeGames, players, NO_PERSONAL_STATE } = require('../../kit/game.cjs')

afterEach(disposeGames)

const NUMBERS = [4, 5, 6, 7, 8, 9, 10, 11, 12]
const OFF = { lovecraft: false, necronomicon: false, dynamite: false }
const ON = { lovecraft: true, necronomicon: true, dynamite: true }
// Промокарта и с какого числа игроков она попадает в колоду.
const PROMO = { lovecraft: 6, dynamite: 8, necronomicon: 10 }

// Сколько раз карта встречается в руках и в колоде.
function inPlay(h, id) {
    const hands = h.alive().reduce((sum, user) => sum + h.hand(user).filter(item => item === id).length, 0)
    return hands + h.deckIds().filter(item => item === id).length
}

function checkDeal(h, count) {
    assert.equal(h.common().phase, 1)
    for (const user of players(count)) {
        const hand = h.handCards(user)
        assert.equal(hand.length, 4, `${user}: в руке должно быть 4 карты`)
        for (const item of hand) {
            assert.equal(item.type, 'card', `${user}: в стартовой руке не должно быть «Паники»`)
            assert.notEqual(item.id, 'zarajenie', `${user}: в стартовой руке не должно быть «Заражения»`)
        }
    }
}

for (const count of NUMBERS) {
    test(`Раздача на ${count} игроков: у каждого 4 карты, в руках только карты событий, ровно один Нечто`, () => {
        const h = createGame().table(players(count)).start()
        checkDeal(h, count)
        assert.equal(h.common().deckSize, utils.createDeck(count, true, OFF, false).length - count * 4)
        const holders = players(count).filter(user => h.hand(user).includes('nechto'))
        assert.equal(holders.length, 1)
        assert.equal(h.isNechto(holders[0]), true)
    })

    test(`Раздача на ${count} игроков с промокартами: каждая в партии ровно один раз, если игроков хватает`, () => {
        const h = createGame().table(players(count))
        h.act('p1', 'set-promo', true, true, true)
        h.start()
        checkDeal(h, count)
        for (const id of Object.keys(PROMO)) {
            assert.equal(inPlay(h, id), count >= PROMO[id] ? 1 : 0, id)
        }
        assert.equal(h.common().deckSize, utils.createDeck(count, true, ON, false).length - count * 4)
    })
}

test('Раздача: старт без «Нечто» в руках — карты нет ни у кого, она в колоде, Нечто в игре нет', () => {
    const h = createGame().table(players(6))
    h.unchanged('p2', 'start-with-nechto')
    h.act('p1', 'start-with-nechto')
    assert.equal(h.common().startWithNechto, false)
    h.start()
    checkDeal(h, 6)
    assert.equal(h.alive().some(user => h.hand(user).includes('nechto')), false)
    assert.equal(h.deckIds().filter(id => id === 'nechto').length, 1)
    assert.equal(h.game.state.nechto, null)
})

test('Картинки «Заражения»: игрокам уходит список картинок из папки, номера карт партии — из этого списка', () => {
    const pictures = utils.infectionPictures()
    const h = createGame().table(players(12)).start()
    assert.deepEqual(h.common().infectionPictures, pictures)
    // на 12 игроков «Заражений» 20 — картинок меньше, каждая встречается несколько раз
    const numbers = [...h.alive().flatMap(user => h.handCards(user)), ...h.game.state.deck]
        .filter(item => item.id === 'zarajenie')
        .map(item => item.zNumber)
    assert.equal(numbers.length, 20)
    assert.equal(numbers.every(number => pictures.includes(number)), true)
    assert.equal(new Set(numbers).size, Math.min(numbers.length, pictures.length))
})

test('Раздача: зритель не получает карт', () => {
    const h = createGame().table(players(4))
    h.watch('p5')
    h.start()
    assert.equal(h.hand('p5').length, 0)
    assert.deepEqual(h.last('p5', 'player-state'), NO_PERSONAL_STATE)
})
