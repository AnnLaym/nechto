'use strict'
// «Стол»: игра без экрана.
// Создаёт комнату на подделке платформы, фиксирует время и случайность,
// даёт команды игроков и проверки по сообщениям, которые игра отправила.
const path = require('node:path')
const assert = require('node:assert/strict')
const { mock } = require('node:test')
const { createPlatform, withSettings, ROOT } = require('./platform.cjs')
const utils = require(path.join(ROOT, 'utils.cjs'))

const ZARAJENIE = 'zarajenie'
const games = []
const originalRandom = Math.random
const originalShuffle = utils.shuffleArray
const originalConsoleError = console.error

// Карта по id; для «Заражения» — с номером: card('zarajenie', 3).
function card(id, zNumber) {
    if (zNumber !== undefined) return { ...utils.cardsDeck[ZARAJENIE], zNumber }
    if (!utils.cardsDeck[id]) throw new Error(`в колоде нет карты с id "${id}"`)
    return utils.cardsDeck[id]
}

// Карты из списка: ['topor', 'viski', ['zarajenie', 3]].
function cards(list) {
    return list.map(item => (Array.isArray(item) ? card(...item) : card(item)))
}

const ids = (list) => list.map(item => item.id)

// «Заражения» для списка карт: infections(2, 'topor') → [['zarajenie', 0], ['zarajenie', 1], 'topor'].
const infections = (count, ...rest) => [...Array.from({ length: count }, (_, number) => [ZARAJENIE, number]), ...rest]

// Рука из count «Заражений», добитая немыми картами событий до четырёх карт: withInfections(2, 'topor').
const withInfections = (count, ...rest) => infections(count, ...rest, ...['viski', 'analiz', 'podozrenie'].slice(0, 4 - count - rest.length))

// Имена игроков: players(4) → ['p1', 'p2', 'p3', 'p4'].
const players = (count, prefix = 'p') => Array.from({ length: count }, (_, index) => `${prefix}${index + 1}`)

// Личное состояние зрителя: партия ничего личного ему не показывает — рука, роли, показанные лично карты
// и отметка полученной карты приходят пустыми, а не пропущенными.
const NO_PERSONAL_STATE = Object.freeze({
    nechto: null,
    zarajennie: null,
    umerZarajennim: null,
    chelovek: null,
    cards: null,
    chekCards: null,
    receivedCard: null,
})

function createGame(settings) {
    mock.timers.reset()
    mock.timers.enable({ apis: ['Date', 'setInterval'] })

    const platform = createPlatform()
    const game = withSettings(settings, () => new platform.GameState('host', {}, platform.userRegistry, platform.registry))
    const h = { platform, game, consoleErrors: [], errors: platform.logs, errorsAllowed: false }
    // Разрешает внутреннюю ошибку сервера: тест вызывает её специально.
    // Без этого тест, в котором ошибка случилась, падает — см. disposeGames.
    h.allowErrors = () => {
        h.errorsAllowed = true
        return h
    }

    // Случайность зафиксирована:
    // - перемешивание не меняет порядок, значит рассадка и первый ход предсказуемы,
    //   а «случайный» выбор всегда берёт первое подходящее;
    // - Math.random даёт одно и то же число: направление хода «по часовой», колода каждый раз одинаковая.
    Math.random = () => 0.5
    utils.shuffleArray = (array) => array
    console.error = (...args) => h.consoleErrors.push(args.map(arg => (arg instanceof Error ? arg.stack : String(arg))).join(' '))

    // --- стол ---------------------------------------------------------------

    // Сажает игроков за стол по порядку: первый становится хостом.
    h.table = (users) => {
        users.forEach((user) => {
            game.userJoin({ userId: user, userName: user })
            game.userEvent(user, 'players-join', [users.indexOf(user)])
        })
        game.room.hostId = users[0]
        return h
    }
    h.join = (user) => game.userJoin({ userId: user, userName: user })
    h.seat = (user, slot) => game.userEvent(user, 'players-join', [slot])
    h.watch = (user) => {
        game.userJoin({ userId: user, userName: user })
        game.userEvent(user, 'spectators-join', [])
    }
    h.leave = (user) => game.userLeft(user)

    // Журнал партии: все записи либо появившиеся с начала последней команды игрока или шага таймера.
    let logStart = 0
    h.log = () => [...game.room.gameLog]
    h.newLog = () => game.room.gameLog.slice(logStart)
    // Команда игрока: act('p1', 'grab-card'), act('p1', 'play-card', 0, 2).
    h.act = (user, event, ...args) => {
        logStart = game.room.gameLog.length
        game.userEvent(user, event, args)
        return h
    }
    h.start = () => h.act(game.room.hostId, 'start-game')

    // --- что видно игрокам --------------------------------------------------

    // Последнее сообщение этого типа этому игроку.
    h.last = (user, event) => {
        for (let i = platform.sent.length - 1; i >= 0; i--) {
            if (platform.sent[i].user === user && platform.sent[i].event === event) return platform.sent[i].data
        }
        return undefined
    }
    // Общее состояние: последнее сообщение state.
    h.common = () => {
        for (let i = platform.sent.length - 1; i >= 0; i--) {
            if (platform.sent[i].event === 'state') return platform.sent[i].data
        }
        return undefined
    }
    // Что видит игрок: общее состояние, дополненное его личным.
    h.view = (user) => ({ ...h.common(), ...h.last(user, 'player-state') })
    // Снимок всего состояния игры без таймеров и служебного счётчика. Не меняется, если команда ничего не сделала.
    h.digest = () => JSON.stringify([{ ...game.room, time: 0, fullTimer: 0 }, { ...game.state, playersCount: 0 }])
    // Проверяет, что команда ничего не изменила: состояние игроков осталось тем же.
    h.unchanged = (user, event, ...args) => {
        const before = h.digest()
        game.userEvent(user, event, args)
        if (h.digest() !== before) {
            assert.fail(`команда ${event} от ${user} изменила состояние`)
        }
        return h
    }

    // --- внутреннее состояние (для расстановки и точечных проверок) ----------

    h.slot = (user) => game.room.playerSlots.indexOf(user)
    // Фаза и очередь прямо из комнаты: последнее сообщение могло не уйти, если команда оборвалась ошибкой.
    h.phase = () => game.room.phase
    h.userAt = (slot) => game.room.playerSlots[slot]
    h.hand = (user) => ids(game.state.playerHand[h.slot(user)] ?? [])
    h.handCards = (user) => game.state.playerHand[h.slot(user)] ?? []
    // Живые игроки в порядке хода, начиная с текущего.
    h.order = () => {
        const alive = Object.keys(game.state.playerHand).map(Number)
        const sorted = game.room.invertDirection ? [...alive].sort((a, b) => b - a) : [...alive].sort((a, b) => a - b)
        const start = sorted.indexOf(game.room.currentPlayer)
        return sorted.slice(start).concat(sorted.slice(0, start)).map(slot => h.userAt(slot))
    }
    h.nextOf = (user) => {
        const order = h.order()
        return order[(order.indexOf(user) + 1) % order.length]
    }
    // Сосед по часовой стрелке — следующий живый по возрастанию мест, независимо от направления хода.
    const clockwiseNextOf = (user) => {
        const alive = Object.keys(game.state.playerHand).map(Number).sort((a, b) => a - b)
        return h.userAt(alive[(alive.indexOf(h.slot(user)) + 1) % alive.length])
    }

    // --- расстановка партии --------------------------------------------------

    // Задаёт руку игрока.
    h.give = (user, hand) => {
        game.state.playerHand[h.slot(user)] = cards(hand)
        return h
    }
    h.deck = (list) => {
        game.state.deck = cards(list)
        return h
    }
    h.discard = (list) => {
        game.state.discard = cards(list)
        return h
    }
    // Роли: roles({ nechto: 'p1', infected: ['p2'] }).
    h.roles = ({ nechto, infected = [] }) => {
        game.state.nechto = nechto ? h.slot(nechto) : null
        game.state.zarajennie = infected.map(user => h.slot(user))
        return h
    }
    h.isInfected = (user) => game.state.zarajennie.includes(h.slot(user))
    h.isNechto = (user) => game.state.nechto === h.slot(user)
    h.isAlive = (user) => Boolean(game.state.playerHand[h.slot(user)])
    h.quarantine = (user, turns = 2) => {
        game.room.karantin[h.slot(user)] = turns
        return h
    }
    // Дверь между двумя соседями. Как и сервер, хранится у того, кто в паре первый по часовой стрелке.
    h.door = (first, second) => {
        if (clockwiseNextOf(first) === second) game.room.dveri.push(h.slot(first))
        else if (clockwiseNextOf(second) === first) game.room.dveri.push(h.slot(second))
        else throw new Error(`${first} и ${second} не соседи`)
        return h
    }
    h.hasDoor = (first, second) => {
        const firstNext = clockwiseNextOf(first) === second
        const secondNext = clockwiseNextOf(second) === first
        if (!firstNext && !secondNext) return false
        return game.room.dveri.includes(h.slot(firstNext ? first : second))
    }
    // Очередь хода: turn('p2') или turn('p2', 'ccw').
    h.turn = (user, direction = 'cw') => {
        game.room.currentPlayer = h.slot(user)
        game.room.invertDirection = direction === 'ccw'
        return h
    }

    // --- время ---------------------------------------------------------------

    // Продвигает время: tick(15000) — прошли 15 секунд.
    h.tick = (ms) => {
        logStart = game.room.gameLog.length
        mock.timers.tick(ms)
    }

    // --- команды по id карты -------------------------------------------------

    h.indexOf = (user, id) => h.hand(user).indexOf(id)
    h.draw = (user) => h.act(user, 'grab-card')
    h.drop = (user, id) => h.act(user, 'drop-card', h.indexOf(user, id))
    // Сыграть карту события: на цель или без неё.
    h.play = (user, id, target) =>
        h.act(user, 'play-card', h.indexOf(user, id), target === undefined ? null : h.slot(target))
    h.put = (user, id) => h.act(user, 'vilojit-kartu-na-obmen', h.indexOf(user, id))
    h.answer = (user, id) => h.act(user, 'resolve-obmen', h.indexOf(user, id))
    // Карта-ответ: защита, отказ, выбор карты в «Соблазне».
    h.respond = (user, id) => h.act(user, 'resolve-action', h.indexOf(user, id))
    // Выбор по позиции: одна из трёх карт «Упорства».
    h.choose = (user, position) => h.act(user, 'resolve-action', position)
    // «Ок»: закрыть просмотр, отказаться от защиты, пас.
    h.ok = (user) => h.act(user, 'resolve-pass-action')
    // «Ок» на показ всем: игрок подтвердил, что посмотрел карты («Виски», «Уупс», «Время признаний»).
    h.seen = (user) => h.act(user, 'confirm-view')
    // Ход внутри «Паники»: panic('p1', { target: 'p2', index: 0, index1: 1 }).
    h.panic = (user, { target, index, index1, index2, index3 } = {}) =>
        h.act(user, 'panic-action', target === undefined ? null : h.slot(target),
            index ?? null, index1 ?? null, index2 ?? null, index3 ?? null)

    // --- готовые сценарии ----------------------------------------------------

    h.deckIds = () => ids(game.state.deck)
    h.discardIds = () => ids(game.state.discard)
    // Рассылает общее состояние после прямой расстановки: безобидная команда, которая ничего не меняет в партии.
    h.sync = (user = 'p1') => h.act(user, 'update-avatar', 0)
    h.alive = () => Object.keys(game.state.playerHand).map(Number).map(slot => h.userAt(slot))
    // Чистая партия: роли по списку (без него — никого), заданные руки и колода, ходит игрок.
    // Роли и руки задаются напрямую: в настоящей раздаче они случайны.
    h.fresh = ({ hands = {}, roles, deck: deckList, discard: discardList, turn = 'p1', direction } = {}) => {
        for (const user of h.alive()) h.give(user, hands[user] ?? ['podozrenie', 'analiz', 'topor', 'viski'])
        h.roles(roles ?? {})
        h.deck(deckList ?? ['strah', 'mimo', 'netUjSpasibo', 'uups', 'glyadiPoStoronam', 'karantin'])
        if (discardList) h.discard(discardList)
        h.turn(turn, direction)
        return h
    }
    // Ход дошёл до розыгрыша: игрок взял карту.
    h.toPlay = (user = 'p1') => h.draw(user)
    // Ход дошёл до обмена: игрок взял карту и сбросил её же (пятую в руке).
    h.toExchange = (user = 'p1') => {
        h.draw(user)
        h.act(user, 'drop-card', 4)
        return h
    }

    games.push(h)
    return h
}

// Вызывается после каждого теста: снимает таймеры и возвращает случайность и вывод как было.
// Внутренняя ошибка сервера — всегда дефект: тест, в котором она случилась, падает,
// даже если сама проверка теста сошлась. Ожидаемую ошибку разрешает h.allowErrors().
function disposeGames() {
    const failed = games.filter(h => !h.errorsAllowed && (h.consoleErrors.length || h.errors.length))
    const details = failed.map(h => h.consoleErrors.join('\n') || h.errors.join('\n')).join('\n')
    games.splice(0).forEach(() => mock.timers.reset())
    Math.random = originalRandom
    utils.shuffleArray = originalShuffle
    console.error = originalConsoleError
    assert.equal(failed.length, 0, `внутренняя ошибка сервера:\n${details}`)
}

// Случайность по зерну: для «случайных партий». После теста disposeGames всё вернёт.
function seedRandom(seed) {
    // mulberry32: одинаковое зерно даёт одинаковую последовательность
    let value = seed
    const next = () => {
        value = (value + 0x6d2b79f5) | 0
        let t = Math.imul(value ^ (value >>> 15), 1 | value)
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
    Math.random = next
    utils.shuffleArray = originalShuffle
    return next
}

// Смерть от «Заражений» зависит от режима комнаты, а его исходное значение задаёт настройка модуля:
// выключена — смертельны четыре карты, включена — три. Сам режим переключает хост в лобби.
// cards и fewer — то же число карт словами, для названий тестов.
const LETHAL_INFECTIONS_VARIANTS = [
    { deathFromThreeInfections: false, lethal: 4, cards: 'четыре', fewer: 'три' },
    { deathFromThreeInfections: true, lethal: 3, cards: 'три', fewer: 'две' },
]

module.exports = { createGame, disposeGames, card, cards, infections, withInfections, ids, players, seedRandom, utils, LETHAL_INFECTIONS_VARIANTS, NO_PERSONAL_STATE }
