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
// Цвета мест: у двенадцати стульев — от Розового до Фиолетового.
const SEAT_COLORS = 12

// Возвращает описание нарушения или null, если запись в порядке.
// users — игроки, которых запись может назвать.
function logEntryProblem(entry, users) {
    // named — в записи названо ровно count игроков (null — «никого»: цели нет, партия уже кончилась или место пустое).
    const named = (count) => count === 0
        ? entry.actors === undefined
        : Array.isArray(entry.actors) && entry.actors.length === count && entry.actors.every(user => user === null || users.includes(user))
    const problem = (what) => `${what}: ${JSON.stringify(entry)}`
    // Игрок мог встать из-за стола, а его место продолжает ходить: журнал зовёт такое место цветом стула. Цвет лежит
    // в actorColors рядом с actors (на месте игрока — null) и только у записи, где есть пустое место. Это снимок момента
    // записи: после смены мест цвет с места уезжает, а записанная строка остаётся прежней.
    const colorProblem = () => {
        const { actors, actorColors } = entry
        if (actorColors === undefined) return actors?.[0] === null ? problem('пустое место в записи без цвета') : null
        const fine = Array.isArray(actors) && Array.isArray(actorColors) && actorColors.length === actors.length
            && actorColors.every((color, index) => color === null || (actors[index] === null && Number.isInteger(color) && color >= 0 && color < SEAT_COLORS))
            && actorColors.some(color => color !== null)
        return fine ? null : problem('цвет пустого места в записи не в порядке')
    }
    // Запись в порядке: названо count игроков (иначе — what) и пустое место названо цветом.
    const shaped = (count, what) => (named(count) ? colorProblem() : problem(what))

    if (entry.act !== undefined) {
        return EXCHANGE_NOTES.includes(entry.act) && Number.isInteger(entry.actors) ? null : problem('служебная запись неизвестного вида')
    }
    if (entry.smetKrinj !== undefined) {
        return shaped(1, 'в записи о смерти не назван умерший')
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
            const thrown = 'у «Динамита» не назван тот, кто кинул'
            return entry.card.id === 'dynamite' ? shaped(1, thrown) : problem(thrown)
        }
        if (DEFENCES.includes(entry.card.id)) {
            return shaped(1, 'в записи карты защиты не назван тот, кто ответил')
        }
        return shaped(2, 'в записи карты не названы автор и цель')
    }
    const count = ACTIONS[entry.action]
    if (count === undefined) return problem('запись без текста: экран её не напечатает')
    return shaped(count, 'в записи действия не названы игроки')
}

module.exports = { logEntryProblem }
