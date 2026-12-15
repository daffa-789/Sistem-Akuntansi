// Endpoint Siklus Penggajian / SDM.
//
// Alur: karyawan -> periode -> input kehadiran -> hitung -> setujui
// (jurnal akrual) -> bayar (jurnal kas). Semua perubahan dicatat di audit_logs.
// Implementasi dipecah per kelompok rute; helper bersama di payroll-shared.ts.
import { payrollEmployeeRoutes } from './payroll-employees'
import { payrollPeriodRoutes } from './payroll-periods'
import { payrollDocumentRoutes } from './payroll-documents'
import type { Handler } from './payroll-shared'
import type { AppState } from '../http/router'

export function payrollRoutes(state: AppState): Array<[string, string, Handler]> {
  return [...payrollEmployeeRoutes(state), ...payrollPeriodRoutes(state), ...payrollDocumentRoutes(state)]
}
