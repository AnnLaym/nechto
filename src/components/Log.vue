<template>
    <div ref="body" class="log" @scroll="handleScroll()">
        <div v-if="scrolledUp" class="resume-scroll" @click="resumeScroll()">лог на паузе</div>
        <div v-for="(message, index) in state.gameLog" :key="index" class="message">
            <!-- Обычная запись: кто и что сделал, либо начало партии или хода. Игрок, вставший из-за стола, назван цветом -->
            <span v-if="(message.action || message.card) && !message.panika" class="entry">
                <LogActor :user="message.actors?.[0]" :color="message.actorColors?.[0]" />
                <span>{{ entryText(message) }}</span>
                <span v-if="message.action === 'start-game'">{{ getActionLog(message.nechto ? 's-nechto' : 'bez-nechto') }}</span>
                <LogActor :user="message.actors?.[1]" :color="message.actorColors?.[1]" :form="getLogTargetForm(message)" />
                <span v-if="message.card" class="entry-card">
                    <Card :in-log="true" :card="message.card" />
                </span>
            </span>
            <span v-if="message.card && message.panika" class="entry panic" :style="{ color: '#C71585' }">
                {{ getButtonLabel('panika') }}&nbsp;
                <Card :in-log="true" :card="message.card" />
            </span>
            <span v-if="message.smetKrinj" class="entry">
                <LogActor :user="message.actors?.[0]" :color="message.actorColors?.[0]" />
                {{ getActionLog('smertKring') }}
            </span>
        </div>
    </div>
</template>

<script lang="ts" setup>
    import { computed, nextTick, ref, watch } from 'vue'
    import { getActionLog, getButtonLabel, getCardLog, getLogTargetForm } from '../log'
    import { useNechtoState } from '../service'
    import Card from './Card.vue'
    import LogActor from './LogActor.vue'

    const body = ref<HTMLElement>()
    const scrolledUp = ref(false)
    const atBottom = computed(() => !scrolledUp.value)
    let lastScroll = 0
    const state = useNechtoState()
    // Текст записи: действие — своими словами, карта — своим глаголом. «Динамит» — исключение:
    // у броска есть сторона, по часовой стрелке или против, и в журнале она вместо имени цели.
    const entryText = (message: (typeof state.value.gameLog)[number]) => {
        if (message.side) return getActionLog(message.side === 'left' ? 'throw-left' : 'throw-right')
        if (message.card) return getCardLog(message.card.id)
        return message.action ? getActionLog(message.action) : ''
    }
    const resumeScroll = () => {
        scrollBottom()
        scrolledUp.value = false
    }
    const handleScroll = () => {
        if (body.value!.scrollTop < lastScroll && body.value!.scrollTop > 0) {
            scrolledUp.value = true
        }
        lastScroll = body.value!.scrollTop
    }
    const scrollBottom = () => {
        body.value!.scrollTop = body.value!.scrollHeight
    }
    watch(state, async () => {
        if (atBottom.value && body.value) {
            await nextTick()
            scrollBottom()
        }
    })
</script>

<style scoped>
    .log {
        position: fixed;
        height: 300px;
        width: 320px;
        bottom: 0px;
        padding: 10px;
        margin-bottom: 50px;
        font-family: 'Montserrat';
        z-index: 100;
        overflow-y: auto;
        -webkit-mask-image: none;
    }

    .entry {
        display: flex;
        flex-flow: row;
        justify-content: left;
        gap: 3px;
        flex-wrap: wrap;
        overflow-x: hidden;
    }

    .entry.panic {
        flex-wrap: nowrap;
    }

    .resume-scroll {
        position: fixed;
        bottom: 50px;
        right: 100px;
        background-color: rgb(46, 27, 51);
        z-index: 1;
    }

    .entry-card {
        font-size: 16px;
        cursor: pointer;
    }

    @media screen and (max-width: 1200px) {
        .log {
            position: relative;
            height: auto;
            width: auto;
            bottom: 0px;
        }
    }

    /* Узкий экран: журнал занимает остаток панели и прокручивается внутри, а не растягивает экран. */
    @media screen and (max-width: 900px) {
        .log {
            flex: 1;
            min-height: 0;
        }
    }
</style>
