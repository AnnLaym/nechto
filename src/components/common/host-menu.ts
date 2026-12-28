// Кнопка нижнего меню комнаты.
export interface HostMenuButton {
    icon: string
    onClick: () => void
    // Подсказка при наведении.
    title?: string
    // Включённое состояние кнопки-значка: она остаётся подсвеченной, пока состояние не снимут.
    active?: boolean
}
