// Pembangun berkas Excel daftar gaji (3 sheet) untuk endpoint export payroll.
// Dipisah dari routes/payroll.ts agar handler rute tetap kecil; data (termasuk
// baris jurnal) disiapkan handler, fungsi ini murni merakit workbook.
import writeExcelFile from 'write-excel-file/node'
import { roundMoney } from './domain'

type AnyRow = Record<string, any>

export async function buildPayrollWorkbook(args: {
  period: AnyRow
  employees: AnyRow[]
  runs: Map<number, AnyRow>
  inputs: Map<number, AnyRow>
  companyName: string
  totals: AnyRow
  journalLines: AnyRow[]
}): Promise<Buffer> {
  const { period, employees, runs, inputs, companyName, totals, journalLines } = args
  const [periodYear, periodMonth] = period.period.split('-').map(Number)
  const periodLabel = new Date(Date.UTC(periodYear, periodMonth - 1, 1))
    .toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })
  const numeric = (value: unknown) => Number(value || 0)

  const payrollHeader = [
    'No', 'Kode', 'Nama', 'Bagian', 'Jabatan', 'Status pajak', 'Hari absen',
    'Gaji pokok', 'Tunjangan tetap', 'THR', 'Tunjangan lain', 'Potongan absen',
    'Gaji kotor', 'BPJS Kesehatan', 'JHT', 'JP', 'PPh 21', 'Potongan lain',
    'Gaji bersih', 'BPJS perusahaan', 'Total biaya perusahaan'
  ]
  const payrollRows = employees.map((employee, index) => {
    const run = runs.get(Number(employee.id))
    const input = inputs.get(Number(employee.id))
    const calculation = run ? JSON.parse(String(run.calculation_json || '{}')) : {}
    return [
      index + 1,
      String(employee.employee_code || ''),
      String(employee.name || ''),
      String(employee.department || ''),
      String(employee.position || ''),
      run ? (run.tax_mode === 'ANNUAL' ? 'Pasal 17' : `TER ${run.tax_category || 'A'}`) : 'Belum dihitung',
      numeric(input?.absent_days),
      numeric(employee.basic_salary),
      numeric(employee.fixed_allowance),
      numeric(run?.thr_amount),
      numeric(run?.other_allowance),
      numeric(calculation.absenceDeduction),
      numeric(run?.gross_cash),
      numeric(run?.bpjs_kesehatan_employee),
      numeric(run?.jht_employee),
      numeric(run?.jp_employee),
      numeric(run?.pph21),
      numeric(run?.other_deduction),
      numeric(run?.net_pay),
      numeric(run?.employer_contribution),
      numeric(run?.employer_cost)
    ]
  })
  const payrollTotals = payrollHeader.map((_, column) => column === 0
    ? 'TOTAL'
    : column >= 6
      ? roundMoney(payrollRows.reduce((sum, row) => sum + Number(row[column] || 0), 0))
      : '')
  // shortcut: write-excel-file tidak mendukung merge sel — judul tetap tampil karena sel tetangganya kosong (teks meluber ala Excel); ganti library bila merge wajib.
  const amountCells = (row: Array<string | number>, from: number, to: number) =>
    row.map((cell, column) =>
      column >= from && column <= to && typeof cell === 'number'
        ? { value: cell, type: Number, format: '#,##0' }
        : cell
    )
  const payrollData = [
    [companyName],
    [`Daftar Gaji ${periodLabel}`],
    [`Status ${period.status} · Tanggal bayar ${period.pay_date || '—'}`],
    [],
    payrollHeader,
    ...payrollRows.map((row) => amountCells(row, 6, 20)),
    amountCells(payrollTotals, 6, 20)
  ]

  const runRows = Array.from(runs.values())
  const sumRun = (field: string) => roundMoney(runRows.reduce((sum, run) => sum + numeric(run[field]), 0))
  const rekapRaw: Array<Array<string | number>> = [
    [`Rekap Penggajian ${periodLabel}`],
    [],
    ['Keterangan', 'Jumlah'],
    ['Jumlah karyawan', employees.length],
    ['Jumlah karyawan dihitung', Number(totals.employees)],
    ['Gaji kotor', sumRun('gross_cash')],
    ['Potongan absen', roundMoney(runRows.reduce((sum, run) => sum + numeric(JSON.parse(String(run.calculation_json || '{}')).absenceDeduction), 0))],
    ['BPJS Kesehatan — karyawan (1%)', sumRun('bpjs_kesehatan_employee')],
    ['BPJS Kesehatan — perusahaan (4%)', sumRun('bpjs_kesehatan_employer')],
    ['JHT — karyawan (2%)', sumRun('jht_employee')],
    ['JHT — perusahaan (3,7%)', sumRun('jht_employer')],
    ['JP — karyawan (1%)', sumRun('jp_employee')],
    ['JP — perusahaan (2%)', sumRun('jp_employer')],
    ['JKK — perusahaan', sumRun('jkk_employer')],
    ['JKM — perusahaan', sumRun('jkm_employer')],
    ['Total BPJS karyawan', roundMoney(sumRun('bpjs_kesehatan_employee') + sumRun('jht_employee') + sumRun('jp_employee'))],
    ['Total BPJS perusahaan', sumRun('employer_contribution')],
    ['PPh 21', sumRun('pph21')],
    ['Potongan lain', sumRun('other_deduction')],
    ['Gaji bersih', sumRun('net_pay')],
    ['Total biaya perusahaan', sumRun('employer_cost')]
  ]
  const rekapData = rekapRaw.map((row, index) => (index >= 3 ? amountCells(row, 1, 1) : row))

  const journalRows = journalLines.map((line) => [
    String(line.voucher_no || ''),
    String(line.entry_date || ''),
    String(line.description || ''),
    String(line.account_code || ''),
    String(line.account_name || ''),
    numeric(line.debit),
    numeric(line.credit),
    String(line.memo || '')
  ])
  const journalTotals = ['TOTAL', '', '', '', '',
    roundMoney(journalRows.reduce((sum, row) => sum + Number(row[5]), 0)),
    roundMoney(journalRows.reduce((sum, row) => sum + Number(row[6]), 0)), '']
  const journalRaw: Array<Array<string | number>> = [
    ['Jurnal Penggajian', periodLabel],
    [],
    ['Voucher', 'Tanggal', 'Keterangan', 'Akun', 'Nama akun', 'Debit', 'Kredit', 'Memo'],
    ...journalRows,
    journalTotals
  ]
  const journalData = journalRaw.map((row, index) => (index >= 3 ? amountCells(row, 5, 6) : row))

  return await writeExcelFile([
    {
      sheet: 'Daftar Gaji',
      data: payrollData,
      columns: [5, 13, 24, 16, 18, 14, 11, 14, 15, 13, 14, 15, 15, 15, 12, 12, 13, 14, 15, 15, 18].map((width) => ({ width })),
      autoFilter: { from: { row: 5, column: 1 }, to: { row: 5 + payrollRows.length, column: 21 } }
    },
    { sheet: 'Rekap', data: rekapData, columns: [{ width: 38 }, { width: 20 }] },
    {
      sheet: 'Jurnal',
      data: journalData,
      columns: [{ width: 19 }, { width: 13 }, { width: 34 }, { width: 9 }, { width: 22 }, { width: 16 }, { width: 16 }, { width: 52 }],
      autoFilter: { from: { row: 3, column: 1 }, to: { row: 3 + journalRows.length, column: 8 } }
    }
  ]).toBuffer()
}
