import { afterEach, describe, expect, it } from 'vitest'
import { closeScreens, openScreen, players } from '../kit/screen'

afterEach(closeScreens)

const started = {
    teamsLocked: true,
    phase: 1,
    currentPlayer: 0,
    playerSlots: ['p1', 'p2', 'p3', 'p4', ...Array(8).fill(null)],
    playerNames: Object.fromEntries(players(4).map((name) => [name, name])),
    onlinePlayers: players(4),
    survivors: [0, 1, 2, 3],
}
const PICTURE = {
    nechto: '/nechto/img/nechto2.png',
    infected: '/nechto/img/zarazilsya.png',
    dead: '/nechto/img/umer(2).png',
    survivor: '/nechto/img/chel2.png',
    deadInfected: '/nechto/img/zarazilsyaNoUmer.png',
}
// Какой значок роли лежит на месте игрока.
const mark = (screen: Awaited<ReturnType<typeof openScreen>>, name: string) =>
    screen
        .seatOf(name)
        .findAll('img.umer')
        .map((image) => image.attributes('src'))

describe('Значки ролей на местах', () => {
    it('человек не видит ни одного значка', async () => {
        const screen = await openScreen('p3')
        await screen.state(started)
        await screen.own({ nechto: null, zarajennie: null })
        for (const name of players(4)) expect(mark(screen, name), name).toEqual([])
    })

    it('Нечто видит свой значок и значки всех заражённых', async () => {
        const screen = await openScreen('p1')
        await screen.state(started)
        await screen.own({ nechto: 0, zarajennie: [1, 3] })
        expect(mark(screen, 'p1')).toEqual([PICTURE.nechto])
        expect(mark(screen, 'p2')).toEqual([PICTURE.infected])
        expect(mark(screen, 'p3')).toEqual([])
        expect(mark(screen, 'p4')).toEqual([PICTURE.infected])
    })

    it('заражённый видит Нечто и себя, других заражённых — нет', async () => {
        const screen = await openScreen('p2')
        await screen.state(started)
        await screen.own({ nechto: 0, zarajennie: [1] })
        expect(mark(screen, 'p1')).toEqual([PICTURE.nechto])
        expect(mark(screen, 'p2')).toEqual([PICTURE.infected])
        expect(mark(screen, 'p4')).toEqual([])
    })

    it('выбывший помечен во время партии', async () => {
        const screen = await openScreen()
        await screen.state({ ...started, umerSlots: [2] })
        expect(mark(screen, 'p3')).toEqual([PICTURE.dead])
        expect(screen.wrapper.findAll('.ruka .card')).toHaveLength(0)
    })

    it('после партии на местах итоги: выживший, умер заражённым, умер человеком', async () => {
        const screen = await openScreen()
        await screen.state({ ...started, phase: 0, survivors: [0], umerZarajennim: [2], umerChelovekom: [3] })
        await screen.own({ nechto: 1, zarajennie: [], umerZarajennim: [2], umerChelovekom: [3] })
        expect(mark(screen, 'p1')).toEqual([PICTURE.survivor])
        expect(mark(screen, 'p2')).toEqual([PICTURE.nechto])
        expect(mark(screen, 'p3')).toEqual([PICTURE.deadInfected])
        expect(mark(screen, 'p4')).toEqual([PICTURE.dead])
    })

    it('заражённому показывается предупреждение, по клику скрывается', async () => {
        const screen = await openScreen('p2')
        await screen.state(started)
        await screen.own({ nechto: 0, zarajennie: [1] })
        const warning = screen.wrapper.get('.texto')
        expect(warning.text()).toContain('Вас заразили')
        await warning.trigger('click')
        expect(screen.wrapper.find('.texto').exists()).toBe(false)
    })
})

describe('Карантин, двери и таймер на местах', () => {
    it('на карантине показано, сколько ходов осталось', async () => {
        const screen = await openScreen()
        await screen.state({ ...started, karantin: { 1: 2 } })
        const seat = screen.seatOf('p2')
        expect(seat.get('.karantin').text().trim()).toBe('2')
        await screen.state({ karantin: { 1: 1 } })
        expect(seat.get('.karantin').text().trim()).toBe('1')
    })

    it('двери рисуются с той стороны, где стоят', async () => {
        const screen = await openScreen()
        await screen.state({ ...started, dveriClient: { 0: { prev: false, next: true }, 1: { prev: true, next: false } } })
        const seat = (name: string) => screen.seatOf(name)
        expect(seat('p1').findAll('.dver.svoya')).toHaveLength(1)
        expect(seat('p1').findAll('.dver.chujaya')).toHaveLength(0)
        expect(seat('p2').findAll('.dver.chujaya')).toHaveLength(1)
        expect(seat('p3').findAll('.dver')).toHaveLength(0)
    })

    it('таймер горит на месте того, кто сейчас ходит', async () => {
        const screen = await openScreen()
        await screen.state({ ...started, waitMoveSlot: 1, time: 15000, fullTimer: 15000 })
        const seat = (name: string) => screen.seatOf(name)
        expect(seat('p1').find('.newTimer').exists()).toBe(false)
        expect(seat('p2').find('.newTimer').exists()).toBe(true)
        // на паузе таймер гаснет
        await screen.state({ paused: true })
        expect(seat('p2').find('.newTimer').exists()).toBe(false)
    })
})
