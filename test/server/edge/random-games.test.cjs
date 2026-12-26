'use strict'
const { test, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const { createGame, disposeGames, players, seedRandom, utils } = require('../../kit/game.cjs')
const { logEntryProblem } = require('../log/shape.cjs')

afterEach(disposeGames)

// Карты, которые лежат на столе, а не в колоде, сбросе или руках.
const TABLE_CARDS = ['karantin', 'zakolchennayDver']
const GAMES = 40
const STEPS = 400
const TICKS = [0, 1000, 15000, 35000, 60000]

// Одна партия со случайными командами. Собирает нарушения и внутренние ошибки сервера.
function randomGame(seed, found) {
    const random = seedRandom(seed)
    const pick = (list) => list[Math.floor(random() * list.length)]
    const names = players(4 + Math.floor(random() * 3))
    const h = createGame().table(names)
    const state = h.game.state
    const room = h.game.room
    let lastMove = 'старт партии'

    // Нарушение: kind — что случилось, чтобы одинаковые не повторялись.
    const report = (map, kind, detail) => {
        const entry = map.get(kind) ?? { count: 0, example: '' }
        entry.count++
        if (!entry.example) entry.example = `зерно ${seed}, шаг «${lastMove}»: ${detail}`
        map.set(kind, entry)
    }

    let baseline
    let logSeen = 0
    const start = () => {
        h.act(names[0], 'start-game')
        baseline = {}
        for (const card of new Set([...state.deck, ...state.discard, ...Object.values(state.playerHand).flat()])) {
            baseline[card.id] = (baseline[card.id] ?? 0) + 1
        }
        logSeen = 0
    }
    start()

    // Для разбора найденного нарушения: где какие карты лежат. Включается переменной NECHTO_FUZZ_DEBUG.
    const describe = (id) => {
        const places = [['колода', state.deck], ['сброс', state.discard]]
        Object.entries(state.playerHand).forEach(([slot, hand]) => places.push([`рука ${slot}`, hand]))
        const where = places.flatMap(([place, cards]) => (Array.isArray(cards) ? cards : [])
            .map((item, index) => `${place}[${index}]=${item ? `${item.id}${item.zNumber !== undefined ? `#${item.zNumber}` : ''}` : 'пусто'}`)
            .filter(text => text.includes(id)))
        console.log(`\n[разбор] после «${lastMove}»: фаза ${room.phase}, ходит ${room.currentPlayer}, цель ${room.target}, действие ${room.action}, паника ${room.currentPanika?.id}\n${where.join('  ')}`)
    }

    let errorsSeen = 0
    const check = () => {
        for (const error of h.consoleErrors.slice(errorsSeen)) {
            const frame = (error.match(/module\.cjs:\d+/) ?? ['неизвестное место'])[0]
            report(found.crashes, `${error.split('\n')[0].replace(/ \(reading.*$/, '')} @ ${frame}`, error.split('\n').slice(0, 4).join(' / '))
        }
        errorsSeen = h.consoleErrors.length
        const extra = Array.isArray(state.uporstvoCards) ? state.uporstvoCards : []
        for (const [slot, hand] of Object.entries(state.playerHand)) {
            const bad = !Array.isArray(hand) || hand.length < 4 || hand.length > 5 || hand.some(item => !item || !utils.cardsDeck[item.id])
            if (bad) report(found.broken, `рука слота не в порядке`, `слот ${slot}: ${JSON.stringify(hand)}`)
        }
        for (const [place, cards] of [['колода', state.deck], ['сброс', state.discard], ['упорство', extra]]) {
            if (!Array.isArray(cards) || cards.some(item => !item || !utils.cardsDeck[item.id])) report(found.broken, `${place} не в порядке`, JSON.stringify(cards))
        }
        if (![0, 1, 2, 3].includes(room.phase)) report(found.broken, 'странная фаза', String(room.phase))
        if (room.phase !== 0 && !state.playerHand[room.currentPlayer]) report(found.broken, 'ход у пустого слота', `слот ${room.currentPlayer}`)
        // карты не теряются и не плодятся; карта, на которую ссылаются из двух мест, считается один раз
        const tally = {}
        for (const card of new Set([...state.deck, ...state.discard, ...Object.values(state.playerHand).flat(), ...extra])) {
            if (card) tally[card.id] = (tally[card.id] ?? 0) + 1
        }
        for (const id of new Set([...Object.keys(tally), ...Object.keys(baseline)])) {
            if (TABLE_CARDS.includes(id)) continue
            if (tally[id] !== baseline[id]) {
                report(found.broken, `карт «${id}» стало ${tally[id] ?? 0} вместо ${baseline[id]}`, '')
                if (process.env.NECHTO_FUZZ_DEBUG) describe(id)
            }
        }
        // каждая новая запись журнала — строка на экране либо служебная запись известного вида,
        // с именами игроков за столом и без карт, которые переходят из руки в руку
        for (const entry of room.gameLog.slice(logSeen)) {
            const problem = logEntryProblem(entry, names)
            if (problem) report(found.broken, 'запись журнала не в порядке', problem)
        }
        logSeen = room.gameLog.length
    }

    const badIndex = () => pick([-1, 0, 1, 2, 3, 4, 5, 99, 1.5, '1', null, undefined])
    const badTarget = () => pick([-1, ...names.map((_, index) => index), 11, 12, null, 'x'])
    const anyUser = () => pick([...names, 'ghost'])
    const commands = [
        ['grab-card'],
        ['drop-card', badIndex],
        ['play-card', badIndex, badTarget],
        ['vilojit-kartu-na-obmen', badIndex],
        ['resolve-obmen', badIndex],
        ['resolve-action', badIndex],
        ['resolve-pass-action'],
        ['resolve-soblazn', badIndex],
        ['panic-action', badTarget, badIndex, badIndex, badIndex, badIndex],
        ['update-avatar', () => pick([1, 2, 3])],
        ['toggle-lock'],
        ['set-timer', () => pick([5, 15, 35, 69]), () => pick([10, 35, 99])],
    ]

    for (let step = 1; step <= STEPS; step++) {
        const [event, ...makers] = pick(commands)
        const user = anyUser()
        const args = makers.map(make => make())
        lastMove = `${user} → ${event}(${args.map(arg => JSON.stringify(arg)).join(', ')})`
        h.act(user, event, ...args)
        if (room.phase === 0) start()
        check()
        const ms = pick(TICKS)
        lastMove = `таймер ${ms} мс`
        h.tick(ms)
        if (room.phase === 0) start()
        check()
    }
}

test(`Случайные партии: ${GAMES} партий со случайными командами — сервер не падает и не теряет карты`, () => {
    const found = { crashes: new Map(), broken: new Map() }
    for (let seed = 1; seed <= GAMES; seed++) randomGame(seed, found)

    const lines = []
    for (const [kind, entry] of [...found.crashes, ...found.broken]) {
        lines.push(`${kind} — ${entry.count} раз(а). Пример: ${entry.example}`)
    }
    assert.equal(lines.length, 0, `\nНайдено разных нарушений: ${lines.length}\n${lines.slice(0, 12).join('\n')}`)
})
