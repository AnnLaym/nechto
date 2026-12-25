<template>
    <div v-if="state.zarajennie?.includes(state.userSlot!) && !dismissed" class="notice" @click="dismiss()">
        {{ getButtonLabel('infectedNotice') }}
    </div>
</template>
<script lang="ts" setup>
    import { ref } from 'vue'
    import { getButtonLabel } from '../log'
    import { useNechtoState } from '../service'

    const state = useNechtoState()
    const dismissed = ref(false)

    function dismiss() {
        dismissed.value = true
    }
</script>

<style scoped>
    .notice {
        font-size: 20px;
        background-color: rgba(0, 0, 0, 0.8);
        color: white;
        z-index: 10000;
        position: absolute;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        padding: 10px 20px;
        border-radius: 8px;
        max-width: 80%;
        text-align: center;
        white-space: nowrap;
    }
</style>
