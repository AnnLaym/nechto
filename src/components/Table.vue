<template>
    <div
        class="table"
        :style="{ '--table-picture': TABLE, '--table-arrows': state.invertDirection ? COUNTERCLOCKWISE_ARROWS : CLOCKWISE_ARROWS }">
        <div class="top-row">
            <div class="piles">
                <div class="pile-wrapper" style="position: relative; display: inline-block">
                    <div
                        :style="{ backgroundImage: state.isNextCardPanika ? PANIC_PICTURE : CARD_BACK }"
                        class="pile"
                        @click="state.phase !== 0 && (showCardList = !showCardList)">
                        <!-- Числу из трёх цифр (партия на одиннадцать игроков и больше) нужен мелкий кегль: крупное заходит на рамку. -->
                        <div class="pile-count" :class="{ 'long': state.deckSize! > 99 }" :title="getButtonLabel('deck')">{{ state.deckSize }}</div>
                    </div>
                    <div v-if="showCardList && state.phase !== 0" class="card-list-popup" @click="showCardList = false">
                        <ul>
                            <li v-for="(cardObj, index) in allCards" :key="index">
                                <span v-for="(count, name) in cardObj" :key="name">{{ getCardName(name) }}: {{ count }}</span>
                            </li>
                            <hr />
                            <li>
                                <b>{{ allCards?.flatMap(Object.values).reduce((s, v) => s + v, 0) }}</b>
                            </li>
                        </ul>
                    </div>
                </div>
                <div :style="{ backgroundImage: state.isPrevCardPanika ? PANIC_PICTURE : CARD_BACK }" class="pile">
                    <div class="pile-count" :class="{ 'long': state.discardSize! > 99 }" :title="getButtonLabel('discard')">{{ state.discardSize }}</div>
                </div>
            </div>
        </div>
        <div class="controls">
            <div v-if="state.winner === 'ebanati'" class="verdict">
                {{ getButtonLabel('win-ebanati') }}
                <div v-if="state.nechto === state.userSlot || state.zarajennie?.includes(state.userSlot!) || state.umerZarajennim?.includes(state.userSlot!)" class="verdict">
                    {{ getButtonLabel('youLost') }}
                </div>
                <div v-else class="verdict">
                    {{ getButtonLabel('youWon') }}
                </div>
            </div>
            <div v-if="state.winner === 'nechto and team'" class="verdict">
                {{ getButtonLabel('win') }}
                <div v-if="state.nechto === state.userSlot || state.zarajennie?.includes(state.userSlot!) || state.umerZarajennim?.includes(state.userSlot!)" class="verdict">
                    {{ getButtonLabel('youWon') }}
                </div>
                <div v-else class="verdict">
                    {{ getButtonLabel('youLost') }}
                </div>
            </div>
            <!-- Партия кончилась сама, а победителя нет: остался один игрок, а Нечто не появилось, либо серверу
                 нечего было выбрать за игрока. Прерванная хостом партия итогом не считается. -->
            <div v-if="endedWithoutWinner" class="verdict">
                {{ getButtonLabel('win-nobody') }}
            </div>
            <div v-if="service.selectedCard.value! >= 0 && state.action !== 'soblazn'" class="controls play-or-discard">
                <div
                    v-if="
                        service.selectedCard.value !== null &&
                        state.phase === 2 &&
                        !state.currentPanika &&
                        state.userSlot === state.currentPlayer &&
                        state.chekCards?.length !== 0 &&
                        !state.karantin[state.currentPlayer!] &&
                        !['nechto','zarajenie'].includes(state.cards![service.selectedCard.value].id)
                    "
                    class="control"
                    @click="playCardClick()">
                    {{ getButtonLabel('playCard') }}
                </div>
                <div
                    v-if="
                        state.phase === 2 &&
                        state.currentPlayer === state.userSlot &&
                        !state.currentPanika &&
                        service.selectedCard.value !== null &&
                        state.chekCards?.length !== 0 &&
                        state.cards![service.selectedCard.value].id !== 'nechto' &&
                        !(
                            state.zarajennie?.map(Number).includes(state.currentPlayer!) &&
                            state.cards?.filter((c) => c.id === 'zarajenie').length === 1 &&
                            state.cards[service.selectedCard.value].id === 'zarajenie'
                        )
                    "
                    class="control"
                    @click="dropCardClick()">
                    {{ getButtonLabel('discardCard') }}
                </div>
            </div>
            <div v-if="state.phase === 1 && state.currentPlayer === state.userSlot" class="control" @click="service.grabCard()">
                {{ getButtonLabel('drawCard') }}
            </div>
            <div
                v-if="
                    (state.phase === 2 &&
                        state.target === state.userSlot &&
                        state.showAllHand?.length === 0 &&
                        state.chekCards?.length == null &&
                        state.action !== 'podozrenie' &&
                        state.action !== 'strah') ||
                    (state.phase === 2 &&
                        state.target === state.userSlot &&
                        !state.isObmenReady &&
                        state.action !== 'strah' &&
                        ((state.action === 'ognemet' && hasFireExtinguisher) ||
                            ((state.action === 'menyaemsyaMestami' || state.action === 'smativayUdochki') && hasRefusal)))
                "
                class="control"
                @click="service.resolveAction(service.selectedCard.value)">
                {{ getButtonLabel('play') }}
            </div>
            <div
                v-if="
                    state.phase === 2 &&
                    state.target === state.userSlot &&
                    state.isObmenReady &&
                    state.action !== 'strah' &&
                    (state.action === 'soblazn' || state.currentPanika?.id === 'vremyaPriznaniy' || state.currentPanika?.id === 'davaiDrujit')
                "
                class="control"
                @click="service.resolveAction(service.selectedCard.value)">
                {{ getButtonLabel('play') }}
            </div>
            <div
                v-if="state.phase === 3 && state.target === state.userSlot && state.isObmenReady && state.action !== 'strah' && hasDefenceCard"
                class="control"
                @click="service.resolveAction(service.selectedCard.value)">
                {{ getButtonLabel('play') }}
            </div>
            <div
                v-if="state.action === 'soblazn' && state.currentPlayer === state.userSlot && !state.isObmenReady"
                class="control"
                @click="service.resolveAction(service.selectedCard.value!)">
                {{ getButtonLabel('offerCard') }}
            </div>
            <div
                v-if="state.action === 'soblazn' && state.target === state.userSlot && state.isObmenReady"
                class="control"
                @click="service.soblaznResolve(service.selectedCard.value!)">
                {{ getButtonLabel('offerCard') }}
            </div>
            <div
                v-if="
                    state.phase === 2 &&
                    state.target === state.userSlot &&
                    (state.action !== 'dynamite' || !state.dynamiteChoice) &&
                    (state.action === 'ognemet' ||
                        state.action === 'necronomicon' ||
                        state.action === 'dynamite' ||
                        state.action === 'menyaemsyaMestami' ||
                        state.action === 'smativayUdochki')
                "
                class="control"
                @click="service.resolvePassAction()">
                {{ getButtonLabel('pass') }}
            </div>
            <!-- Цель «Динамита» — вторая и слева, и справа: инициатор выбирает, через кого полетит бросок. Подписи длинные,
                 поэтому кнопки идут по тексту, а не фиксированной ширины. -->
            <template v-if="dynamiteChoice">
                <div class="control wide" @click="throwDynamite('left')">
                    {{ getButtonLabel('throwLeft') }}
                </div>
                <div class="control wide" @click="throwDynamite('right')">
                    {{ getButtonLabel('throwRight') }}
                </div>
            </template>
            <div
                v-if="state.userSlot === state.vremyaPriznaniySlot && state.currentPanika?.id === 'vremyaPriznaniy' && state.showAllHand === null"
                class="control"
                @click="service.resolvePassAction()">
                {{ getButtonLabel('pass') }}
            </div>
            <div
                v-if="state.userSlot === state.vremyaPriznaniySlot && state.currentPanika?.id === 'vremyaPriznaniy' && state.showAllHand === null"
                class="control"
                @click="showCardsInConfessions()">
                {{ getButtonLabel('showCards') }}
            </div>
            <div
                v-if="state.phase === 3 && state.currentPlayer === state.userSlot && !state.isObmenReady"
                class="control"
                @click="service.offerCard(service.selectedCard.value)">
                {{ getButtonLabel('offerCard') }}
            </div>
            <div
                v-if="state.phase === 3 && state.target === state.userSlot && state.isObmenReady && state.action !== 'strah'"
                class="control"
                @click="service.resolveObmen(service.selectedCard.value!)">
                {{ getButtonLabel('offerCard') }}
            </div>
            <div
                v-if="state.phase === 2 && state.userSlot === state.target && state.currentPanika?.id === 'davaiDrujit' && state.isObmenReady && state.action !== 'strah'"
                class="control"
                @click="service.panicAction(service.selectedCard.value, service.selectedTarget.value!)">
                {{ getButtonLabel('offerCard') }}
            </div>
            <div v-if="showOk" class="control" @click="okClick">
                <div>{{ getButtonLabel('ok') }}</div>
            </div>
            <div
                v-if="
                    state.currentPanika &&
                    state.userSlot === state.currentPlayer &&
                    state.currentPanika?.id !== 'zabivchivost' &&
                    state.currentPanika?.id !== 'tsepnayaReaksia' &&
                    state.currentPanika?.id !== 'tolkoMejduNami' &&
                    state.currentPanika?.id !== 'davaiDrujit' &&
                    state.showAllHand === null &&
                    state.vremyaPriznaniySlot === null
                "
                class="control"
                @click="service.panicAction(service.selectedCard.value, service.selectedTarget.value!)">
                {{ getButtonLabel(`playPanic`) }}
            </div>
            <div v-if="state.currentPanika && state.userSlot === state.currentPlayer && state.currentPanika?.id === 'zabivchivost'" class="control" @click="dropInForgetfulness()">
                {{ getButtonLabel(`playPanic`) }}
            </div>
            <div
                v-if="
                state.currentPanika && !state.readyPlayers[state.userSlot!] && state.currentPanika?.id === 'tsepnayaReaksia'
                && !state.spectators.includes(state.playerSlots[state.userSlot!]!) && !state.umerSlots!.includes(state.userSlot!)
                "
                class="control"
                @click="service.panicAction(service.selectedCard.value, service.selectedTarget.value!)">
                {{ getButtonLabel(`playPanic`) }}
            </div>
            <div
                v-if="state.currentPanika && state.currentPanika?.id === 'tolkoMejduNami' && state.userSlot === state.currentPlayer && state.target === null"
                class="control"
                @click="service.panicAction(service.selectedCard.value, service.selectedTarget.value!)">
                {{ getButtonLabel(`playPanic`) }}
            </div>
            <div
                v-if="state.currentPanika && state.userSlot === state.currentPlayer && state.currentPanika?.id === 'davaiDrujit' && state.isObmenReady === false"
                class="control"
                @click="service.panicAction(service.selectedCard.value, service.selectedTarget.value!)">
                {{ getButtonLabel(`playPanic`) }}
            </div>
        </div>
        <div
            v-if="
                (state.currentPanika && state.showAllHand === null && state.currentPanika?.id !== 'tolkoMejduNami' && state.currentPanika?.id !== 'davaiDrujit') ||
                (state.currentPanika?.id === 'tolkoMejduNami' && state.target === null) ||
                (state.currentPanika?.id === 'davaiDrujit' && state.action !== 'strah')
            "
            class="panic-card">
            <Card :card="state.currentPanika!" class="shown-row" :table-card="true" />
        </div>
        <div>
            <div v-if="state.chekCards?.length" class="shown-cards">
                <div class="shown-row">
                    <span>
                        {{ getButtonLabel('cards') }}
                    </span>
                    <span v-if="state.currentPanika?.id === 'tolkoMejduNami' || state.action === 'podozrenie' || state.action === 'analiz' || state.action === 'lovecraft'">
                        {{ playerNameAt(state.target) }}
                    </span>
                    <span v-else-if="state.currentPanika?.id !== 'tolkoMejduNami'">
                        {{ playerNameAt(state.currentPlayer) }}
                    </span>
                </div>
                <div v-if="state.chekCards?.length" class="shown-row">
                    <div v-for="(card, index) in state.chekCards" :key="index" class="selectable" @click="chooseShownCard(index)">
                        <Card :card="card" :table-card="true" />
                    </div>
                </div>
            </div>
            <div v-if="state.showAllHand?.length !== undefined" class="shown-cards">
                <div class="shown-row">
                    <span v-if="state.showAllHand?.length !== undefined">
                        {{ getButtonLabel('cards') }}
                    </span>
                    <span v-if="state.showAllHand?.length !== undefined">
                        {{
                            state.currentPanika?.id === 'vremyaPriznaniy'
                                ? playerNameAt(state.vremyaPriznaniySlot)
                                : playerNameAt(state.currentPlayer)
                        }}
                    </span>
                </div>
                <div class="shown-row">
                    <div v-for="(card, index) in state.showAllHand" :key="index">
                        <Card :card="card" :table-card="true" />
                    </div>
                </div>
            </div>
            <div
                v-if="
                    (state.action === 'podozrenie' && state.userSlot !== state.currentPlayer && state.userSlot !== state.target) ||
                    (state.action === 'strah' && state.userSlot !== state.target)
                "
                class="shown-row">
                <div class="shown-row face-down-card" :style="{ backgroundImage: CARD_BACK }" />
            </div>
            <div v-if="state.action === 'uporstvo' && state.userSlot !== state.currentPlayer" class="shown-row">
                <div v-for="position in [0, 1, 2]" :key="position" class="shown-row face-down-card" :style="{ backgroundImage: CARD_BACK }" />
            </div>
            <div
                v-if="
                    (state.currentPanika?.id === 'tolkoMejduNami' && state.target !== null && state.userSlot !== state.target) ||
                    ((state.action === 'analiz' || state.action === 'lovecraft') && state.userSlot !== state.currentPlayer)
                "
                class="shown-row">
                <div v-for="position in [0, 1, 2, 3]" :key="position" class="shown-row face-down-card" :style="{ backgroundImage: CARD_BACK }" />
            </div>
        </div>
    </div>
</template>

<script lang="ts" setup>
    import { computed, ref, watch } from 'vue'
    import { getCardName, getButtonLabel } from '../log'
    import { playerNameAt, useNechtoService, useNechtoState } from '../service'
    import Card from './Card.vue'

    const service = useNechtoService()
    const state = useNechtoState()

    const CARD_BACK = 'url(/nechto/cards/cardBack.png)'
    const PANIC_PICTURE = 'url(/nechto/cards/panika.png)'
    // Стол — общая картинка, наконечники стрелки хода — отдельная картинка поверх неё. При смене направления
    // догружается только она, а не второй цельный стол. Картинки одного размера, поэтому масштабируются одинаково
    // и наконечники ложатся на стрелку точно.
    const TABLE = 'url(/nechto/img/table.png)'
    const CLOCKWISE_ARROWS = 'url(/nechto/img/tableArrowsClockwise.png)'
    const COUNTERCLOCKWISE_ARROWS = 'url(/nechto/img/tableArrowsCounterclockwise.png)'

    const showCardList = ref(false)

    // «Заражения» и «Нечто» — первыми: окно списка вмещает около десяти строк, а прокрутки в нём не видно.
    // Остальные карты идут в том порядке, в каком их присылает сервер.
    const isKeyCard = (cardObj: Record<string, number>) => 'zarajenie' in cardObj || 'nechto' in cardObj
    const allCards = computed(() => {
        const list = state.value.deckList ?? []
        return [...list.filter(isKeyCard), ...list.filter((cardObj) => !isKeyCard(cardObj))]
    })

    function chooseShownCard(index: number) {
        service.resolveAction(index)
    }

    function showCardsInConfessions() {
        service.panicAction(service.selectedCard.value, null, ...service.extraSelection.value)
        service.clearCards()
    }

    function dropInForgetfulness() {
        service.panicAction(null, null, ...service.extraSelection.value)
        service.clearCards()
    }

    function playCardClick() {
        if (service.selectedCard.value !== null) service.playCard(service.selectedCard.value, service.selectedTarget.value)
    }

    function dropCardClick() {
        if (service.selectedCard.value !== null) service.dropCard(service.selectedCard.value)
    }

    const hasDefenceCard = computed(() => state.value.cards?.some((card) => card.id === 'mimo' || card.id === 'netUjSpasibo' || card.id === 'strah'))
    const hasFireExtinguisher = computed(() => state.value.cards?.some((card) => card.id === 'nikakogoShahlika'))
    const hasRefusal = computed(() => state.value.cards?.some((card) => card.id === 'mneIZdesNePloha'))
    // Итог «без победителя» держится на столе, пока хост не сбросит стол: вместе со списком выживших надпись уходит.
    // Партия кончилась сама, если конец игры записан следом за «Невозможным действием»; прерванная хостом — без него.
    const endedWithoutWinner = computed(() => {
        const log = state.value.gameLog ?? []
        return (
            state.value.phase === 0 &&
            !state.value.winner &&
            (state.value.survivors?.length ?? 0) > 0 &&
            log[log.length - 1]?.action === 'end-game' &&
            log[log.length - 2]?.action === 'pizdets'
        )
    })
    // Открытый выбор стороны «Динамита» у инициатора: через кого из соседов полетит бросок.
    const dynamiteChoice = computed(() =>
        state.value.dynamiteChoice && state.value.currentPlayer === state.value.userSlot ? state.value.dynamiteChoice : null,
    )
    // Клик по кнопке выбора: если выбор уже закрыт, команда не шлётся.
    function throwDynamite(side: 'left' | 'right') {
        if (dynamiteChoice.value) service.throwDynamite(dynamiteChoice.value[side])
    }

    // «Виски» и «Уупс»: руку показывают всем, «ок» нажимает каждый живой, кто ещё не нажал.
    // Своё место за столом игрок узнаёт из первого сообщения от сервера: до него кнопки нет.
    const isSharedShow = computed(
        () => Boolean(state.value.showAllHand) && (state.value.action === 'viski' || state.value.currentPanika?.id === 'uups'),
    )
    const shouldConfirmView = computed(() => {
        const me = state.value.userSlot ?? null
        return me !== null && state.value.phase === 2 && isSharedShow.value && !state.value.umerSlots?.includes(me) && !state.value.readyPlayers[me]
    })
    // «Ок» закрывает просмотр. На общем показе его нажимает каждый: показ закроется, когда нажмут все живые.
    function okClick() {
        if (shouldConfirmView.value) service.confirmView()
        else service.resolvePassAction()
    }

    const showOk = ref(false)
    // Кнопка «ок» появляется с задержкой в секунду, чтобы просмотр не закрыли случайным нажатием.
    // Если показ закончился раньше, отложенный показ отменяется. Таблица может открыться посреди показа,
    // поэтому условие проверяется и в первый раз.
    const shouldShowOk = computed(
        () =>
            shouldConfirmView.value ||
            Boolean(
                (state.value.userSlot === state.value.currentPlayer &&
                    state.value.chekCards?.length &&
                    state.value.action !== null &&
                    state.value.action !== `uporstvo` &&
                    state.value.phase === 2) ||
                    ((state.value.action === 'strah' || state.value.currentPanika?.id === 'tolkoMejduNami') && state.value.userSlot === state.value.target),
            ),
    )
    let okTimer: number | undefined
    watch(
        shouldShowOk,
        (visible) => {
            window.clearTimeout(okTimer)
            showOk.value = false
            if (visible) okTimer = window.setTimeout(() => (showOk.value = true), 1000)
        },
        { immediate: true },
    )

    watch(
        () => state.value.phase,
        (newVal) => {
            if (newVal === 0) showCardList.value = false
        },
    )
</script>

<style scoped>
    /* Закрытая карта («рубашкой вверх»), колода и сброс: рамка — сплошной бордер. Картинка не заходит под рамку и, не
       совпадая по пропорциям с местом, обрезается по центру — с двух сторон поровну. Толщину и краску рамки каждый берёт
       из своего правила.

       Рамка — бордер, а не цвет фона под отступом: рубашка здесь — фон самого элемента, и обрезка фона по внутреннему
       краю рамки (background-clip) обрезала бы заодно и цвет — рамки на экране не было бы. */
    .face-down-card,
    .pile {
        border-style: solid;
        background-clip: padding-box;
        background-size: cover;
        background-position: center;
    }

    /* Закрытая карта: чёрная рамка той же толщины, что у карт, лежащих на столе. */
    .face-down-card {
        width: 88px;
        height: 115px;
        border-width: 3px;
        border-color: black;
        font-size: 30px;
        display: flex;
        justify-content: center;
        align-items: center;
        margin: 4px;
    }

    .play-or-discard .control:nth-child(2) {
        background-color: #200e0e;
    }

    .play-or-discard .control:nth-child(1) {
        background-color: #0e1c0c;
    }

    .verdict {
        font-size: 20px;
        font-family: 'Montserrat';
    }

    .table {
        /* Слои рисунка — псевдоэлементы: им нужен позиционированный родитель. */
        position: relative;
        width: 750px;
        height: 400px;
        padding: 10px;
        border-radius: 100px;
        flex: 1;
        font-family: 'Montserrat';
    }

    /* Рисунок стола — двумя слоями: общая картинка и наконечники стрелки хода. Вторым слоем фона наконечники не
       годятся: при сильном уменьшении стола линия стрелки выходит рваной. Слои лежат на уровне фона — под картами и
       кнопками стола, а с местами игроков стол соприкасается как прежде. */
    .table::before,
    .table::after {
        content: '';
        position: absolute;
        inset: 0;
        z-index: -1;
        background-size: cover;
        background-repeat: no-repeat;
        border-radius: inherit;
    }

    .table::before {
        background-image: var(--table-picture);
    }

    .table::after {
        background-image: var(--table-arrows);
    }

    .control {
        background-color: rgba(18, 32, 41, 0.69);
        border: 1px;
        border-color: rgba(57, 57, 57, 1);
        border-style: solid;
        width: 140px;
        height: 35px;
        justify-content: center;
        align-items: center;
        display: flex;
        bottom: 0;
        border-radius: 11px;
        margin-top: 2px;
        cursor: pointer;
    }

    /* Кнопки выбора стороны броска «Динамита»: подписи («кинуть против часовой») длиннее остальных и в кнопку
       фиксированной ширины не помещались — переносились на две строки и вылезали за неё. Такая кнопка — по тексту, в одну
       строку и не уже остальных. Не поместившись в ширину ряда (телефон), она переносит текст и растёт под него.
       Высота ряда больше кнопки: без фиксированной высоты кнопка растянулась бы на весь ряд, поэтому прижата к его верху,
       как остальные. */
    .control.wide {
        width: auto;
        min-width: 140px;
        height: auto;
        min-height: 35px;
        max-width: 100%;
        align-self: flex-start;
        padding: 0 12px;
        text-align: center;
    }

    .controls {
        justify-content: center;
        display: flex;
        position: relative;
        gap: 10px;
        height: 20%;
    }

    .selectable {
        cursor: pointer;
    }

    .panic-card {
        display: flex;
        justify-content: center;
        align-items: center;
        height: 50%;
    }

    .piles {
        padding: 20px;
        display: flex;
        justify-content: center;
        gap: 21px;
    }

    .shown-cards {
        display: flex;
        justify-content: center;
        flex-flow: column;
        gap: 8px;
    }

    .shown-row {
        display: flex;
        justify-content: center;
        flex-flow: row;
        gap: 8px;
    }

    .top-row {
        margin-top: 10px;
        height: 20%;
    }

    /* Колода и сброс: рамка тонкая, в пиксель, и тёмно-серая. Чёрная вокруг тёмной рубашки на тёмном столе глазом не отличима,
       светлая — заметна; тёмно-серая видна, но не бросается. */
    .pile {
        width: 35px;
        height: 50px;
        border-width: 1px;
        border-color: #404040;
        font-size: 22px;
        display: flex;
        justify-content: center;
        align-items: center;
    }

    /* Число карт — до трёх цифр (партия на одиннадцать игроков и больше). Двум цифрам хватает крупного кегля колоды, три
       широкие цифры при нём не помещаются внутри рамки — длинное число получает мелкий. Строка плотная: число стоит по центру
       высоты, а не с запасом строки снизу. */
    .pile-count {
        line-height: 1;
    }

    .pile-count.long {
        font-size: 14px;
    }

    .card-list-popup {
        position: absolute;
        top: 100%;
        left: 50%;
        transform: translateX(-50%);
        background: rgba(0, 0, 0, 0.4);
        color: white;
        border-radius: 5px;
        padding: 10px;
        z-index: 330;
        max-height: 300px;
        overflow-y: auto;
        min-width: 120px;
        scrollbar-width: none;
        -ms-overflow-style: none;
    }

    .card-list-popup::-webkit-scrollbar {
        display: none;
    }

    .card-list-popup ul {
        margin: 0;
        padding: 0;
        list-style: none;
    }

    .card-list-popup li {
        margin: 5px 0;
        white-space: nowrap;
    }

    @media screen and (max-width: 1200px) {
        .table {
            width: 660px;
            height: 350px;
            flex: unset;
        }
    }

    /* Стол узких экранов не ниже перечисленных высот: когда на нём лежат карты, он растёт под них — фиксированная высота
       оставляла карты за краем стола. Ряды стола — от содержимого: их высоты заданы в процентах от стола, а при высоте от
       содержимого стол и ряды мерили бы высоту друг через друга, и стол не дорастал до карт. */
    @media screen and (max-width: 1115px) {
        .table {
            width: 455px;
            height: auto;
            min-height: 225px;
            flex: unset;
        }

        .top-row,
        .controls,
        .panic-card {
            height: auto;
        }
    }

    @media screen and (max-width: 640px) {
        .table {
            width: 370px;
            height: auto;
            min-height: 201px;
            flex: unset;
        }

        .control {
            width: 70px;
            height: 20px;
        }

        .control.wide {
            min-width: 70px;
            min-height: 20px;
            padding: 0 2px;
        }

        .piles {
            padding: 9px;
        }

        .pile {
            width: 27px;
            height: 35px;
            font-size: 16px;
        }

        .pile-count.long {
            font-size: 11px;
        }
    }

    @media screen and (max-width: 550px) {
        .table {
            width: 390px;
            height: auto;
            min-height: 220px;
            flex: unset;
        }
    }

    @media screen and (max-width: 431px) {
        /* Стол на шесть пикселей уже, чем был: с прежней шириной ряд «место, стол, место» делал страницу шире окна
           на экранах от 401 до 406 пикселей. */
        .table {
            width: 267px;
            height: auto;
            min-height: 140px;
            flex: unset;
        }

        /* Телефон: закрытые карты — того же размера, что карты на столе; ряд карт и ряд кнопок переносятся, если не
           помещаются в ширину стола. */
        .face-down-card {
            width: 50px;
            height: 65px;
            margin: 2px;
            border-width: 2px;
        }

        .shown-row,
        .controls {
            flex-wrap: wrap;
        }
    }

    @media screen and (max-width: 400px) {
        /* Стол уже: по бокам от него — места игроков, и всем троим нужно уместиться в ширину экрана — от 360 пикселей,
           как у многих телефонов на Android. */
        .table {
            width: 224px;
            height: auto;
            min-height: 90px;
            flex: unset;
        }

        /* Карты на столе ещё меньше: четыре помещаются в ряд, и стол не растёт под них вторым рядом. */
        .face-down-card {
            width: 44px;
            height: 57px;
            margin: 1px;
            border-width: 1px;
        }

        .shown-row {
            gap: 4px;
        }
    }
</style>
