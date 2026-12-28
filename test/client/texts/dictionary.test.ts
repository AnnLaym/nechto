import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { getCardDescription, getCardLog, getCardName, getButtonLabel, getHintText, getSeatColorName } from '../../../src/log'
import { userLang } from '../../../src/service'

const require = createRequire(import.meta.url)
// Колода игры: те же определения карт, что читает сервер.
const utils = require('../../../utils.cjs')

const LANGUAGES = ['ru', 'ua', 'en'] as const
afterEach(() => {
    userLang.value = 'ru'
})

// Словарь: у каждой сущности должны быть тексты на всех трёх языках.
// Если текста нет, доступ по ключу возвращает сам ключ, поэтому в английском и украинском текст обязан отличаться от ключа.
function expectInAllLanguages(key: string, pick: () => string, what: string) {
    for (const language of LANGUAGES) {
        userLang.value = language
        expect(pick(), `${what} (${language})`).toBeTruthy()
    }
    // Ключи-фразы по-русски: в английском и украинском текст обязан отличаться от ключа.
    if (!/[а-яА-Я]/.test(key)) return
    for (const language of ['en', 'ua']) {
        userLang.value = language
        expect(pick(), `${what} (${language})`).not.toBe(key)
    }
}

describe('Тексты карт', () => {
    for (const id of Object.keys(utils.cardsDeck)) {
        it(`«${id}»: название, описание и строка журнала на трёх языках`, () => {
            expectInAllLanguages(id, () => getCardName(id), `${id}: название`)
            expectInAllLanguages(id, () => getCardDescription(id), `${id}: описание`)
            // строка журнала нужна только картам, которые в него попадают: событиям, защитным картам и промокартам
            if (utils.cardsDeck[id].type === 'card' && !['zarajenie', 'nechto'].includes(id)) {
                expectInAllLanguages(id, () => getCardLog(id), `${id}: журнал`)
            }
        })
    }
})

describe('Тексты кнопок', () => {
    const BUTTONS = [
        'play',
        'offerCard',
        'drawCard',
        'playCard',
        'discardCard',
        'playPanic',
        'ok',
        'sitDown',
        'spectators',
        'panika',
        'pass',
        'showCards',
        'throwLeft',
        'throwRight',
        'bannerLine1',
        'bannerLine2',
        'win',
        'win-ebanati',
        'win-nobody',
        'cards',
        'infectedNotice',
        'youWon',
        'youLost',
        'deathFromThree',
        'deathFromFour',
        // нижнее меню
        'roomSettings',
        'switchLanguage',
        'lockSeats',
        'unlockSeats',
        'startGame',
        'abortGame',
        'startWithNechtoOn',
        'startWithNechtoOff',
        'muteSound',
        'unmuteSound',
        'shufflePlayers',
        'pauseGame',
        'resumeGame',
        'turnTimers',
        'timerToDraw',
        'timerToPlay',
        'promoCards',
        // стол
        'deck',
        'discard',
        // место игрока
        'removePlayer',
        'giveHost',
        'giveHostConfirm',
        'giveHostOk',
        'cancel',
        'gameHost',
        'changeName',
        'newName',
        // журнал и зрители
        'collapseLog',
        'expandLog',
        'joinSpectators',
    ]
    it('у каждой кнопки есть название на трёх языках', () => {
        for (const key of BUTTONS) expectInAllLanguages(key, () => getButtonLabel(key as never), `кнопка ${key}`)
    })
})

describe('Тексты подсказок', () => {
    const HINTS = [
        'Выбирает карту для обмена',
        'взять карту',
        'свап местом',
        'свап картой',
        'играть',
        'сбросить',
        'упорство',
        'просмотр карты',
        'панику',
        'с',
        'смотрит карту',
        'сгореть',
        'здохнуть',
        'выбирает, куда кинуть «Динамит»',
        'для начала',
        'хост начать',
        'панику-цепи',
    ]
    it('у каждой подсказки есть текст на трёх языках', () => {
        for (const key of HINTS) expectInAllLanguages(key, () => getHintText(key as never), `подсказка ${key}`)
    })

    it('подсказка о показе руки переведена на все языки', () => {
        expectInAllLanguages('Показывает руку', () => getHintText('Показывает руку' as never), 'подсказка Показывает руку')
    })
})

// Пустое место в партии подсказка зовёт цветом стула, как ник игрока. Ник не склоняется, а цвет стоит в трёх падежных
// позициях: кто ходит, «карты» кого, «обмен с» кем.
describe('Тексты цветов мест', () => {
    // Цвета палитры мест — переменные `--slot-color-N` темы; номер цвета — номер места.
    const palette = (readFileSync(join(__dirname, '..', '..', '..', 'src', 'styles', 'theme.css'), 'utf8').match(/--slot-color-\d+(?=\s*:)/g) ?? []).map(
        (name) => Number(name.replace(/\D/g, '')),
    )
    const names = (slot: number) => ({ nom: getSeatColorName(slot), gen: getSeatColorName(slot, 'gen'), ins: getSeatColorName(slot, 'ins') })

    it('цвета палитры пронумерованы с нуля без пропусков, и у каждого есть название в трёх формах на трёх языках', () => {
        expect(palette.length).toBeGreaterThan(0)
        expect(palette).toEqual([...Array(palette.length).keys()])
        for (const slot of palette) {
            for (const language of LANGUAGES) {
                userLang.value = language
                for (const [form, name] of Object.entries(names(slot))) expect(name, `место ${slot}: ${form} (${language})`).toBeTruthy()
            }
        }
    })

    it('русскому и украинскому нужны три разные формы, английскому склонение не нужно', () => {
        for (const slot of palette) {
            for (const language of ['ru', 'ua'] as const) {
                userLang.value = language
                expect(new Set(Object.values(names(slot))).size, `место ${slot} (${language})`).toBe(3)
            }
            userLang.value = 'en'
            const { nom } = names(slot)
            expect(names(slot), `место ${slot} (en)`).toEqual({ nom, gen: nom, ins: nom })
        }
    })

    it('на одном языке места зовутся по-разному', () => {
        for (const language of LANGUAGES) {
            userLang.value = language
            const titles = palette.map((slot) => getSeatColorName(slot))
            expect(new Set(titles).size, language).toBe(titles.length)
        }
    })

    it('два зелёных места различаются: светлое — салатовый, тёмное — зелёный', () => {
        userLang.value = 'ru'
        expect([getSeatColorName(5), getSeatColorName(6)]).toEqual(['Салатовый', 'Зелёный'])
        userLang.value = 'ua'
        expect([getSeatColorName(5), getSeatColorName(6)]).toEqual(['Салатовий', 'Зелений'])
        userLang.value = 'en'
        expect([getSeatColorName(5), getSeatColorName(6)]).toEqual(['Light green', 'Green'])
    })

    it('за пределами палитры места нет: пустая строка', () => {
        for (const language of LANGUAGES) {
            userLang.value = language
            expect(getSeatColorName(palette.length)).toBe('')
            expect(getSeatColorName(-1)).toBe('')
        }
    })
})
