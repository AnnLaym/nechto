<template>
    <div class="host-menu">
        <div class="host-menu-row">
            <div v-for="(button, index) of buttons" :key="index" class="host-menu-buttons">
                <template v-if="button.icon.endsWith('.svg')">
                    <img :src="button.icon" class="button-icon" :title="button.title" @click="button.onClick" />
                </template>
                <template v-else>
                    <MaterialIcon :icon="button.icon" button :active="button.active" :title="button.title" @click="button.onClick" />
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
    /* Меню хоста прижато к правому нижнему углу поверх стола и журнала. */
    .host-menu {
        position: fixed;
        right: 0;
        bottom: 0;
        z-index: 200;
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
        padding: 0.5rem;
        background-color: var(--surface-card);
    }

    .host-menu-row,
    .host-menu-buttons {
        position: relative;
        z-index: 5;
        display: flex;
        gap: 0.5rem;
    }

    /* Кнопки выстроены от правого края. */
    .host-menu-row {
        justify-content: flex-end;
    }

    /* Кнопка со своим значком-картинкой. Переключатели кликают подряд туда-сюда, и картинка при этом
       выделялась мышью — выделение выключено. */
    .button-icon {
        width: 24px;
        height: 24px;
        cursor: pointer;
        user-select: none;
        filter: invert(1);
    }

    .button-icon:hover {
        background-color: var(--primary-color);
        color: var(--primary-color-text);
        filter: invert(0);
    }

    /* Узкий экран: меню стоит в общем потоке под рукой, а не поверх неё; кнопки, не поместившиеся в ряд, переносятся. */
    @media screen and (max-width: 900px) {
        .host-menu {
            position: static;
        }

        .host-menu-row {
            flex-wrap: wrap;
        }
    }

    /* Телефон: кнопки почти вплотную — на экране от 375 px все помещаются в один ряд, на более узком переносятся. */
    @media screen and (max-width: 600px) {
        .host-menu {
            padding: 4px;
        }

        .host-menu-row {
            gap: 2px;
        }
    }
</style>
