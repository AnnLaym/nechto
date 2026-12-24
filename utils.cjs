const cardTypes = {
    panika: {},
    card: {},
}

for (let type in cardTypes) {
    cardTypes[type].id = type
}

const targets = {
    sosed: {},
    selfOrSosed: {},
    overSosed: {},
    any: {},
}

for (let target in targets) {
    targets[target].id = target
}

const cardsDeck = {
    ognemet: {
        type: cardTypes.card.id, target: targets.sosed.id,
        count: { 4: 2, 5: 2, 6: 3, 7: 3, 8: 3, 9: 4, 10: 4, 11: 5, 12: 5 },
    },
    analiz: {
        type: cardTypes.card.id, target: targets.sosed.id,
        count: { 4: 0, 5: 1, 6: 2, 7: 2, 8: 2, 9: 3, 10: 3, 11: 3, 12: 3 },
    },
    topor: {
        type: cardTypes.card.id, target: targets.sosed.id,
        count: { 4: 1, 5: 1, 6: 1, 7: 1, 8: 1, 9: 2, 10: 2, 11: 2, 12: 2 },
    },
    podozrenie: {
        type: cardTypes.card.id, target: targets.sosed.id,
        count: { 4: 4, 5: 4, 6: 4, 7: 5, 8: 6, 9: 7, 10: 8, 11: 8, 12: 8 },
    },
    viski: {
        type: cardTypes.card.id,
        count: { 4: 1, 5: 1, 6: 2, 7: 2, 8: 2, 9: 2, 10: 3, 11: 3, 12: 3 },
    },
    uporstvo: {
        type: cardTypes.card.id,
        count: { 4: 2, 5: 2, 6: 3, 7: 3, 8: 3, 9: 4, 10: 5, 11: 5, 12: 5 },
    },
    glyadiPoStoronam: {
        type: cardTypes.card.id,
        count: { 4: 1, 5: 1, 6: 1, 7: 1, 8: 1, 9: 2, 10: 2, 11: 2, 12: 2 },
    },
    menyaemsyaMestami: {
        type: cardTypes.card.id, target: targets.sosed.id, action: true,
        count: { 4: 2, 5: 2, 6: 2, 7: 3, 8: 3, 9: 4, 10: 4, 11: 5, 12: 5 },
    },
    smativayUdochki: {
        type: cardTypes.card.id, target: targets.any.id, action: true,
        count: { 4: 2, 5: 2, 6: 2, 7: 3, 8: 3, 9: 4, 10: 4, 11: 5, 12: 5 },
    },
    soblazn: {
        type: cardTypes.card.id, endTurn: true, target: targets.any.id, action: true,
        count: { 4: 2, 5: 2, 6: 3, 7: 4, 8: 5, 9: 5, 10: 6, 11: 7, 12: 7 },
    },
    strah: {
        type: cardTypes.card.id,
        count: { 4: 0, 5: 1, 6: 2, 7: 2, 8: 3, 9: 3, 10: 3, 11: 4, 12: 4 },
    },
    mneIZdesNePloha: {
        type: cardTypes.card.id,
        count: { 4: 1, 5: 1, 6: 2, 7: 2, 8: 2, 9: 2, 10: 2, 11: 3, 12: 3 },
    },
    netUjSpasibo: {
        type: cardTypes.card.id,
        count: { 4: 1, 5: 1, 6: 2, 7: 2, 8: 3, 9: 3, 10: 3, 11: 4, 12: 4 },
    },
    mimo: {
        type: cardTypes.card.id,
        count: { 4: 1, 5: 1, 6: 2, 7: 2, 8: 2, 9: 2, 10: 2, 11: 3, 12: 3 },
    },
    nikakogoShahlika: {
        type: cardTypes.card.id,
        count: { 4: 1, 5: 1, 6: 2, 7: 2, 8: 2, 9: 2, 10: 2, 11: 3, 12: 3 },
    },
    karantin: {
        type: cardTypes.card.id, target: targets.selfOrSosed.id,
        count: { 4: 0, 5: 1, 6: 1, 7: 1, 8: 1, 9: 2, 10: 2, 11: 2, 12: 2 },
    },
    zakolchennayDver: {
        type: cardTypes.card.id, target: targets.sosed.id,
        count: { 4: 1, 5: 1, 6: 1, 7: 2, 8: 2, 9: 2, 10: 2, 11: 3, 12: 3 },
    },
    iViEtoNazivaeteVecherinkoy: {
        type: cardTypes.panika.id, allReady: true,
        count: { 4: 0, 5: 1, 6: 1, 7: 1, 8: 1, 9: 2, 10: 2, 11: 2, 12: 2 },
    },
    razDva: {
        type: cardTypes.panika.id,
        count: { 4: 0, 5: 1, 6: 1, 7: 1, 8: 1, 9: 2, 10: 2, 11: 2, 12: 2 },
    },
    ubiraysyaProch: {
        type: cardTypes.panika.id, target: targets.any.id,
        count: { 4: 0, 5: 1, 6: 1, 7: 1, 8: 1, 9: 1, 10: 1, 11: 1, 12: 1 },
    },
    starieVerevki: {
        type: cardTypes.panika.id,
        count: { 4: 0, 5: 0, 6: 1, 7: 1, 8: 1, 9: 2, 10: 2, 11: 2, 12: 2 },
    },
    tolkoMejduNami: {
        type: cardTypes.panika.id, target: targets.sosed.id,
        count: { 4: 0, 5: 0, 6: 0, 7: 1, 8: 1, 9: 2, 10: 2, 11: 2, 12: 2 },
    },
    davaiDrujit: {
        type: cardTypes.panika.id, target: targets.any.id,
        count: { 4: 0, 5: 0, 6: 0, 7: 1, 8: 1, 9: 2, 10: 2, 11: 2, 12: 2 },
    },
    vremyaPriznaniy: {
        type: cardTypes.panika.id,
        count: { 4: 0, 5: 0, 6: 0, 7: 0, 8: 1, 9: 1, 10: 1, 11: 1, 12: 1 },
    },
    tsepnayaReaksia: {
        type: cardTypes.panika.id, endTurn: true, allReady: true,
        count: { 4: 0, 5: 1, 6: 1, 7: 1, 8: 1, 9: 2, 10: 2, 11: 2, 12: 2 },
    },
    triChetyre: {
        type: cardTypes.panika.id,
        count: { 4: 0, 5: 1, 6: 1, 7: 1, 8: 1, 9: 2, 10: 2, 11: 2, 12: 2 },
    },
    uups: {
        type: cardTypes.panika.id, target: targets.sosed.id,
        count: { 4: 0, 5: 0, 6: 0, 7: 0, 8: 0, 9: 0, 10: 0, 11: 1, 12: 1 },
    },
    svidanieVSlepuyu: {
        type: cardTypes.panika.id, endTurn: true,
        count: { 4: 0, 5: 1, 6: 1, 7: 1, 8: 1, 9: 1, 10: 2, 11: 2, 12: 2 },
    },
    zabivchivost: {
        type: cardTypes.panika.id,
        count: { 4: 0, 5: 1, 6: 1, 7: 1, 8: 1, 9: 1, 10: 1, 11: 1, 12: 1 },
    },
    zarajenie: {
        type: cardTypes.card.id,
        count: { 4: 8, 5: 8, 6: 9, 7: 12, 8: 13, 9: 15, 10: 17, 11: 20, 12: 20 },
    },
    nechto: {
        type: cardTypes.card.id, giveAble: false,
        count: { 4: 1, 5: 1, 6: 1, 7: 1, 8: 1, 9: 1, 10: 1, 11: 1, 12: 1 },
    },
    lovecraft: {
        type: cardTypes.card.id, target: targets.any.id, promo: true,
        count: { 4: 0, 5: 0, 6: 1, 7: 1, 8: 1, 9: 1, 10: 1, 11: 1, 12: 1 },
    },
    necronomicon: {
        type: cardTypes.card.id, target: targets.any.id, promo: true,
        count: { 4: 0, 5: 0, 6: 0, 7: 0, 8: 0, 9: 0, 10: 1, 11: 1, 12: 1 },
    },
    dynamite: {
        type: cardTypes.card.id, target: targets.overSosed.id, promo: true,
        count: { 4: 0, 5: 0, 6: 0, 7: 0, 8: 1, 9: 1, 10: 1, 11: 1, 12: 1 },
    },
}

for (let card in cardsDeck) {
    cardsDeck[card].id = card
}

// Колоды рассчитаны на 4–12 игроков.
const MIN_PLAYERS = 4
const MAX_PLAYERS = 12
// У «Заражения» 8 разных картинок — файлы z0…z7 в public/cards; когда карт в колоде больше, номер картинки повторяется.
const INFECTION_PICTURE_COUNT = 8

// Тестовая колода: 24 немые карты вперемешку, затем «Анализ», «Нечто» и четыре «Заражения».
// От числа игроков и промокарт не зависит: в стартовые руки уходят только немые карты.
const createTestDeck = () => [
    ...shuffleArray([
        ...Array(8).fill(cardsDeck.podozrenie),
        ...Array(8).fill(cardsDeck.lovecraft),
        ...Array(8).fill(cardsDeck.necronomicon),
    ]),
    cardsDeck.analiz,
    cardsDeck.nechto,
    ...[0, 1, 2, 3].map(number => ({ ...cardsDeck.zarajenie, zNumber: number })),
]

// Колода на данное число игроков, в тестовом режиме — тестовая. Первые `игроки × 4` карт уходят в стартовые руки:
// там только карты событий, включённые промокарты и при «старте с Нечто» карта «Нечто».
// «Заражение» и «Паника» лежат после стартовых рук.
const createDeck = (players, startWithNechto, promo = {}, testMode = false) => {
    if (!Number.isInteger(players) || players < MIN_PLAYERS || players > MAX_PLAYERS) {
        throw new RangeError(`Колода рассчитана на ${MIN_PLAYERS}–${MAX_PLAYERS} игроков, получено ${players}`)
    }
    if (testMode) return createTestDeck()
    const startingHandsSize = players * 4

    // Все карты колоды в количестве по числу игроков; у каждого «Заражения» свой номер картинки.
    const pictureNumbers = shuffleArray(Array.from({ length: INFECTION_PICTURE_COUNT }, (_, number) => number))
    const cards = []
    let infectionsDealt = 0
    for (const definition of Object.values(cardsDeck)) {
        for (let copy = 0; copy < definition.count[players]; copy++) {
            if (definition.id === cardsDeck.zarajenie.id) {
                cards.push({ ...definition, zNumber: pictureNumbers[infectionsDealt % INFECTION_PICTURE_COUNT] })
                infectionsDealt++
            } else {
                cards.push(definition)
            }
        }
    }

    const isEvent = (card) => card.type === cardTypes.card.id && card.id !== cardsDeck.zarajenie.id && card.id !== cardsDeck.nechto.id && !card.promo
    const events = shuffleArray([
        ...cards.filter(isEvent),
        ...cards.filter((card) => card.promo && promo[card.id]),
    ])
    const panics = cards.filter((card) => card.type === cardTypes.panika.id)
    const infections = cards.filter((card) => card.id === cardsDeck.zarajenie.id)
    const nechtoCards = cards.filter((card) => card.id === cardsDeck.nechto.id)

    if (startWithNechto) {
        // В стартовых руках «Нечто» занимает место одной карты событий.
        const starting = shuffleArray([...events.slice(0, startingHandsSize - 1), ...nechtoCards])
        const rest = shuffleArray(events.slice(startingHandsSize - 1))
        return [...starting, ...shuffleArray([...rest, ...infections, ...panics])]
    }

    const starting = shuffleArray(events.slice(0, startingHandsSize))
    const rest = events.slice(startingHandsSize)
    rest.push(...nechtoCards)
    return [...starting, ...shuffleArray([...rest, ...panics, ...infections])]
}

function shuffleArray(array) {
    let currentIndex = array.length, temporaryValue, randomIndex
    while (0 !== currentIndex) {
        randomIndex = Math.floor(Math.random() * currentIndex)
        currentIndex -= 1
        temporaryValue = array[currentIndex]
        array[currentIndex] = array[randomIndex]
        array[randomIndex] = temporaryValue
    }
    return array
}

module.exports = {
    cardsDeck,
    cardTypes,
    targets,
    createDeck,
    shuffleArray,
}
