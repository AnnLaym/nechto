'use strict'
const { test, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const { createGame, disposeGames, players } = require('../../kit/game.cjs')

afterEach(disposeGames)

const lobby = () => createGame().table(players(4))
const HOST_ONLY = [
    ['start-game'],
    ['abort-game'],
    ['toggle-lock'],
    ['start-with-nechto'],
    ['toggle-death-from-three'],
    ['shuffle-players'],
    ['toggle-pause'],
    ['set-timer', 5, 10],
    ['set-promo', true, true, true],
    ['give-host', 'p3'],
    ['remove-player', 'p3'],
]

test('Хост: только хост может управлять комнатой', () => {
    const h = lobby()
    for (const [event, ...args] of HOST_ONLY) h.unchanged('p2', event, ...args)
    // у хоста те же команды работают
    h.act('p1', 'toggle-lock')
    assert.equal(h.common().teamsLocked, true)
})

test('Хост: «Старт с Нечто», смерть с трёх «Заражений», промокарты и перемешивание меняются только в лобби', () => {
    const h = lobby().start()
    h.unchanged('p1', 'start-with-nechto')
    h.unchanged('p1', 'toggle-death-from-three')
    h.unchanged('p1', 'set-promo', true, true, true)
    h.unchanged('p1', 'shuffle-players')
})

test('Хост: передал хоста — действия хоста работают у нового и не работают у старого; себе не передать', () => {
    const h = lobby()
    h.act('p1', 'give-host', 'p3')
    assert.equal(h.common().hostId, 'p3')
    h.unchanged('p1', 'toggle-lock')
    h.act('p3', 'toggle-lock')
    assert.equal(h.common().teamsLocked, true)
    h.unchanged('p3', 'give-host', 'p3')
    assert.equal(h.common().hostId, 'p3')
})

test('Хост: останавливать игру и ставить паузу может только хост', () => {
    const h = lobby().start()
    h.unchanged('p2', 'abort-game')
    h.unchanged('p2', 'toggle-pause')
    h.act('p2', 'set-timer', 99, 99)
    assert.deepEqual([h.common().smallTimer, h.common().bigTimer], [15, 35])
    h.act('p1', 'set-timer', 5, 10)
    assert.deepEqual([h.common().smallTimer, h.common().bigTimer], [5, 10])
})

test('Хост: удаляет игрока — слот освобождается, игрок становится зрителем', () => {
    const h = lobby()
    h.act('p1', 'remove-player', 'p2')
    assert.equal(h.common().playerSlots[1], null)
    assert.equal(h.common().spectators.includes('p2'), true)
    h.unchanged('p2', 'start-game')
    // не-хост удалять не может
    h.act('p1', 'give-host', 'p2')
    h.seat('p2', 1)
    h.unchanged('p3', 'remove-player', 'p2')
    assert.equal(h.common().playerSlots[1], 'p2')
})

test('Хост: удаляет зрителя — тот получает сигнал о выгоне', () => {
    const h = lobby()
    h.watch('p5')
    const kicked = []
    h.game.on('user-kicked', (user) => kicked.push(user))
    h.act('p1', 'remove-player', 'p5')
    assert.deepEqual(kicked, ['p5'])
    assert.equal(h.common().spectators.includes('p5'), false)
})

test('Смерть с трёх «Заражений»: хост переключает режим в лобби, все игроки и зрители видят его', () => {
    const h = createGame({ deathFromThreeInfections: false }).table(players(4))
    h.watch('p5')
    assert.equal(h.common().deathFromThreeInfections, false)
    h.act('p1', 'toggle-death-from-three')
    assert.equal(h.common().deathFromThreeInfections, true)
    for (const user of ['p1', 'p2', 'p4', 'p5']) assert.equal(h.last(user, 'state').deathFromThreeInfections, true, user)
    h.act('p1', 'toggle-death-from-three')
    assert.equal(h.common().deathFromThreeInfections, false)
})

test('Смерть с трёх «Заражений»: во время партии не меняется даже у хоста, после остановки партии — снова можно', () => {
    const h = createGame({ deathFromThreeInfections: false }).table(players(4))
    h.act('p1', 'toggle-death-from-three')
    h.start()
    h.unchanged('p1', 'toggle-death-from-three')
    assert.equal(h.common().deathFromThreeInfections, true)
    h.act('p1', 'abort-game')
    assert.equal(h.phase(), 0)
    h.act('p1', 'toggle-death-from-three')
    assert.equal(h.common().deathFromThreeInfections, false)
})

for (const deathFromThreeInfections of [false, true]) {
    const mode = deathFromThreeInfections ? 'включён' : 'выключен'

    test(`Смерть с трёх «Заражений»: настройка модуля задаёт режим новой комнаты (${mode}), хост меняет его на обратный`, () => {
        const h = createGame({ deathFromThreeInfections }).table(players(4))
        assert.equal(h.common().deathFromThreeInfections, deathFromThreeInfections)
        h.act('p1', 'toggle-death-from-three')
        assert.equal(h.common().deathFromThreeInfections, !deathFromThreeInfections)
    })
}
