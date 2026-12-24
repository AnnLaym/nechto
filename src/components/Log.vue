<template>
    <div ref="bodyLog" class="bodyLog" @scroll="handleScroll()">
        <div v-if="scrolledUp" class="startScroll" @click="resumeScroll()">лог на паузе</div>
        <div v-for="(message, index) in state.gameLog" :key="index" class="message">
            <!-- Обычная запись: кто и что сделал, либо начало партии или хода -->
            <span v-if="(message.action || message.card) && !message.panika" class="messageCard">
                <LogActor :user="message.actors?.[0]" />
                <span>{{ message.card ? getCardLog(message.card.id) : getActionLog(message.action!) }}</span>
                <span v-if="message.action === 'start-game'">{{ getActionLog(message.nechto ? 's-nechto' : 'bez-nechto') }}</span>
                <LogActor :user="message.actors?.[1]" />
                <span v-if="message.card" class="podskazkaLoga">
                    <Card :v-loge="true" :card="message.card" />
                </span>
            </span>
            <span v-if="message.card && message.panika" class="messageCard panika" :style="{ color: '#C71585' }">
                {{ getButtonLabel('panika') }}&nbsp;
                <Card :v-loge="true" :card="message.card" />
            </span>
            <span v-if="message.smetKrinj" class="messageCard">
                <LogActor :user="message.actors?.[0]" />
                {{ getActionLog('smertKring') }}
            </span>
        </div>
    </div>
</template>

<!--TODO: зависает при масштабе 80%-->
<script lang="ts" setup>
    import { computed, nextTick, ref, watch } from 'vue'
    import { getActionLog, getCardLog, getButtonLabel } from '../log'
    import { useNechtoState } from '../service'
    import Card from './Card.vue'
    import LogActor from './LogActor.vue'

    const bodyLog = ref<HTMLElement>()
    const scrolledUp = ref(false)
    const atBottom = computed(() => !scrolledUp.value)
    let lastScroll = 0
    const state = useNechtoState()
    const resumeScroll = () => {
        scrollBottom()
        scrolledUp.value = false
    }
    const handleScroll = () => {
        if (bodyLog.value!.scrollTop < lastScroll && bodyLog.value!.scrollTop > 0) {
            scrolledUp.value = true
        }
        lastScroll = bodyLog.value!.scrollTop
    }
    const scrollBottom = () => {
        bodyLog.value!.scrollTop = bodyLog.value!.scrollHeight
    }
    watch(state, async () => {
        if (atBottom.value && bodyLog.value) {
            await nextTick()
            scrollBottom()
        }
    })
</script>

<style scoped>
    @font-face {
        font-family: 'matToni1234';
        /* Название вашего кастомного шрифта */
        src: url('/src/fonts/Montserrat-Regular.ttf');
    }

    .plusik {
        display: flex;
        max-width: 10px;
        flex-direction: row;
    }

    .bodyLog {
        position: fixed;
        height: 300px;
        width: 320px;
        bottom: 0px;
        padding: 10px;
        margin-bottom: 50px;
        font-family: matToni1234;
        z-index: 100;
        overflow-y: auto;
        -webkit-mask-image: none;
    }

    .button {
        position: absolute;
        bottom: 10px;
        right: 10px;
        width: 30px;
        height: 30px;
        cursor: pointer;
        background-color: gray;
    }

    .messageCard {
        display: flex;
        flex-flow: row;
        justify-content: left;
        gap: 3px;
        flex-wrap: wrap;
        overflow-x: hidden;
    }

    .messageCard.panika {
        flex-wrap: nowrap;
    }

    .actor {
        text-overflow: ellipsis;
        max-width: 90px;
        overflow: hidden;
        display: flex;
        max-height: 19px;
        display: inline-block;
        align-items: flex-start;
        white-space: nowrap;
    }

    .startScroll {
        position: fixed;
        bottom: 50px;
        right: 100px;
        background-color: rgb(46, 27, 51);
        z-index: 1;
    }

    .podskazkaLoga {
        font-size: 16px;
        text-shadow: 0 0 3px black;
        color: #cecac1;
        cursor: pointer;
    }

    @media screen and (max-width: 1200px) {
        .bodyLog {
            position: relative;
            height: auto;
            width: auto;
            bottom: 0px;
            height: auto;
        }
    }
</style>
