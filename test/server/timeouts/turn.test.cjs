'use strict'
const { test, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const { createGame, disposeGames, players } = require('../../kit/game.cjs')

afterEach(disposeGames)

// Партия, в которой p1 должен взять карту.
const atDraw = () => createGame().table(players(4)).start().fresh()
const current = (h) => h.userAt(h.common().currentPlayer)

test('Таймер: не взял карту — сервер берёт её за него', () => {
    const h = atDraw()
    h.tick(14900)
    assert.equal(h.common().phase, 1)
    assert.equal(h.hand('p1').length, 4)
    h.tick(100)
    assert.equal(h.common().phase, 2)
    assert.equal(h.hand('p1').length, 5)
})

test('Таймер: не сыграл карту — сервер сбрасывает случайную', () => {
    const h = atDraw()
    const hand = h.hand('p1')
    h.tick(15000)
    h.tick(35000)
    assert.equal(h.common().phase, 3)
    assert.equal(h.hand('p1').length, 4)
    assert.equal(h.discardIds().length, 1)
    assert.equal(hand.includes(h.discardIds()[0]), true, 'сброшена карта из руки')
    assert.equal(h.hand('p1').filter(id => hand.includes(id)).length, 3)
    assert.equal(h.hand('p1').includes('strah'), true, 'взятая карта осталась в руке')
})

test('Таймер: не обменялся — сервер меняется случайными картами за обоих', () => {
    const h = atDraw()
    h.give('p2', ['karantin', 'mimo', 'netUjSpasibo', 'uups'])
    const first = h.hand('p1')
    const second = h.hand('p2')
    h.toExchange()
    h.tick(35000)
    assert.equal(h.common().isObmenReady, true)
    assert.equal(h.common().phase, 3)
    h.tick(35000)
    assert.equal(h.common().phase, 1)
    assert.equal(current(h), 'p2')
    assert.equal(h.hand('p1').length, 4)
    assert.equal(h.hand('p2').length, 4)
    assert.equal(first.filter(id => !h.hand('p1').includes(id)).length, 1, 'p1 отдал ровно одну карту')
    assert.equal(second.filter(id => h.hand('p2').includes(id)).length, 3, 'p2 получил одну карту')
})

test('Таймер: на взятие карты даётся 15 секунд, на розыгрыш и обмен — 35', () => {
    const h = atDraw()
    assert.equal(h.common().fullTimer, 15000)
    h.draw('p1')
    assert.equal(h.common().fullTimer, 35000)
    h.tick(34000)
    assert.equal(h.common().phase, 2)
    h.act('p1', 'drop-card', 4)
    assert.equal(h.common().fullTimer, 35000)
    h.tick(34000)
    assert.equal(h.common().isObmenReady, false)
})

test('Таймер: пауза останавливает время, после снятия ход можно доиграть', () => {
    const h = atDraw()
    h.act('p1', 'toggle-pause')
    assert.equal(h.common().paused, true)
    h.tick(60000)
    assert.equal(h.common().phase, 1)
    h.act('p1', 'toggle-pause')
    assert.equal(h.common().paused, false)
    h.draw('p1')
    assert.equal(h.common().phase, 2)
})

test('Таймер: после снятия паузы отсчёт начинается заново', () => {
    const h = atDraw()
    h.tick(10000)
    h.act('p1', 'toggle-pause')
    h.act('p1', 'toggle-pause')
    assert.equal(h.common().fullTimer, 15000)
    h.tick(10000)
    assert.equal(h.common().phase, 1)
})

test('Таймер: таймеры хоста применяются к следующим ходам', () => {
    const h = atDraw()
    h.act('p1', 'set-timer', 5, 10)
    assert.equal(h.common().fullTimer, 15000)
    h.draw('p1')
    assert.equal(h.common().fullTimer, 10000)
    h.toExchange()
    h.tick(10000)
    assert.equal(h.common().isObmenReady, true)
})

test('Таймер: счётчик концов таймера растёт, только когда время вышло — по нему на экране звучит сигнал', () => {
    const h = atDraw()
    assert.equal(h.common().timerEnds, 0)
    // игрок успел сам: взял карту и сбросил её же — конца таймера не было
    h.tick(10000)
    h.draw('p1')
    h.drop('p1', 'strah')
    assert.equal(h.common().timerEnds, 0)
    // время обмена вышло у того, кто выбирает карту, а затем у того, кто отвечает
    h.tick(35000)
    assert.equal(h.common().isObmenReady, true)
    assert.equal(h.common().timerEnds, 1)
    h.tick(35000)
    assert.equal(h.common().timerEnds, 2)
    assert.equal(h.common().phase, 1)
})

test('Таймер: на паузе время не идёт — конца таймера нет', () => {
    const h = atDraw()
    h.act('p1', 'toggle-pause')
    h.tick(60000)
    assert.equal(h.common().timerEnds, 0)
})
