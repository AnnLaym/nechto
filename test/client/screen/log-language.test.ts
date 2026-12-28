import { createRequire } from 'node:module'
import { afterEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import { getCardLog } from '../../../src/log'
import { card, closeScreens, openScreen } from '../kit/screen'

const require = createRequire(import.meta.url)
// Колода игры: те же определения карт, что читает сервер.
const deck: Record<string, any> = require('../../../utils.cjs').cardsDeck

// Тесты меняют язык через хранилище браузера: после каждого теста оно чистое, чтобы падение одного не меняло соседние.
afterEach(() => {
    closeScreens()
    delete localStorage.userLang
})

describe('Журнал игры', () => {
    it('записи действий и карт появляются с именами игроков и их цветом', async () => {
        const screen = await openScreen()
        await screen.state({
            gameLog: [
                { action: 'grab-card', actors: ['p2'] },
                { card: card('ognemet'), actors: ['p1', 'p3'] },
            ],
        })
        const log = screen.wrapper.get('.log').text()
        expect(log).toContain('p2')
        expect(log).toContain('p1')
        expect(log).toContain('сжигает')
        expect(log).toContain('p3')
        const actors = screen.wrapper.findAll('.log .actor')
        // пока партия не началась и цвета игрока нет, имя берёт цвет места, где сидит сейчас: p1 — место 0, p3 — место 2
        expect(actors[1].attributes('style')).toContain('color: var(--slot-color-0);')
        expect(actors[2].attributes('style')).toContain('color: var(--slot-color-2);')
    })

    it('«Динамит»: в журнале сторона броска — по часовой стрелке или против, без имени цели', async () => {
        const screen = await openScreen()
        await screen.state({
            gameLog: [
                { card: card('dynamite'), actors: ['p1'], side: 'left' },
                { card: card('dynamite'), actors: ['p2'], side: 'right' },
            ],
        })
        const entries = screen.wrapper.findAll('.log .entry')
        // текст записи без карточки: карточка подписана названием карты
        const words = (index: number) => entries[index].text().replace('ДИНАМИТ', '')
        expect(words(0)).toBe('p1кидает по часовой')
        expect(words(1)).toBe('p2кидает против часовой')
        // карточка остаётся в записи: по клику открывается описание промокарты
        expect(entries[0].get('.entry-card').exists()).toBe(true)
    })

    it('сторона броска «Динамита» переводится вместе с языком интерфейса', async () => {
        const screen = await openScreen()
        await screen.state({ gameLog: [{ card: card('dynamite'), actors: ['p1'], side: 'left' }] })
        const entry = () => screen.wrapper.get('.log .entry').text()
        expect(entry()).toContain('кидает по часовой')
        await screen.clickIcon('language')
        expect(entry()).toContain('throws clockwise')
        await screen.clickIcon('language')
        expect(entry()).toContain('кидає за годинниковою стрілкою')
    })

    it('«Паника» в журнале подписана словом «паника»', async () => {
        const screen = await openScreen()
        await screen.state({ gameLog: [{ card: card('uups', { type: 'panika' }), panika: true }] })
        const entry = screen.wrapper.get('.log .panic')
        expect(entry.text()).toContain('паника')
        expect(entry.text()).toContain('УУПС')
    })

    it('смерть от «Заражений» подписана словами, а не ключом словаря', async () => {
        const screen = await openScreen()
        await screen.state({ gameLog: [{ smetKrinj: 'smetKrinj', actors: ['p3'] }] })
        const entry = screen.wrapper.get('.log .entry')
        expect(entry.text()).toContain('p3')
        expect(entry.text()).toContain('умирает от кринжа')
    })

    it('каждое действие партии печатается строкой с именем игрока', async () => {
        const screen = await openScreen()
        await screen.state({
            gameLog: [
                { action: 'start-game', nechto: true },
                { action: 'start-round', actors: ['p2'] },
                { action: 'grab-card', actors: ['p2'] },
                { action: 'drop-card', actors: ['p2'] },
                { action: 'obmen', actors: ['p1', 'p2'] },
                { action: 'ne-obmen', actors: ['p1', 'p2'] },
                { action: 'pokaz', actors: ['p1', 'p2'] },
                { action: 'reshuffle' },
                { action: 'pizdets' },
                { action: 'end-game' },
                { action: 'test-mode' },
            ],
        })
        const lines = () => screen.wrapper.findAll('.log .message').map((item) => item.text())
        expect(lines()).toEqual([
            'Старт с Нечтов стартовых руках',
            'p2ходит',
            'p2берет карту',
            'p2сбрасывает карту',
            'p1обменивается сp2',
            'p1не обменивается сp2',
            'p1показываетp2',
            'Колода перетасована',
            'Невозможное действие',
            'Конец игры',
            'Тест-мод включен',
        ])
        // без «Нечто» в стартовых руках оно лежит в колоде
        await screen.state({ gameLog: [{ action: 'start-game', nechto: false }] })
        expect(lines()).toEqual(['Старт с Нечтов колоде'])
    })

    it('каждая карта печатается строкой журнала со своей карточкой', async () => {
        const screen = await openScreen()
        for (const [id, definition] of Object.entries(deck)) {
            // «Заражение» и «Нечто» переходят из руки в руку: в журнале их не бывает
            if (['zarajenie', 'nechto'].includes(id)) continue
            // «Паника» подписана словом «паника»; у «Динамита» вместо цели — сторона броска
            const entry = definition.type === 'panika'
                ? { card: definition, panika: true }
                : id === 'dynamite' ? { card: definition, actors: ['p1'], side: 'left' } : { card: definition, actors: ['p1', 'p2'] }
            await screen.state({ gameLog: [entry] })
            const line = screen.wrapper.get('.log .message')
            // «Динамит» печатается не глаголом карты, а стороной броска
            expect(line.text(), id).toContain(id === 'dynamite' ? 'кидает по часовой' : getCardLog(id))
            expect(line.get('.game-card').exists(), id).toBe(true)
            if (definition.type === 'panika') expect(line.get('.panic').text(), id).toContain('паника')
        }
        await screen.state({ gameLog: [{ card: card('dynamite'), actors: ['p1'], side: 'right' }] })
        expect(screen.wrapper.get('.log .message').text()).toContain('p1кидает против часовой')
    })

    it('карту записи можно рассмотреть: долгое нажатие приближает её, а строка журнала с названием карты остаётся на месте', async () => {
        const screen = await openScreen()
        await screen.state({ gameLog: [{ card: card('ognemet'), actors: ['p1', 'p3'] }] })
        const entry = screen.wrapper.get('.log .entry')
        const name = () => entry.findAll('.log-name').map((item) => item.text())
        expect(name()).toEqual(['ОГНЕМЁТ'])
        await entry.get('.game-card').trigger('mousedown')
        await new Promise((resolve) => setTimeout(resolve, 300))
        // карта приближена — на экране одна, с картинкой и описанием
        const zoomed = screen.wrapper.findAll('.log .game-card.zoomed')
        expect(zoomed).toHaveLength(1)
        expect(zoomed[0].get('.description').exists()).toBe(true)
        // название карты остаётся в строке журнала на своём месте, а не улетает вместе с картой
        expect(name()).toEqual(['ОГНЕМЁТ'])
        expect(entry.get('.log-name').element.closest('.zoomed')).toBe(null)
        window.dispatchEvent(new Event('mouseup'))
        await nextTick()
        expect(screen.wrapper.find('.log .game-card.zoomed').exists()).toBe(false)
        expect(name()).toEqual(['ОГНЕМЁТ'])
    })

    it('служебные записи — выкладывание карты на обмен, ответ, молчание цели — на экран не печатаются', async () => {
        const screen = await openScreen()
        await screen.state({
            gameLog: [
                { act: 'start-obmenivatsa', actors: 0 },
                { act: 'resolve-obmenivatsa', actors: 0 },
                { action: 'obmen', actors: ['p1', 'p2'] },
                { actors: ['p1', 'p3'], bot: true },
                { actors: [null, null], bot: true },
            ],
        })
        const messages = screen.wrapper.findAll('.log .message')
        expect(messages.map((item) => item.text())).toEqual(['', '', 'p1обменивается сp2', '', ''])
        // строка без текста — пустой элемент: в нём нет ни имени, ни карточки
        for (const empty of [messages[0], messages[1], messages[3], messages[4]]) {
            expect(empty.element.childElementCount).toBe(0)
        }
    })

    it('место игрока, вставшего из-за стола, названо цветом стула — кто ходил и на кого играли, в падеже записи', async () => {
        const screen = await openScreen()
        await screen.state({
            gameLog: [
                { action: 'start-round', actors: [null], actorColors: [1] },
                { action: 'grab-card', actors: [null], actorColors: [1] },
                { action: 'obmen', actors: [null, 'p1'], actorColors: [1, null] },
                { action: 'obmen', actors: ['p1', null], actorColors: [null, 2] },
                { action: 'ne-obmen', actors: ['p1', null], actorColors: [null, 2] },
                { action: 'pokaz', actors: ['p1', null], actorColors: [null, 2] },
                { card: card('ognemet'), actors: ['p1', null], actorColors: [null, 2] },
                { card: card('topor'), actors: ['p1', null], actorColors: [null, 2] },
                { card: card('viski'), actors: ['p1', null], actorColors: [null, 2] },
                { card: card('menyaemsyaMestami'), actors: ['p1', null], actorColors: [null, 2] },
                { smetKrinj: 'smetKrinj', actors: [null], actorColors: [3] },
            ],
        })
        const lines = () => screen.wrapper.findAll('.log .message').map((item) => item.text())
        expect(lines()).toEqual([
            'Красныйходит',
            'Красныйберет карту',
            'Красныйобменивается сp1',
            'p1обменивается сКоричневым',
            'p1не обменивается сКоричневым',
            'p1показываетКоричневому',
            // в записи с картой за целью стоит карточка с названием карты
            'p1сжигаетКоричневогоОГНЕМЁТ',
            'p1использует наКоричневомТОПОР',
            'p1показывает рукуКоричневомуВИСКИ',
            'p1меняется местами сКоричневымМЕНЯЕМСЯ МЕСТАМИ!',
            'Оранжевый умирает от кринжа',
        ])
        // название цвета написано цветом этого стула, имя игрока — его собственным цветом
        const red = 'color: var(--slot-color-1);'
        const own = 'color: var(--slot-color-0);'
        const brown = 'color: var(--slot-color-2);'
        expect(screen.logActorColors()).toEqual([
            red, red, red, own,
            own, brown, own, brown, own, brown, own, brown, own, brown, own, brown, own, brown,
            'color: var(--slot-color-3);',
        ])
    })

    it('цвет пустого места переводится вместе с языком интерфейса', async () => {
        const screen = await openScreen()
        await screen.state({ gameLog: [{ card: card('topor'), actors: ['p1', null], actorColors: [null, 2] }] })
        const line = () => screen.wrapper.get('.log .message').text()
        expect(line()).toContain('p1использует наКоричневом')
        await screen.clickIcon('language')
        expect(line()).toContain('p1uses onBrown')
        await screen.clickIcon('language')
        expect(line()).toContain('p1використовує наКоричневому')
    })

    it('запись без цвета пустого места остаётся без имени: её мог прислать сервер прежней версии', async () => {
        const screen = await openScreen()
        await screen.state({
            gameLog: [
                { action: 'start-round', actors: [null] },
                { action: 'obmen', actors: ['p1', null] },
                { card: card('viski'), actors: ['p1', null] },
            ],
        })
        expect(screen.wrapper.findAll('.log .message').map((item) => item.text())).toEqual(['ходит', 'p1обменивается с', 'p1показывает рукуВИСКИ'])
        // пустой метки нет: иначе она раздвинула бы строку журнала
        expect(screen.logActorColors()).toHaveLength(2)
    })

    it('кнопка сворачивает и разворачивает журнал', async () => {
        const screen = await openScreen()
        await screen.state({ gameLog: [{ action: 'grab-card', actors: ['p2'] }] })
        expect(screen.wrapper.find('.log').exists()).toBe(true)
        expect(screen.wrapper.get('.log-toggle').attributes('title')).toBe('Свернуть журнал')
        await screen.wrapper.get('.log-toggle').trigger('click')
        expect(screen.wrapper.find('.log').exists()).toBe(false)
        expect(screen.wrapper.get('.log-toggle').attributes('title')).toBe('Развернуть журнал')
        await screen.wrapper.get('.log-toggle').trigger('click')
        expect(screen.wrapper.find('.log').exists()).toBe(true)
    })

    it('подсказка кнопки журнала переводится вместе с языком интерфейса', async () => {
        const screen = await openScreen()
        await screen.state()
        await screen.clickIcon('language')
        expect(screen.wrapper.get('.log-toggle').attributes('title')).toBe('Collapse log')
        await screen.clickIcon('language')
        expect(screen.wrapper.get('.log-toggle').attributes('title')).toBe('Згорнути журнал')
    })
})

describe('Язык интерфейса', () => {
    it('кнопка переключает ru → en → ua → ru, тексты меняются, выбор запоминается', async () => {
        const screen = await openScreen()
        await screen.state({ phase: 1, currentPlayer: 0 })
        expect(screen.buttons()).toContain('взять карту')
        await screen.clickIcon('language')
        expect(localStorage.userLang).toBe('en')
        expect(screen.buttons()).not.toContain('взять карту')
        await screen.clickIcon('language')
        expect(localStorage.userLang).toBe('ua')
        await screen.clickIcon('language')
        expect(localStorage.userLang).toBe('ru')
        expect(screen.buttons()).toContain('взять карту')
    })

    it('при новом открытии берётся запомненный язык', async () => {
        const screen = await openScreen()
        await screen.state()
        await screen.clickIcon('language')
        screen.close()
        const again = await openScreen()
        await again.state({ phase: 1, currentPlayer: 0 })
        expect(again.buttons()).not.toContain('взять карту')
    })
})
