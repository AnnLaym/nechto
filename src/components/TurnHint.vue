<template>
    <div class="main">
        <div class="avatar">
            <img
                v-if="
                    state.phase === 1 ||
                    (!state.isObmenReady && state.phase === 3 && state.action !== 'strah') ||
                    (state.phase === 2 && state.action === null) ||
                    (state.phase === 2 && state.action === 'podozrenie') ||
                    (state.phase === 2 && state.action === 'uporstvo') ||
                    (state.phase === 2 && state.currentPanika && state.currentPanika?.id !== 'davaiDrujit') ||
                    (state.phase === 2 && state.action === 'soblazn' && !state.isObmenReady) ||
                    (state.phase === 2 && (state.action === 'analiz' || state.action === 'viski' || state.action === 'lovecraft')) ||
                    (state.phase === 2 && state.currentPanika?.id === 'davaiDrujit' && !state.isObmenReady) ||
                    (state.phase === 2 && state.action === 'dynamite' && !!state.dynamiteChoice)
                "
                :src="avatarUrl(state.playerSlots[state.currentPlayer!]!)"
                class="otdelnii" />
            <img
                v-if="
                    (state.isObmenReady && state.phase === 3) ||
                    (state.phase === 2 && (state.action === 'menyaemsyaMestami' || state.action === 'smativayUdochki')) ||
                    (state.phase === 2 && state.action === 'soblazn' && state.isObmenReady) ||
                    (state.phase === 2 && state.currentPanika?.id === 'davaiDrujit' && state.isObmenReady) ||
                    state.action === 'strah' ||
                    (state.phase === 2 &&
                        (state.action === 'ognemet' || state.action === 'necronomicon' || (state.action === 'dynamite' && !state.dynamiteChoice)))
                "
                :src="avatarUrl(state.playerSlots[state.target!]!)"
                class="otdelnii" />
        </div>
        <div class="text">
            <span v-if="state.phase === 3 && state.action !== 'strah'" class="obmen">
                <span v-if="!state.isObmenReady" class="current hueer nick">
                    &nbsp;
                    {{ playerNameAt(state.currentPlayer) }}
                </span>
                <span v-if="state.isObmenReady" class="obmen">
                    <span class="nick">
                        {{ playerNameAt(state.target) }}
                    </span>
                </span>
                <span>
                    <span>
                        &nbsp;
                        {{ getHintText('Выбирает карту для обмена') }}
                        &nbsp;
                    </span>
                    <span>
                        {{ getHintText('с') }}
                        &nbsp;
                    </span>
                </span>
                <span v-if="state.isObmenReady" class="current hueer nick">
                    {{ playerNameAt(state.currentPlayer) }}
                </span>
                <span v-if="!state.isObmenReady" class="obmen">
                    <span class="nick">
                        {{ playerNameAt(state.target) }}
                    </span>
                </span>
            </span>
            <span v-if="state.phase === 2 && state.action === 'soblazn' && !state.isObmenReady" class="popitka">
                <span class="nick">
                    {{ playerNameAt(state.currentPlayer) }}
                </span>
                <span>{{ getHintText('Выбирает карту для обмена') }}</span>
                <span class="obmen1">
                    <span>{{ getHintText('c') }}</span>
                    <span class="nick">
                        {{ playerNameAt(state.target) }}
                    </span>
                </span>
            </span>
            <span
                v-if="
                    (state.phase === 2 && state.action === 'soblazn' && state.isObmenReady) ||
                    (state.phase === 2 && state.currentPanika?.id === 'davaiDrujit' && state.isObmenReady && state.action !== 'strah')
                "
                class="popitka">
                <span class="nick">{{ playerNameAt(state.target) }}</span>
                {{ getHintText('Выбирает карту для обмена') }}
                {{ getHintText('c') }}
                <span class="nick">{{ playerNameAt(state.currentPlayer) }}</span>
            </span>
            <span v-if="state.phase === 1" class="popitka">
                <span class="current hueer nick">
                    {{ playerNameAt(state.currentPlayer) }}
                </span>
                &nbsp;
                {{ getHintText('взять карту') }}
            </span>
            <span v-if="state.action === 'strah'" class="popitka">
                <span class="current hueer nick">
                    {{ playerNameAt(state.target) }}
                </span>
                &nbsp;
                {{ getHintText('смотрит карту') }}
            </span>
            <span v-if="state.phase === 2 && state.action === null && !state.karantin[state.currentPlayer!]" class="popitka">
                <span class="current hueer nick">
                    {{ playerNameAt(state.currentPlayer) }}
                </span>
                &nbsp;
                {{ getHintText('играть') }}
            </span>
            <span v-if="state.phase === 2 && state.action === null && state.karantin[state.currentPlayer!]" class="popitka">
                <span class="current hueer nick">
                    {{ playerNameAt(state.currentPlayer) }}
                </span>
                &nbsp;
                {{ getHintText('сбросить') }}
            </span>
            <span v-if="state.phase === 2 && (state.action === 'menyaemsyaMestami' || state.action === 'smativayUdochki')" class="popitka">
                <span class="current hueer nick">
                    {{ playerNameAt(state.target) }}
                </span>
                &nbsp;
                {{ getHintText('свап местом') }}
            </span>
            <div v-if="state.phase === 2 && state.action === 'uporstvo'" class="popitka">
                <div class="current hueer nick">
                    {{ playerNameAt(state.currentPlayer) }}
                </div>
                &nbsp;
                {{ getHintText('упорство') }}
            </div>
            <div v-if="state.phase === 2 && (state.action === 'analiz' || state.action === 'podozrenie' || state.action === 'lovecraft')" class="popitka">
                <div class="current hueer nick">
                    {{ playerNameAt(state.currentPlayer) }}
                </div>
                &nbsp;
                {{ getHintText('просмотр карты') }}
                <div class="current hueer nick">
                    {{ playerNameAt(state.target) }}
                </div>
            </div>
            <div v-if="state.phase === 2 && state.action === 'ognemet'" class="popitka">
                <div class="current hueer nick">
                    {{ playerNameAt(state.target) }}
                </div>
                &nbsp;
                {{ getHintText('сгореть') }}
            </div>
            <!-- Пока инициатор «Динамита» выбирает сторону, показан он; цель — второй и слева, и справа — ждёт. -->
            <div v-if="state.phase === 2 && state.action === 'dynamite' && !!state.dynamiteChoice" class="popitka">
                <div class="current hueer nick">
                    {{ playerNameAt(state.currentPlayer) }}
                </div>
                &nbsp;
                {{ getHintText('выбирает, куда кинуть «Динамит»') }}
            </div>
            <div v-if="state.phase === 2 && (state.action === 'necronomicon' || (state.action === 'dynamite' && !state.dynamiteChoice))" class="popitka">
                <div class="current hueer nick">
                    {{ playerNameAt(state.target) }}
                </div>
                &nbsp;
                {{ getHintText('здохнуть') }}
            </div>
            <div
                v-if="
                    state.phase === 2 &&
                    state.currentPanika &&
                    ((state.currentPanika?.id !== 'tsepnayaReaksia' &&
                        state.currentPanika?.id !== 'vremyaPriznaniy' &&
                        state.currentPanika?.id !== 'davaiDrujit' &&
                        state.currentPanika?.id !== 'uups') ||
                        (state.currentPanika?.id === 'davaiDrujit' && !state.isObmenReady && state.target === null) ||
                        (state.currentPanika?.id === 'uups' && state.showAllHand === null))
                "
                class="popitka">
                <div class="current hueer nick">
                    {{ playerNameAt(state.currentPlayer) }}
                </div>
                &nbsp;
                {{ getHintText('панику') }}
            </div>
            <div v-if="state.phase === 2 && state.currentPanika?.id === 'vremyaPriznaniy'" class="popitka">
                <div class="current hueer nick">
                    {{ playerNameAt(state.vremyaPriznaniySlot ?? state.currentPlayer) }}
                </div>
                {{ getHintText('панику') }}
            </div>
            <div v-if="(state.currentPanika?.id === 'uups' && state.showAllHand !== null) || state.action === 'viski'">
                <div class="current hueer nick">
                    {{ playerNameAt(state.currentPlayer) }}
                </div>
                {{ getHintText('Показывает руку') }}
            </div>
            <div v-if="state.phase === 2 && state.currentPanika && state.currentPanika.id === 'tsepnayaReaksia'" class="popitka">
                {{ getHintText('панику-цепи') }}
            </div>
            <div
                v-if="state.phase === 0 && seatedPlayers < MIN_PLAYERS"
                class="popitka">
                {{ getHintText('для начала') }}
            </div>
            <div
                v-if="state.phase === 0 && seatedPlayers >= MIN_PLAYERS"
                class="popitka">
                {{ getHintText('хост начать') }}
                <span v-if="state.startWithNechto">{{ getActionLog('s-nechto') }}</span>
                <span v-else>{{ getActionLog('bez-nechto') }}</span>
            </div>
        </div>
    </div>
</template>

<script lang="ts" setup>
    import { computed } from 'vue'
    import { getActionLog, getHintText } from '../log'
    import { avatarUrl, playerNameAt, useNechtoState } from '../service'

    // Партия начинается минимум с четырёх игроков (см. MIN_PLAYERS в utils.cjs).
    const MIN_PLAYERS = 4
    const state = useNechtoState()
    const seatedPlayers = computed(() => state.value.playerSlots.filter((user) => user !== null).length)
</script>

<style scoped>
    @font-face {
        font-family: 'matToni1234';
        src: url('/src/fonts/Montserrat-Regular.ttf');
    }

    .hueer {
        white-space: nowrap;
        justify-content: center;
        display: flex;
        align-items: center;
    }

    .main {
        right: 0px;
        height: 100px;
        width: 300px;
        opacity: 70%;
        padding: 1px;
        margin-bottom: 50px;
        font-family: matToni1234;
        z-index: 1;
        -webkit-mask-image: none;
        display: flex;
    }

    .obmen {
        gap: 2px;
        flex-flow: column;
    }

    .text {
        justify-content: center;
        align-items: center;
        display: flex;
        padding: 0 2%;
    }

    .otdelnii {
        height: 65px;
        width: 65px;
    }

    .obmen1 {
        display: flex;
        gap: 5px;
        flex-flow: row;
    }

    .text {
        display: flex;
    }

    .popitka {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
    }

    .nick {
        display: inline-block;
        max-width: 150px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        vertical-align: middle;
    }

    @media screen and (max-width: 1200px) {
        .main {
            height: auto;
            width: auto;
            margin-bottom: 0px;
            flex-flow: row;
        }
    }
</style>
