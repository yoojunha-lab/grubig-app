import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{js,jsx}'],
    extends: [
      js.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
      parserOptions: {
        ecmaVersion: 'latest',
        ecmaFeatures: { jsx: true },
        sourceType: 'module',
      },
    },
    rules: {
      // 대문자로 시작하는 식별자(React 컴포넌트·상수)는 JSX 전용 사용/컴포넌트 prop이어도 미사용 오탐하지 않도록 무시
      // (vars=import·선언, args=구조분해 prop 파라미터 — 예: props로 받은 <DesignSheetPage/>)
      'no-unused-vars': ['error', { varsIgnorePattern: '^[A-Z_]', argsIgnorePattern: '^[A-Z_]' }],
      // 화면 글자 자리에 적은 코드 설명글 — 그대로 화면에 찍힘 (2026-12-30 실제로 있었음). JSX 안에서는 {/* … */} 로
      'no-restricted-syntax': ['error', {
        selector: 'JSXText[value=/(^|\\s)(\\u002F\\u002F|\\u002F\\*)/]',
        message: '코드 설명글이 화면에 그대로 보여요. {/* … */} 로 감싸 주세요.',
      }],
    },
  },
])
