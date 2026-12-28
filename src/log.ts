import { Card, CardId, NameForm, userLang, UserLang } from './service'

export function getCardName(cardId: CardId) {
    return cardTexts[cardId]?.title[userLang.value] ?? cardId
}
export function getCardDescription(cardId: CardId) {
    return cardTexts[cardId]?.description[userLang.value] ?? ''
}
export function getButtonLabel(knopkaId: keyof typeof buttonLabels) {
    return buttonLabels[knopkaId]?.title[userLang.value]
}
export function getCardLog(cardId: CardId) {
    return cardTexts[cardId]?.log[userLang.value] ?? cardId
}
export function getActionLog(action: keyof typeof actionTexts, count?: number) {
    const template = actionTexts[action]?.log[userLang.value] ?? action
    if (count === undefined || count === null) return template
    return template.replace('{count}', count.toString())
}
export function getHintText(podskazka: keyof typeof hintTexts) {
    return hintTexts[podskazka]?.log[userLang.value] ?? podskazka
}
// Название цвета места за столом — тем же цветом подсказка зовёт пустое место в партии.
export function getSeatColorName(slot: number, form: NameForm = 'nom'): string {
    const color = seatColors[slot]
    if (color === undefined) return ''
    // Английскому склонение не нужно: формы, которых в словаре нет, берутся из названия.
    return color[form][userLang.value] ?? color.nom[userLang.value] ?? ''
}
// Падеж, в котором журнал зовёт цветом второго актёра записи — цели. Ник не склоняется, поэтому важен только пустому
// месту: «сжигает Розового», «показывает руку Розовому», «использует на Розовом», «обменивается с Розовым».
const logTargetForms: PartialRecord<string, NameForm> = {
    topor: 'prep',
    viski: 'dat',
    pokaz: 'dat',
    menyaemsyaMestami: 'ins',
    smativayUdochki: 'ins',
    soblazn: 'ins',
    obmen: 'ins',
    'ne-obmen': 'ins',
}
export function getLogTargetForm(entry: { action?: string; card?: Card }): NameForm {
    return logTargetForms[entry.card?.id ?? entry.action ?? ''] ?? 'gen'
}

type PartialRecord<K extends keyof any, T> = {
    [P in K]?: T
}
interface CardMetaData {
    log: PartialRecord<string, string>
    title: PartialRecord<string, string>
    description: PartialRecord<string, string>
}
interface ActionMetaData {
    log: PartialRecord<string, string>
}
interface ButtonMetaData {
    title: PartialRecord<any, any>
}
// Цвет места в пяти формах: именительный — кто ходит, родительный — «сжигает» кого, дательный — «показывает руку» кому,
// творительный — «обменивается с» кем, предложный — «использует на» ком. Ник не склоняется, поэтому формы нужны только
// пустому месту, которое подсказка и журнал зовут цветом стула.
interface SeatColorMetaData {
    nom: Record<UserLang, string>
    gen: PartialRecord<UserLang, string>
    dat: PartialRecord<UserLang, string>
    ins: PartialRecord<UserLang, string>
    prep: PartialRecord<UserLang, string>
}
const cardTexts: PartialRecord<CardId, CardMetaData> = {
    ognemet: {
        log: {
            ru: 'сжигает',
            ua: 'спалює',
            en: 'flames',
        },
        title: {
            ru: 'Огнемёт',
            ua: 'Вогнемет',
            en: 'Flamethrower',
        },
        description: {
            ru: 'Соседний игрок выбывает из игры',
            ua: 'Сусідній гравець вибуває з гри',
            en: 'Neighboring player is out of the game',
        },
    },
    analiz: {
        log: {
            ru: 'проверяет',
            ua: 'перевіряє',
            en: 'checks',
        },
        title: {
            ru: 'Анализ',
            ua: 'Аналіз',
            en: 'Analysis',
        },
        description: {
            ru: 'Посмотрите карты на руке соседнего игрока',
            ua: 'Подивіться карти в руці сусіднього гравця',
            en: "Look at the cards in the next player's hand",
        },
    },
    topor: {
        log: {
            ru: 'использует на',
            ua: 'використовує на',
            en: 'uses on',
        },
        title: {
            ru: 'Топор',
            ua: 'Сокира',
            en: 'Axe',
        },
        description: {
            ru: "Сбросьте сыгранную на вас или на соседнего игрока карту 'Карантин', или выложенную между вами карту 'Заколоченная дверь'",
            ua: "Скиньте зіграну на вас або на сусіднього гравця карту 'Карантин' або викладену між вами карту 'Забиті двері'",
            en: "Discard a 'Quarantine' card played on you or an adjacent player, or a 'Boarded Door' card placed between you",
        },
    },
    podozrenie: {
        log: {
            ru: 'смотрит карту',
            ua: 'дивиться карту',
            en: 'checks cards',
        },
        title: {
            ru: 'Подозрение',
            ua: 'Підозра',
            en: 'Suspicion',
        },
        description: {
            ru: 'Посмотрите одну случайную карту на руке соседнего игрока',
            ua: 'Подивіться одну випадкову картку в руці сусіднього гравця',
            en: "Look at one random card in an adjacent player's hand",
        },
    },
    viski: {
        log: {
            ru: 'показывает руку',
            ua: 'показує руку',
            en: 'shows his hand',
        },
        title: {
            ru: 'Виски',
            ua: 'Віскі',
            en: 'Whiskey',
        },
        description: {
            ru: 'Покажите все свои карты остальным игрокам. Эту карту можно играть только на себя',
            ua: 'Покажіть усі свої карти іншим гравцям. Цю карту можна грати лише на себе',
            en: 'Show all your cards to other players. This card can only be played on yourself',
        },
    },
    uporstvo: {
        log: {
            ru: 'ищет карты',
            ua: 'шукає карти',
            en: 'looks for cards',
        },
        title: {
            ru: 'Упорство',
            ua: 'Завзятість',
            en: 'Resolute',
        },
        description: {
            ru: 'Возьмите 3 карты событий, оставьте на руке 1 и сбросьте остальные. Затем сыграйте или сбросьте карту',
            ua: 'Візьміть 3 карти подій, залиште в руці 1 і скиньте решту. Потім зіграйте або скиньте картку',
            en: 'Draw 3 event cards, keep 1 in hand and discard the 2 remaining. Then play or discard a card',
        },
    },
    glyadiPoStoronam: {
        log: {
            ru: 'меняет направление игры',
            ua: 'змінює напрям гри',
            en: 'changes game`s direction',
        },
        title: {
            ru: 'Гляди по сторонам!',
            ua: 'Дивись на всі боки!',
            en: 'Watch your back',
        },
        description: {
            ru: 'Очередность хода передается в обратную сторону. Меняется порядок хода игроков и направление обмена картой с соседом',
            ua: 'Черговість ходу передається у зворотній бік. Змінюється порядок ходу гравців та напрямок обміну картою з сусідом',
            en: "The turn order is reversed. The order of the players' turn and the direction of the exchange of a card with a neighbor are changed",
        },
    },
    menyaemsyaMestami: {
        log: {
            ru: 'меняется местами с',
            ua: 'міняється місцями з',
            en: 'changes places with',
        },
        title: {
            ru: 'Меняемся местами!',
            ua: 'Міняємось місцями',
            en: 'Change places!',
        },
        description: {
            ru: 'Поменяйтесь местами с соседним игроком, если он не на карантине и не за заколоченной дверью',
            ua: 'Поміняйтеся місцями з сусіднім гравцем, якщо він не на карантині та не за забитими дверима',
            en: 'Swap places with a nearby player if they are not in quarantine or behind a boarded up door',
        },
    },
    smativayUdochki: {
        log: {
            ru: 'меняется местами с',
            ua: 'міняється місцями з',
            en: 'swaps with',
        },
        title: {
            ru: 'Сматывай удочки!',
            ua: 'Краще біжи!',
            en: "You'd better run!",
        },
        description: {
            ru: 'Поменяйтесь местами с любым игроком по вашему выбору, если он не на карантине. Все заколоченные двери игнорируйте',
            ua: 'Поміняйтеся місцями з будь-яким гравцем на ваш вибір, якщо він не на карантині. Усі забиті двері ігноруйте',
            en: 'Swap places with any player of your choice, as long as they are not in quarantine. Ignore all boarded up doors',
        },
    },
    soblazn: {
        log: {
            ru: 'обменивается картой с',
            ua: 'обмінюється картою з',
            en: 'exchange card with',
        },
        title: {
            ru: 'Соблазн',
            ua: 'Спокуса',
            en: 'Seduction',
        },
        description: {
            ru: 'Поменяйтесь 1 картой с любым игроком по вашему выбору, если он не на карантине. Ваш ход заканчивается',
            ua: 'Поміняйтеся 1 картою з будь-яким гравцем на ваш вибір, якщо він не на карантині. Ваш хід закінчується',
            en: 'Trade 1 card with any player of your choice, unless they are in quarantine. Your turn ends',
        },
    },
    strah: {
        log: {
            ru: 'не обменивается',
            ua: 'не обмінюється',
            en: 'not exchanged',
        },
        title: {
            ru: 'Страх',
            ua: 'Жах',
            en: 'Scary',
        },
        description: {
            ru: 'Откажитесь от обмена и осмотрите карту, от которой отказались. Возьмите 1 карту событий',
            ua: 'Відмовтеся від обміну та огляньте карту, від якої відмовилися. Візьміть 1 карту подій',
            en: 'Refuse the exchange and inspect the card that was refused. Draw 1 card',
        },
    },
    mneIZdesNePloha: {
        log: {
            ru: 'не меняется местами',
            ua: 'не міняється місцями',
            en: 'does not change place',
        },
        title: {
            ru: 'Мне и здесь неплохо',
            ua: 'Мені і тут непогано',
            en: "I'm comfortable",
        },
        description: {
            ru: "Отмените эффект карты 'Меняемся местами!' или 'Сматывай удочки', если стали ее целью. Возьмите 1 карту события",
            ua: "Скасуйте ефект карти 'Міняємось місцями!' або 'Краще біжи!', якщо стали її метою. Візьміть 1 карту події",
            en: "Cancel the 'Change places!' card effect or 'You'd better run!' if that's her target. Draw 1 event card",
        },
    },
    netUjSpasibo: {
        log: {
            ru: 'не обменивается',
            ua: 'не обмінюється',
            en: 'not exchanged',
        },
        title: {
            ru: 'Нет уж спасибо!',
            ua: 'Вибачте ні!',
            en: 'No thanks!',
        },
        description: {
            ru: 'Откажитесь от обмена картами. Возьмите 1 карту событий',
            ua: 'Відмовтеся від обміну картами. Візьміть 1 карту подій',
            en: 'Stop exchanging cards. Draw 1 card',
        },
    },
    mimo: {
        log: {
            ru: 'не обменивается',
            ua: 'не обмінюється',
            en: 'not exchanged',
        },
        title: {
            ru: 'Мимо!',
            ua: 'Не влучив!',
            en: 'Missed!',
        },
        description: {
            ru: "Откажитесь от обмена картами. Вместо вас картами меняется следующий за вами игрок. Возьмите 1 карту события. (Нечто не может играть 'Мимо!' при обмене с зараженным)",
            ua: "Відмовтеся від обміну картами. Замість вас картами обмінюється наступний за вами гравець. Візьміть 1 карту події. (Щось не може грати 'Не влучив!' при обміні з зараженим)",
            en: "Stop exchanging cards. Instead of you, the next player behind you changes cards. Draw 1 card. (Thing cannot play 'Missed!' when exchanging with an infected person)",
        },
    },
    nikakogoShahlika: {
        log: {
            ru: 'выживает',
            ua: 'виживає',
            en: 'survives',
        },
        title: {
            ru: 'Никакого шашлыка!',
            ua: 'Ніякого шашлику!',
            en: 'No barbecue!',
        },
        description: {
            ru: "Отмените эффект карты 'Огнемет', если вы стали ее целью. Возьмите 1 карту события. ",
            ua: "Скасуйте ефект карти 'Вогнемет', якщо ви стали її метою. Візьміть 1 карту події",
            en: "Cancel the effect of 'Flamethrower' if you are targeted by it. Draw 1 card",
        },
    },
    karantin: {
        log: {
            ru: 'заковывает',
            ua: 'заковає',
            en: 'shackles',
        },
        title: {
            ru: 'Карантин',
            ua: 'Карантин',
            en: 'Quarantine',
        },
        description: {
            ru: 'Сыграйте эту карту на себя или соседнего игрока. Следующие 2 своих хода игрок на карантине не может меняться картами, играть карты событий или становиться целью таких карт',
            ua: 'Зіграйте цю карту на себе або сусіднього гравця. Наступні 2 своїх ходи гравець на карантині не може обмінюватися картами, грати карти подій або стає цілью таких карт',
            en: 'Play this card on yourself or an adjacent player. For the next 2 of their turns, the quarantined player cannot swap cards, play event cards, or become the target of such cards',
        },
    },
    zakolchennayDver: {
        log: {
            ru: 'закрывается от',
            ua: 'зачиняється від',
            en: 'closes from',
        },
        title: {
            ru: 'Заколоченная дверь',
            ua: 'Забиті двері',
            en: 'Barred door',
        },
        description: {
            ru: 'Положите эту карту между собой и соседним игроком. Между вами не может совершаться никаких действий и обменов',
            ua: 'Покладіть цю карту між собою та сусіднім гравцем. Між вами не може відбуватися жодних дій та обмінів',
            en: 'Place this card between you and an adjacent player. No actions or exchanges can take place between you',
        },
    },
    iViEtoNazivaeteVecherinkoy: {
        log: {
            ru: '',
            ua: '',
            en: '',
        },
        title: {
            ru: 'И это вы называете вечеринкой?',
            ua: 'І це ви звете вечіркою?',
            en: 'So this is the party?',
        },
        description: {
            ru: "Все сыгранные карты 'Карантин' и 'Заколоченная дверь' сбрасываются. Затем, начиная с Вас и по часовой стрелке, все игроки парами меняются местами.",
            ua: "Усі зіграні карти 'Карантин' і 'Забиті двері' скидаються. Потім, починаючи з Вас і за годинниковою стрілкою, всі гравці парами міняються місцями.",
            en: "All played 'quarantine' and 'barred door' cards are discarded. Then, starting with you and clockwise, all players switch places in pairs.",
        },
    },
    razDva: {
        log: {
            ru: '',
            ua: '',
            en: '',
        },
        title: {
            ru: 'Раз, два',
            ua: 'Раз, два',
            en: 'One, two..',
        },
        description: {
            ru: 'Поменяйтесь местами с третьим игроком слева или справа (по вашему выбору). Если игрок на карантине - смена мест не происходит',
            ua: 'Поміняйтеся з третім гравцем ліворуч або праворуч (на ваш вибір). Якщо гравець на карантині – зміна місць не відбувається',
            en: 'Swap with the third player on the left or right (your choice). If a player is in quarantine, there is no change of seats',
        },
    },
    ubiraysyaProch: {
        log: {
            ru: '',
            ua: '',
            en: '',
        },
        title: {
            ru: 'Убирайся прочь',
            ua: 'Забирайся геть',
            en: 'Get out!',
        },
        description: {
            ru: 'Поменяйтесь местами с любым игроком (по вашему выбору), если он не на карантине',
            ua: 'Поміняйтеся місцями з будь-яким гравцем (на ваш вибір), якщо він не на карантині',
            en: 'Swap places with any player (of your choice) if they are not quarantined',
        },
    },
    starieVerevki: {
        log: {
            ru: '',
            ua: '',
            en: '',
        },
        title: {
            ru: 'Старые верёвки',
            ua: 'Старі мотузки',
            en: 'Rotten ropes',
        },
        description: {
            ru: "Все сыгранные карты 'Карантин' сбрасываются",
            ua: "Усі зіграні карти 'Карантин' скидаються",
            en: "All played 'Quarantine' cards are discarded",
        },
    },
    tolkoMejduNami: {
        log: {
            ru: '',
            ua: '',
            en: '',
        },
        title: {
            ru: 'Только между нами',
            ua: 'Тільки між нами',
            en: 'Just between us..',
        },
        description: {
            ru: 'Покажите карты на руке соседнему игроку по вашему выбору',
            ua: 'Покажіть карти в руці сусідньому гравцю на ваш вибір',
            en: 'Show the cards in your hand to an adjacent player of your choice',
        },
    },
    davaiDrujit: {
        log: {
            ru: '',
            ua: '',
            en: '',
        },
        title: {
            ru: 'Давай дружить',
            ua: 'Нумо дружити',
            en: 'Can`t we be friends?',
        },
        description: {
            ru: 'Поменяйтесь 1 картой с любым игроком (по вашему выбору), если он не на карантине',
            ua: 'Поміняйтеся 1 карткою з будь-яким гравцем (на ваш вибір), якщо він не на карантині',
            en: 'Swap 1 card with any player (of your choice) if he is not in quarantine',
        },
    },
    vremyaPriznaniy: {
        log: {
            ru: '',
            ua: '',
            en: '',
        },
        title: {
            ru: 'Время признаний',
            ua: 'Час відвертостей',
            en: 'Revelations',
        },
        description: {
            ru: "Начиная с вас и по порядку, каждый игрок либо показывает, либо не показывает все карты на руке остальным игрокам. Время признаний заканчивается, когда кто-то из игроков показывает карту 'Заражение', при этом нет необходимости показывать остальные карты на руке",
            ua: "Починаючи з вас і по порядку, кожен гравець або показує, або не показує всі карти на руці іншим гравцям. Час зізнань закінчується, коли хтось із гравців показує карту 'Зараження', при цьому немає необхідності показувати інші карти на руці",
            en: "Starting with you and in order, each player either shows or does not show all the cards in his hand to the rest of the players. The time for confessions ends when one of the players shows the 'Infection' card, and there is no need to show the rest of the cards in his hand",
        },
    },
    tsepnayaReaksia: {
        log: {
            ru: '',
            ua: '',
            en: '',
        },
        title: {
            ru: 'Цепная реакция',
            ua: 'Ланцюгова реакція',
            en: 'Round and round',
        },
        description: {
            ru: "Каждый игрок одновременно с остальными отдает 1 карту следующему по порядку хода игроку, игнорируя все сыгранные карты 'Карантин' и 'Заколоченная дверь'. Нечто может заразить передав 'Заражение'. От обмена отказаться невозможно. Ваш ход заканчивается.",
            ua: "Кожен гравець одночасно з рештою віддає 1 карту наступному по порядку гравцю, ігноруючи всі зіграні карти 'Карантин' та 'Забиті двері'. Щось може заразити передавши 'Зараження'. Від обміну відмовитись неможливо. Ваш хід закінчується.",
            en: "Each player, at the same time as the others, gives 1 card to the next player in turn order, ignoring all played 'Quarantine' and 'Boarded Door' cards. Something can infect by transmitting 'Infection'. It is impossible to refuse the exchange. Your turn ends.",
        },
    },
    triChetyre: {
        log: {
            ru: '',
            ua: '',
            en: '',
        },
        title: {
            ru: 'Три, четыре',
            ua: 'Три, чотири',
            en: 'Three, four',
        },
        description: {
            ru: "Все карты 'Заколоченная дверь' сбрасываются",
            ua: "Всі карти 'Забиті двері' скидаються",
            en: "All 'Barred Door' cards are discarded",
        },
    },
    uups: {
        log: {
            ru: '',
            ua: '',
            en: '',
        },
        title: {
            ru: 'Уупс',
            ua: 'Уупс',
            en: 'Ooops!',
        },
        description: {
            ru: 'Покажите все карты на руке другим игрокам',
            ua: 'Покажіть усі карти в руці іншим гравцям',
            en: 'Show all cards in your hand to other players',
        },
    },
    svidanieVSlepuyu: {
        log: {
            ru: '',
            ua: '',
            en: '',
        },
        title: {
            ru: 'Свидание вслепую',
            ua: 'Побачення на осліп',
            en: 'Blind date',
        },
        description: {
            ru: 'Поменяйте одну карту из руки на карту из общей колоды. Ваш ход заканчивается',
            ua: 'Поміняйте одну карту з руки на карту з загальної колоди. Ваш хід закінчується',
            en: 'Swap one card from your hand to a card from the general deck. Your turn ends',
        },
    },
    zabivchivost: {
        log: {
            ru: '',
            ua: '',
            en: '',
        },
        title: {
            ru: 'Забывчивость',
            ua: 'Забудькуватість',
            en: 'Forgetful',
        },
        description: {
            ru: 'Сбросьте 3 карты из руки и возьмите 3 новые карты',
            ua: 'Скиньте 3 карти з руки та візьміть 3 нові карти',
            en: 'Discard 3 cards from your hand and draw 3 new cards',
        },
    },
    zarajenie: {
        log: {
            ru: '',
            ua: '',
            en: '',
        },
        title: {
            ru: 'Заражение',
            ua: 'Зараження',
            en: 'Infected',
        },
        description: {
            ru: 'Получив эту карту от другого игрока, вы становитесь зараженным и обязаны держать ее на руке до конца игры',
            ua: "Отримавши цю карту від іншого гравця, ви стаєте зараженим та зобов'язані тримати її в руці до кінця гри",
            en: 'When you receive this card from another player, you become infected and must keep it in your hand for the rest of the game',
        },
    },
    nechto: {
        log: {
            ru: '',
            ua: '',
            en: '',
        },
        title: {
            ru: 'Нечто',
            ua: 'Щось',
            en: 'Thing',
        },
        description: {
            ru: 'Теперь Вы Нечто',
            ua: 'Тепер Ви Щось',
            en: 'Now you are Thing',
        },
    },
    lovecraft: {
        log: {
            ru: 'проверяет',
            ua: 'перевіряє',
            en: 'checks',
        },
        title: {
            ru: 'Лавкрафт',
            ua: 'Лавкрафт',
            en: 'Lovecraft',
        },
        description: {
            ru: 'Посмотрите карты на руке любого выбранного игрока',
            ua: 'Подивіться карти на руці будь-якого обраного гравця',
            en: 'The player of your choice must show you all of the cards in his hand',
        },
    },
    necronomicon: {
        log: {
            ru: 'изгоняет',
            ua: 'виганяє',
            en: 'banishes',
        },
        title: {
            ru: 'Некрономикон',
            ua: 'Некрономікон',
            en: 'Necronomicon',
        },
        description: {
            ru: 'Исключите игрока по вашему выбору из игры',
            ua: 'Виключіть гравця за вашим вибором з гри',
            en: 'Eliminate the player of your choice from the game',
        },
    },
    dynamite: {
        log: {
            ru: 'взрывает',
            ua: 'підривати',
            en: 'explodes',
        },
        title: {
            ru: 'Динамит',
            ua: 'Динаміт',
            en: 'Dynamite',
        },
        description: {
            ru: "Выберите второго игрока слева или справа и исключите его из игры. Удалите все карты 'Заколоченная дверь' между вами",
            ua: "Виберіть другого гравця ліворуч або праворуч і виключіть його з гри. Видаліть всі карти 'Забиті двері' між вами",
            en: "Choose the second player to your left or your right and eliminate him from the game. Remove all the 'Barred Doors' between you",
        },
    },
}
const actionTexts: Record<string, ActionMetaData> = {
    'bez-nechto': {
        log: {
            ru: 'в колоде',
            ua: 'у колоді',
            en: 'in deck',
        },
    },
    's-nechto': {
        log: {
            ru: 'в стартовых руках',
            ua: 'у стартових руках',
            en: 'in starting hands',
        },
    },
    'start-game': {
        log: {
            ru: 'Старт с Нечто',
            ua: 'Початок з Щось',
            en: 'Game with Thing',
        },
    },
    'end-game': {
        log: {
            ru: 'Конец игры',
            ua: 'Кінець гри',
            en: 'End game',
        },
    },
    'start-round': {
        log: {
            ru: 'ходит',
            ua: 'ходить',
            en: '`s turn',
        },
    },
    'reshuffle': {
        log: {
            ru: 'Колода перетасована',
            ua: 'Колода замішана',
            en: 'Deck reshuffled',
        },
    },
    'grab-card': {
        log: {
            ru: 'берет карту',
            ua: 'тягне карту',
            en: 'grabs card',
        },
    },
    'drop-card': {
        log: {
            ru: 'сбрасывает карту',
            ua: 'скидує карту',
            en: 'discards',
        },
    },
    'obmen': {
        log: {
            ru: 'обменивается с',
            ua: 'обмінюється з',
            en: 'exchanges with',
        },
    },
    'ne-obmen': {
        log: {
            ru: 'не обменивается с',
            ua: 'не обмінюється з',
            en: 'does not exchange with',
        },
    },
    'pokaz': {
        log: {
            ru: 'показывает',
            ua: 'показує',
            en: 'shows',
        },
    },
    'smena-mest': {
        log: {
            ru: 'меняется местами с',
            ua: 'міняється місцями з',
            en: 'swaps places with',
        },
    },
    // Сторона броска «Динамита»: сосед слева — по часовой стрелке, сосед справа — против.
    'throw-left': {
        log: {
            ru: 'кидает по часовой',
            ua: 'кидає за годинниковою стрілкою',
            en: 'throws clockwise',
        },
    },
    'throw-right': {
        log: {
            ru: 'кидает против часовой',
            ua: 'кидає проти годинникової стрілки',
            en: 'throws counterclockwise',
        },
    },
    'smertKring': {
        log: {
            ru: 'умирает от кринжа',
            ua: 'вмер від крінжі',
            en: 'dies of cringe',
        },
    },
    'test-mode': {
        log: {
            ru: 'Тест-мод включен',
            ua: 'Тест-мод включений',
            en: 'Test-mod is enabled',
        },
    },
    'pizdets': {
        log: {
            ru: 'Невозможное действие',
            ua: 'Неможлива дія',
            en: 'Impossible action',
        },
    },
    'players': {
        log: {
            ru: 'От {count} игроков',
            ua: 'Від {count} гравців',
            en: 'From {count} players',
        },
    },
}
const buttonLabels = {
    'play': {
        title: {
            ru: 'сыграть',
            ua: 'зіграти',
            en: 'play',
        },
    },
    'youWon': {
        title: {
            ru: 'Ты победил!',
            ua: 'Ти переміг!',
            en: 'You won!',
        },
    },
    'youLost': {
        title: {
            ru: 'Ты проиграл!',
            ua: 'Ти програв!',
            en: 'You lost!',
        },
    },
    'infectedNotice': {
        title: {
            ru: 'Вас заразили. Вы теперь играете за команду Нечто. Нажмите, что бы скрыть подсказку',
            ua: 'Вас заразили. Ви тепер граєте за команду Щось. Натисніть, щоб приховати підказку',
            en: 'You have been infected. You now play for the Thing team. Click to hide the hint',
        },
    },
    'offerCard': {
        title: {
            ru: 'положить карту на обмен',
            ua: 'покласти карту на обмін',
            en: 'put card in exchange',
        },
    },
    'drawCard': {
        title: {
            ru: 'взять карту',
            ua: 'тягнути карту',
            en: 'grab card',
        },
    },
    'playCard': {
        title: {
            ru: 'сыграть',
            ua: 'зіграти',
            en: 'play card',
        },
    },
    'discardCard': {
        title: {
            ru: 'скинуть',
            ua: 'скинути',
            en: 'discard',
        },
    },
    'playPanic': {
        title: {
            ru: 'сыграть панику',
            ua: 'зіграти паніку',
            en: 'play panic',
        },
    },
    'ok': {
        title: {
            ru: 'ок',
            ua: 'ок',
            en: 'ok',
        },
    },
    'sitDown': {
        title: {
            ru: 'сесть',
            ua: 'сісти',
            en: 'join',
        },
    },
    'spectators': {
        title: {
            ru: 'зрители:',
            ua: 'глядачі:',
            en: 'spectators:',
        },
    },
    'panika': {
        title: {
            ru: 'паника',
            ua: 'паніка',
            en: 'panic',
        },
    },
    'pass': {
        title: {
            ru: 'пас',
            ua: 'пас',
            en: 'pass',
        },
    },
    'showCards': {
        title: {
            ru: 'показать карты',
            ua: 'показати карти',
            en: 'show cards',
        },
    },
    // Сторона броска «Динамита»: сосед слева — по часовой стрелке, сосед справа — против.
    'throwLeft': {
        title: {
            ru: 'кинуть по часовой',
            ua: 'кинути за годинниковою стрілкою',
            en: 'throw clockwise',
        },
    },
    'throwRight': {
        title: {
            ru: 'кинуть против часовой',
            ua: 'кинути проти годинникової стрілки',
            en: 'throw counterclockwise',
        },
    },
    'bannerLine1': {
        title: {
            ru: 'Бета-версия игры Нечто',
            ua: 'Бета-версія гри "Щось" (Нечто)',
            en: '"stay away" (Nechto) Beta',
        },
    },
    'bannerLine2': {
        title: {
            ru: 'discord: sharji',
            ua: 'discord: sharji',
            en: 'discord: sharji',
        },
    },
    'win': {
        title: {
            ru: 'Победа Нечто!',
            ua: 'Перемогло Щось!',
            en: 'Thing won!',
        },
    },
    'win-ebanati': {
        title: {
            ru: 'Нечто проиграло!',
            ua: 'Щось програло!',
            en: 'Thing lost!',
        },
    },
    'win-nobody': {
        title: {
            ru: 'Без победителя',
            ua: 'Без переможця',
            en: 'No winner',
        },
    },
    'cards': {
        title: {
            ru: 'Карты',
            ua: 'Карти',
            en: 'Cards',
        },
    },
    'deathFromThree': {
        title: {
            ru: 'Смерть с трёх «Заражений»',
            ua: 'Смерть від трьох «Заражень»',
            en: 'Death from three Infected cards',
        },
    },
    'deathFromFour': {
        title: {
            ru: 'Смерть с четырёх «Заражений»',
            ua: 'Смерть від чотирьох «Заражень»',
            en: 'Death from four Infected cards',
        },
    },
    'roomSettings': {
        title: {
            ru: 'Настройки комнаты',
            ua: 'Налаштування кімнати',
            en: 'Room settings',
        },
    },
    'switchLanguage': {
        title: {
            ru: 'Сменить язык',
            ua: 'Змінити мову',
            en: 'Switch language',
        },
    },
    'lockSeats': {
        title: {
            ru: 'Закрепить места',
            ua: 'Закріпити місця',
            en: 'Lock seats',
        },
    },
    'unlockSeats': {
        title: {
            ru: 'Открепить места',
            ua: 'Відкріпити місця',
            en: 'Unlock seats',
        },
    },
    'startGame': {
        title: {
            ru: 'Начать партию',
            ua: 'Почати партію',
            en: 'Start game',
        },
    },
    'abortGame': {
        title: {
            ru: 'Остановить партию',
            ua: 'Зупинити партію',
            en: 'Stop game',
        },
    },
    'startWithNechtoOn': {
        title: {
            ru: 'Старт с Нечто: вкл',
            ua: 'Старт з Щось: увімк',
            en: 'Start with the Thing: on',
        },
    },
    'startWithNechtoOff': {
        title: {
            ru: 'Старт с Нечто: выкл',
            ua: 'Старт з Щось: вимк',
            en: 'Start with the Thing: off',
        },
    },
    'muteSound': {
        title: {
            ru: 'Выключить звук',
            ua: 'Вимкнути звук',
            en: 'Mute',
        },
    },
    'unmuteSound': {
        title: {
            ru: 'Включить звук',
            ua: 'Увімкнути звук',
            en: 'Unmute',
        },
    },
    'shufflePlayers': {
        title: {
            ru: 'Перемешать игроков',
            ua: 'Перемішати гравців',
            en: 'Shuffle players',
        },
    },
    'pauseGame': {
        title: {
            ru: 'Пауза',
            ua: 'Пауза',
            en: 'Pause',
        },
    },
    'resumeGame': {
        title: {
            ru: 'Продолжить',
            ua: 'Продовжити',
            en: 'Resume',
        },
    },
    'turnTimers': {
        title: {
            ru: 'Таймеры хода',
            ua: 'Таймери ходу',
            en: 'Turn timers',
        },
    },
    'timerToDraw': {
        title: {
            ru: 'Секунд на взятие карты',
            ua: 'Секунд на взяття карти',
            en: 'Seconds to draw a card',
        },
    },
    'timerToPlay': {
        title: {
            ru: 'Секунд на розыгрыш карты',
            ua: 'Секунд на розіграш карти',
            en: 'Seconds to play a card',
        },
    },
    'promoCards': {
        title: {
            ru: 'Промокарты',
            ua: 'Промокарти',
            en: 'Promo cards',
        },
    },
    'deck': {
        title: {
            ru: 'Колода',
            ua: 'Колода',
            en: 'Deck',
        },
    },
    'discard': {
        title: {
            ru: 'Сброс',
            ua: 'Скидання',
            en: 'Discard',
        },
    },
    'removePlayer': {
        title: {
            ru: 'Удалить игрока',
            ua: 'Видалити гравця',
            en: 'Remove player',
        },
    },
    'giveHost': {
        title: {
            ru: 'Передать хоста',
            ua: 'Передати хоста',
            en: 'Give host',
        },
    },
    'giveHostConfirm': {
        title: {
            ru: 'Передать хоста игроку {name}?',
            ua: 'Передати хоста гравцю {name}?',
            en: 'Give host to {name}?',
        },
    },
    'giveHostOk': {
        title: {
            ru: 'Передать',
            ua: 'Передати',
            en: 'Give',
        },
    },
    'cancel': {
        title: {
            ru: 'Отмена',
            ua: 'Скасувати',
            en: 'Cancel',
        },
    },
    'gameHost': {
        title: {
            ru: 'Хост',
            ua: 'Хост',
            en: 'Host',
        },
    },
    'changeName': {
        title: {
            ru: 'Сменить ник',
            ua: 'Змінити нік',
            en: 'Change name',
        },
    },
    'newName': {
        title: {
            ru: 'Новый ник',
            ua: 'Новий нік',
            en: 'New name',
        },
    },
    'collapseLog': {
        title: {
            ru: 'Свернуть журнал',
            ua: 'Згорнути журнал',
            en: 'Collapse log',
        },
    },
    'expandLog': {
        title: {
            ru: 'Развернуть журнал',
            ua: 'Розгорнути журнал',
            en: 'Expand log',
        },
    },
    'joinSpectators': {
        title: {
            ru: 'Сесть в зрители',
            ua: 'Сісти до глядачів',
            en: 'Join spectators',
        },
    },
} satisfies Record<string, ButtonMetaData>
const hintTexts: Record<string, ActionMetaData> = {
    'Выбирает карту для обмена': {
        log: {
            ru: 'выбирает карту для обмена',
            ua: 'вибирає карту для обміну',
            en: 'chooses card for exchanging',
        },
    },
    'взять карту': {
        log: {
            ru: 'должен взять карту',
            ua: 'повинен взяти карту',
            en: 'must grab card',
        },
    },
    'свап местом': {
        log: {
            ru: 'отказывается или соглашается на смену мест',
            ua: 'відхиляє або погоджується на зміну місць',
            en: 'declining or accepting place swap',
        },
    },
    'свап картой': {
        log: {
            ru: 'отказывается или соглашается на обмен картой',
            ua: 'відхиляє або погоджується на обмін картой',
            en: 'declining or accepting card exchange',
        },
    },
    'играть': {
        log: {
            ru: 'должен сыграть или сбросить карту',
            ua: 'повинен зіграти або скинути карту',
            en: 'must play or drop card',
        },
    },
    'сбросить': {
        log: {
            ru: 'должен сбросить карту',
            ua: 'повинен скинути карту',
            en: 'must drop card',
        },
    },
    'упорство': {
        log: {
            ru: 'выбирает карту',
            ua: 'вибирає карту',
            en: 'chooses card',
        },
    },
    'просмотр карты': {
        log: {
            ru: 'смотрит карты',
            ua: 'дивиться карти',
            en: 'checks cards',
        },
    },
    'панику': {
        log: {
            ru: 'должен сыграть панику',
            ua: 'повинен зіграти паніку',
            en: 'must play panic card',
        },
    },
    'с': {
        log: {
            ru: 'с',
            ua: 'з',
            en: 'with',
        },
    },
    'смотрит карту': {
        log: {
            ru: 'смотрит карту',
            ua: 'дивиться карту',
            en: 'checks card',
        },
    },
    'Показывает руку': {
        log: {
            ru: 'показывает руку',
            ua: 'показує руку',
            en: 'shows hand',
        },
    },
    'сгореть': {
        log: {
            ru: 'отказывается или соглашается на смерть',
            ua: 'відмовляється чи погоджується на смерть',
            en: 'refuses or agrees to die',
        },
    },
    'здохнуть': {
        log: {
            ru: 'соглашается на смерть',
            ua: 'погоджується на смерть',
            en: 'agrees to die',
        },
    },
    'выбирает, куда кинуть «Динамит»': {
        log: {
            ru: 'выбирает, куда кинуть «Динамит»',
            ua: 'вибирає, куди кинути «Динаміт»',
            en: 'is choosing where to throw the Dynamite',
        },
    },
    'для начала': {
        log: {
            ru: 'Для начала игры необходимо минимум 4 игрока',
            ua: 'Для початку гри потрібно мінімум 4 гравця',
            en: 'Waiting 4 players for start',
        },
    },
    'хост начать': {
        log: {
            ru: 'Хост может начать игру с Нечто',
            ua: 'Хост може почати гру з Щось',
            en: 'Host can start the game with Thing',
        },
    },
    'панику-цепи': {
        log: {
            ru: 'Каждый должен выбрать карту для передачи следующему игроку',
            ua: 'Кожен повинен вибрати карту для передачі наступному гравцю',
            en: 'Everyone must choose a card to pass to the next player',
        },
    },
}
// Названия цветов мест — палитра `--slot-color-0…11` из `src/styles/theme.css`, по номеру места.
const seatColors: SeatColorMetaData[] = [
    {
        nom: { ru: 'Розовый', ua: 'Рожевий', en: 'Pink' },
        gen: { ru: 'Розового', ua: 'Рожевого' },
        dat: { ru: 'Розовому', ua: 'Рожевому' },
        ins: { ru: 'Розовым', ua: 'Рожевим' },
        prep: { ru: 'Розовом', ua: 'Рожевому' },
    },
    {
        nom: { ru: 'Красный', ua: 'Червоний', en: 'Red' },
        gen: { ru: 'Красного', ua: 'Червоного' },
        dat: { ru: 'Красному', ua: 'Червоному' },
        ins: { ru: 'Красным', ua: 'Червоним' },
        prep: { ru: 'Красном', ua: 'Червоному' },
    },
    {
        nom: { ru: 'Коричневый', ua: 'Коричневий', en: 'Brown' },
        gen: { ru: 'Коричневого', ua: 'Коричневого' },
        dat: { ru: 'Коричневому', ua: 'Коричневому' },
        ins: { ru: 'Коричневым', ua: 'Коричневим' },
        prep: { ru: 'Коричневом', ua: 'Коричневому' },
    },
    {
        nom: { ru: 'Оранжевый', ua: 'Помаранчевий', en: 'Orange' },
        gen: { ru: 'Оранжевого', ua: 'Помаранчевого' },
        dat: { ru: 'Оранжевому', ua: 'Помаранчевому' },
        ins: { ru: 'Оранжевым', ua: 'Помаранчевим' },
        prep: { ru: 'Оранжевом', ua: 'Помаранчевому' },
    },
    {
        nom: { ru: 'Жёлтый', ua: 'Жовтий', en: 'Yellow' },
        gen: { ru: 'Жёлтого', ua: 'Жовтого' },
        dat: { ru: 'Жёлтому', ua: 'Жовтому' },
        ins: { ru: 'Жёлтым', ua: 'Жовтим' },
        prep: { ru: 'Жёлтом', ua: 'Жовтому' },
    },
    {
        nom: { ru: 'Салатовый', ua: 'Салатовий', en: 'Light green' },
        gen: { ru: 'Салатового', ua: 'Салатового' },
        dat: { ru: 'Салатовому', ua: 'Салатовому' },
        ins: { ru: 'Салатовым', ua: 'Салатовим' },
        prep: { ru: 'Салатовом', ua: 'Салатовому' },
    },
    {
        nom: { ru: 'Зелёный', ua: 'Зелений', en: 'Green' },
        gen: { ru: 'Зелёного', ua: 'Зеленого' },
        dat: { ru: 'Зелёному', ua: 'Зеленому' },
        ins: { ru: 'Зелёным', ua: 'Зеленим' },
        prep: { ru: 'Зелёном', ua: 'Зеленому' },
    },
    {
        nom: { ru: 'Бирюзовый', ua: 'Бірюзовий', en: 'Teal' },
        gen: { ru: 'Бирюзового', ua: 'Бірюзового' },
        dat: { ru: 'Бирюзовому', ua: 'Бірюзовому' },
        ins: { ru: 'Бирюзовым', ua: 'Бірюзовим' },
        prep: { ru: 'Бирюзовом', ua: 'Бірюзовому' },
    },
    {
        nom: { ru: 'Серый', ua: 'Сірий', en: 'Grey' },
        gen: { ru: 'Серого', ua: 'Сірого' },
        dat: { ru: 'Серому', ua: 'Сірому' },
        ins: { ru: 'Серым', ua: 'Сірим' },
        prep: { ru: 'Сером', ua: 'Сірому' },
    },
    {
        nom: { ru: 'Голубой', ua: 'Блакитний', en: 'Light blue' },
        gen: { ru: 'Голубого', ua: 'Блакитного' },
        dat: { ru: 'Голубому', ua: 'Блакитному' },
        ins: { ru: 'Голубым', ua: 'Блакитним' },
        prep: { ru: 'Голубом', ua: 'Блакитному' },
    },
    {
        nom: { ru: 'Синий', ua: 'Синій', en: 'Blue' },
        gen: { ru: 'Синего', ua: 'Синього' },
        dat: { ru: 'Синему', ua: 'Синьому' },
        ins: { ru: 'Синим', ua: 'Синім' },
        prep: { ru: 'Синем', ua: 'Синьому' },
    },
    {
        nom: { ru: 'Фиолетовый', ua: 'Фіолетовий', en: 'Purple' },
        gen: { ru: 'Фиолетового', ua: 'Фіолетового' },
        dat: { ru: 'Фиолетовому', ua: 'Фіолетовому' },
        ins: { ru: 'Фиолетовым', ua: 'Фіолетовим' },
        prep: { ru: 'Фиолетовом', ua: 'Фіолетовому' },
    },
]
