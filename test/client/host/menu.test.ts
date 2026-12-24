import { afterEach, describe, expect, it } from 'vitest'
import { closeScreens, openScreen } from '../kit/screen'

// Тесты меняют язык и звук через хранилище браузера: после каждого теста оно чистое, чтобы падение одного не меняло соседние.
afterEach(() => {
    closeScreens()
    delete localStorage.userLang
    localStorage.removeItem('offZvuk')
})

type Screen = Awaited<ReturnType<typeof openScreen>>
// Значки кнопок нижнего меню.
const menuIcons = (screen: Screen) => screen.wrapper.findAll('.wrap i.material-icons.button').map((icon) => icon.text())
// Все кнопки нижнего меню по порядку: значок или имя картинки и подсказка при наведении.
const menuHints = (screen: Screen) =>
    screen.wrapper
        .findAll('.wrap i.material-icons.button, .wrap img.button-icon')
        .map((node) => `${node.element.tagName === 'IMG' ? node.attributes('src')?.split('/').pop() : node.text()} → ${node.attributes('title') ?? 'нет подсказки'}`)
const PROMO = ['Лавкрафт', 'Некрономикон', 'Динамит']

describe('Подсказки нижнего меню', () => {
    it('у каждой кнопки есть короткая подсказка о том, что она делает', async () => {
        const screen = await openScreen()
        await screen.state()
        expect(menuHints(screen)).toEqual([
            'store → Настройки комнаты',
            'language → Сменить язык',
            'lock_open → Закрепить места',
            'play_arrow → Начать партию',
            'stop_circle → Остановить партию',
            'nechto_home.svg → Старт с Нечто: вкл',
            'infection_death_4.svg → Смерть с четырёх «Заражений»',
            'volume_up → Выключить звук',
            'shuffle → Перемешать игроков',
            'pause_circle_filled → Пауза',
            'timer → Таймеры хода',
            'library_add → Промокарты',
        ])
    })

    it('подсказки переключателей следят за состоянием комнаты и звука', async () => {
        const screen = await openScreen()
        await screen.state()
        await screen.clickIcon('volume_up')
        await screen.state({ teamsLocked: true, startWithNechto: false, deathFromThreeInfections: true, paused: true })
        expect(menuHints(screen)).toEqual([
            'store → Настройки комнаты',
            'language → Сменить язык',
            'lock_outline → Открепить места',
            'play_arrow → Начать партию',
            'stop_circle → Остановить партию',
            'nechto_home_off.svg → Старт с Нечто: выкл',
            'infection_death_3.svg → Смерть с трёх «Заражений»',
            'volume_off → Включить звук',
            'shuffle → Перемешать игроков',
            'pause_circle_filled → Продолжить',
            'timer → Таймеры хода',
            'library_add → Промокарты',
        ])
    })

    it('подсказки переводятся вместе с языком интерфейса', async () => {
        const screen = await openScreen()
        await screen.state()
        await screen.clickIcon('language')
        expect(menuHints(screen)).toEqual([
            'store → Room settings',
            'language → Switch language',
            'lock_open → Lock seats',
            'play_arrow → Start game',
            'stop_circle → Stop game',
            'nechto_home.svg → Start with the Thing: on',
            'infection_death_4.svg → Death from four Infected cards',
            'volume_up → Mute',
            'shuffle → Shuffle players',
            'pause_circle_filled → Pause',
            'timer → Turn timers',
            'library_add → Promo cards',
        ])
        await screen.clickIcon('language')
        expect(menuHints(screen)).toEqual([
            'store → Налаштування кімнати',
            'language → Змінити мову',
            'lock_open → Закріпити місця',
            'play_arrow → Почати партію',
            'stop_circle → Зупинити партію',
            'nechto_home.svg → Старт з Щось: увімк',
            'infection_death_4.svg → Смерть від чотирьох «Заражень»',
            'volume_up → Вимкнути звук',
            'shuffle → Перемішати гравців',
            'pause_circle_filled → Пауза',
            'timer → Таймери ходу',
            'library_add → Промокарти',
        ])
    })
})

describe('Нижнее меню', () => {
    it('кнопки меню и их команды', async () => {
        const screen = await openScreen()
        await screen.state()
        expect(menuIcons(screen)).toEqual(['store', 'language', 'lock_open', 'play_arrow', 'stop_circle', 'volume_up', 'shuffle', 'pause_circle_filled', 'timer', 'library_add'])
        const expected: [string, string, unknown[]][] = [
            ['store', 'set-room-mode', [false]],
            ['lock_open', 'toggle-lock', []],
            ['play_arrow', 'start-game', []],
            ['stop_circle', 'abort-game', []],
            ['shuffle', 'shuffle-players', []],
            ['pause_circle_filled', 'toggle-pause', []],
        ]
        for (const [icon, event, args] of expected) {
            await screen.clickIcon(icon)
            expect(screen.sent(event), icon).toEqual([args])
        }
        // «старт с Нечто» и режим смерти от «Заражений» — картинки вместо значков
        expect(screen.wrapper.findAll('img.button-icon').map((image) => image.attributes('src'))).toEqual([
            '/nechto/icons/nechto_home.svg',
            '/nechto/icons/infection_death_4.svg',
        ])
        await screen.wrapper.get('img.button-icon[src$="nechto_home.svg"]').trigger('click')
        expect(screen.sent('start-with-nechto')).toEqual([[]])
    })

    it('значки следят за состоянием комнаты', async () => {
        const screen = await openScreen()
        await screen.state({ teamsLocked: true, startWithNechto: false })
        expect(menuIcons(screen)).toContain('lock_outline')
        expect(screen.wrapper.get('img.button-icon[src*="nechto_home"]').attributes('src')).toContain('nechto_home_off.svg')
        await screen.state({ teamsLocked: false, startWithNechto: true })
        expect(menuIcons(screen)).toContain('lock_open')
        expect(screen.wrapper.get('img.button-icon[src*="nechto_home"]').attributes('src')).toContain('nechto_home.svg')
    })

    it('кнопка звука ничего не шлёт серверу, а значок и запомненный выбор меняются', async () => {
        const screen = await openScreen()
        await screen.state()
        await screen.clickIcon('volume_up')
        expect(screen.sent()).toHaveLength(0)
        expect(menuIcons(screen)).toContain('volume_off')
        expect(localStorage.getItem('offZvuk')).toBe('true')
        await screen.clickIcon('volume_off')
        expect(menuIcons(screen)).toContain('volume_up')
        expect(localStorage.getItem('offZvuk')).toBe('false')
    })
})

describe('Смерть с трёх «Заражений»: меню хоста', () => {
    const modeIcon = (screen: Screen) => screen.wrapper.get('img.button-icon[src*="infection_death"]')

    it('хост в лобби переключает режим, картинка и подсказка следят за ним', async () => {
        const screen = await openScreen('p1')
        await screen.state()
        expect(modeIcon(screen).attributes('src')).toContain('infection_death_4.svg')
        // Подсказка — только название режима: кто и когда может его менять, видно по остальным кнопкам хоста.
        expect(modeIcon(screen).attributes('title')).toBe('Смерть с четырёх «Заражений»')
        await modeIcon(screen).trigger('click')
        expect(screen.sent('toggle-death-from-three')).toEqual([[]])
        await screen.state({ deathFromThreeInfections: true })
        expect(modeIcon(screen).attributes('src')).toContain('infection_death_3.svg')
        expect(modeIcon(screen).attributes('title')).toBe('Смерть с трёх «Заражений»')
    })

    it('не-хост видит режим, но не переключает; во время партии не переключает и хост', async () => {
        const other = await openScreen('p2')
        await other.state({ hostId: 'p1' })
        expect(modeIcon(other).attributes('src')).toContain('infection_death_4.svg')
        expect(modeIcon(other).attributes('title')).toBe('Смерть с четырёх «Заражений»')
        await modeIcon(other).trigger('click')
        expect(other.sent('toggle-death-from-three')).toHaveLength(0)

        const host = await openScreen('p1')
        await host.state({ phase: 1 })
        await modeIcon(host).trigger('click')
        await host.state({ phase: 3 })
        await modeIcon(host).trigger('click')
        expect(host.sent('toggle-death-from-three')).toHaveLength(0)
    })
})

describe('Промокарты: меню хоста', () => {
    it('хост в лобби включает и выключает промокарты', async () => {
        const screen = await openScreen('p1')
        await screen.state()
        expect(screen.wrapper.find('.promo-popup').exists()).toBe(false)
        await screen.clickIcon('library_add')
        const menu = screen.wrapper.get('.promo-popup')
        expect(menu.findAll('.card-btn').map((button) => button.text())).toEqual(PROMO)
        for (const button of menu.findAll('.card-btn')) expect(button.attributes('title').length).toBeGreaterThan(3)
        await menu.findAll('.card-btn')[0].trigger('click')
        expect(screen.sent('set-promo')).toEqual([[true, false, false]])
        expect(menu.findAll('.card-btn')[0].classes()).toContain('active')
        await menu.findAll('.card-btn')[2].trigger('click')
        expect(screen.sent('set-promo')[1]).toEqual([true, false, true])
        await menu.findAll('.card-btn')[0].trigger('click')
        expect(screen.sent('set-promo')[2]).toEqual([false, false, true])
    })

    it('не-хост промокарты не включает, во время партии — тоже', async () => {
        const other = await openScreen('p2')
        await other.state({ hostId: 'p1' })
        await other.clickIcon('library_add')
        await other.wrapper.get('.promo-popup').findAll('.card-btn')[0].trigger('click')
        expect(other.sent('set-promo')).toHaveLength(0)

        const host = await openScreen('p1')
        await host.state({ phase: 1 })
        await host.clickIcon('library_add')
        await host.wrapper.get('.promo-popup').findAll('.card-btn')[0].trigger('click')
        expect(host.sent('set-promo')).toHaveLength(0)
    })

    it('другая кнопка меню закрывает меню промокарт', async () => {
        const screen = await openScreen()
        await screen.state()
        await screen.clickIcon('library_add')
        expect(screen.wrapper.find('.promo-popup').exists()).toBe(true)
        await screen.clickIcon('language')
        expect(screen.wrapper.find('.promo-popup').exists()).toBe(false)
    })
})

describe('Таймеры: меню хоста', () => {
    const inputs = (screen: Screen) => screen.wrapper.findAll('.timer-popup input')

    it('хост задаёт таймеры, значения удерживаются в пределах 5–69 и 10–99', async () => {
        const screen = await openScreen('p1')
        await screen.state()
        expect(screen.wrapper.find('.timer-popup').exists()).toBe(false)
        await screen.clickIcon('timer')
        expect(inputs(screen).map((input) => input.attributes('min') + '-' + input.attributes('max'))).toEqual(['5-99', '10-99'])
        await inputs(screen)[0].setValue('3')
        expect(screen.sent('set-timer')[0]).toEqual([5, 35])
        await inputs(screen)[0].setValue('200')
        expect(screen.sent('set-timer')[1]).toEqual([69, 35])
        await inputs(screen)[1].setValue('5')
        expect(screen.sent('set-timer')[2]).toEqual([15, 10])
        await inputs(screen)[1].setValue('200')
        expect(screen.sent('set-timer')[3]).toEqual([15, 99])
        await inputs(screen)[1].setValue('40')
        expect(screen.sent('set-timer')[4]).toEqual([15, 40])
    })

    it('оба поля таймеров подписаны: на взятие карты и на розыгрыш', async () => {
        const screen = await openScreen('p1')
        await screen.state()
        await screen.clickIcon('timer')
        const labels = () => screen.wrapper.get('.timer-popup').findAll('[title]').map((node) => node.attributes('title'))
        expect(labels()).toEqual(['Секунд на взятие карты', 'Секунд на взятие карты', 'Секунд на розыгрыш карты', 'Секунд на розыгрыш карты'])
        // смена языка — тоже кнопка меню, она закрывает окно: открываем его заново
        await screen.clickIcon('language')
        await screen.clickIcon('timer')
        expect(labels()).toEqual(['Seconds to draw a card', 'Seconds to draw a card', 'Seconds to play a card', 'Seconds to play a card'])
    })

    it('не-хост таймеры не шлёт, окно таймеров закрывается другой кнопкой', async () => {
        const other = await openScreen('p2')
        await other.state()
        await other.clickIcon('timer')
        await inputs(other)[0].setValue('20')
        expect(other.sent('set-timer')).toHaveLength(0)

        const host = await openScreen('p1')
        await host.state()
        await host.clickIcon('timer')
        expect(host.wrapper.find('.timer-popup').exists()).toBe(true)
        await host.clickIcon('lock_open')
        expect(host.wrapper.find('.timer-popup').exists()).toBe(false)
    })
})
