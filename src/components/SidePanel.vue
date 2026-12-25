<template>
    <div class="side-panel" :style="{ height: isLogCollapsed ? '168px' : '450px' }">
        <TurnHint />
        <button class="log-toggle" :title="getButtonLabel(isLogCollapsed ? 'expandLog' : 'collapseLog')" @click="isLogCollapsed = !isLogCollapsed">
            {{ isLogCollapsed ? '▲' : '▼' }}
        </button>
        <Log v-if="!isLogCollapsed" />
    </div>
</template>

<script lang="ts" setup>
    import { ref } from 'vue'
    import { getButtonLabel } from '../log'
    import Log from './Log.vue'
    import TurnHint from './TurnHint.vue'

    const isLogCollapsed = ref(false)
</script>

<style scoped>
    .side-panel {
        position: fixed;
        right: 0;
        height: 450px;
        width: 300px;
        bottom: 0;
        background-color: rgba(0, 0, 0, 0.498);
        z-index: 200;
    }

    .log-toggle {
        position: absolute;
        bottom: 60px;
        right: 10px;
        z-index: 300;
        cursor: pointer;
        border: none;
        padding: 5px 10px;
        border-radius: 4px;
    }

    @media screen and (max-width: 1115px) and (min-height: 700px) {
        .side-panel {
            position: relative;
            width: 100%;
            flex: 1;
            overflow: hidden;
            display: flex;
            flex-flow: column;
        }
    }
</style>
