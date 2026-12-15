import { describe, expect, it } from 'bun:test'
import {
  ACTIVE_ORDER_STATUSES,
  MENU_CATEGORIES,
  ORDER_TYPES,
  PAYMENT_METHODS,
  buildOrderItems,
  cashAccountCodeFor,
  grandTotal,
  lineTotal,
  orderTotal
} from './revenue-domain'

describe('total baris pesanan', () => {
  it('menghitung qty × harga satuan dengan pembulatan rupiah', () => {
    expect(lineTotal(2, 45_000)).toBe(90_000)
    expect(lineTotal(3, 28_500)).toBe(85_500)
    expect(lineTotal(1, 0)).toBe(0)
  })

  it('menolak jumlah dan harga yang tidak wajar', () => {
    expect(() => lineTotal(0, 45_000)).toThrow('Jumlah dan harga satuan harus angka')
    expect(() => lineTotal(2, -1)).toThrow('Jumlah dan harga satuan harus angka')
    expect(() => lineTotal(Number.NaN, 45_000)).toThrow('Jumlah dan harga satuan harus angka')
    expect(() => lineTotal(1.5, 10_000)).toThrow('bilangan bulat 1 sampai 99')
    expect(() => lineTotal(100, 10_000)).toThrow('bilangan bulat 1 sampai 99')
  })
})

describe('baris pesanan dari menu', () => {
  it('membangun item pesanan dan menjumlahkan totalnya', () => {
    const items = buildOrderItems([
      { menu_item_id: 1, name: 'Butterplain Saltbread', unit_price: 15_000, qty: 2 },
      { menu_item_id: 7, name: 'Miruku Ube', unit_price: 19_000, qty: 1 }
    ])
    expect(items).toHaveLength(2)
    expect(items[0].line_total).toBe(30_000)
    expect(items[1].description).toBe('Miruku Ube')
    expect(orderTotal(items)).toBe(49_000)
  })

  it('menggabungkan item menu yang sama', () => {
    const items = buildOrderItems([
      { menu_item_id: 1, name: 'Butterplain Saltbread', unit_price: 15_000, qty: 1 },
      { menu_item_id: 1, name: 'Butterplain Saltbread', unit_price: 15_000, qty: 2 }
    ])
    expect(items).toHaveLength(1)
    expect(items[0].qty).toBe(3)
    expect(items[0].line_total).toBe(45_000)
  })

  it('menolak pesanan tanpa item, tanpa nama menu, atau menu tidak valid', () => {
    expect(() => buildOrderItems([])).toThrow('sedikitnya satu item menu')
    expect(() =>
      buildOrderItems([{ menu_item_id: 1, name: '  ', unit_price: 10_000, qty: 1 }])
    ).toThrow('nama menu')
    expect(() =>
      buildOrderItems([{ menu_item_id: 0, name: 'Menu', unit_price: 10_000, qty: 1 }])
    ).toThrow('menu yang valid')
  })
})

describe('total tagihan dan akun kas', () => {
  it('menambahkan harga layanan maid privat ke total menu', () => {
    expect(grandTotal(49_000, 140_000)).toBe(189_000)
    expect(grandTotal(49_000, 0)).toBe(49_000)
    expect(grandTotal(49_000, 140_000, 50_000)).toBe(239_000)
  })

  it('memetakan metode pembayaran ke akun kas', () => {
    expect(cashAccountCodeFor('TUNAI')).toBe('1120')
    expect(cashAccountCodeFor('QRIS')).toBe('1110')
    expect(cashAccountCodeFor('DEBIT')).toBe('1110')
  })
})

describe('katalog siklus pendapatan', () => {
  it('menyediakan kategori menu, jenis pesanan, dan metode pembayaran', () => {
    expect(MENU_CATEGORIES).toEqual(['SALTBREAD', 'MINUMAN'])
    expect(ORDER_TYPES).toEqual(['DINE_IN', 'TAKE_AWAY'])
    expect(PAYMENT_METHODS).toEqual(['TUNAI', 'QRIS', 'DEBIT'])
  })

  it('menandai status yang masih memakai meja privasi dan maid', () => {
    expect(ACTIVE_ORDER_STATUSES).toEqual(['MENUNGGU', 'DITUGASKAN', 'DILAYANI'])
    expect(ACTIVE_ORDER_STATUSES).not.toContain('SELESAI')
    expect(ACTIVE_ORDER_STATUSES).not.toContain('DIBAYAR')
  })
})
