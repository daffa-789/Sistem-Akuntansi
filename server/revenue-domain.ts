// Perhitungan murni Siklus Pendapatan Flaekis (BAB V.pptx bagian B).
//
// Tanpa akses DB/HTTP: dipakai bersama oleh routes/revenue.ts dan test.
// Alur: pesanan kasir -> tugaskan maid -> konfirmasi maid masuk -> layanan
// selesai (meja privasi otomatis tersedia) -> bayar (jurnal pendapatan).
import { AppError } from './errors'
import { roundMoney } from './domain'

export type MenuCategory = 'SALTBREAD' | 'MINUMAN'
export type OrderType = 'DINE_IN' | 'TAKE_AWAY'
export type PaymentMethod = 'TUNAI' | 'QRIS' | 'DEBIT'
export type OrderStatus =
  | 'MENUNGGU'
  | 'DITUGASKAN'
  | 'DILAYANI'
  | 'SELESAI'
  | 'DIBAYAR'
  | 'DIBATALKAN'

export const MENU_CATEGORIES: MenuCategory[] = ['SALTBREAD', 'MINUMAN']
export const ORDER_TYPES: OrderType[] = ['DINE_IN', 'TAKE_AWAY']
export const PAYMENT_METHODS: PaymentMethod[] = ['TUNAI', 'QRIS', 'DEBIT']

/** Status yang masih memegang meja privasi / maid. */
export const ACTIVE_ORDER_STATUSES: OrderStatus[] = ['MENUNGGU', 'DITUGASKAN', 'DILAYANI']

export interface OrderItemInput {
  menu_item_id: number
  name: string
  unit_price: number
  qty: number
}

export interface OrderItemCalculated {
  menu_item_id: number
  description: string
  qty: number
  unit_price: number
  line_total: number
}

/** Total satu baris pesanan: qty × harga, dibulatkan ke rupiah. */
export function lineTotal(qty: number, unitPrice: number): number {
  if (!Number.isFinite(qty) || !Number.isFinite(unitPrice) || qty <= 0 || unitPrice < 0) {
    throw AppError.badRequest('Jumlah dan harga satuan harus angka, jumlah > 0, harga >= 0.')
  }
  if (!Number.isInteger(qty) || qty > 99) {
    throw AppError.badRequest('Jumlah item harus bilangan bulat 1 sampai 99.')
  }
  return roundMoney(qty * unitPrice)
}

/** Normalisasi baris pesanan dari menu: deskripsi & harga diambil dari data menu. */
export function buildOrderItems(items: OrderItemInput[]): OrderItemCalculated[] {
  if (!Array.isArray(items) || items.length === 0) {
    throw AppError.badRequest('Pesanan harus memiliki sedikitnya satu item menu.')
  }
  const merged = new Map<number, OrderItemCalculated>()
  for (const item of items) {
    const menuId = Number(item.menu_item_id)
    if (!Number.isInteger(menuId) || menuId <= 0) {
      throw AppError.badRequest('Item pesanan harus merujuk pada menu yang valid.')
    }
    const qty = Number(item.qty)
    const description = String(item.name ?? '').trim()
    if (!description) throw AppError.badRequest('Setiap item pesanan wajib memiliki nama menu.')
    const existing = merged.get(menuId)
    if (existing) {
      existing.qty += qty
      existing.line_total = lineTotal(existing.qty, existing.unit_price)
    } else {
      const unitPrice = roundMoney(Number(item.unit_price))
      merged.set(menuId, {
        menu_item_id: menuId,
        description,
        qty,
        unit_price: unitPrice,
        line_total: lineTotal(qty, unitPrice)
      })
    }
  }
  return [...merged.values()]
}

/** Total menu = penjumlahan total baris. */
export function orderTotal(items: OrderItemCalculated[]): number {
  return roundMoney(items.reduce((sum, item) => sum + item.line_total, 0))
}

/** Total tagihan = total menu + harga layanan maid privat + tambahan cheki. */
export function grandTotal(menuSubtotal: number, servicePrice: number, chekiPrice = 0): number {
  return roundMoney(Number(menuSubtotal || 0) + Number(servicePrice || 0) + Number(chekiPrice || 0))
}

/**
 * Akun kas yang didebit saat pembayaran:
 * TUNAI -> Kas di Tangan (1120), QRIS/DEBIT -> Kas di Bank (1110).
 */
export function cashAccountCodeFor(method: string): string {
  return method === 'TUNAI' ? '1120' : '1110'
}
