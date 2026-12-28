import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { card, closeScreens, openScreen, Screen } from '../kit/screen'

// Время шага идёт по поддельным таймерам: рамка тает по тику раз в 50 мс.
beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
})
afterEach(() => {
    closeScreens()
    vi.useRealTimers()
})

// Партия идёт, ходит p1, шаг длинится 15 секунд.
const playing = { teamsLocked: true, phase: 2, currentPlayer: 0, waitMoveSlot: 0, time: 15000, fullTimer: 15000 }
// Показ руки всем: p1 показывает, время идёт у остальных троих.
const viski = { ...playing, showAllHand: [card('topor'), card('viski')], action: 'viski', readyPlayers: {} }

// Рамка — один спрайт из кадров в ряд. Смещение 868 × 124 — целый круг, 124 — последняя искра.
const WHOLE = 868 * 124
const SPARK = 124
const burnt = (left: number) => Math.round((868 * left) / 15000) * 124

// Смещение спрайта рамки на месте игрока.
function frame(screen: Screen, name: string) {
    return Number.parseInt(screen.seatOf(name).get('.timer').element.style.backgroundPosition, 10)
}

async function pass(ms: number) {
    vi.advanceTimersByTime(ms)
    await nextTick()
}

// Экран, который уже был в лобби: места нарисованы до того, как пошло время шага.
async function openLobby() {
    const screen = await openScreen()
    await screen.state()
    return screen
}

describe('Рамка таймера: отсчёт времени шага', () => {
    it('страница открыта посреди шага: рамка тает от целого круга до последней искры за время шага', async () => {
        const screen = await openScreen()
        await screen.state(playing)
        expect(frame(screen, 'p1')).toBe(WHOLE)
        await pass(7500)
        expect(frame(screen, 'p1')).toBe(WHOLE / 2)
        await pass(7500)
        expect(frame(screen, 'p1')).toBe(SPARK)
    })

    // Партия началась после лобби: два места переехали в другой ряд и нарисованы заново. Их отсчёт начинается вместе
    // с остальными — с того же сообщения, которым пришло время шага.
    it('время шага вышло, а следующее состояние от сервера ещё не пришло: рамки остаются догоревшими и не вспыхивают кругом заново', async () => {
        const screen = await openLobby()
        const garland = () => ['p2', 'p3', 'p4'].map((name) => frame(screen, name))
        await screen.state({ ...viski, time: 10000, fullTimer: 10000 })
        expect(garland()).toEqual([WHOLE, WHOLE, WHOLE])
        await pass(10000)
        expect(garland()).toEqual([SPARK, SPARK, SPARK])
        // Сервер замечает конец шага на следующем тике своего таймера, до 150 мс спустя.
        await pass(150)
        expect(garland()).toEqual([SPARK, SPARK, SPARK])
    })

    it('личное состояние время не несёт: рамка не откатывается к началу, когда сервер пишет кому-то одному', async () => {
        const screen = await openLobby()
        await screen.state(playing)
        await pass(10000)
        expect(frame(screen, 'p1')).toBe(burnt(5000))
        await screen.own({ cards: [card('topor')] })
        expect(frame(screen, 'p1')).toBe(burnt(5000))
    })

    it('общее состояние сверяет рамку с временем сервера', async () => {
        const screen = await openLobby()
        await screen.state(playing)
        await pass(10000)
        await screen.state({ time: 4000 })
        expect(frame(screen, 'p1')).toBe(burnt(4000))
        await pass(2000)
        expect(frame(screen, 'p1')).toBe(burnt(2000))
    })

    it('шаги одной длины идут подряд на одном месте: рамка нового шага начинается с целого круга', async () => {
        const screen = await openLobby()
        await screen.state({ ...playing, time: 400, fullTimer: 400 })
        await pass(400)
        expect(frame(screen, 'p1')).toBe(SPARK)
        await screen.state({ ...playing, phase: 3, time: 400, fullTimer: 400 })
        expect(frame(screen, 'p1')).toBe(WHOLE)
    })

    it('экран закрыт — отсчёт рамки снят', async () => {
        const screen = await openLobby()
        // Отсчёт заведён на каждом месте, даже без рамки: рамка может загореться посреди шага, а время уже идёт.
        expect(vi.getTimerCount()).toBe(0)
        await screen.state({ ...viski, time: 10000, fullTimer: 10000 })
        expect(vi.getTimerCount()).toBe(4)
        closeScreens()
        expect(vi.getTimerCount()).toBe(0)
    })
})
