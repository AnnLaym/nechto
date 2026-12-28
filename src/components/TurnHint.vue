<template>
    <div class="turn-hint">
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
                class="image" />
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
                class="image" />
        </div>
        <div class="text">
            <span v-if="state.phase === 3 && state.action !== 'strah'" class="exchange">
                <span v-if="!state.isObmenReady" class="player nick">
                    &nbsp;
                    {{ playerNameAt(state.currentPlayer) }}
                </span>
                <span v-if="state.isObmenReady" class="exchange">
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
                <span v-if="state.isObmenReady" class="player nick">
                    {{ playerNameAt(state.currentPlayer, 'ins') }}
                </span>
                <span v-if="!state.isObmenReady" class="exchange">
                    <span class="nick">
                        {{ playerNameAt(state.target, 'ins') }}
                    </span>
                </span>
            </span>
            <span v-if="state.phase === 2 && state.action === 'soblazn' && !state.isObmenReady" class="phrase">
                <span class="nick">
                    {{ playerNameAt(state.currentPlayer) }}
                </span>
                <span>{{ getHintText('Выбирает карту для обмена') }}</span>
                <span class="exchange-pair">
                    <span>{{ getHintText('с') }}</span>
                    <span class="nick">
                        {{ playerNameAt(state.target, 'ins') }}
                    </span>
                </span>
            </span>
            <span
                v-if="
                    (state.phase === 2 && state.action === 'soblazn' && state.isObmenReady) ||
                    (state.phase === 2 && state.currentPanika?.id === 'davaiDrujit' && state.isObmenReady && state.action !== 'strah')
                "
                class="phrase">
                <span class="nick">{{ playerNameAt(state.target) }}</span>
                {{ getHintText('Выбирает карту для обмена') }}
                {{ getHintText('с') }}
                <span class="nick">{{ playerNameAt(state.currentPlayer, 'ins') }}</span>
            </span>
            <span v-if="state.phase === 1" class="phrase">
                <span class="player nick">
                    {{ playerNameAt(state.currentPlayer) }}
                </span>
                &nbsp;
                {{ getHintText('взять карту') }}
            </span>
            <span v-if="state.action === 'strah'" class="phrase">
                <span class="player nick">
                    {{ playerNameAt(state.target) }}
                </span>
                &nbsp;
                {{ getHintText('смотрит карту') }}
            </span>
            <span v-if="state.phase === 2 && state.action === null && !state.karantin[state.currentPlayer!]" class="phrase">
                <span class="player nick">
                    {{ playerNameAt(state.currentPlayer) }}
                </span>
                &nbsp;
                {{ getHintText('играть') }}
            </span>
            <span v-if="state.phase === 2 && state.action === null && state.karantin[state.currentPlayer!]" class="phrase">
                <span class="player nick">
                    {{ playerNameAt(state.currentPlayer) }}
                </span>
                &nbsp;
                {{ getHintText('сбросить') }}
            </span>
            <span v-if="state.phase === 2 && (state.action === 'menyaemsyaMestami' || state.action === 'smativayUdochki')" class="phrase">
                <span class="player nick">
                    {{ playerNameAt(state.target) }}
                </span>
                &nbsp;
                {{ getHintText('свап местом') }}
            </span>
            <div v-if="state.phase === 2 && state.action === 'uporstvo'" class="phrase">
                <div class="player nick">
                    {{ playerNameAt(state.currentPlayer) }}
                </div>
                &nbsp;
                {{ getHintText('упорство') }}
            </div>
            <div v-if="state.phase === 2 && (state.action === 'analiz' || state.action === 'podozrenie' || state.action === 'lovecraft')" class="phrase">
                <div class="player nick">
                    {{ playerNameAt(state.currentPlayer) }}
                </div>
                &nbsp;
                {{ getHintText('просмотр карты') }}
                <div class="player nick">
                    {{ playerNameAt(state.target, 'gen') }}
                </div>
            </div>
            <div v-if="state.phase === 2 && state.action === 'ognemet'" class="phrase">
                <div class="player nick">
                    {{ playerNameAt(state.target) }}
                </div>
                &nbsp;
                {{ getHintText('сгореть') }}
            </div>
            <!-- Пока инициатор «Динамита» выбирает сторону, показан он; цель — второй и слева, и справа — ждёт. -->
            <div v-if="state.phase === 2 && state.action === 'dynamite' && !!state.dynamiteChoice" class="phrase">
                <div class="player nick">
                    {{ playerNameAt(state.currentPlayer) }}
                </div>
                &nbsp;
                {{ getHintText('выбирает, куда кинуть «Динамит»') }}
            </div>
            <div v-if="state.phase === 2 && (state.action === 'necronomicon' || (state.action === 'dynamite' && !state.dynamiteChoice))" class="phrase">
                <div class="player nick">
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
                class="phrase">
                <div class="player nick">
                    {{ playerNameAt(state.currentPlayer) }}
                </div>
                &nbsp;
                {{ getHintText('панику') }}
            </div>
            <div v-if="state.phase === 2 && state.currentPanika?.id === 'vremyaPriznaniy'" class="phrase">
                <div class="player nick">
                    {{ playerNameAt(state.vremyaPriznaniySlot ?? state.currentPlayer) }}
                </div>
                {{ getHintText('панику') }}
            </div>
            <div v-if="(state.currentPanika?.id === 'uups' && state.showAllHand !== null) || state.action === 'viski'">
                <div class="player nick">
                    {{ playerNameAt(state.currentPlayer) }}
                </div>
                {{ getHintText('Показывает руку') }}
            </div>
            <div v-if="state.phase === 2 && state.currentPanika && state.currentPanika.id === 'tsepnayaReaksia'" class="phrase">
                {{ getHintText('панику-цепи') }}
            </div>
            <div
                v-if="state.phase === 0 && seatedPlayers < MIN_PLAYERS"
                class="phrase">
                {{ getHintText('для начала') }}
            </div>
            <div
                v-if="state.phase === 0 && seatedPlayers >= MIN_PLAYERS"
                class="phrase">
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
    .player {
        white-space: nowrap;
        justify-content: center;
        display: flex;
        align-items: center;
    }

    .turn-hint {
        right: 0px;
        height: 100px;
        width: 300px;
        opacity: 70%;
        padding: 1px;
        margin-bottom: 50px;
        font-family: 'Montserrat';
        z-index: 1;
        -webkit-mask-image: none;
        display: flex;
    }

    .exchange {
        gap: 2px;
        flex-flow: column;
    }

    .text {
        justify-content: center;
        align-items: center;
        display: flex;
        padding: 0 2%;
    }

    .image {
        height: 65px;
        width: 65px;
    }

    .exchange-pair {
        display: flex;
        gap: 5px;
        flex-flow: row;
    }

    .phrase {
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
        .turn-hint {
            height: auto;
            width: auto;
            margin-bottom: 0px;
            flex-flow: row;
        }
    }
</style>
