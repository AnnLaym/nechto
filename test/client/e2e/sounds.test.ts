import { createRequire } from 'node:module'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { isAwaited, isSharedShow, NechtoState } from '../../../src/service'
import { card, deckOf, disposeTables, fullDeck, openTable, Table } from './table'

const require = createRequire(import.meta.url)
const { seedRandom } = require('../../kit/game.cjs')

beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] })
})
afterEach(disposeTables)

// Звук карты назван по id карты, звук события — по событию.
const CARD_SOUNDS = ['topor', 'glyadiPoStoronam', 'viski', 'uporstvo', 'mneIZdesNePloha', 'strah', 'podozrenie', 'analiz', 'lovecraft']
const KILL_SOUNDS = ['ognemet', 'necronomicon', 'dynamite']
// Звуки «Мимо», «Соблазн» и «Никакого шашлыка» записаны, но ни на что не назначены: для них события нет.

const readyCount = (state: NechtoState) => Object.values(state.readyPlayers).filter(Boolean).length
const seated = (state: NechtoState) => state.playerSlots.filter((player) => player !== null).sort().join()
const taken = (state: NechtoState) => state.playerSlots.map((player) => player !== null).join()

// Карантин кому-то поставили или отсчитали шаг. Только в партии: в лобби на столе лежит карантин с прошлой.
// Как в звуке, считается по игрокам: при пересадке картой карантин едет вместе с игроком. Кто пересел сам — занятые места
// изменились, — карантин на новом месте не ставил: он мог застать его там.
function quarantined(before: NechtoState, after: NechtoState) {
    if (before.phase === 0) return false
    const seatsKept = taken(before) === taken(after)
    return [...new Set([...before.playerSlots, ...after.playerSlots])].some((player) => {
        if (player === null) return false
        const wasSlot = before.playerSlots.indexOf(player)
        const nowSlot = after.playerSlots.indexOf(player)
        if (wasSlot === -1 || nowSlot === -1) return false
        if (!seatsKept && wasSlot !== nowSlot) return false
        const now = after.karantin?.[nowSlot] ?? 0
        const was = before.karantin?.[wasSlot] ?? 0
        return (now === 2 && was !== 2) || now === was - 1
    })
}

// Записи журнала, которых в сообщении не было: каждый розыгрыш и каждая защита пишут свою запись и уходят с ней одним сообщением.
const addedEntries = (before: NechtoState, after: NechtoState) =>
    after.gameLog.length > before.gameLog.length ? after.gameLog.slice(before.gameLog.length) : []

// Цель последней записи журнала выбыла в этом сообщении.
function justKilled(before: NechtoState, after: NechtoState) {
    const last = after.gameLog[after.gameLog.length - 1]
    const killedSlot = last?.actors?.[1] === undefined ? -1 : after.playerSlots.indexOf(last?.actors?.[1] as string)
    return Boolean(after.umerSlots?.includes(killedSlot) && !before.umerSlots?.includes(killedSlot) && before.umerSlots?.length !== after.umerSlots?.length)
}

// Звуки карт, чьё событие произошло в сообщении: розыгрыш и защита — по новой записи журнала с картой, «Огнемёт»,
// «Некрономикон» и «Динамит» — по выбытию цели. Звук карты слышат все экраны, кому бы она ни доставалась.
function cardSoundsOf(before: NechtoState, after: NechtoState): Set<string> {
    const sounds = new Set<string>()
    for (const entry of addedEntries(before, after)) {
        const id = entry.card?.id
        if (id !== undefined && CARD_SOUNDS.includes(id)) sounds.add(`${id}.mp3`)
    }
    if (justKilled(before, after)) {
        const id = after.action
        if (typeof id === 'string' && KILL_SOUNDS.includes(id)) sounds.add(`${id}.mp3`)
    }
    return sounds
}

// Объясним ли каждый услышанный звук: событие звука произошло в том же сообщении. Условия — только необходимые:
// тест не требует, чтобы звук прозвучал, — он требует, чтобы прозвучавший имел причину.
// before и after — состояние экрана до и после сообщения, was — прошлое личное состояние (для звуков роли).
function unexplained(before: NechtoState, after: NechtoState, was: NechtoState | null, heard: string[]): string[] {
    if (!before.inited) return []
    const mine = before.userSlot !== null && after.userSlot !== null
    // Роли приходят личным сообщением и сравниваются с прошедшим личным — у того, кто сидел за столом и тогда, и на том же
    // месте: вставший получает личное состояние без ролей, а пересевший на чужое место — роль этого места.
    // В лобби роли не меняются: там раскрыты итоги партии.
    const wasSeat = was === null || was.inited ? was?.userSlot : after.userSlot
    const roles = was !== null && after.userSlot !== null && wasSeat === after.userSlot && before.phase !== 0
    const explain: Record<string, boolean> = {
        'startRound.mp3': mine && before.currentPlayer !== before.userSlot && after.currentPlayer === after.userSlot,
        'startGame.mp3': before.phase === 0 && after.phase === 1 && !after.startWithNechto,
        'startWithNechto.mp3': before.phase === 0 && after.phase === 1 && Boolean(after.startWithNechto),
        'panika.mp3': !before.currentPanika && Boolean(after.currentPanika),
        'grabCard.mp3': before.phase === 1 && after.phase === 2 && after.currentPlayer === after.userSlot,
        // Пересадка — те же игроки на тех же местах в другом порядке; изменился состав или занятые места — это не пересадка.
        'swapSeats.mp3':
            before.phase === 2 &&
            seated(before) === seated(after) &&
            taken(before) === taken(after) &&
            before.playerSlots.join() !== after.playerSlots.join(),
        'click.mp3': before.gameLog.length !== after.gameLog.length || readyCount(before) !== readyCount(after),
        'timerEnd.wav': (after.timerEnds ?? 0) > (before.timerEnds ?? 0) && isAwaited(after, after.userSlot),
        'nechtoWin.mp3': after.phase === 0 && after.phase !== before.phase && after.winner === 'nechto and team',
        'nechto.mp3': roles && after.nechto === after.userSlot && was?.nechto !== was?.userSlot,
        'zarajenie.mp3': roles && !was?.zarajennie?.includes(was.userSlot) && Boolean(after.zarajennie?.includes(after.userSlot)),
        'karantin.mp3': quarantined(before, after),
        'zakolchennayDver.mp3': Object.entries(after.dveriClient ?? {}).some(([slot, door]) => door?.next && !before.dveriClient?.[Number(slot)]?.next),
    }
    const allowed = new Set([...Object.keys(explain).filter((sound) => explain[sound]), ...cardSoundsOf(before, after)])
    return heard.filter((sound) => !allowed.has(sound))
}

// Событие без звука: карта сыграна или цель выбыла, а экран не услышал её звук. Зеркально unexplained.
const missing = (before: NechtoState, after: NechtoState, heard: string[]) =>
    before.inited ? [...cardSoundsOf(before, after)].filter((sound) => !heard.includes(sound)) : []

// Сколько сообщений дошло до экранов столов с прошлого замера: так проверка тишины отличает «действие прошло молча»
// от «действие не прошло».
let delivered = 0
// Последнее действие — по нему в сообщении об ошибке видно, какой командой вызван звук.
let lastAction = ''

// Следит за столом: каждое сообщение, дошедшее до экранов, проверяется в обе стороны — не было звука без события
// и событие не прошло без звука. Состояние экрана ведётся так же, как ведёт его сам экран (service.ts): общее сообщение
// накладывается на прежнее и приносит место игрока, личное — только личные поля. tally, если задан, считает услышанные звуки.
function listen(table: Table, tally?: Map<string, number>) {
    const views = new Map<string, { state: NechtoState; personal: NechtoState | null }>()
    let number = 0
    table.onPlayed = (user, event, data, heard) => {
        delivered++
        const view = views.get(user) ?? { state: { inited: false, gameLog: [], readyPlayers: {} } as NechtoState, personal: null }
        const before = view.state
        const personal = event === 'player-state'
        const after = {
            ...before,
            ...data,
            userId: user,
            ...(personal ? {} : { userSlot: (data as NechtoState).playerSlots.indexOf(user) === -1 ? null : (data as NechtoState).playerSlots.indexOf(user) }),
        } as NechtoState
        view.state = after
        const was = personal ? view.personal : null
        const extra = unexplained(before, after, was, heard)
        const absent = missing(before, after, heard)
        if (personal) view.personal = after
        for (const sound of heard) tally?.set(sound, (tally.get(sound) ?? 0) + 1)
        const where = `сообщение №${++number} экрану ${user} (${event}; фаза ${after.phase}, ходит ${after.currentPlayer}, действие ${after.action})`
        expect(extra, `звук без своего события — ${where}; действие: ${lastAction}`).toEqual([])
        expect(absent, `событие без звука — ${where}; действие: ${lastAction}`).toEqual([])
    }
}

// Стол, на котором каждое дошедшее до экранов сообщение проверяется на звуки без события.
async function soundTable(count = 4, deck?: any[], tally?: Map<string, number>) {
    const table = await openTable(count, deck, { stepwise: true })
    listen(table, tally)
    return table
}

// Действие и всё, что сервер отправил из-за него экранам: звуки экранов с момента перед действием.
async function act(table: Table, action: () => unknown, label = '') {
    const mark = table.mark()
    lastAction = label || String(action)
    await action()
    await table.flush()
    return table.heard(mark)
}
const silence = (table: Table) => Object.fromEntries(Object.keys(table.screens).map((user) => [user, []]))
const everyScreen = (table: Table, ...sounds: string[]) => Object.fromEntries(Object.keys(table.screens).map((user) => [user, sounds]))

// Постороннее действие — не ход партии: оно доходит до экранов, и ни один не должен услышать ничего.
async function silent(table: Table, label: string, action: () => unknown) {
    const before = delivered
    expect(await act(table, action, label), label).toEqual(silence(table))
    expect(delivered, `${label}: действие не дошло до экранов`).toBeGreaterThan(before)
}

// Все садятся за стол через экран.
async function takeSeats(table: Table) {
    const { room } = table.game
    if (room.teamsLocked) await act(table, () => table.act(room.hostId, 'toggle-lock'))
    for (const user of Object.keys(table.screens)) {
        if (room.playerSlots.includes(user)) continue
        await table.screens[user].freeSeat().find('.join-seat').trigger('click')
        await table.flush()
    }
}
// Все садятся, и хост начинает партию через экран.
async function sitDown(table: Table) {
    await takeSeats(table)
    await table.screens[table.game.room.hostId].clickIcon('play_arrow')
    await table.flush()
}

// Карта через экран: выбрать в руке, при необходимости указать цель и нажать кнопку — «сыграть» или, в обмене, «положить карту на обмен».
async function playCard(table: Table, user: string, id: string, button = 'сыграть', target?: string) {
    const screen = table.screens[user]
    await screen.clickHand(id)
    await table.flush()
    if (target) {
        await screen.seatOf(target).trigger('click')
        await table.flush()
    }
    await screen.clickButton(button)
}

type Action = [label: string, run: () => unknown]
// Приём — посторонние действия подряд (встал — вернулся, пауза — снята, передал хоста — вернул); после приёма комната в прежнем виде.
type Move = Action[]

// Посторонние действия — всё, что бывает в комнате помимо самой игры, по приёмам. mover — кто встаёт и возвращается.
function noise(table: Table, mover = 'p4'): Move[] {
    const { room } = table.game
    const host = () => room.hostId as string
    const first = host()
    // Первый не-хост из экранов стола.
    const guest = Object.keys(table.screens).find((name) => name !== first) ?? first
    const seatOf = (user: string) => room.playerSlots.indexOf(user)
    const guestSeat = seatOf(guest)
    const free = () => room.playerSlots.findIndex((player: unknown, slot: number) => player === null && slot !== guestSeat)
    const moverSeat = seatOf(mover)
    const lobby = room.phase === 0
    const locked = room.teamsLocked
    const lock = (label: string): Action => [label, () => table.act(host(), 'toggle-lock')]
    const one = (label: string, run: () => unknown): Move => [[label, run]]
    const toggle = (label: string, event: string): Move => [
        [`хост выключил ${label}`, () => table.act(host(), event)],
        [`хост включил ${label}`, () => table.act(host(), event)],
    ]
    return [
        ...(moverSeat === -1
            ? []
            : [
                  [
                      ...(locked ? [lock('хост снял замок мест')] : []),
                      [`${mover} встал из-за стола`, () => table.act(mover, 'spectators-join')],
                      [`${mover} вернулся за стол`, () => table.act(mover, 'players-join', moverSeat)],
                      ...(lobby
                          ? [
                                [`хост убрал ${mover} из-за стола`, () => table.act(host(), 'remove-player', mover)],
                                [`${mover} снова сел`, () => table.act(mover, 'players-join', moverSeat)],
                            ]
                          : []),
                      ...(locked ? [lock('хост поставил замок мест')] : []),
                  ],
              ]),
        ...(lobby
            ? [
                  [
                      [`${guest} пересел на другое место`, () => table.act(guest, 'players-join', free())],
                      [`${guest} вернулся на место`, () => table.act(guest, 'players-join', guestSeat)],
                  ],
                  one('хост перемешал места', () => table.act(host(), 'shuffle-players')),
                  toggle('«Старт с Нечто»', 'start-with-nechto'),
                  toggle('режим смерти', 'toggle-death-from-three'),
                  one('хост задал промокарты', () => table.act(host(), 'set-promo', true, true, true)),
                  one('хост сбросил стол', () => table.act(host(), 'abort-game')),
              ]
            : []),
        [['пауза', () => table.act(host(), 'toggle-pause')], ['пауза снята', () => table.act(host(), 'toggle-pause')]],
        one(`${guest} сменил аватар`, () => table.act(guest, 'update-avatar', 2)),
        one('хост поменял время на ход', () => table.act(host(), 'set-timer', 20, 40)),
        [
            [`${mover} отключился`, () => table.game.userLeft(mover)],
            [`${mover} вернулся в комнату`, () => table.game.userJoin({ userId: mover, userName: mover })],
        ],
        [
            [`хост передал хоста ${guest}`, () => table.act(first, 'give-host', guest)],
            [`хост вернул хоста ${first}`, () => table.act(guest, 'give-host', first)],
        ],
    ]
}
// Один приём посторонних действий — каждое его действие беззвучно.
async function walk(table: Table, move: Move) {
    for (const [label, run] of move) await silent(table, label, run)
}
// Все посторонние действия по очереди — беззвучно.
async function noisePass(table: Table, mover?: string) {
    for (const move of noise(table, mover)) await walk(table, move)
}

// Ход без карт: игрок берёт карту, сбрасывает первую, кладёт первую на обмен, сосед отвечает своей — ход переходит дальше.
async function plainTurn(table: Table, user: string) {
    await act(table, () => table.act(user, 'grab-card'))
    await act(table, () => table.act(user, 'drop-card', 0))
    return answerExchange(table, user)
}
// Игрок кладёт первую карту на обмен, а тот, кого выбрали, отвечает своей первой.
async function answerExchange(table: Table, user: string) {
    await act(table, () => table.act(user, 'vilojit-kartu-na-obmen', 0))
    const neighbour = String(table.view(user).playerSlots[table.view(user).target])
    return act(table, () => table.act(neighbour, 'resolve-obmen', 0))
}

// Первые карты колоды уходят в стартовые руки по четыре на игрока: p1 — «Виски», «Анализ», «Топор», «Карантин».
const DECK = deckOf(['viski', 'analiz', 'topor', 'karantin', 'strah', 'mimo', 'netUjSpasibo', 'glyadiPoStoronam'])

describe('Звуки партии — только на события партии', () => {
    it('«Виски», пауза, замок мест — встал и вернулся на своём ходу: без звука', async () => {
        const table = await soundTable(4, DECK)
        await sitDown(table)
        const p1 = table.screens.p1
        await act(table, () => p1.clickButton('взять карту'))
        expect(await act(table, () => playCard(table, 'p1', 'viski'))).toEqual(everyScreen(table, 'click.mp3', 'viski.mp3'))

        // Как в партии пользователя: показ висит, ход его — и посторонние действия не звучат. Встаёт и показавший,
        // и тот, кому ещё предстоит нажать «ок»: после возврата его «ок» закрывает показ.
        await noisePass(table, 'p1')
        await noisePass(table, 'p2')

        // Показ закрывают остальные; «ок» каждого — щелчок на всех экранах (правило готовности), и ничего больше.
        await act(table, () => table.tick(1100))
        for (const name of ['p2', 'p3', 'p4']) {
            expect(await act(table, () => table.screens[name].clickButton('ок')), name).toEqual(everyScreen(table, 'click.mp3'))
        }

        // Ход идёт по кругу и возвращается к встававшему: начало его хода звучит, как и раньше.
        await act(table, () => playCard(table, 'p1', 'analiz', 'положить карту на обмен'))
        const heard = { p1: [] as string[] }
        const turn = await act(table, () => table.act('p2', 'resolve-obmen', 0))
        heard.p1.push(...turn.p1)
        for (const name of ['p2', 'p3', 'p4']) heard.p1.push(...(await plainTurn(table, name)).p1)
        expect(table.view('p1').currentPlayer, 'ход вернулся к p1').toBe(0)
        expect(heard.p1.filter((sound) => sound === 'startRound.mp3'), 'начало хода p1 — один раз').toEqual(['startRound.mp3'])
    })

    it('посторонние действия в лобби — без звука', async () => {
        const table = await soundTable(5)
        await takeSeats(table)
        await noisePass(table)
    })

    it('посторонние действия после каждого шага партии — без звука', async () => {
        const table = await soundTable(4, DECK)
        await takeSeats(table)
        await noisePass(table)
        // Начало партии: её запись в журнале и первый ход — p1.
        expect(await act(table, () => table.screens.p1.clickIcon('play_arrow'))).toEqual({
            ...everyScreen(table, 'startWithNechto.mp3', 'click.mp3'),
            p1: ['startRound.mp3', 'startWithNechto.mp3', 'click.mp3'],
        })
        await noisePass(table)
        expect(await act(table, () => table.screens.p1.clickButton('взять карту'))).toEqual({ ...everyScreen(table, 'click.mp3'), p1: ['grabCard.mp3', 'click.mp3'] })
        await noisePass(table)
        // «Анализ» висит, пока p1 смотрит руку p2.
        expect(await act(table, () => playCard(table, 'p1', 'analiz', 'сыграть', 'p2'))).toEqual(everyScreen(table, 'click.mp3', 'analiz.mp3'))
        await noisePass(table)
        await act(table, async () => {
            await table.tick(1100)
            await table.screens.p1.clickButton('ок')
        })
        await noisePass(table)
        // Обмен: p1 кладёт карту, p2 отвечает — ход p2.
        await act(table, () => playCard(table, 'p1', 'topor', 'положить карту на обмен'))
        expect((await act(table, () => table.act('p2', 'resolve-obmen', 0))).p2).toEqual(expect.arrayContaining(['startRound.mp3']))
        await noisePass(table, 'p1')
        // Ход по кругу без карт: взять, сбросить, положить на обмен, получить ответ — на каждом шаге посторонние действия.
        for (const name of ['p2', 'p3', 'p4']) {
            await act(table, () => table.act(name, 'grab-card'))
            await noisePass(table)
            await act(table, () => table.act(name, 'drop-card', 0))
            await noisePass(table)
            await act(table, () => table.act(name, 'vilojit-kartu-na-obmen', 0))
            await noisePass(table)
            const neighbour = String(table.view(name).playerSlots[table.view(name).target])
            await act(table, () => table.act(neighbour, 'resolve-obmen', 0))
            await noisePass(table)
        }
        expect(table.view('p1').currentPlayer).toBe(0)
    })

    it.each(['analiz', 'podozrenie'])('«%s» звучит один раз, пока игрок смотрит руку', async (id) => {
        const table = await soundTable(4, DECK)
        await sitDown(table)
        const p1 = table.screens.p1
        await act(table, () => p1.clickButton('взять карту'))
        // Пятая карта в колоде сценария — «Подозрение».
        expect(await act(table, () => playCard(table, 'p1', id, 'сыграть', 'p2'))).toEqual(everyScreen(table, 'click.mp3', `${id}.mp3`))

        // Действие висит: состояние приходит снова — с посторонними изменениями и с сигналом таймера.
        // Посторонние действия задали время шага 40 секунд: сигнал звучит за четверть до конца, на тридцатой.
        await noisePass(table, 'p1')
        expect(await act(table, () => table.tick(31000)), 'сигнал конца таймера — только у того, кого ждут').toEqual({ ...everyScreen(table), p1: ['timerEnd.wav'] })
        expect(await act(table, async () => {
            await table.tick(1100)
            await p1.clickButton('ок')
        })).toEqual(silence(table))
    })

    it('в лобби после партии: роли раскрыты, и вставание, возврат и пересадка — без звука', async () => {
        const table = await soundTable(4, DECK)
        await sitDown(table)
        // Роли, как после настоящей партии: p3 — Нечто, p2 — заражённый.
        const { state, room } = table.game
        state.zarajennie.push(1)
        state.nechto = 2
        await act(table, () => table.screens.p1.clickButton('взять карту'))
        await act(table, () => table.act('p1', 'abort-game'))
        expect(table.view('p1').phase).toBe(0)
        // Карантин с прошлой партии остался на местах 5 и 6; на шестом уже отсчитан шаг.
        room.karantin = { 5: 2, 6: 1 }

        if (room.teamsLocked) await silent(table, 'замок снят', () => table.act('p1', 'toggle-lock'))
        for (const name of ['p2', 'p3', 'p4']) {
            await silent(table, `${name} встал`, () => table.act(name, 'spectators-join'))
            await silent(table, `${name} вернулся`, () => table.act(name, 'players-join', Number(name[1]) - 1))
        }
        await silent(table, 'p3 встал', () => table.act('p3', 'spectators-join'))
        await silent(table, 'человек пересел на место Нечто', () => table.act('p4', 'players-join', 2))
        await silent(table, 'заражённый пересел на место с карантином', () => table.act('p2', 'players-join', 6))
        await silent(table, 'заражённый ушёл с места карантина', () => table.act('p2', 'players-join', 1))
        await silent(table, 'человек сел на место с карантином', () => table.act('p3', 'players-join', 5))
        await silent(table, 'хост перемешал места', () => table.act('p1', 'shuffle-players'))
        await silent(table, 'хост сбросил стол', () => table.act('p1', 'abort-game'))
        // Карантин, оставшийся на месте игрока к началу новой партии, при раздаче мест уходит без звука.
        room.karantin = { [room.playerSlots.indexOf('p1')]: 1 }
        const heard = await act(table, () => table.screens.p1.clickIcon('play_arrow'))
        const first = table.view('p1').playerSlots[table.view('p1').currentPlayer]
        expect(heard).toEqual({
            ...everyScreen(table, 'startWithNechto.mp3', 'click.mp3'),
            [first]: ['startRound.mp3', 'startWithNechto.mp3', 'click.mp3'],
        })
    })

    it('конец партии: зритель слышит только запись в журнале', async () => {
        const table = await soundTable(5, DECK)
        const { room } = table.game
        // За стол садятся четверо; p5 с самого начала зритель.
        if (room.teamsLocked) await act(table, () => table.act('p1', 'toggle-lock'))
        for (const name of ['p1', 'p2', 'p3', 'p4']) {
            await table.screens[name].freeSeat().find('.join-seat').trigger('click')
            await table.flush()
        }
        if (!room.teamsLocked) await act(table, () => table.act('p1', 'toggle-lock'))
        await act(table, () => table.screens.p1.clickIcon('play_arrow'))
        expect(room.playerSlots.includes('p5')).toBe(false)
        await act(table, () => table.screens.p1.clickButton('взять карту'))
        expect(await act(table, () => table.act('p1', 'abort-game'))).toEqual(everyScreen(table, 'click.mp3'))
        expect(table.view('p5').phase).toBe(0)
    })

    it('посреди партии при снятом замке: пересел на место с карантином и на место Нечто — без звука', async () => {
        const table = await soundTable(4, DECK)
        await sitDown(table)
        const { room, state } = table.game
        // p2 — Нечто; на месте 5 стоит карантин, как после карты «Карантин».
        state.nechto = 1
        room.karantin[5] = 2
        await act(table, () => table.screens.p1.clickButton('взять карту'))
        if (room.teamsLocked) await silent(table, 'замок снят', () => table.act('p1', 'toggle-lock'))
        await silent(table, 'p4 встал', () => table.act('p4', 'spectators-join'))
        await silent(table, 'p4 сел на место с карантином', () => table.act('p4', 'players-join', 5))
        await silent(table, 'p2 — Нечто — встал', () => table.act('p2', 'spectators-join'))
        await silent(table, 'p4 пересел на место Нечто', () => table.act('p4', 'players-join', 1))
    })
})

// За «Упорством» ход не кончается: выбрав одну карту из трёх, игрок снова держит пять карт и в тот же ход играет ещё одну.
// Звук каждой карты — по её записи в журнале, а не по тому, какая запись была последней прежде.
describe('Звук карты — на каждой сыгранной карте', () => {
    // Ход p1 до розыгрыша: в руке заданные карты, и он берёт пятую.
    async function p1Draws(table: Table, ...ids: string[]) {
        const { state, room } = table.game
        state.playerHand[room.playerSlots.indexOf('p1')] = [...ids.map((id) => card(id)), card('karantin'), card('mimo')].slice(0, 4)
        await act(table, () => table.screens.p1.clickButton('взять карту'))
    }
    // p1 играет «Упорство» через экран и выбирает карту из трёх: выбор записи в журнал не пишет и молчит.
    async function persistence(table: Table) {
        expect(await act(table, () => playCard(table, 'p1', 'uporstvo'))).toEqual(everyScreen(table, 'click.mp3', 'uporstvo.mp3'))
        expect(await act(table, () => table.act('p1', 'resolve-action', 0))).toEqual(silence(table))
        expect(table.hand('p1'), 'после выбора в руке снова пять карт').toHaveLength(5)
        expect(table.view('p1').phase, 'после выбора — снова розыгрыш').toBe(2)
    }

    it('«Упорство» следом за «Упорством» в том же ходу — оба со звуком, на всех экранах', async () => {
        const table = await soundTable(4, DECK)
        await sitDown(table)
        await p1Draws(table, 'uporstvo', 'uporstvo')
        await persistence(table)
        await persistence(table)
    })

    // Вторая карта — кому она адресована: без цели, себе или соседу p2.
    it.each([
        ['viski', undefined],
        ['glyadiPoStoronam', undefined],
        ['analiz', 'p2'],
        ['podozrenie', 'p2'],
    ])('«%s» следом за «Упорством» в том же ходу — со звуком, на всех экранах', async (id, target) => {
        const table = await soundTable(4, DECK)
        await sitDown(table)
        await p1Draws(table, 'uporstvo', id)
        await persistence(table)
        expect(await act(table, () => playCard(table, 'p1', id, 'сыграть', target))).toEqual(everyScreen(table, 'click.mp3', `${id}.mp3`))
    })

    it('«Топор» следом за «Упорством» в том же ходу — со звуком: дверь соседа снесена', async () => {
        const table = await soundTable(4, DECK)
        await sitDown(table)
        // Дверь между p1 и его соседом по часовой стоит с начала партии: в настоящей игре её ставит карта.
        table.game.room.dveri.push(0)
        await p1Draws(table, 'uporstvo', 'topor')
        await persistence(table)
        expect(await act(table, () => playCard(table, 'p1', 'topor', 'сыграть', 'p2'))).toEqual(everyScreen(table, 'click.mp3', 'topor.mp3'))
        expect(table.game.room.dveri).toEqual([])
    })
})

// Случайные партии с экранами: команды — по тому, кого партия ждёт, вперемешку с шагами по таймеру (так играют «кеки»
// тестового режима), с командами наугад и с посторонними приёмами. Зерно фиксировано: от запуска к запуску партии те же.
describe('Случайные партии со звуками', () => {
    const GAMES = 2
    const STEPS = 200
    // Доля шагов, которые партия делает сама — по таймеру.
    const TIMEOUTS = 0.25
    // Доля команд наугад: неверный исполнитель, номер карты или цель.
    const JUNK = 0.1
    // Доля шагов, после которых кто-то делает посторонний приём.
    const NOISE = 0.15
    // Сколько команд попробовать на шаге, прежде чем оставить его таймеру.
    const TRIES = 6
    // Звуки главных событий: случайные партии должны до них дойти, иначе проверка тишины их вовсе не встретит.
    const MUST_HEAR = [
        'click.mp3',
        'startGame.mp3',
        'startRound.mp3',
        'grabCard.mp3',
        'timerEnd.wav',
        'nechto.mp3',
        'nechtoWin.mp3',
        'zarajenie.mp3',
        'swapSeats.mp3',
        // Карты: розыгрыш и защита — по записи журнала, «Огнемёт» — по выбытию цели.
        'uporstvo.mp3',
        'viski.mp3',
        'podozrenie.mp3',
        'glyadiPoStoronam.mp3',
        'mneIZdesNePloha.mp3',
        'ognemet.mp3',
        'zakolchennayDver.mp3',
    ]

    type Command = [user: string, event: string, ...args: unknown[]]

    // Отпечаток партии: меняется, когда партия сдвинулась. Так видно, приняла ли она команду.
    function imprint(table: Table) {
        const { room, state } = table.game
        return JSON.stringify([
            room.phase,
            room.currentPlayer,
            room.waitMoveSlot,
            room.target,
            room.action,
            room.currentPanika?.id,
            room.isObmenReady,
            room.showAllHand?.length,
            room.vremyaPriznaniySlot,
            room.dynamiteChoice,
            room.readyPlayers,
            room.karantin,
            room.dveri,
            state.nechto,
            state.zarajennie,
            state.uporstvoCards,
            state.tsepnayaReaksiaObmenKard,
            Object.values(state.playerHand).map((hand: any[]) => hand.map((item: any) => item.id).join()),
            state.deck?.length,
            state.discard?.length,
            room.gameLog?.length,
        ])
    }

    // Команда, которую партия скорее всего примет: действует тот, кого она ждёт, картой, которую правило пропускает.
    // Условия — как в обработчиках сервера. Null — команды нет: шаг кончится по таймеру.
    function likelyCommand(table: Table, random: () => number): Command | null {
        const { room, state } = table.game
        const pick = <T,>(list: T[]): T => list[Math.floor(random() * list.length)]
        // Три разных элемента списка.
        const draw = <T,>(list: T[]): T[] => [...list].sort(() => random() - 0.5).slice(0, 3)
        const user = (slot: unknown) => (Number.isInteger(slot) ? room.playerSlots[slot] : null)
        const anyone = () => pick(Object.keys(table.screens).filter((name) => room.playerSlots.includes(name)))
        // Живые — у кого есть рука.
        const alive = Object.keys(state.playerHand).map(Number).filter((slot) => user(slot) !== null)
        const cur = room.currentPlayer
        const tgt = room.target
        const current = user(cur) ?? anyone()
        const target = user(tgt) ?? anyone()
        const hand = (slot: number) => state.playerHand[slot] ?? []
        const sick = (slot: number) => hand(slot).filter((item: any) => item.id === 'zarajenie').length
        // Место в несколько шагов по кругу, мимо мест без руки; back — против хода.
        const hops = (from: number, back: boolean, steps = 1) => {
            for (let i = 0; i < steps; i++) {
                do {
                    from = back ? from - 1 : from + 1
                    if (from > 11) from = 0
                    if (from < 0) from = 11
                } while (!state.playerHand[from])
            }
            return from
        }
        const next = hops(cur, room.invertDirection)
        const prev = hops(cur, !room.invertDirection)
        // Номера карт руки, которые сервер разрешает отдать игроку to (canOfferCard): первые четыре, не «Нечто»;
        // «Заражение» — Нечто или заражённый, у которого таких карт больше одной, и только Нечто.
        const offerable = (slot: number, to: number) =>
            hand(slot)
                .map((item: any, index: number) => ({ item, index }))
                .filter(({ item, index }) => index < 4 && item.id !== 'nechto')
                .filter(
                    ({ item }) => item.id !== 'zarajenie' || slot === state.nechto || (to === state.nechto && state.zarajennie.includes(slot) && sick(slot) > 1)
                )
                .map(({ index }) => index)
        // Номера карт, которые сервер разрешает сбросить (canDropCard).
        const droppable = (slot: number) =>
            hand(slot)
                .map((item: any, index: number) => ({ item, index }))
                .filter(({ item, index }) => index < 5 && item.id !== 'nechto')
                .filter(({ item }) => item.id !== 'zarajenie' || slot === state.nechto || !state.zarajennie.includes(slot) || sick(slot) >= 2)
                .map(({ index }) => index)
        // Защита в обмене — «Нет, уж спасибо», «Страх», «Мимо» — картой из первых четырёх.
        const defenses = (slot: number): Command[] =>
            ['netUjSpasibo', 'strah', 'mimo']
                .map((id) => hand(slot).findIndex((item: any, index: number) => index < 4 && item.id === id))
                .filter((at) => at !== -1)
                .map((at) => [user(slot), 'resolve-action', at])

        if (room.phase === 1) return [current, 'grab-card']
        if (room.dynamiteChoice) return [current, 'throw-dynamite', pick(Object.values(room.dynamiteChoice))]
        // «Страх»: цель смотрит карту и закрывает просмотр.
        if (room.action === 'strah') return [target, 'resolve-pass-action']

        const panika = room.currentPanika?.id
        if (panika === 'tsepnayaReaksia') {
            // Карту выбирает каждый живой, кто ещё не выбрал.
            const choosers = alive.filter((slot) => state.tsepnayaReaksiaObmenKard[slot] === undefined && offerable(slot, hops(slot, room.invertDirection)).length)
            const chooser = pick(choosers)
            return chooser === undefined ? null : [user(chooser), 'panic-action', null, pick(offerable(chooser, hops(chooser, room.invertDirection)))]
        }
        if (panika === 'vremyaPriznaniy') {
            if (room.vremyaPriznaniySlot === null) return [current, 'panic-action']
            // Показ висит: его закрывают «ок» остальные живые, кто ещё не нажал, — показавший больше ничего не решает.
            // Часть показов закрывает таймер.
            if (room.showAllHand) {
                const viewers = alive.filter((slot) => slot !== room.vremyaPriznaniySlot && !room.readyPlayers[slot])
                return viewers.length && random() < 0.8 ? [user(pick(viewers)), 'confirm-view'] : null
            }
            // Без «Заражений» показывают все четыре карты; с ними — любую непустую часть руки, где есть «Заражение».
            const infection = hand(room.vremyaPriznaniySlot).findIndex((item: any) => item.id === 'zarajenie')
            const shown = infection === -1 ? [0, 1, 2, 3] : [0, 1, 2, 3].filter(() => random() < 0.5)
            if (infection !== -1 && !shown.includes(infection)) shown.splice(2, 1, infection)
            return [user(room.vremyaPriznaniySlot) ?? anyone(), 'panic-action', null, ...shown, ...Array(4 - shown.length).fill(null)]
        }
        if (panika === 'davaiDrujit') {
            if (room.isObmenReady) {
                const options = offerable(tgt, cur).map((index) => [target, 'panic-action', cur, index] as Command)
                return options.length ? pick(options) : null
            }
            // Зовут любого другого живого; иногда — того, кто в карантине: обмен с ним не начинается.
            const others = alive.filter((slot) => slot !== cur)
            if (!others.length) return null
            const blocked = others.filter((slot) => room.karantin[slot])
            const open = others.filter((slot) => !room.karantin[slot])
            const to = blocked.length && (random() < 0.15 || !open.length) ? pick(blocked) : pick(open)
            const options = offerable(cur, to).map((index) => [current, 'panic-action', to, index] as Command)
            return options.length || room.karantin[to] ? ([current, 'panic-action', to, options[0] ?? 0] as Command) : null
        }
        if (panika === 'razDva') {
            // Меняются с тем, кто через два места.
            const options = [hops(cur, false, 3), hops(cur, true, 3)].filter((slot) => !room.karantin[slot])
            return options.length ? [current, 'panic-action', pick(options)] : null
        }
        if (panika === 'ubiraysyaProch') {
            const options = alive.filter((slot) => slot !== cur && !room.karantin[slot])
            return options.length ? [current, 'panic-action', pick(options)] : null
        }
        if (panika === 'tolkoMejduNami') {
            // Сосед смотрит руку показавшего; после — закрывает просмотр.
            return tgt === null ? [current, 'panic-action', pick([next, prev])] : [target, 'resolve-pass-action']
        }
        if (panika === 'svidanieVSlepuyu') {
            const options = hand(cur)
                .map((item: any, index: number) => ({ item, index }))
                .filter(({ item, index }) => index < 4 && item.id !== 'nechto')
                .filter(({ item }) => item.id !== 'zarajenie' || !state.zarajennie.includes(cur) || sick(cur) > 1)
                .map(({ index }) => index)
            return options.length ? [current, 'panic-action', null, pick(options)] : null
        }
        if (panika === 'zabivchivost') {
            // Сбрасывают три разные карты, не «Нечто»; заражённый не остаётся без последнего «Заражения».
            const cards = [0, 1, 2, 3].map((index) => hand(cur)[index])
            const plain = [0, 1, 2, 3].filter((index) => cards[index].id !== 'nechto' && cards[index].id !== 'zarajenie')
            const infected = [0, 1, 2, 3].filter((index) => cards[index].id === 'zarajenie')
            const spare = state.zarajennie.includes(cur) ? Math.max(sick(cur) - 1, 0) : infected.length
            const pool = [...plain, ...infected.slice(0, spare)]
            return pool.length < 3 ? null : [current, 'panic-action', null, null, ...draw(pool)]
        }
        if (panika === 'iViEtoNazivaeteVecherinkoy' || panika === 'starieVerevki' || panika === 'triChetyre') return [current, 'panic-action']
        if (panika === 'uups' && !room.showAllHand) return [current, 'panic-action']
        // Показ всем («Виски», «Уупс»): «ок» нажимает живой, чью руку не показали и кто ещё не нажал. Часть показов закрывает таймер.
        if (isSharedShow(room)) {
            const viewers = alive.filter((slot) => slot !== cur && !room.readyPlayers[slot])
            return viewers.length && random() < 0.8 ? [user(pick(viewers)), 'confirm-view'] : null
        }

        const action = room.action
        if (action === 'podozrenie' || action === 'analiz' || action === 'lovecraft') return [current, 'resolve-pass-action']
        if (action === 'uporstvo') {
            // Среди взятых есть «Нечто» — выбрать можно только её.
            const cards = state.uporstvoCards as any[]
            const nechto = cards.findIndex((item) => item.id === 'nechto')
            return [current, 'resolve-action', nechto === -1 ? Math.floor(random() * Math.min(3, cards.length)) : nechto]
        }
        if (action === 'soblazn') {
            if (!room.isObmenReady) {
                const options = offerable(cur, tgt)
                return options.length ? [current, 'resolve-action', pick(options)] : null
            }
            // Цель отвечает своей картой или защищается.
            const options: Command[] = [...offerable(tgt, cur).map((index) => [target, 'resolve-soblazn', index] as Command), ...defenses(tgt)]
            return options.length ? pick(options) : null
        }
        if (action) {
            // «Огнемёт», «Динамит», «Некрономикон», «Сматывай удочки», «Меняемся местами»: цель защищается своей картой или пасует.
            // «Огнемёт» отбивают «Никакого шашлыка», «Сматывай удочки» и «Меняемся местами» — «Мне и здесь неплохо».
            const shield = { ognemet: 'nikakogoShahlika', smativayUdochki: 'mneIZdesNePloha', menyaemsyaMestami: 'mneIZdesNePloha' }[action]
            const at = shield ? hand(tgt).findIndex((item: any, index: number) => index < 4 && item.id === shield) : -1
            return at !== -1 && random() < 0.5 ? [target, 'resolve-action', at] : [target, 'resolve-pass-action']
        }
        if (room.phase === 3) {
            // Обмен: положить карту на обмен; тот, кого выбрали, отвечает своей — или защищается.
            const options: Command[] = room.isObmenReady
                ? [...offerable(tgt, cur).map((index) => [target, 'resolve-obmen', index] as Command), ...defenses(tgt)]
                : offerable(cur, tgt).map((index) => [current, 'vilojit-kartu-na-obmen', index] as Command)
            return options.length ? pick(options) : null
        }

        // Свой ход: треть ходов — сброс, остальные — карта в руку подходящей цели.
        const drops = droppable(cur)
        if (drops.length && random() < 0.3) return [current, 'drop-card', pick(drops)]
        const playable = hand(cur)
            .map((item: any, index: number) => ({ item, index }))
            .filter(({ item }) => item.id !== 'nechto' && item.id !== 'zarajenie')
        if (!playable.length) return null
        const { item, index } = pick(playable)
        const others = alive.filter((slot) => slot !== cur)
        const goals =
            item.target === 'any'
                ? others.filter((slot) => !room.karantin[slot])
                : item.target === 'overSosed'
                ? [hops(cur, room.invertDirection, 2), hops(cur, !room.invertDirection, 2)]
                : item.target === 'sosed'
                ? [next, prev]
                : item.target === 'selfOrSosed'
                ? [cur, next, prev]
                : [null]
        return [current, 'play-card', index, pick(goals)]
    }

    // Команда наугад: партия чаще всего её отклонит. Места меняют только в лобби — посреди партии это ломает раздачу.
    function junkCommand(table: Table, random: () => number): Command {
        const { room } = table.game
        const pick = (list: any[]) => list[Math.floor(random() * list.length)]
        const users = Object.keys(table.screens)
        const index = () => pick([-1, 0, 1, 2, 3, 4, 5, 99, 1.5, '1', null, undefined])
        const target = () => pick([-1, ...room.playerSlots.map((_, slot) => slot), 12, null, 'x'])
        const side = () => pick(['left', 'right', 0, null])
        const avatar = () => pick([1, 2, 3])
        const seconds = () => pick([5, 5, 10, 10, 15])
        const commands: [string, ...(() => unknown)[]][] = [
            ['grab-card'],
            ['drop-card', index],
            ['play-card', index, target],
            ['vilojit-kartu-na-obmen', index],
            ['resolve-obmen', index],
            ['resolve-action', index],
            ['resolve-pass-action'],
            ['resolve-soblazn', index],
            ['throw-dynamite', side],
            ['confirm-view'],
            ['panic-action', target, index, index, index, index],
            ['update-avatar', avatar],
            ['toggle-lock'],
            ['set-timer', seconds, seconds],
            ['start-game'],
            ['abort-game'],
            ['give-host', () => pick(users)],
        ]
        const [event, ...makers] = pick(commands)
        return [pick([...users, 'ghost']), event, ...makers.map((make) => make())]
    }

    // Шаг кончается по таймеру: время шага проматывается разом, а сообщения сервера — сигнал конца таймера и ход сервера —
    // доходят до экранов по одному, как по сети. Таймер тикает каждые 100 мс, поэтому запас — один тик: следующий шаг
    // успевает начаться, но в нём ещё не пройдет время.
    async function timeOut(table: Table) {
        const { room } = table.game
        for (let jump = 0; jump < 3; jump++) {
            const before = imprint(table)
            await act(table, () => table.jump(Math.max(Number(room.time) || 0, 0) + 100), 'конец шага по таймеру')
            if (imprint(table) !== before) return
        }
        const where = `фаза ${room.phase}, действие ${room.action}, паника ${room.currentPanika?.id}, пауза ${room.paused}`
        throw new Error(`партия стоит: шаг не кончается по таймеру — ${where}`)
    }

    // Две партии по 200 шагов идут на этой машине около 100 секунд: журнал растёт, и каждое сообщение перерисовывает его целиком.
    it(`${GAMES} случайные партии по ${STEPS} шагов — каждый звук на своём событии`, async () => {
        const tally = new Map<string, number>()
        let moves = 0
        for (let seed = 1; seed <= GAMES; seed++) {
            const count = 3 + seed
            // Два потока случайности с разными зернами: выбор команд тестом и сама партия — колода, первый ход, направление.
            const random = seedRandom(seed * 7919)
            const pick = <T,>(list: T[]): T => list[Math.floor(random() * list.length)]
            seedRandom(seed)
            const table = await soundTable(count, fullDeck(count), tally)
            // Стол зафиксировал случайность — вернуть зерно.
            seedRandom(seed)
            const { room } = table.game
            const host = () => room.hostId as string
            for (let step = 1; step <= STEPS; step++) {
                try {
                    // Партия кончилась — в лобби начинается другая: после пересадки или сброса стола, с другими настройками.
                    if (room.phase === 0) {
                        await takeSeats(table)
                        if (random() < 0.5) await walk(table, pick(noise(table)))
                        for (const [event, label] of [
                            ['start-with-nechto', '«Старт с Нечто»'],
                            ['toggle-death-from-three', 'режим смерти'],
                        ] as const) {
                            if (random() < 0.5) await act(table, () => table.act(host(), event), `хост переключил ${label}`)
                        }
                        await act(table, () => table.act(host(), 'set-promo', true, true, true), 'хост задал промокарты')
                        await act(table, () => table.screens[host()].clickIcon('play_arrow'), 'хост начал партию')
                        // Самое короткое время хода, какое задаёт меню хоста.
                        await act(table, () => table.act(host(), 'set-timer', 5, 10), 'хост задал время на ход')
                        if (room.phase === 0) throw new Error('партия не началась')
                    }

                    if (random() < TIMEOUTS) {
                        await timeOut(table)
                    } else {
                        // Команды — пока одна не пройдёт; не прошла ни одна — шаг кончается по таймеру.
                        let done = false
                        for (let attempt = 0; attempt < TRIES && !done; attempt++) {
                            const command = random() < JUNK ? junkCommand(table, random) : likelyCommand(table, random)
                            if (command === null) break
                            const before = imprint(table)
                            await act(table, () => table.act(...command), command.join(' '))
                            done = imprint(table) !== before
                        }
                        if (!done) await timeOut(table)
                    }

                    // Посторонний приём: до какого бы шага партии ни дошла, посторонние действия молчат.
                    if (random() < NOISE) {
                        const mover = pick(Object.keys(table.screens).filter((name) => room.playerSlots.includes(name)))
                        await walk(table, pick(noise(table, mover)))
                        moves++
                        // Приём мог поменять время на ход — вернуть самое короткое.
                        if (room.phase !== 0) await act(table, () => table.act(host(), 'set-timer', 5, 10), 'хост вернул время на ход')
                    }
                } catch (error) {
                    throw new Error(`зерно ${seed}, шаг ${step}, фаза ${room.phase}, действие ${room.action}, паника ${room.currentPanika?.id}: ${(error as Error).message}`)
                }
            }
        }
        // Посторонние приёмы случались, и партии дошли до главных звуков.
        expect(moves).toBeGreaterThan((GAMES * STEPS * NOISE) / 2)
        expect([...tally.keys()].sort()).toEqual(expect.arrayContaining(MUST_HEAR))
    }, 180000)
})
