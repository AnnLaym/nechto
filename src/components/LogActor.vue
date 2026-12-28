<template>
    <span v-if="shown" class="actor" :style="slot >= 0 ? { color: `var(--slot-color-${slot})` } : undefined">{{ name }}</span>
</template>

<script lang="ts" setup>
    import { computed } from 'vue'
    import { getSeatColorName } from '../log'
    import { NameForm, playerName, playerColorSlot, Slot, User } from '../service'

    const props = defineProps<{
        user?: User
        // Цвет пустого места из записи журнала: игрок встал из-за стола, а его место ходит — вместо имени запись
        // называет его цветом. Записан в момент записи: после смены мест строка журнала не перекрашивается.
        color?: Slot | null
        // Падеж названия цвета — по глаголу записи. Имени игрока не нужен: ник не склоняется.
        form?: NameForm
    }>()
    // Актёра нет (у записи нет цели) — метка не печатается вовсе, иначе пустая метка раздвинет строку журнала.
    const shown = computed(() => Boolean(props.user) || (props.color !== undefined && props.color !== null))
    // Цвет имени — цвет игрока, как у его плашки за столом (playerColorSlot): после пересадки и после того, как игрок
    // встал из-за стола, имя остаётся своего цвета. Пока партия не началась, имя берёт цвет места, где сидит сейчас.
    const slot = computed(() => (props.user ? playerColorSlot(props.user) : props.color ?? -1))
    const name = computed(() => (props.user ? playerName(props.user) : getSeatColorName(props.color ?? -1, props.form)))
</script>

<style scoped>
    .actor {
        text-overflow: ellipsis;
        max-width: 90px;
        overflow: hidden;
        max-height: 19px;
        display: inline-block;
        align-items: flex-start;
        white-space: nowrap;
    }
</style>
