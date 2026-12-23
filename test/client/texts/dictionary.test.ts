import { createRequire } from 'node:module'
import { afterEach, describe, expect, it } from 'vitest'
import { getCardDescription, getCardLog, getCardName, getKnopkaName, getPodskazkaName } from '../../../src/log'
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
        'sigrat',
        'polojitKartuNaObmen',
        'vzyatKartu',
        'sigratCartu',
        'skinutCartu',
        'goPanika',
        'ok',
        'sest',
        'spektators',
        'panika',
        'pass',
        'showCards',
        'phashka',
        'plahskaTwo',
        'win',
        'win-ebanati',
        'карты',
        'yourTurn',
        'zarajen',
        'tiPobedil',
        'tiProigral',
    ]
    it('у каждой кнопки есть название на трёх языках', () => {
        for (const key of BUTTONS) expectInAllLanguages(key, () => getKnopkaName(key as never), `кнопка ${key}`)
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
        'для начала',
        'хост начать',
        'панику-цепи',
    ]
    it('у каждой подсказки есть текст на трёх языках', () => {
        for (const key of HINTS) expectInAllLanguages(key, () => getPodskazkaName(key as never), `подсказка ${key}`)
    })

    it('подсказка о показе карт переведена, а не показывает свой ключ', () => {
        for (const language of ['en', 'ua']) {
            userLang.value = language
            expect(getPodskazkaName('Показывает карты' as never), language).not.toBe('Показывает карты')
        }
    })
})
