import { afterEach, describe, expect, it } from 'vitest'
import { card, closeScreens, openScreen } from '../kit/screen'

// Тесты меняют язык через хранилище браузера: после каждого теста оно чистое, чтобы падение одного не меняло соседние.
afterEach(() => {
    closeScreens()
    delete localStorage.userLang
})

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

// Игрок может встать из-за стола посреди партии: его место пустое, рука осталась на месте, и партия ходит по нему дальше.
// Такое место подсказка зовёт цветом стула — тем же, каким оно нарисовано, — а как только кто-то сядет, ником.
// Ник не склоняется, а цвет в подсказке стоит в трёх падежных позициях: кто ходит, «карты» кого, «обмен с» кем.
describe('Подсказка: пустое место в партии', () => {
    // Партия на четверых, p3 встал: его место — третье, коричневое.
    const emptySeat = {
        teamsLocked: true,
        playerSlots: ['p1', 'p2', null, 'p4', ...Array(8).fill(null)],
        onlinePlayers: ['p1', 'p2', 'p4'],
        survivors: [0, 1, 2, 3],
    }

    it('ход по пустому месту назван цветом стула', async () => {
        const screen = await openScreen()
        await screen.state({ ...emptySeat, phase: 1, currentPlayer: 2 })
        expect(screen.hint()).toBe('Коричневый должен взять карту')
        await screen.state({ phase: 2 })
        expect(screen.hint()).toBe('Коричневый должен сыграть или сбросить карту')
        await screen.state({ karantin: { 2: 2 } })
        expect(screen.hint()).toBe('Коричневый должен сбросить карту')
    })

    it('цвет тот же, каким пустое место нарисовано на столе', async () => {
        const screen = await openScreen()
        // при снятом замке на пустом месте стоит кнопка «сесть» — цветом этого места
        await screen.state({ ...emptySeat, teamsLocked: false, phase: 1, currentPlayer: 2 })
        const seat = screen.freeSeat()
        expect(seat.attributes('data-slot-color')).toBe('2')
        expect(seat.element.style.getPropertyValue('--slot-color').trim()).toBe('var(--slot-color-2)')
        expect(screen.hint()).toBe('Коричневый должен взять карту')
    })

    it('на пустое место сел игрок — подсказка зовёт его ником', async () => {
        const screen = await openScreen()
        await screen.state({ ...emptySeat, phase: 2, currentPlayer: 2 })
        expect(screen.hint()).toBe('Коричневый должен сыграть или сбросить карту')
        await screen.state({
            playerSlots: ['p1', 'p2', 'p5', 'p4', ...Array(8).fill(null)],
            playerNames: { p1: 'p1', p2: 'p2', p3: 'p3', p4: 'p4', p5: 'кекс' },
        })
        expect(screen.hint()).toBe('кекс должен сыграть или сбросить карту')
    })

    it('игрок пересел и встал: пустое место зовётся его цветом, а не цветом самого места', async () => {
        const screen = await openScreen()
        // p3 начал партию на коричневом месте 2 и пересел на розовое место 0, где встал из-за стола: цвет места уехал
        // вместе с ним, и пустое место остаётся коричневым
        const movedSeat = {
            ...emptySeat,
            playerSlots: [null, 'p2', 'p1', 'p4', ...Array(8).fill(null)],
            startSlotColor: { p1: 0, p2: 1, p3: 2, p4: 3 },
            slotColors: [2, 1, 0, 3],
        }
        await screen.state({ ...movedSeat, phase: 1, currentPlayer: 0 })
        expect(screen.hint()).toBe('Коричневый должен взять карту')
        await screen.state({ phase: 3, currentPlayer: 1, target: 0 })
        expect(screen.hint()).toBe('p2 выбирает карту для обмена с Коричневым')
        await screen.state({ isObmenReady: true })
        expect(screen.hint()).toBe('Коричневый выбирает карту для обмена с p2')
        await screen.state({ phase: 2, currentPlayer: 1, target: 0, action: 'analiz', isObmenReady: false })
        expect(screen.hint()).toBe('p2 смотрит карты Коричневого')
        // место нарисовано тем же цветом; розовым оно было бы только цветом самого места
        expect(screen.seatColorAt('top#0')).toBe('var(--slot-color-2)')
    })

    it('цель на пустом месте: чьи карты смотрят — в родительном падеже, согласие на смерть — в именительном', async () => {
        const screen = await openScreen()
        await screen.state({ ...emptySeat, phase: 2, currentPlayer: 0, target: 2, action: 'analiz' })
        expect(screen.hint()).toBe('p1 смотрит карты Коричневого')
        // «Карты» на столе — чьи карты показаны
        await screen.own({ chekCards: [card('topor')] })
        expect(screen.wrapper.get('.shown-cards .shown-row').findAll('span').map((item) => item.text())).toEqual(['Карты', 'Коричневого'])
        await screen.state({ action: 'ognemet' })
        expect(screen.hint()).toContain('Коричневый отказывается или соглашается на смерть')
    })

    it('обмен с пустым местом: цвет в творительном падеже, у «Соблазна» — предлог из словаря', async () => {
        const screen = await openScreen()
        await screen.state({ ...emptySeat, phase: 3, currentPlayer: 1, target: 2 })
        expect(screen.hint()).toBe('p2 выбирает карту для обмена с Коричневым')
        await screen.state({ isObmenReady: true })
        expect(screen.hint()).toBe('Коричневый выбирает карту для обмена с p2')
        // фраза «Соблазна» собрана из отдельных блоков: предлог и имя второго — пара
        const pair = () => screen.wrapper.get('.turn-hint .exchange-pair').findAll('span').map((item) => item.text())
        await screen.state({ phase: 2, isObmenReady: false, currentPlayer: 0, action: 'soblazn' })
        expect(screen.wrapper.get('.turn-hint .phrase > .nick').text()).toBe('p1')
        expect(screen.wrapper.get('.turn-hint .phrase > span:not(.nick)').text()).toBe('выбирает карту для обмена')
        expect(pair()).toEqual(['с', 'Коричневым'])
        await screen.state({ isObmenReady: true })
        expect(screen.hint()).toContain('Коричневый выбирает карту для обмена с p1')
        // предлог «с» — из словаря, поэтому на украинском он «з»
        await screen.clickIcon('language')
        await screen.clickIcon('language')
        await screen.state({ isObmenReady: false })
        expect(screen.wrapper.get('.turn-hint .phrase > span:not(.nick)').text()).toBe('вибирає карту для обміну')
        expect(pair()).toEqual(['з', 'Коричневим'])
    })

    it('цвет назван на языке интерфейса', async () => {
        const screen = await openScreen()
        await screen.state({ ...emptySeat, phase: 1, currentPlayer: 2 })
        await screen.clickIcon('language')
        expect(screen.hint()).toBe('Brown must grab card')
        await screen.clickIcon('language')
        expect(screen.hint()).toBe('Коричневий повинен взяти карту')
    })

    it('само место на столе цветом не подписано', async () => {
        const screen = await openScreen()
        await screen.state({ ...emptySeat, phase: 1, currentPlayer: 2 })
        const current = screen.wrapper.findAll('.seat').find((seat) => seat.find('.turn-marker').exists())
        expect(current?.text()).toBe('')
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
