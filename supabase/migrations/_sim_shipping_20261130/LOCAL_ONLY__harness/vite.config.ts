// ⚠ LOCAL_ONLY — 하네스 전용 설정. 실행: npx vite --config <이 파일> (포트 5199)
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'
const here = __dirname
export default defineConfig({
  root: here,
  plugins: [react()],
  css: { postcss: path.resolve(here, '../../../..') },
  resolve: { alias: [
    { find: /^\.\.\/lib\/shippingApi$/, replacement: path.resolve(here, 'mockApi.ts') },
    { find: /^\.\.\/hooks\/useAuth$/, replacement: path.resolve(here, 'mockAuth.ts') },
  ] },
  server: { port: 5199, strictPort: true, fs: { allow: [path.resolve(here, '../../../..')] } },
})
