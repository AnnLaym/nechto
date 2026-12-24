<template>
    <div class="stol" :style="!state.invertDirection ? 'background-image: url(/nechto/img/tableClockwise.png)' : 'background-image: url(/nechto/img/tableCounterclockwise.png)'">
        <div class="top">
            <div class="deki">
                <div class="deka-wrapper" style="position: relative; display: inline-block">
                    <div
                        :style="{
                            'background-image': state.isNextCardPanika ? `url(/nechto/cards/panika.png)` : `url(/nechto/cards/cardBack.png)`,
                        }"
                        class="deka"
                        @click="state.phase !== 0 && (showCardList = !showCardList)">
                        <div class="deka-count" title="Deck">{{ state.deckSize }}</div>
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
                <div
                    :style="{
                        'background-image': state.isPrevCardPanika ? `url(/nechto/cards/panika.png)` : `url(/nechto/cards/cardBack.png)`,
                    }"
                    class="deka">
                    <div class="deka-count" title="Discard">{{ state.discardSize }}</div>
                </div>
            </div>
        </div>
        <div class="knopkee">
            <div v-if="state.winner === 'ebanati'" class="win">
                {{ getButtonLabel('win-ebanati') }}
                <div v-if="state.nechto === state.userSlot || state.zarajennie?.includes(state.userSlot!) || state.umerZarajennim?.includes(state.userSlot!)" class="win">
                    {{ getButtonLabel('youLost') }}
                </div>
                <div v-else class="win">
                    {{ getButtonLabel('youWon') }}
                </div>
            </div>
            <div v-if="state.winner === 'nechto and team'" class="win">
                {{ getButtonLabel('win') }}
                <div v-if="state.nechto === state.userSlot || state.zarajennie?.includes(state.userSlot!) || state.umerZarajennim?.includes(state.userSlot!)" class="win">
                    {{ getButtonLabel('youWon') }}
                </div>
                <div v-else class="win">
                    {{ getButtonLabel('youLost') }}
                </div>
            </div>
            <div v-if="service.selectedCard.value! >= 0 && state.action !== 'soblazn'" class="knopkee hui">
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
                    class="knopka"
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
                    class="knopka"
                    @click="dropCardClick()">
                    {{ getButtonLabel('discardCard') }}
                </div>
            </div>
            <div v-if="state.phase === 1 && state.currentPlayer === state.userSlot" class="knopka" @click="service.grabCard()">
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
                class="knopka"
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
                class="knopka"
                @click="service.resolveAction(service.selectedCard.value)">
                {{ getButtonLabel('play') }}
            </div>
            <div
                v-if="state.phase === 3 && state.target === state.userSlot && state.isObmenReady && state.action !== 'strah' && hasDefenceCard"
                class="knopka"
                @click="service.resolveAction(service.selectedCard.value)">
                {{ getButtonLabel('play') }}
            </div>
            <div
                v-if="state.action === 'soblazn' && state.currentPlayer === state.userSlot && !state.isObmenReady"
                class="knopka"
                @click="service.resolveAction(service.selectedCard.value!)">
                {{ getButtonLabel('offerCard') }}
            </div>
            <div
                v-if="state.action === 'soblazn' && state.target === state.userSlot && state.isObmenReady"
                class="knopka"
                @click="service.soblaznResolve(service.selectedCard.value!)">
                {{ getButtonLabel('offerCard') }}
            </div>
            <div
                v-if="
                    state.phase === 2 &&
                    state.target === state.userSlot &&
                    (state.action === 'ognemet' ||
                        state.action === 'necronomicon' ||
                        state.action === 'dynamite' ||
                        state.action === 'menyaemsyaMestami' ||
                        state.action === 'smativayUdochki')
                "
                class="knopka"
                @click="service.resolvePassAction()">
                {{ getButtonLabel('pass') }}
            </div>
            <div
                v-if="state.userSlot === state.vremyaPriznaniySlot && state.currentPanika?.id === 'vremyaPriznaniy' && state.showAllHand === null"
                class="knopka"
                @click="service.resolvePassAction()">
                {{ getButtonLabel('pass') }}
            </div>
            <div
                v-if="state.userSlot === state.vremyaPriznaniySlot && state.currentPanika?.id === 'vremyaPriznaniy' && state.showAllHand === null"
                class="knopka"
                @click="showCardsInConfessions()">
                {{ getButtonLabel('showCards') }}
            </div>
            <div
                v-if="state.phase === 3 && state.currentPlayer === state.userSlot && !state.isObmenReady"
                class="knopka"
                @click="service.offerCard(service.selectedCard.value)">
                {{ getButtonLabel('offerCard') }}
            </div>
            <div
                v-if="state.phase === 3 && state.target === state.userSlot && state.isObmenReady && state.action !== 'strah'"
                class="knopka"
                @click="service.resolveObmen(service.selectedCard.value!)">
                {{ getButtonLabel('offerCard') }}
            </div>
            <div
                v-if="state.phase === 2 && state.userSlot === state.target && state.currentPanika?.id === 'davaiDrujit' && state.isObmenReady && state.action !== 'strah'"
                class="knopka"
                @click="service.panicAction(service.selectedCard.value, service.selectedTarget.value!)">
                {{ getButtonLabel('offerCard') }}
            </div>
            <div v-if="showOk" class="knopka" @click="service.resolvePassAction()">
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
                class="knopka"
                @click="service.panicAction(service.selectedCard.value, service.selectedTarget.value!)">
                {{ getButtonLabel(`playPanic`) }}
            </div>
            <div v-if="state.currentPanika && state.userSlot === state.currentPlayer && state.currentPanika?.id === 'zabivchivost'" class="knopka" @click="dropInForgetfulness()">
                {{ getButtonLabel(`playPanic`) }}
            </div>
            <div
                v-if="
                state.currentPanika && !state.readyPlayers[state.userSlot!] && state.currentPanika?.id === 'tsepnayaReaksia'
                && !state.spectators.includes(state.playerSlots[state.userSlot!]!) && !state.umerSlots!.includes(state.userSlot!)
                "
                class="knopka"
                @click="service.panicAction(service.selectedCard.value, service.selectedTarget.value!)">
                {{ getButtonLabel(`playPanic`) }}
            </div>
            <div
                v-if="state.currentPanika && state.currentPanika?.id === 'tolkoMejduNami' && state.userSlot === state.currentPlayer && state.target === null"
                class="knopka"
                @click="service.panicAction(service.selectedCard.value, service.selectedTarget.value!)">
                {{ getButtonLabel(`playPanic`) }}
            </div>
            <div
                v-if="state.currentPanika && state.userSlot === state.currentPlayer && state.currentPanika?.id === 'davaiDrujit' && state.isObmenReady === false"
                class="knopka"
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
            class="action">
            <Card :card="state.currentPanika!" class="uporstvo1" :stol-card="true" />
        </div>
        <div>
            <div v-if="state.chekCards?.length" class="uporstvo">
                <div class="uporstvo1">
                    <span>
                        {{ getButtonLabel('cards') }}
                    </span>
                    <span v-if="state.currentPanika?.id === 'tolkoMejduNami' || state.action === 'podozrenie' || state.action === 'analiz' || state.action === 'lovecraft'">
                        {{ state.playerNames[state.playerSlots[state.target!]!] }}
                    </span>
                    <span v-else-if="state.currentPanika?.id !== 'tolkoMejduNami'">
                        {{ state.playerNames[state.playerSlots[state.currentPlayer!]!] }}
                    </span>
                </div>
                <div v-if="state.chekCards?.length" class="uporstvo1">
                    <div v-for="(card, index) in state.chekCards" :key="index" class="cursorsk" @click="chooseShownCard(index)">
                        <Card :card="card" :stol-card="true" />
                    </div>
                </div>
            </div>
            <div v-if="state.showAllHand?.length !== undefined" class="uporstvo">
                <div class="uporstvo1">
                    <span v-if="state.showAllHand?.length !== undefined">
                        {{ getButtonLabel('cards') }}
                    </span>
                    <span v-if="state.showAllHand?.length !== undefined">
                        {{
                            state.currentPanika?.id === 'vremyaPriznaniy'
                                ? state.playerNames[state.playerSlots[state.vremyaPriznaniySlot!]!]
                                : state.playerNames[state.playerSlots[state.currentPlayer!]!]
                        }}
                    </span>
                </div>
                <div class="uporstvo1">
                    <div v-for="(card, index) in state.showAllHand" :key="index">
                        <Card :card="card" :stol-card="true" />
                    </div>
                </div>
            </div>
            <div
                v-if="
                    (state.action === 'podozrenie' && state.userSlot !== state.currentPlayer && state.userSlot !== state.target) ||
                    (state.action === 'strah' && state.userSlot !== state.target)
                "
                class="uporstvo1">
                <!--TODO: сделать рамку для карточек-->
                <div
                    class="uporstvo1 pizda"
                    :style="{
                        'background-image': `url(/nechto/cards/cardBack.png)`,
                    }" />
            </div>
            <div v-if="state.action === 'uporstvo' && state.userSlot !== state.currentPlayer" class="uporstvo1">
                <div
                    v-for="position in [0, 1, 2]" :key="position"
                    class="uporstvo1 pizda"
                    :style="{
                        'background-image': `url(/nechto/cards/cardBack.png)`,
                    }" />
            </div>
            <div
                v-if="
                    (state.currentPanika?.id === 'tolkoMejduNami' && state.target !== null && state.userSlot !== state.target) ||
                    ((state.action === 'analiz' || state.action === 'lovecraft') && state.userSlot !== state.currentPlayer)
                "
                class="uporstvo1">
                <div
                    v-for="position in [0, 1, 2, 3]" :key="position"
                    class="uporstvo1 pizda"
                    :style="{
                        'background-image': `url(/nechto/cards/cardBack.png)`,
                    }" />
            </div>
        </div>
    </div>
</template>

<script lang="ts" setup>
    import { computed, ref, watch } from 'vue'
    import { getCardName, getButtonLabel } from '../log'
    import { useNechtoService, useNechtoState } from '../service'
    import Card from './Card.vue'

    const service = useNechtoService()
    const state = useNechtoState()

    const showCardList = ref(false)

    const allCards = computed(() => state.value.deckList)

    function chooseShownCard(index: number) {
        service.resolveAction(index)
    }

    function showCardsInConfessions() {
        service.panicAction(service.selectedCard.value, null, service.selectedZabivchivost1.value, service.selectedZabivchivost2.value, service.selectedZabivchivost3.value)
        service.selectedCard.value = null
        service.selectedZabivchivost1.value = null
        service.selectedZabivchivost2.value = null
        service.selectedZabivchivost3.value = null
    }

    function dropInForgetfulness() {
        service.panicAction(null, null, service.selectedZabivchivost1.value, service.selectedZabivchivost2.value, service.selectedZabivchivost3.value)
        service.selectedZabivchivost1.value = null
        service.selectedZabivchivost2.value = null
        service.selectedZabivchivost3.value = null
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

    const showOk = ref(false)
    // Кнопка «ок» появляется с задержкой в секунду, чтобы просмотр не закрыли случайным нажатием.
    // Если показ закончился раньше, отложенный показ отменяется.
    const shouldShowOk = computed(
        () =>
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
    watch(shouldShowOk, (visible) => {
        window.clearTimeout(okTimer)
        showOk.value = false
        if (visible) okTimer = window.setTimeout(() => (showOk.value = true), 1000)
    })

    watch(
        () => state.value.phase,
        (newVal) => {
            if (newVal === 0) showCardList.value = false
        },
    )
</script>

<style scoped>
    @font-face {
        font-family: 'matToni1234';
        /* Название вашего кастомного шрифта */
        src: url('/src/fonts/Montserrat-Regular.ttf');
    }

    .pizda {
        width: 88px;
        height: 115px;
        background-size: cover;
        font-size: 30px;
        display: flex;
        justify-content: center;
        align-items: center;
        padding: 3px;
        margin: 4px;
    }

    .hui .knopka:nth-child(2) {
        background-color: #200e0e;
    }

    .hui .knopka:nth-child(1) {
        background-color: #0e1c0c;
    }

    .win {
        font-size: 20px;
        font-family: matToni1234;
    }

    .stol {
        width: 750px;
        height: 400px;
        padding: 10px;
        border-radius: 100px;
        background-size: cover;
        flex: 1;
        font-family: matToni1234;
    }

    .knopka {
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

    .knopkee {
        justify-content: center;
        display: flex;
        position: relative;
        gap: 10px;
        height: 20%;
    }

    .cursorsk {
        cursor: pointer;
    }

    .action {
        display: flex;
        justify-content: center;
        align-items: center;
        height: 50%;
    }

    .jopa {
        max-height: 60px;
        max-width: 60px;
    }

    .deki {
        padding: 20px;
        display: flex;
        justify-content: center;
        gap: 21px;
    }

    .uporstvo {
        display: flex;
        justify-content: center;
        flex-flow: column;
        gap: 8px;
    }

    .uporstvo1 {
        display: flex;
        justify-content: center;
        flex-flow: row;
        gap: 8px;
    }

    .top {
        margin-top: 10px;
        height: 20%;
    }

    .deka {
        width: 35px;
        height: 50px;
        background-size: cover;
        font-size: 30px;
        display: flex;
        justify-content: center;
        align-items: center;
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
        .stol {
            width: 660px;
            height: 350px;
            flex: unset;
        }
    }

    @media screen and (max-width: 1115px) {
        .stol {
            width: 455px;
            height: 225px;
            flex: unset;
        }
    }

    @media screen and (max-width: 640px) {
        .stol {
            width: 370px;
            height: 201px;
            flex: unset;
        }

        .knopka {
            width: 70px;
            height: 20px;
        }

        .deki {
            padding: 9px;
        }

        .deka {
            width: 27px;
            height: 35px;
            font-size: 24px;
        }
    }

    @media screen and (max-width: 550px) {
        .stol {
            width: 390px;
            height: 220px;
            flex: unset;
        }
    }

    @media screen and (max-width: 431px) {
        .stol {
            width: 273px;
            height: 140px;
            flex: unset;
        }
    }

    @media screen and (max-width: 400px) {
        .stol {
            width: 180px;
            height: 90px;
            flex: unset;
        }
    }
</style>
