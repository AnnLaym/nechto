import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { isAwaited, NechtoState } from '../../../src/service'
import { deckOf, disposeTables, openTable, Table } from './table'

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

// Объясним ли каждый услышанный звук: событие звука произошло в том же сообщении. Условия — только необходимые:
// тест не требует, чтобы звук прозвучал, — он требует, чтобы прозвучавший имел причину.
// before и after — состояние экрана до и после сообщения, was — прошлое личное состояние (для звуков роли).
function unexplained(before: NechtoState, after: NechtoState, was: NechtoState | null, heard: string[]): string[] {
    if (!before.inited) return []
    const logGrew = after.gameLog.length > before.gameLog.length
    const last = after.gameLog[after.gameLog.length - 1]
    const lastCard = last?.card?.id
    const mine = before.userSlot !== null && after.userSlot !== null
    // Роли приходят личным сообщением и сравниваются с прошедшим личным — у того, кто сидел за столом и тогда, и на том же
    // месте: вставший получает личное состояние без ролей, а пересевший на чужое место — роль этого места.
    // В лобби роли не меняются: там раскрыты итоги партии.
    const roles = was !== null && was.userSlot !== null && was.userSlot === after.userSlot && before.phase !== 0
    const killedSlot = last?.actors?.[1] === undefined ? -1 : after.playerSlots.indexOf(last?.actors?.[1] as string)
    const killedNow = Boolean(after.umerSlots?.includes(killedSlot) && !before.umerSlots?.includes(killedSlot) && before.umerSlots?.length !== after.umerSlots?.length)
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
    for (const id of CARD_SOUNDS) explain[`${id}.mp3`] = after.gameLog.length > 2 && logGrew && lastCard === id
    for (const id of KILL_SOUNDS) explain[`${id}.mp3`] = after.gameLog.length > 2 && killedNow && after.action === id
    return heard.filter((sound) => !explain[sound])
}

// Сколько сообщений дошло до экранов столов с прошлого замера: так проверка тишины отличает «действие прошло молча»
// от «действие не прошло».
let delivered = 0
// Последнее действие — по нему в сообщении об ошибке видно, какой командой вызван звук.
let lastAction = ''

// Следит за столом: каждое сообщение, дошедшее до экранов, проверяется на звуки без события. Состояние экрана ведётся
// так же, как ведёт его сам экран (service.ts): общее сообщение накладывается на прежнее и приносит место игрока,
// личное — только личные поля. tally, если задан, считает услышанные звуки.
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
        const extra = unexplained(before, after, personal ? view.personal : null, heard)
        if (personal) view.personal = after
        for (const sound of heard) tally?.set(sound, (tally.get(sound) ?? 0) + 1)
        const where0 = `сообщение №${++number} экрану ${user} (${event}; фаза ${after.phase}, ходит ${after.currentPlayer}, действие ${after.action})`
        expect(extra, `звук без своего события — ${where0}; действие: ${lastAction}`).toEqual([])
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
