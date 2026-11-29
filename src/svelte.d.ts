// Deklarasi minimal untuk komponen Svelte saat `tsc` memeriksa test TS/TSX.
declare module '*.svelte' {
  import type { Component } from 'svelte'
  const component: Component<any, any, any>
  export const PAYROLL_VIEWS: Array<[string, string, string]>
  export const REVENUE_VIEWS: Array<[string, string, string]>
  export const EXPENDITURE_VIEWS: Array<[string, string, string]>
  export default component
}
