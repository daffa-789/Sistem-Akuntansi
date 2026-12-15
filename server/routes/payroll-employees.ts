// Karyawan & permintaan perubahan data (BAB V-E).
import { AppError } from '../errors'
import { localTimestamp } from '../lib/format'
import { intParam, readJson, strField } from '../http/router'
import type { AppState } from '../http/router'
import { createPayrollHelpers, type AnyRow, type Handler, CHANGE_FIELDS, NULLABLE_CHANGE_FIELDS, PAYEE_CONTROL_FIELDS, changeValue, numField } from './payroll-shared'

export function payrollEmployeeRoutes(state: AppState): Array<[string, string, Handler]> {
  const db = state.db.connection
  const companyId = state.config.companyId
  const { actorOf, assertMaster, audit, employeeOf, assertChangeNotLocked, nextEmployeeCode, validateEmployee } = createPayrollHelpers(state)

  return [
    ['GET', '/api/payroll/employees', () => {
      const rows = db
        .query('SELECT * FROM payroll_employees WHERE company_id = ? ORDER BY employee_code')
        .all(companyId)
      return Response.json({ employees: rows })
    }],

    ['POST', '/api/payroll/employees', async (ctx) => {
      assertMaster(ctx, 'Data induk karyawan dikelola oleh administrator atau kasir.')
      const body = await readJson(ctx.req)
      validateEmployee(body)
      const department = strField(body, 'department')
      const position = strField(body, 'position')
      const code = strField(body, 'employee_code').toUpperCase() ||
        nextEmployeeCode(department, position)
      const info = db.run(
        `INSERT INTO payroll_employees
          (company_id, employee_code, name, department, position, employment_type, status, join_date, exit_date,
           bank_name, bank_account, basic_salary, fixed_allowance)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          companyId,
          code,
          strField(body, 'name'),
          department,
          position,
          strField(body, 'employment_type') || 'PKWTT',
          strField(body, 'status') || 'ACTIVE',
          strField(body, 'join_date'),
          strField(body, 'exit_date') || null,
          strField(body, 'bank_name') || null,
          strField(body, 'bank_account') || null,
          numField(body, 'basic_salary'),
          numField(body, 'fixed_allowance')
        ]
      )
      const id = Number(info.lastInsertRowid)
      audit(ctx, 'PAYROLL_EMPLOYEE', id, 'CREATED', { code })
      return Response.json({ id }, { status: 201 })
    }],

    ['PUT', '/api/payroll/employees/:id', (ctx) => {
      employeeOf(intParam(ctx, 'id'))
      throw AppError.badRequest(
        'Perubahan data karyawan harus diajukan melalui permintaan perubahan dan disetujui terlebih dahulu.'
      )
    }],

    ['DELETE', '/api/payroll/employees/:id', (ctx) => {
      employeeOf(intParam(ctx, 'id'))
      throw AppError.badRequest(
        'Nonaktifkan karyawan melalui permintaan perubahan status dan tanggal keluar yang disetujui.'
      )
    }],

    ['GET', '/api/payroll/change-requests', () => {
      const rows = db
        .query(
          `SELECT r.*, e.name AS employee_name, e.employee_code
           FROM payroll_change_requests r
           JOIN payroll_employees e ON e.id = r.employee_id
           WHERE r.company_id = ?
           ORDER BY CASE r.status WHEN 'PENDING' THEN 0 ELSE 1 END, r.created_at DESC, r.id DESC`
        )
        .all(companyId)
      return Response.json({ requests: rows })
    }],

    ['POST', '/api/payroll/change-requests', async (ctx) => {
      const body = await readJson(ctx.req)
      const employeeId = Number(body.employee_id)
      if (!Number.isInteger(employeeId)) throw AppError.badRequest('Karyawan tidak valid.')
      const employee = employeeOf(employeeId)
      const fieldName = strField(body, 'field_name')
      if (!CHANGE_FIELDS.has(fieldName)) throw AppError.badRequest('Field perubahan tidak dikenal.')
      const reason = strField(body, 'reason')
      if (!reason) throw AppError.badRequest('Alasan perubahan wajib diisi.')
      const value = changeValue(fieldName, body.new_value)
      if (value === null && !NULLABLE_CHANGE_FIELDS.has(fieldName)) {
        throw AppError.badRequest('Nilai baru tidak boleh kosong.')
      }
      const candidate = { ...employee, [fieldName]: value }
      if (fieldName === 'status' && value === 'INACTIVE' && !candidate.exit_date) {
        const pendingExit = db
          .query(
            `SELECT new_value FROM payroll_change_requests
             WHERE company_id = ? AND employee_id = ? AND field_name = 'exit_date' AND status = 'PENDING'`
          )
          .get(companyId, employeeId) as { new_value: string } | null
        if (pendingExit) candidate.exit_date = changeValue('exit_date', pendingExit.new_value)
      }
      validateEmployee(candidate, true)
      assertChangeNotLocked(employeeId, fieldName)
      const role = actorOf(ctx).role
      if (role !== 'SDM' && role !== 'ADMIN') {
        throw AppError.badRequest('Permintaan perubahan data karyawan harus diajukan oleh SDM.')
      }
      const duplicate = db
        .query(
          `SELECT id FROM payroll_change_requests
           WHERE company_id = ? AND employee_id = ? AND field_name = ? AND status = 'PENDING'`
        )
        .get(companyId, employeeId, fieldName)
      if (duplicate) throw AppError.badRequest('Perubahan field ini masih menunggu persetujuan.')
      const info = db.run(
        `INSERT INTO payroll_change_requests
          (company_id, employee_id, field_name, old_value, new_value, reason, requested_by_role)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [companyId, employeeId, fieldName, String(employee[fieldName] ?? ''), String(value ?? ''), reason, role]
      )
      const id = Number(info.lastInsertRowid)
      audit(ctx, 'PAYROLL_CHANGE_REQUEST', id, 'REQUESTED', { employeeId, fieldName, role })
      return Response.json({ id }, { status: 201 })
    }],

    ['POST', '/api/payroll/change-requests/:id/decide', async (ctx) => {
      const id = intParam(ctx, 'id')
      const row = db
        .query('SELECT * FROM payroll_change_requests WHERE id = ? AND company_id = ?')
        .get(id, companyId) as AnyRow | null
      if (!row) throw AppError.notFound('Permintaan perubahan tidak ditemukan.')
      if (row.status !== 'PENDING') throw AppError.badRequest('Permintaan perubahan sudah diputuskan.')
      const body = await readJson(ctx.req)
      const operatorRole = actorOf(ctx).role
      if (!['ADMIN', 'AKUNTANSI', 'SDM_MANAGER'].includes(operatorRole)) {
        throw AppError.badRequest('Peran penyetuju tidak berwenang memutuskan perubahan karyawan.')
      }
      const decision = strField(body, 'decision').toUpperCase()
      if (!['APPROVED', 'REJECTED'].includes(decision)) {
        throw AppError.badRequest('Keputusan harus APPROVED atau REJECTED.')
      }
      const note = strField(body, 'note')
      if (decision === 'APPROVED') {
        const field = String(row.field_name)
        if (!CHANGE_FIELDS.has(field)) throw AppError.badRequest('Field perubahan tidak dikenal.')
        const value = changeValue(field, row.new_value)
        validateEmployee({ ...employeeOf(Number(row.employee_id)), [field]: value }, true)
        assertChangeNotLocked(Number(row.employee_id), field)
        state.db.withTransaction(() => {
          db.run(
            `UPDATE payroll_employees SET ${field} = ?, updated_at = datetime('now','localtime')
             WHERE id = ? AND company_id = ?`,
            [value, row.employee_id, companyId]
          )
          if (PAYEE_CONTROL_FIELDS.has(field)) {
            db.run(
              `DELETE FROM payroll_control_checks
               WHERE company_id = ? AND period_id IN (
                 SELECT id FROM payroll_periods WHERE company_id = ? AND status = 'APPROVED'
               )`,
              [companyId, companyId]
            )
          }
          audit(ctx, 'PAYROLL_EMPLOYEE', Number(row.employee_id), 'UPDATED', { via: 'CHANGE_REQUEST', field, value })
          db.run(
            `UPDATE payroll_change_requests SET status = ?, decided_by = ?, decided_at = ?, decision_note = ?
             WHERE id = ? AND company_id = ?`,
            [decision, actorOf(ctx).id, localTimestamp(), note || null, id, companyId]
          )
          audit(ctx, 'PAYROLL_CHANGE_REQUEST', id, decision, { note, operatorRole })
        })
      } else {
        db.run(
          `UPDATE payroll_change_requests SET status = ?, decided_by = ?, decided_at = ?, decision_note = ?
           WHERE id = ? AND company_id = ?`,
          [decision, actorOf(ctx).id, localTimestamp(), note || null, id, companyId]
        )
        audit(ctx, 'PAYROLL_CHANGE_REQUEST', id, decision, { note, operatorRole })
      }
      return Response.json({ ok: true, status: decision })
    }],

  ]
}
