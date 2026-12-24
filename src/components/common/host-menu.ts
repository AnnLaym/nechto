// Кнопка нижнего меню комнаты.
export interface HostMenuButton {
    icon: string
    onClick: () => void
    // Подсказка при наведении.
    title?: string
}
