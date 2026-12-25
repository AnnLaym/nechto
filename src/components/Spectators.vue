<template>
    <div class="section">
        <!-- Пока стол не закреплён, клик по списку сажает игрока в зрители; при закреплённом столе список только показывается -->
        <div
            v-if="!state.teamsLocked || state.spectators.length"
            class="speki"
            :title="state.teamsLocked ? undefined : getButtonLabel('joinSpectators')"
            @click="join()">
            <span class="spek">{{ getButtonLabel('spectators') }}</span>
            <span v-for="spectator in state.spectators" :key="spectator" class="spek">{{ playerName(spectator) }}</span>
        </div>
    </div>
</template>

<script lang="ts" setup>
    import { getButtonLabel } from '../log'
    import { playerName, useNechtoService, useNechtoState } from '../service'

    const service = useNechtoService()
    const state = useNechtoState()

    function join() {
        if (!state.value.teamsLocked) service.spectatorsJoin()
    }
</script>

<style scoped>
    .spek {
        padding-left: 3px;
    }
    .speki {
        display: inline-block;
        height: 28px;
        padding: 4px 6px;
        cursor: pointer;
        justify-content: center;
        background: var(--surface-card);
        user-select: none;
        white-space: nowrap;
        font-size: 16px;
        box-shadow: none;
    }

    .section {
        text-align: center;
        position: fixed;
        right: 0;
        top: 0;
        gap: 10px;
    }
</style>
