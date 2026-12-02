// ⚠ LOCAL_ONLY — 운영 반영 파일 아님. ShippingPage 를 가짜 API·가짜 로그인으로 띄우는 화면 확인용 하네스
import React from 'react'
import { createRoot } from 'react-dom/client'
import '../../../../src/index.css'
import ShippingPage from '../../../../src/pages/ShippingPage'
import { shippingExcelRow } from '../../../../src/utils/shippingExcel'
import { SHIPPING_EXCEL, shippingErrorMessage } from '../../../../src/data/shipping'
import { __rows } from './mockApi'
;(window as any).__errMsg = shippingErrorMessage   // [2026-12-02] 서버 오류 코드 → 안내 문구 확인용
;(window as any).__rows = __rows
;(window as any).__excel = () => ({ headers: SHIPPING_EXCEL.headers, widths: SHIPPING_EXCEL.widths.length, rows: __rows().map(shippingExcelRow) })
createRoot(document.getElementById('root')!).render(<ShippingPage />)
