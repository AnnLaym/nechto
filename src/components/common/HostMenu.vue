<template>
    <div class="fixed bottom-0 right-0 wrap bg-panel p-2 surface-card flex flex-column gap-2 hui">
        <div class="flex gap-2 justify-content-end">
            <div v-for="(button, index) of buttons" :key="index" class="hidden-part flex gap-2">
                <template v-if="button.icon.endsWith('.svg')">
                    <img :src="button.icon" class="button-icon" :title="button.title" @click="button.onClick" />
                </template>
                <template v-else>
                    <MaterialIcon :icon="button.icon" button :title="button.title" @click="button.onClick" />
                </template>
            </div>
            <MaterialIcon icon="settings" />
        </div>
    </div>
</template>

<script lang="ts" setup>
    import { HostMenuButton } from './host-menu'
    import MaterialIcon from './MaterialIcon.vue'

    defineProps<{
        buttons?: HostMenuButton[]
    }>()
</script>

<style scoped>
    .wrap:hover .hidden-part {
        display: block;
    }

    .hidden-part {
        flex-flow: row;
    }

    .hui {
        z-index: 200;
    }
</style>
