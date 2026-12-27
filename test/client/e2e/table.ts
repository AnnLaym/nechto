import { createRequire } from 'node:module'
import { vi } from 'vitest'
import { played, soundsOf } from '../kit/fake-socket'
import { closeScreens, openScreen, players, Screen } from '../kit/screen'

const require = createRequire(import.meta.url)
// Серверный модуль при загрузке требует @vitejs/plugin-vue (остаток чужого кода, нигде не используется).
// В среде с DOM этот пакет падает при загрузке, поэтому подставляем пустышку в кэш модулей.
const pluginPath = require.resolve('@vitejs/plugin-vue')
require.cache[pluginPath] = { id: pluginPath, filename: pluginPath, loaded: true, exports: {}, children: [], paths: [] } as any
// Подделка платформы и колода игры — те же, что в серверных тестах.
const { createPlatform } = require('../../kit/platform.cjs')
const utils = require('../../../utils.cjs')

const realRandom = Math.random
const realShuffle = utils.shuffleArray
const realCreateDeck = utils.createDeck
const tables: Table[] = []

// Карта в том виде, в каком она лежит в настоящей колоде.
export function card(id: string, zNumber?: number): any {
    return zNumber === undefined ? utils.cardsDeck[id] : { ...utils.cardsDeck.zarajenie, zNumber }
}
// Колода для сценария: первые карты уходят в стартовые руки по четыре на игрока.
export function deckOf(ids: (string | [string, number])[], filler = 40): any[] {
    const main = ids.map((item) => (Array.isArray(item) ? card(...item) : card(item)))
    const rest = Array.from({ length: filler }, () => card('podozrenie'))
    return [...main, ...rest]
}
// Настоящая колода со всеми промокартами — для случайных партий. Собирается с той случайностью, что действует сейчас.
export function fullDeck(count: number): any[] {
    return utils.createDeck(count, true, { lovecraft: true, necronomicon: true, dynamite: true })
}

// «Стол» сквозного теста: настоящий сервер и настоящий интерфейс, соединённые сокетом.
export class Table {
    last: Record<string, Record<string, unknown>> = {}
    screens: Record<string, Screen> = {}
    // Отправленные сервером сообщения, которых экраны ещё не получили: по одному на игрока.
    private queue: { user: string; event: string; data: unknown }[] = []
    // Слушатель пошагового стола: после каждого доставленного сообщения — звуки, которые экран сыграл на нём.
    onPlayed: ((user: string, event: string, data: any, sounds: string[]) => void) | null = null

    private constructor(readonly platform: any, readonly game: any) {}

    // Ошибки, которые записал сервер.
    get errors() {
        return this.platform.logs as string[]
    }
    // Прямая команда серверу, минуя экран.
    act(user: string, event: string, ...args: unknown[]) {
        this.game.userEvent(user, event, args)
    }
    // Сообщение сервера игрокам. В пошаговом столе оно ждёт flush, в обычном уходит на экраны сразу.
    receive(stepwise: boolean, users: string[], event: string, data: unknown) {
        if (stepwise) {
            for (const user of users) this.queue.push({ user, event, data })
        } else {
            for (const user of users) this.deliver(user, event, data)
        }
    }
    private deliver(user: string, event: string, data: unknown) {
        this.last[user] = { ...this.last[user], [event]: data }
        const screen = this.screens[user]
        if (!screen) return
        // экран узнаёт себя через window.gameApp: на время сообщения это его игрок
        const previous = window.gameApp.userId
        window.gameApp.userId = user
        screen.socket.receive(event, data)
        window.gameApp.userId = previous
    }
    // В пошаговом столе — раздать экранам всё отправленное с прошлого вызова: по сообщению за шаг, как по сети.
    // По сети каждое сообщение — отдельная задача, и экран успевает прореагировать на промежуточное состояние:
    // например, на общее, где игрок уже встал, раньше, чем придёт личное с пустыми ролями.
    // Слушателю (onPlayed) уходит каждое доставленное сообщение со звуками, которые экран сыграл на нём.
    async flush() {
        for (let message = this.queue.shift(); message; message = this.queue.shift()) {
            const mark = played.length
            this.deliver(message.user, message.event, message.data)
            await vi.advanceTimersByTimeAsync(0)
            this.onPlayed?.(message.user, message.event, message.data, soundsOf(message.user, mark))
        }
    }
    // Отметка в общем журнале звуков: heard(mark) — звуки экранов с неё.
    mark() {
        return played.length
    }
    heard(from = 0): Record<string, string[]> {
        return Object.fromEntries(Object.keys(this.screens).map((user) => [user, soundsOf(user, from)]))
    }
    // Рука игрока по данным сервера.
    hand(user: string) {
        const slot = this.game.room.playerSlots.indexOf(user)
        return (this.game.state.playerHand[slot] ?? []).map((item: any) => item.id)
    }
    // Последнее общее состояние, пришедшее игроку.
    view(user: string) {
        return this.last[user].state ?? {}
    }
    // Продвинуть время: таймеры хода сработают.
    async tick(ms: number) {
        await vi.advanceTimersByTimeAsync(ms)
    }
    // Промотать время разом — до конца шага: таймеры хода сработают все подряд, а экраны перерисуются один раз после.
    // Отправленные сервером сообщения — сигнал конца таймера и ход сервера — как всегда ждут flush.
    jump(ms: number) {
        vi.advanceTimersByTime(ms)
    }
    // Сколько раз сигнал конца таймера сыграл на экране игрока: звук у экранов общий, а слушать его должны те,
    // кого партия ждёт. Звуки помнят свой экран, поэтому известно, кто его сыграл.
    signalsHeard(user: string) {
        return soundsOf(user).filter((name) => name === 'timerEnd.wav').length
    }
}

// stepwise — сообщения сервера доходят до экранов по одному за шаг (см. flush у стола), а не все сразу.
export async function openTable(count = 4, deck?: any[], options: { stepwise?: boolean } = {}): Promise<Table> {
    // Случайность зафиксирована, как в серверных тестах.
    Math.random = () => 0.5
    utils.shuffleArray = (array: unknown[]) => array
    // Если задана колода сценария, сервер раздаёт её вместо собранной.
    if (deck) utils.createDeck = () => deck.map((item) => ({ ...item }))

    const platform = createPlatform()
    const names = players(count)
    const game = new platform.GameState(names[0], {}, platform.userRegistry, platform.registry)
    const table = new Table(platform, game)
    // Сообщения сервера уходят на экраны игроков как по сети.
    platform.userRegistry.send = (target: unknown, event: string, data: unknown) => {
        const users = typeof target === 'object' && target !== null ? [...(target as Iterable<string>)] : [target as string]
        // Снимок на момент отправки: сервер меняет состояние, не дожидаясь доставки.
        table.receive(Boolean(options.stepwise), users, event, JSON.parse(JSON.stringify(data)))
    }
    for (const user of names) {
        const screen = await openScreen(user)
        screen.socket.sink = (event, args) => game.userEvent(user, event, args)
        table.screens[user] = screen
        game.userJoin({ userId: user, userName: user })
    }
    tables.push(table)
    await table.flush()
    return table
}

export function disposeTables() {
    // Внутренняя ошибка сервера — всегда дефект: тест, в котором она случилась, падает,
    // даже если его проверки сошлись. То же, что disposeGames в серверных тестах.
    const failed = tables.filter((table) => table.errors.length > 0)
    tables.splice(0)
    closeScreens()
    Math.random = realRandom
    utils.shuffleArray = realShuffle
    utils.createDeck = realCreateDeck
    vi.useRealTimers()
    if (failed.length) throw new Error(`внутренняя ошибка сервера:\n${failed.map((table) => table.errors.join('\n')).join('\n')}`)
}
