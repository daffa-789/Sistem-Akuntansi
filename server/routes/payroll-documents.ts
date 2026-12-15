// Dokumen periode & pengendalian (BAB V-E).
import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { AppError } from '../errors'
import { localTimestamp } from '../lib/format'
import { intParam, readJson, strField } from '../http/router'
import type { AppState } from '../http/router'
import { createPayrollHelpers, type AnyRow, type Handler, MAX_DOCUMENT_BYTES, DOCUMENT_MIME, isValidDate, PAYROLL_DOCUMENT_TYPES, numField } from './payroll-shared'

export function payrollDocumentRoutes(state: AppState): Array<[string, string, Handler]> {
  const db = state.db.connection
  const companyId = state.config.companyId
  const { actorOf, assertMaster, audit, documentOf, documentDir, storedDocumentPath, removeStoredFile, fileInfo, periodOf, activeEmployeesOf, periodTotals, accruedNetTotal } = createPayrollHelpers(state)

  return [
    ['GET', '/api/payroll/periods/:id/documents', (ctx) => {
      const period = periodOf(intParam(ctx, 'id'))
      const existing = db
        .query('SELECT * FROM payroll_documents WHERE company_id = ? AND period_id = ?')
        .all(companyId, period.id) as AnyRow[]
      const byType = new Map(existing.map((row) => [String(row.doc_type), row]))
      return Response.json({
        period,
        documents: PAYROLL_DOCUMENT_TYPES.map(([type, label, description], index) => ({
          doc_type: type,
          label,
          description,
          order: index + 1,
          ...(byType.get(type) || {
            id: null, reference_no: '', doc_date: null, title: '', status: 'DRAFT', note: null,
            file_name: null, file_original: null, file_size: 0, mime_type: null, uploaded_at: null
          }),
          ...fileInfo(byType.get(type) || {})
        }))
      })
    }],

    ['POST', '/api/payroll/periods/:id/documents', async (ctx) => {
      assertMaster(ctx, 'Dokumen penggajian dikelola oleh administrator atau kasir.')
      const period = periodOf(intParam(ctx, 'id'))
      if (period.status === 'PAID') throw AppError.badRequest('Periode sudah dibayar; dokumen tidak dapat diubah.')
      const body = await readJson(ctx.req)
      const docType = strField(body, 'doc_type')
      const known = PAYROLL_DOCUMENT_TYPES.find(([type]) => type === docType)
      if (!known) throw AppError.badRequest('Jenis dokumen tidak dikenal.')
      const docDate = strField(body, 'doc_date')
      if (docDate && !isValidDate(docDate)) throw AppError.badRequest('Tanggal dokumen tidak valid.')
      const status = strField(body, 'status') || 'DRAFT'
      if (!['DRAFT', 'VERIFIED'].includes(status)) throw AppError.badRequest('Status dokumen tidak dikenal.')
      const info = db.run(
        `INSERT INTO payroll_documents
          (company_id, period_id, doc_type, reference_no, doc_date, title, status, note, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now','localtime'), datetime('now','localtime'))
         ON CONFLICT(company_id, period_id, doc_type) DO UPDATE SET
           reference_no = excluded.reference_no, doc_date = excluded.doc_date,
           title = excluded.title, status = excluded.status, note = excluded.note,
           updated_at = datetime('now','localtime')`,
        [
          companyId, period.id, docType, strField(body, 'reference_no'), docDate || null,
          strField(body, 'title') || known[1], status, strField(body, 'note') || null
        ]
      )
      audit(ctx, 'PAYROLL_DOCUMENT', period.id, 'UPSERTED', { period: period.period, docType, status })
      return Response.json({ id: Number(info.lastInsertRowid) }, { status: 201 })
    }],

    ['DELETE', '/api/payroll/documents/:id', (ctx) => {
      assertMaster(ctx, 'Dokumen penggajian dikelola oleh administrator atau kasir.')
      const id = intParam(ctx, 'id')
      const row = documentOf(id)
      const period = periodOf(Number(row.period_id))
      if (period.status === 'PAID') throw AppError.badRequest('Periode sudah dibayar; dokumen tidak dapat dihapus.')
      removeStoredFile(row)
      db.run('DELETE FROM payroll_documents WHERE id = ? AND company_id = ?', [id, companyId])
      audit(ctx, 'PAYROLL_DOCUMENT', id, 'DELETED', { docType: row.doc_type })
      return Response.json({ ok: true })
    }],

    ['POST', '/api/payroll/documents/:id/file', async (ctx) => {
      assertMaster(ctx, 'Berkas dokumen penggajian dikelola oleh administrator atau kasir.')
      const id = intParam(ctx, 'id')
      const row = documentOf(id)
      const period = periodOf(Number(row.period_id))
      if (period.status === 'PAID') throw AppError.badRequest('Periode sudah dibayar; dokumen tidak dapat diubah.')

      const form = await ctx.req.formData().catch(() => null)
      const file = form?.get('file')
      if (!file || typeof file === 'string' || typeof file.arrayBuffer !== 'function') {
        throw AppError.badRequest('Pilih berkas dokumen terlebih dahulu.')
      }
      if (file.size === 0) throw AppError.badRequest('Berkas dokumen kosong.')
      if (file.size > MAX_DOCUMENT_BYTES) {
        throw AppError.badRequest('Ukuran berkas maksimal 10 MB.')
      }
      const original = path.basename(String(file.name || 'dokumen')).replace(/[\r\n"]/g, '')
      const ext = path.extname(original).toLowerCase()
      const mime = DOCUMENT_MIME[ext]
      if (!mime) {
        throw AppError.badRequest('Jenis berkas tidak didukung. Gunakan PDF, gambar, Word, Excel, CSV, atau TXT.')
      }

      const stored = `${randomUUID()}${ext}`
      const dir = documentDir(Number(row.period_id))
      fs.mkdirSync(dir, { recursive: true })
      const bytes = Buffer.from(await file.arrayBuffer())
      fs.writeFileSync(path.join(dir, stored), bytes)
      try {
        db.run(
          `UPDATE payroll_documents SET file_name = ?, file_original = ?, file_size = ?,
           mime_type = ?, uploaded_at = ?, updated_at = datetime('now','localtime')
           WHERE id = ? AND company_id = ?`,
          [stored, original || 'dokumen', bytes.length, mime, localTimestamp(), id, companyId]
        )
      } catch (err) {
        fs.rmSync(path.join(dir, stored), { force: true })
        throw err
      }
      // Berkas lama dihapus setelah metadata baru tersimpan.
      removeStoredFile(row)
      audit(ctx, 'PAYROLL_DOCUMENT', id, 'FILE_UPLOADED', {
        period: period.period, docType: row.doc_type, bytes: bytes.length
      })
      return Response.json({ ok: true, file: fileInfo(documentOf(id)) })
    }],

    ['GET', '/api/payroll/documents/:id/file', (ctx) => {
      const row = documentOf(intParam(ctx, 'id'))
      if (!row.file_name) throw AppError.notFound('Dokumen ini belum memiliki berkas terunggah.')
      const target = storedDocumentPath(row)
      if (!fs.existsSync(target)) throw AppError.notFound('Berkas dokumen tidak ditemukan pada penyimpanan.')
      const mime = String(row.mime_type || 'application/octet-stream')
      const inline = ctx.query.get('inline') === '1' && /^(application\/pdf|image\/)/.test(mime)
      const safeName = String(row.file_original || 'dokumen').replace(/[\r\n"]/g, '')
      const disposition = `${inline ? 'inline' : 'attachment'}; filename="document"; filename*=UTF-8''${encodeURIComponent(safeName)}`
      return new Response(Bun.file(target), {
        headers: {
          'Content-Type': mime,
          'Content-Disposition': disposition,
          'Cache-Control': 'no-store'
        }
      })
    }],

    ['DELETE', '/api/payroll/documents/:id/file', (ctx) => {
      assertMaster(ctx, 'Berkas dokumen penggajian dikelola oleh administrator atau kasir.')
      const id = intParam(ctx, 'id')
      const row = documentOf(id)
      const period = periodOf(Number(row.period_id))
      if (period.status === 'PAID') throw AppError.badRequest('Periode sudah dibayar; dokumen tidak dapat diubah.')
      removeStoredFile(row)
      db.run(
        `UPDATE payroll_documents SET file_name = NULL, file_original = NULL, file_size = 0,
         mime_type = NULL, uploaded_at = NULL, updated_at = datetime('now','localtime')
         WHERE id = ? AND company_id = ?`,
        [id, companyId]
      )
      audit(ctx, 'PAYROLL_DOCUMENT', id, 'FILE_REMOVED', { period: period.period, docType: row.doc_type })
      return Response.json({ ok: true })
    }],

    ['GET', '/api/payroll/periods/:id/controls', (ctx) => {
      const period = periodOf(intParam(ctx, 'id'))
      const checks = db
        .query('SELECT * FROM payroll_control_checks WHERE company_id = ? AND period_id = ? ORDER BY kind')
        .all(companyId, period.id) as AnyRow[]
      const totals = periodTotals(period.id)
      return Response.json({
        period,
        checks,
        suggested: {
          payeeCount: activeEmployeesOf(period).length,
          calculatedCount: Number(totals.employees),
          // Rekonsiliasi bank memakai rupiah bulat: transfer bank tidak memakai sen,
          // sedangkan perhitungan gaji menyimpan dua desimal.
          netTotal: Math.round(Number(totals.net)),
          accountingTotal: Math.round(accruedNetTotal(period))
        }
      })
    }],

    ['POST', '/api/payroll/periods/:id/controls', async (ctx) => {
      const period = periodOf(intParam(ctx, 'id'))
      if (period.status !== 'APPROVED') {
        throw AppError.badRequest('Verifikasi dan rekonsiliasi dilakukan setelah periode disetujui.')
      }
      const body = await readJson(ctx.req)
      const kind = strField(body, 'kind').toUpperCase()
      if (!['PAYEE_VERIFICATION', 'RECONCILIATION'].includes(kind)) {
        throw AppError.badRequest('Jenis pengendalian tidak dikenal.')
      }
      const totals = periodTotals(period.id)
      const employees = activeEmployeesOf(period)
      const note = strField(body, 'note')
      const role = actorOf(ctx).role
      if (kind === 'PAYEE_VERIFICATION' && !['ADMIN', 'SDM', 'PENGGAJIAN'].includes(role)) {
        throw AppError.badRequest('Verifikasi penerima harus dilakukan SDM atau bagian penggajian.')
      }
      if (kind === 'RECONCILIATION' && !['ADMIN', 'AKUNTANSI', 'KEUANGAN'].includes(role)) {
        throw AppError.badRequest('Rekonsiliasi harus dilakukan akuntansi atau keuangan.')
      }
      let expected = 0
      let actual = 0
      let difference = 0
      let status = 'DONE'
      if (kind === 'PAYEE_VERIFICATION') {
        expected = employees.length
        actual = numField(body, 'verified_count')
        difference = actual - expected
        status = difference === 0 && Number(totals.employees) === expected ? 'OK' : 'MISMATCH'
      } else {
        expected = Math.round(Number(totals.net))
        actual = Math.round(numField(body, 'bank_total'))
        difference = actual - expected
        const accounting = Math.round(accruedNetTotal(period))
        status = difference === 0 && accounting === expected ? 'OK' : 'MISMATCH'
      }
      db.run(
        `INSERT INTO payroll_control_checks
          (company_id, period_id, kind, expected_value, actual_value, difference, status,
           operator_id, operator_role, checked_at, note)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(company_id, period_id, kind) DO UPDATE SET
           expected_value = excluded.expected_value, actual_value = excluded.actual_value,
           difference = excluded.difference, status = excluded.status,
           operator_id = excluded.operator_id, operator_role = excluded.operator_role,
           checked_at = excluded.checked_at, note = excluded.note`,
        [
          companyId, period.id, kind, expected, actual, difference, status,
          actorOf(ctx).id, role, localTimestamp(), note || null
        ]
      )
      audit(ctx, 'PAYROLL_CONTROL', period.id, kind, { status, expected, actual, difference, role })
      return Response.json({ ok: true, status, expected, actual, difference })
    }],

  ]
}
