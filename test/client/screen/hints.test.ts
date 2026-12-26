import { afterEach, describe, expect, it } from 'vitest'
import { card, closeScreens, openScreen } from '../kit/screen'

afterEach(closeScreens)

describe('Подсказка: кто сейчас что должен сделать', () => {
    it('в лобби: мало игроков — не начать, хватает — хост может начать', async () => {
        const screen = await openScreen()
        await screen.state({ playerSlots: ['p1', 'p2', 'p3', ...Array(9).fill(null)] })
        expect(screen.hint()).toContain('Для начала игры необходимо минимум 4 игрока')
        await screen.state({ playerSlots: ['p1', 'p2', 'p3', 'p4', ...Array(8).fill(null)], startWithNechto: true })
        expect(screen.hint()).toContain('Хост может начать игру с Нечто')
        await screen.state({ startWithNechto: false })
        expect(screen.hint()).toContain('Хост может начать игру с Нечто')
    })

    it('фаза взятия: кто должен взять карту', async () => {
        const screen = await openScreen()
        await screen.state({ phase: 1, currentPlayer: 2 })
        expect(screen.hint()).toContain('p3 должен взять карту')
    })

    it('розыгрыш: кто должен сыграть или сбросить карту, на карантине — только сбросить', async () => {
        const screen = await openScreen()
        await screen.state({ phase: 2, currentPlayer: 1 })
        expect(screen.hint()).toContain('p2 должен сыграть или сбросить карту')
        await screen.state({ karantin: { 1: 2 } })
        expect(screen.hint()).toContain('p2 должен сбросить карту')
    })

    it('обмен: кто с кем меняется', async () => {
        const screen = await openScreen()
        await screen.state({ phase: 3, currentPlayer: 0, target: 1 })
        expect(screen.hint()).toContain('p1 выбирает карту для обмена с p2')
        await screen.state({ isObmenReady: true })
        expect(screen.hint()).toContain('p2 выбирает карту для обмена с p1')
    })

    it('цель «Огнемёта», «Некрономикона» и «Динамита» — согласиться на смерть или отказаться', async () => {
        const screen = await openScreen()
        await screen.state({ phase: 2, currentPlayer: 0, target: 2, action: 'ognemet' })
        expect(screen.hint()).toContain('p3 отказывается или соглашается на смерть')
        await screen.state({ action: 'necronomicon' })
        expect(screen.hint()).toContain('p3 соглашается на смерть')
        await screen.state({ action: 'dynamite' })
        expect(screen.hint()).toContain('p3 соглашается на смерть')
    })

    it('«Динамит»: пока инициатор выбирает сторону — его аватар и подсказка о выборе, после — цель решает, соглашаться ли на смерть', async () => {
        const screen = await openScreen()
        const avatars = window.commonRoom
        const shownAvatars = () => screen.wrapper.findAll('.side-panel .avatar img').map((image) => image.attributes('src'))
        // у игроков разные аватары — видно, чей показан
        const playerAvatar = (user: string) => '/avatar/' + user + '.png'
        avatars.getPlayerAvatarURL = playerAvatar
        try {
            await screen.state({ phase: 2, currentPlayer: 0, target: 2, action: 'dynamite', dynamiteChoice: { left: 1, right: 3 } })
            expect(shownAvatars()).toEqual(['/avatar/p1.png'])
            expect(screen.hint()).toContain('p1 выбирает, куда кинуть «Динамит»')
            expect(screen.hint()).not.toContain('смерть')
            // выбор сделан — цель решает, соглашаться ли на смерть
            await screen.state({ dynamiteChoice: null })
            expect(shownAvatars()).toEqual(['/avatar/p3.png'])
            expect(screen.hint()).toContain('p3 соглашается на смерть')
        } finally {
            avatars.getPlayerAvatarURL = () => ''
        }
    })

    it('просмотры, пересадка, «Упорство», «Страх», «Виски»', async () => {
        const screen = await openScreen()
        await screen.state({ phase: 2, currentPlayer: 0, target: 2, action: 'analiz' })
        expect(screen.hint()).toContain('p1 смотрит карты p3')
        await screen.state({ action: 'menyaemsyaMestami' })
        expect(screen.hint()).toContain('p3 отказывается или соглашается на смену мест')
        await screen.state({ target: null, action: 'uporstvo' })
        expect(screen.hint()).toContain('p1 выбирает карту')
        await screen.state({ action: 'strah' })
        expect(screen.hint()).toContain('смотрит карту')
    })

    it('«Виски» и «Уупс»: подсказка о показе руки взята из словаря', async () => {
        const screen = await openScreen()
        await screen.state({ phase: 2, currentPlayer: 0, action: 'viski' })
        expect(screen.hint()).toContain('p1 показывает руку')
    })

    it('«Паника»: кто должен сыграть панику, в «Цепной реакции» — все', async () => {
        const screen = await openScreen()
        await screen.state({ phase: 2, currentPlayer: 1, currentPanika: card('uups', { type: 'panika' }) })
        expect(screen.hint()).toContain('p2 должен сыграть панику')
        await screen.state({ currentPlayer: 0, currentPanika: card('tsepnayaReaksia', { type: 'panika' }) })
        expect(screen.hint()).toContain('Каждый должен выбрать карту для передачи следующему игроку')
    })
})

describe('Подсказка: итог партии', () => {
    it('победа людей и Нечто, с личным результатом', async () => {
        const screen = await openScreen()
        await screen.state({ phase: 0, winner: 'ebanati' })
        expect(screen.text).toContain('Нечто проиграло!')
        expect(screen.text).toContain('Ты победил!')
        await screen.own({ nechto: 0, zarajennie: [], umerZarajennim: [], umerChelovekom: [] })
        expect(screen.text).toContain('Ты проиграл!')
        await screen.state({ winner: 'nechto and team' })
        expect(screen.text).toContain('Победа Нечто!')
        expect(screen.text).toContain('Ты победил!')
        await screen.own({ nechto: null, zarajennie: null, umerZarajennim: [], umerChelovekom: [] })
        expect(screen.text).toContain('Ты проиграл!')
    })

    it('без победителя: итог на столе, пока хост не сбросит стол; прерванная хостом партия — без надписи', async () => {
        const screen = await openScreen()
        // в лобби до партии надписи нет
        expect(screen.text).not.toContain('Без победителя')
        // партия кончилась сама: последний игрок остался один, а Нечто не появилось
        await screen.state({ phase: 0, winner: null, survivors: [0], umerChelovekom: [1, 2, 3], gameLog: [{ action: 'pizdets' }, { action: 'end-game' }] })
        expect(screen.text).toContain('Без победителя')
        expect(screen.text).not.toContain('Ты победил!')
        // хост сбросил стол в лобби: итоги очищены, надписи нет
        await screen.state({ survivors: [], umerChelovekom: [] })
        expect(screen.text).not.toContain('Без победителя')
        // партия, прерванная хостом, тоже кончается без победителя, но это не итог партии
        await screen.state({ survivors: [0], umerChelovekom: [3], gameLog: [{ action: 'end-game' }] })
        expect(screen.text).not.toContain('Без победителя')
    })
})
