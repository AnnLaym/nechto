import { afterEach, describe, expect, it } from 'vitest'
import { closeScreens, openScreen, players } from '../kit/screen'

// Тесты меняют язык через хранилище браузера: после каждого теста оно чистое, чтобы падение одного не меняло соседние.
afterEach(() => {
    closeScreens()
    delete localStorage.userLang
})

const locked = (count = 4) => ({
    teamsLocked: true,
    phase: 1,
    playerSlots: [...players(count), ...Array(12 - count).fill(null)],
    playerNames: Object.fromEntries(players(count).map((name) => [name, name])),
    onlinePlayers: players(count),
    survivors: [...Array(count).keys()],
})

describe('Места за столом', () => {
    it('за столом рисуется столько мест, сколько игроков, от 4 до 12', async () => {
        const screen = await openScreen()
        for (let count = 4; count <= 12; count++) {
            await screen.state(locked(count))
            expect(screen.wrapper.findAll('.seat'), `игроков: ${count}`).toHaveLength(count)
            expect(screen.wrapper.findAll('.hand .game-card')).toHaveLength(0)
        }
    })

    it('текущий игрок выделен', async () => {
        const screen = await openScreen()
        await screen.state({ ...locked(), currentPlayer: 2 })
        const current = screen.wrapper.findAll('.seat').find((seat) => seat.find('.turn-marker').exists())
        expect(current?.text()).toContain('p3')
    })

    it('в лобби видны все 12 мест, на пустых — кнопка «сесть»', async () => {
        const screen = await openScreen('p5')
        await screen.state()
        expect(screen.wrapper.findAll('.seat')).toHaveLength(12)
        expect(screen.wrapper.findAll('.seat').filter((seat) => seat.text().includes('сесть'))).toHaveLength(8)
        await screen.wrapper
            .findAll('.seat')
            .filter((seat) => seat.text().includes('сесть'))[3]
            .find('.join-seat')
            .trigger('click')
        const [slot] = screen.sent('players-join')[0]
        expect(slot).toBeGreaterThanOrEqual(4)
        expect(slot).toBeLessThanOrEqual(11)
    })

    it('когда слоты заблокированы, пустых мест и кнопки «сесть» нет', async () => {
        const screen = await openScreen('p5')
        await screen.state({ teamsLocked: true })
        expect(screen.wrapper.findAll('.seat')).toHaveLength(4)
        expect(screen.wrapper.findAll('.join-seat')).toHaveLength(0)
    })

    it('игрок, который не в сети, показан зачёркнутым', async () => {
        const screen = await openScreen()
        await screen.state({ ...locked(), onlinePlayers: ['p1', 'p2', 'p4'] })
        expect(screen.wrapper.get('s.offline').text()).toBe('p3')
    })

    it('зрители: список и кнопка встать в зрители', async () => {
        const screen = await openScreen()
        await screen.state({ teamsLocked: true, spectators: ['p9'], playerNames: { ...Object.fromEntries(players(4).map((name) => [name, name])), p9: 'зритель' } })
        const list = screen.wrapper.get('.spectators')
        expect(list.text()).toContain('зрители:')
        expect(list.text()).toContain('зритель')
        // при закреплённом столе клик по списку ничего не делает — подсказки нет
        expect(list.get('.spectators-list').attributes('title')).toBeUndefined()
        await screen.state({ teamsLocked: false })
        expect(list.get('.spectators-list').attributes('title')).toBe('Сесть в зрители')
        await list.get('.spectators-list').trigger('click')
        expect(screen.sent('spectators-join')).toEqual([[]])
    })
})

describe('Управление хоста на местах', () => {
    const hostIcons = (screen: Awaited<ReturnType<typeof openScreen>>) => screen.wrapper.findAll('.seat i.material-icons').map((icon) => icon.text())

    it('хост видит кнопки «удалить» и «передать хоста» и значок хоста', async () => {
        const screen = await openScreen('p1')
        await screen.state(locked())
        const icons = hostIcons(screen)
        expect(icons.filter((icon) => icon === 'delete_forever')).toHaveLength(4)
        expect(icons.filter((icon) => icon === 'military_tech')).toHaveLength(3)
        expect(icons.filter((icon) => icon === 'star')).toHaveLength(1)
    })

    it('не-хост видит только значок хоста', async () => {
        const screen = await openScreen('p2')
        await screen.state(locked())
        const icons = hostIcons(screen)
        expect(icons.filter((icon) => icon === 'delete_forever')).toHaveLength(0)
        expect(icons.filter((icon) => icon === 'military_tech')).toHaveLength(0)
        expect(icons.filter((icon) => icon === 'star')).toHaveLength(1)
    })

    // Хост нажимает «передать хоста» на месте игрока: окно платформы спрашивает хоста, а тест отвечает за него.
    async function askGiveHost(screen: Awaited<ReturnType<typeof openScreen>>, name: string) {
        const icon = screen.seatOf(name).findAll('i.material-icons').find((item) => item.text() === 'military_tech')
        if (!icon) throw new Error(`на месте игрока ${name} нет значка «передать хоста»`)
        const confirm = (window as any).popup.confirm as { mock: { calls: unknown[][] } }
        const asked = confirm.mock.calls.length
        await icon.trigger('click')
        const [options, onDone] = confirm.mock.calls[asked] as [{ content: string; default_btns: object }, (answer: object) => void]
        return { options, onDone }
    }

    it('кнопка удаления шлёт команду сразу, а передача хоста — только после подтверждения', async () => {
        const screen = await openScreen('p1')
        await screen.state(locked())
        await screen.seatOf('p3').find('i[title="Удалить игрока"]').trigger('click')
        expect(screen.sent('remove-player')).toEqual([['p3']])
        expect(screen.sent('give-host')).toEqual([])

        const refused = await askGiveHost(screen, 'p4')
        expect(refused.options).toEqual({ content: 'Передать хоста игроку p4?', default_btns: { ok: 'Передать', cancel: 'Отмена' } })
        // пока хост не согласился и когда он передумал — команда не уходит
        expect(screen.sent('give-host')).toEqual([])
        refused.onDone({ proceed: false })
        expect(screen.sent('give-host')).toEqual([])

        const agreed = await askGiveHost(screen, 'p2')
        agreed.onDone({ proceed: true })
        expect(screen.sent('give-host')).toEqual([['p2']])
    })

    it('вопрос о передаче хоста — на языке интерфейса', async () => {
        const screen = await openScreen('p1')
        await screen.state(locked())
        await screen.clickIcon('language')
        const { options } = await askGiveHost(screen, 'p3')
        expect(options).toEqual({ content: 'Give host to p3?', default_btns: { ok: 'Give', cancel: 'Cancel' } })
        expect(screen.sent('give-host')).toEqual([])
    })

    it('имя игрока в вопросе о передаче хоста показывается текстом: разметка в нике не срабатывает', async () => {
        const screen = await openScreen('p1')
        await screen.state({ ...locked(), playerNames: { ...locked().playerNames, p3: '<b>кот</b> &company' } })
        const { options } = await askGiveHost(screen, 'кот')
        // вопрос уходит в окно платформы как разметку, поэтому символы разметки в нике заменены
        expect(options.content).toBe('Передать хоста игроку &#60;b&#62;кот&#60;/b&#62; &#38;company?')
    })

    it('значки на местах подписаны на языке интерфейса', async () => {
        const screen = await openScreen('p1')
        await screen.state(locked())
        const hints = (name: string) =>
            screen.seatOf(name).findAll('i.settings-button').map((icon) => `${icon.text()} → ${icon.attributes('title') ?? 'нет подсказки'}`)
        expect(hints('p1')).toEqual(['delete_forever → Удалить игрока', 'star → Хост', 'edit → Сменить ник'])
        expect(hints('p2')).toEqual(['delete_forever → Удалить игрока', 'military_tech → Передать хоста'])
        await screen.clickIcon('language')
        expect(hints('p1')).toEqual(['delete_forever → Remove player', 'star → Host', 'edit → Change name'])
        expect(hints('p2')).toEqual(['delete_forever → Remove player', 'military_tech → Give host'])
    })

    it('смена имени: спросит имя и пошлёт команду', async () => {
        const screen = await openScreen('p1')
        await screen.state(locked())
        const prompt = (window as any).popup.prompt as { mock: { calls: unknown[][] } }
        const seat = screen.seatOf('p1')
        await seat.find('i.settings-button:not(.host-button)').trigger('click')
        expect(prompt.mock.calls).toHaveLength(1)
        const [options, onDone] = prompt.mock.calls[0] as [{ content: string }, (result: object) => void]
        expect(options.content).toBe('Новый ник')
        onDone({ proceed: true, input_value: '  Новое имя ' })
        expect(screen.sent('change-name')).toEqual([['Новое имя']])
        expect(localStorage.userName).toBe('Новое имя')
        delete localStorage.userName
    })
})
