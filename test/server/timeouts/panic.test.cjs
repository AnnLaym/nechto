'use strict'
const { test, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const { atPanic, HANDS, current, target } = require('../panic/scenario.cjs')
const { disposeGames } = require('../../kit/game.cjs')

afterEach(disposeGames)

// Пока «Паника» ждёт первого хода, у неё большой таймер.
const PANIC_TIMER = 35000

test('Таймер: «Раз, два» — пересадка со случайным третьим игроком', () => {
    const h = atPanic('razDva')
    h.tick(PANIC_TIMER)
    assert.equal(h.common().currentPanika, null)
    assert.equal(h.common().phase, 3)
    assert.equal([0, 3].includes(h.slot('p1')), true)
})

test('Таймер: «Убирайся прочь» — пересадка на случайное место', () => {
    const h = atPanic('ubiraysyaProch')
    h.tick(PANIC_TIMER)
    assert.equal(h.common().currentPanika, null)
    assert.equal(h.common().phase, 3)
    assert.notEqual(h.slot('p1'), 0)
})

test('Таймер: «Давай дружить» — обмен случайными картами, затем обычный обмен', () => {
    const h = atPanic('davaiDrujit')
    h.tick(PANIC_TIMER)
    assert.equal(h.common().isObmenReady, true)
    assert.equal(h.common().currentPanika.id, 'davaiDrujit')
    h.tick(PANIC_TIMER)
    assert.equal(h.common().currentPanika, null)
    assert.equal(h.common().phase, 3)
    assert.equal(target(h), 'p2')
})

test('Таймер: «Свидание в слепую» — случайная карта уходит на верх колоды, ход заканчивается', () => {
    const h = atPanic('svidanieVSlepuyu')
    h.tick(PANIC_TIMER)
    assert.equal(h.common().currentPanika, null)
    assert.equal(h.common().phase, 1)
    assert.equal(current(h), 'p2')
    assert.equal(h.hand('p1').length, 4)
})

test('Таймер: «Забывчивость» — сбрасываются случайные три карты', () => {
    const h = atPanic('zabivchivost', { hands: { p1: ['topor', 'viski', 'analiz', 'mimo'] }, deck: ['strah', 'mneIZdesNePloha', 'netUjSpasibo'] })
    h.tick(PANIC_TIMER)
    assert.equal(h.common().currentPanika, null)
    assert.equal(h.common().phase, 3)
    assert.equal(h.hand('p1').length, 4)
    assert.equal(h.hand('p1').filter(id => ['topor', 'viski', 'analiz', 'mimo'].includes(id)).length, 1)
})

test('Таймер: «Цепная реакция» — за молчуна карту выбирает сервер', () => {
    const h = atPanic('tsepnayaReaksia', { hands: { p3: ['podozrenie', 'viski', 'smativayUdochki', 'strah'] } })
    for (const user of ['p1', 'p2', 'p3']) h.panic(user, { index: 1 })
    h.tick(PANIC_TIMER)
    assert.equal(h.common().currentPanika, null)
    assert.equal(h.common().phase, 1)
    assert.equal(h.hand('p4').length, 4)
    assert.equal(h.hand('p4').includes('viski'), true, 'p4 получил карту p3')
})

test('Таймер: «Время признаний» — круг начинается сам, каждый молчит, после полного круга идёт обмен', () => {
    const h = atPanic('vremyaPriznaniy')
    h.tick(PANIC_TIMER)
    assert.equal(h.common().vremyaPriznaniySlot, h.slot('p1'))
    h.tick(PANIC_TIMER)
    assert.equal(h.common().vremyaPriznaniySlot, h.slot('p2'))
    h.tick(PANIC_TIMER)
    assert.equal(h.common().vremyaPriznaniySlot, h.slot('p3'))
    h.tick(PANIC_TIMER)
    assert.equal(h.common().vremyaPriznaniySlot, h.slot('p4'))
    h.tick(PANIC_TIMER)
    assert.equal(h.common().vremyaPriznaniySlot, null)
    assert.equal(h.common().currentPanika, null)
    assert.equal(h.common().phase, 3)
})

test('Таймер: «Только между нами» — руку видит случайный сосед, показ закрывается сам', () => {
    const h = atPanic('tolkoMejduNami')
    h.tick(PANIC_TIMER)
    assert.equal([1, 3].includes(h.common().target), true)
    assert.equal(h.common().vremyaPriznaniySlot, null)
    h.tick(PANIC_TIMER)
    assert.equal(h.common().currentPanika, null)
    assert.equal(h.common().phase, 3)
})

test('Таймер: в «Времени признаний» показанную руку никто не закрывал — она закрывается сама, круг идёт дальше', () => {
    const h = atPanic('vremyaPriznaniy')
    h.panic('p1')
    h.panic('p1', { index: 0, index1: 1, index2: 2, index3: 3 })
    assert.equal(h.common().showAllHand.length, 4)
    h.tick(PANIC_TIMER)
    assert.equal(h.common().showAllHand, null)
    assert.equal(h.common().vremyaPriznaniySlot, h.slot('p2'))
})

test('Таймер: «Паника» без выбора разыгрывается сама', () => {
    for (const panic of ['iViEtoNazivaeteVecherinkoy', 'starieVerevki', 'triChetyre']) {
        const h = atPanic(panic)
        h.tick(PANIC_TIMER)
        assert.equal(h.common().currentPanika, null, panic)
        assert.equal(h.common().phase, 3, panic)
    }
})
