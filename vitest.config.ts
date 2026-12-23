import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vitest/config'

// Настройка только для тестов экрана. Сборка игры по-прежнему читает vite.config.ts.
export default defineConfig({
    plugins: [vue()],
    test: {
        environment: 'happy-dom',
        setupFiles: ['./test/client/kit/setup.ts'],
        include: ['test/client/**/*.test.ts'],
        // открытие настоящего интерфейса и сквозные тесты с таймерами небыстрые, особенно когда файлы идут параллельно
        testTimeout: 60000,
        hookTimeout: 30000,
    },
})
