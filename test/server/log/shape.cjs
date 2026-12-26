'use strict'
// Форма записи журнала: её проверяют и сценарии журнала, и случайные партии.
const utils = require('../../../utils.cjs')

// Действия, которые журнал называет словами. Число — сколько игроков названо в записи.
const ACTIONS = {
    'start-game': 0,
    'test-mode': 0,
    'start-round': 1,
    'grab-card': 1,
    'drop-card': 1,
    obmen: 2,
    'ne-obmen': 2,
    pokaz: 2,
    reshuffle: 0,
    pizdets: 0,
    'end-game': 0,
}
// Служебные записи обмена: экран их не печатает, по ним звучит щелчок.
const EXCHANGE_NOTES = ['start-obmenivatsa', 'resolve-obmenivatsa']
// Карты, которые переходят из руки в руку: журнал их не раскрывает.
const SECRET_CARDS = ['zarajenie', 'nechto']
// Карты защиты — играются в ответ на чужую карту; в записи назван один тот, кто ответил.
const DEFENCES = ['nikakogoShahlika', 'mneIZdesNePloha', 'netUjSpasibo', 'mimo', 'strah']

// Возвращает описание нарушения или null, если запись в порядке.
// users — игроки, которых запись может назвать.
function logEntryProblem(entry, users) {
    // named — в записи названо ровно count игроков (null — «никого»: цели нет или партия уже кончилась).
    const named = (count) => count === 0
        ? entry.actors === undefined
        : Array.isArray(entry.actors) && entry.actors.length === count && entry.actors.every(user => user === null || users.includes(user))
    const problem = (what) => `${what}: ${JSON.stringify(entry)}`

    if (entry.act !== undefined) {
        return EXCHANGE_NOTES.includes(entry.act) && Number.isInteger(entry.actors) ? null : problem('служебная запись неизвестного вида')
    }
    if (entry.smetKrinj !== undefined) {
        return named(1) ? null : problem('в записи о смерти не назван умерший')
    }
    if (entry.panika !== undefined) {
        // «Паника», взятая самим игроком, и взятая за него таймером (bot: true).
        return utils.cardsDeck[entry.card?.id] && entry.actors === undefined ? null : problem('запись о «Панике» не в порядке')
    }
    if (entry.bot === true) {
        // Цель промолчала по таймеру и выбыла.
        return named(2) ? null : problem('в служебной записи о молчании цели нет имён')
    }
    if (entry.card !== undefined) {
        if (SECRET_CARDS.includes(entry.card.id)) return problem('раскрыта карта, которая переходит из руки в руку')
        // «Динамит» — бросок в сторону: имени цели в записи нет.
        if (entry.side !== undefined) {
            return entry.card.id === 'dynamite' && named(1) ? null : problem('у «Динамита» не назван тот, кто кинул')
        }
        if (DEFENCES.includes(entry.card.id)) {
            return named(1) ? null : problem('в записи карты защиты не назван тот, кто ответил')
        }
        return named(2) ? null : problem('в записи карты не названы автор и цель')
    }
    const count = ACTIONS[entry.action]
    if (count === undefined) return problem('запись без текста: экран её не напечатает')
    return named(count) ? null : problem('в записи действия не названы игроки')
}

module.exports = { logEntryProblem }
