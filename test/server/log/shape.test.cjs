'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { card } = require('../../kit/game.cjs')
const { logEntryProblem } = require('./shape.cjs')

// Проверка формы записи работает и в случайных партиях: здесь видно, что она пропускает
// каждую настоящую запись сервера и замечает неполную.
test('Форма записи журнала: настоящие записи проходят, неполные — называются', () => {
    const users = ['p1', 'p2']
    const fine = [
        { action: 'start-game', nechto: true },
        { action: 'test-mode' },
        { action: 'start-round', actors: ['p2'] },
        { action: 'grab-card', actors: ['p1'] },
        { action: 'drop-card', actors: ['p1'] },
        { action: 'obmen', actors: ['p1', 'p2'] },
        { action: 'ne-obmen', actors: ['p1', 'p2'] },
        { action: 'pokaz', actors: ['p1', 'p2'] },
        { action: 'reshuffle' },
        { action: 'pizdets' },
        { action: 'end-game' },
        { card: card('ognemet'), actors: ['p1', 'p2'] },
        { card: card('viski'), actors: ['p1', null] },
        { card: card('nikakogoShahlika'), actors: ['p2'] },
        { card: card('dynamite'), actors: ['p1'], side: 'left' },
        // место игрока, вставшего из-за стола, названо цветом стула — кто ходил и на кого играли
        { action: 'start-round', actors: [null], actorColors: [1] },
        { action: 'obmen', actors: ['p1', null], actorColors: [null, 2] },
        { action: 'obmen', actors: [null, 'p2'], actorColors: [0, null] },
        { card: card('viski'), actors: ['p1', null], actorColors: [null, 2] },
        { card: card('nikakogoShahlika'), actors: [null], actorColors: [3] },
        { card: card('dynamite'), actors: [null], side: 'left', actorColors: [0] },
        { smetKrinj: 'smetKrinj', actors: [null], actorColors: [4] },
        { card: card('uups'), panika: true },
        { card: card('uups'), panika: true, bot: true },
        { smetKrinj: 'smetKrinj', actors: ['p2'] },
        { act: 'start-obmenivatsa', actors: 0 },
        { act: 'resolve-obmenivatsa', actors: 3 },
        { actors: ['p1', 'p2'], bot: true },
        // после конца партии действующих лиц уже нет
        { actors: [null, null], bot: true },
    ]
    for (const entry of fine) assert.equal(logEntryProblem(entry, users), null, JSON.stringify(entry))

    const broken = [
        [{ actors: 0 }, /запись без текста/],
        [{ action: 'smena-mest', actors: ['p1', 'p2'] }, /запись без текста/],
        [{ action: 'obmen', actors: ['p1'] }, /не названы игроки/],
        [{ action: 'obmen', actors: ['p1', 'ghost'] }, /не названы игроки/],
        [{ action: 'end-game', actors: ['p1'] }, /не названы игроки/],
        [{ card: card('ognemet'), actors: ['p1'] }, /не названы автор и цель/],
        [{ card: card('ognemet'), actors: ['p1', 'ghost'] }, /не названы автор и цель/],
        [{ card: card('nikakogoShahlika'), actors: ['p1', 'p2'] }, /не назван тот, кто ответил/],
        [{ card: card('strah') }, /не назван тот, кто ответил/],
        [{ card: card('dynamite'), actors: ['p1', 'p2'], side: 'left' }, /не назван тот, кто кинул/],
        [{ card: card('topor'), actors: ['p1'], side: 'left' }, /не назван тот, кто кинул/],
        [{ card: card('zarajenie', 0), actors: ['p1', 'p2'] }, /раскрыта карта/],
        [{ card: card('nechto'), actors: ['p1', 'p2'] }, /раскрыта карта/],
        [{ card: card('uups'), panika: true, actors: ['p1'] }, /«Панике» не в порядке/],
        [{ card: { id: 'no-such-card' }, panika: true }, /«Панике» не в порядке/],
        [{ smetKrinj: 'smetKrinj' }, /не назван умерший/],
        [{ actors: ['p1'], bot: true }, /о молчании цели нет имён/],
        [{ card: card('uups'), panika: true, bot: true, actors: ['p1'] }, /«Панике» не в порядке/],
        [{ act: 'start-obmenivatsa', actors: ['p1'] }, /служебная запись неизвестного вида/],
        [{ act: 'something-else', actors: 0 }, /служебная запись неизвестного вида/],
        // пустое место названо цветом
        [{ action: 'start-round', actors: [null] }, /пустое место в записи без цвета/],
        [{ card: card('ognemet'), actors: [null, 'p2'] }, /пустое место в записи без цвета/],
        [{ card: card('strah'), actors: [null] }, /пустое место в записи без цвета/],
        // цвет — только у пустого места, ровно один на каждое и в пределах двенадцати
        [{ action: 'start-round', actors: ['p1'], actorColors: [1] }, /цвет пустого места в записи не в порядке/],
        [{ action: 'obmen', actors: ['p1', null], actorColors: [null, 12] }, /цвет пустого места в записи не в порядке/],
        [{ action: 'obmen', actors: ['p1', null], actorColors: [null, null] }, /цвет пустого места в записи не в порядке/],
        [{ action: 'obmen', actors: ['p1', null], actorColors: [null] }, /цвет пустого места в записи не в порядке/],
    ]
    for (const [entry, pattern] of broken) assert.match(logEntryProblem(entry, users), pattern, JSON.stringify(entry))
})
