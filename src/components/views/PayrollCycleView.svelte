<script module>
  import { money, todayISO, periodLabel, dateText } from '../../lib/format.js'
  import { request } from '../../api.js'

  // Susunan tab mengikuti BAB V.pptx bagian E (Sistem Penggajian / SDM).
  // Nama ikon disimpan sebagai string agar bisa dipakai CycleTabs / CycleMetric.
  export const PAYROLL_VIEWS = [
    ['summary', 'Ringkasan', 'BookOpen'],
    ['employees', 'Data karyawan', 'Users'],
    ['periods', 'Periode & absensi', 'CalendarDays'],
    ['payroll', 'Daftar gaji', 'WalletCards'],
    ['documents', 'Dokumen', 'FolderOpen'],
    ['journal', 'Jurnal', 'FileText'],
    ['controls', 'Pengendalian', 'ShieldCheck']
  ]

  const PTKP_FALLBACK = ['TK0', 'TK1', 'TK2', 'TK3', 'K0', 'K1', 'K2', 'K3']
  const NUMERIC_FIELDS = ['basic_salary', 'fixed_allowance', 'jkk_risk_class', 'family_members']
  const NULLABLE_FIELDS = ['exit_date', 'npwp', 'bank_name', 'bank_account']
  const CHANGE_FIELDS = [
    ...NUMERIC_FIELDS, 'is_expatriate', 'employee_code', 'name', 'department', 'position',
    'employment_type', 'join_date', ...NULLABLE_FIELDS, 'status', 'ptkp_status'
  ]
  const FIELD_LABELS = {
    employee_code: 'Kode karyawan', name: 'Nama', department: 'Bagian', position: 'Jabatan',
    employment_type: 'Jenis kontrak', status: 'Status', join_date: 'Tanggal masuk',
    exit_date: 'Tanggal keluar', ptkp_status: 'PTKP', npwp: 'NPWP', bank_name: 'Bank',
    bank_account: 'Nomor rekening', basic_salary: 'Gaji pokok', fixed_allowance: 'Tunjangan tetap',
    jkk_risk_class: 'Kelas JKK', family_members: 'Tanggungan', is_expatriate: 'Ekspatriat'
  }

  // Slide 27: lima aktivitas sistem penggajian.
  const ACTIVITY_STEPS = [
    ['Pengelolaan data karyawan', 'Bagian SDM mencatat identitas, jabatan, status kepegawaian, gaji, dan perubahan data yang telah disetujui.', 'SDM'],
    ['Pencatatan kehadiran dan jam kerja', 'Perusahaan mengumpulkan kehadiran, keterlambatan, jam kerja, dan lembur melalui daftar hadir atau sistem elektronik.', 'PENCATATAN WAKTU'],
    ['Perhitungan gaji', 'Bagian penggajian menghitung gaji bruto, tunjangan, lembur, potongan, dan gaji bersih yang diterima karyawan.', 'PENGGAJIAN'],
    ['Pembayaran gaji', 'Perusahaan membayarkan gaji melalui transfer bank atau metode pembayaran lain yang sah.', 'KEUANGAN'],
    ['Pencatatan akuntansi', 'Bagian akuntansi mencatat beban gaji, utang terkait penggajian, dan pembayaran gaji sesuai kondisi transaksi.', 'AKUNTANSI']
  ]

  // Slide 26: tujuan sistem penggajian.
  const PAYROLL_GOALS = [
    'Gaji dibayarkan sesuai hak karyawan dan tepat waktu.',
    'Gaji, tunjangan, lembur, dan potongan dihitung secara akurat.',
    'Menghindari pembayaran kepada karyawan fiktif atau yang sudah tidak bekerja.',
    'Menjaga kerahasiaan data karyawan.',
    'Menyediakan informasi biaya tenaga kerja untuk manajemen dan laporan keuangan.'
  ]

  // Slide 30: pengendalian internal.
  const CONTROL_DUTIES = [
    ['SDM', 'Mengelola data induk karyawan dan mengajukan perubahan data/gaji.'],
    ['Pencatatan waktu', 'Mencatat kehadiran, keterlambatan, dan lembur.'],
    ['Penggajian', 'Menghitung gaji kotor, potongan, dan gaji bersih.'],
    ['Pembayaran', 'Memverifikasi penerima, membayar, dan merekonsiliasi dengan bank.']
  ]

  // Struktur kerja kafe maid: Maid adalah pelayan khas kafe maid — menerima
  // pesanan, menyajikan, dan berinteraksi dengan tamu. Butler adalah pelayan
  // pria pendamping maid. Barista dan dapur dipisah karena keahliannya berbeda.
  const DEPARTMENT_ROLES = {
    Pelayanan: ['Maid', 'Butler', 'Waiter', 'Maid Senior'],
    Barista: ['Barista', 'Head Barista'],
    Dapur: ['Koki', 'Asisten Dapur'],
    Kasir: ['Kasir'],
    Manajemen: ['Manajer Kafe', 'Supervisor']
  }

  function lastDayOf(period) {
    const [year, month] = String(period).split('-').map(Number)
    if (!year || !month) return todayISO()
    const day = new Date(Date.UTC(year, month, 0)).getUTCDate()
    return `${period}-${String(day).padStart(2, '0')}`
  }

  function activeDaysOf(period, employee) {
    if (!period || !employee?.join_date) return 0
    const periodStart = `${period}-01`
    const periodEnd = lastDayOf(period)
    const start = employee.join_date > periodStart ? employee.join_date : periodStart
    const end = employee.exit_date && employee.exit_date < periodEnd ? employee.exit_date : periodEnd
    if (start > end) return 0
    return Math.floor((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86_400_000) + 1
  }

  function emptyEmployee() {
    return {
      employee_code: '',
      name: '',
      department: '',
      position: '',
      employment_type: 'PKWTT',
      status: 'ACTIVE',
      join_date: todayISO(),
      exit_date: '',
      ptkp_status: 'TK0',
      npwp: '',
      bank_name: '',
      bank_account: '',
      basic_salary: 0,
      fixed_allowance: 0,
      jkk_risk_class: 1,
      family_members: 0,
      is_expatriate: false,
      reason: '',
      original: null
    }
  }

  function employeeToDraft(employee) {
    return {
      ...emptyEmployee(),
      ...employee,
      original: { ...employee },
      reason: '',
      exit_date: employee.exit_date || '',
      npwp: employee.npwp || '',
      bank_name: employee.bank_name || '',
      bank_account: employee.bank_account || '',
      is_expatriate: Number(employee.is_expatriate) === 1
    }
  }

  function comparable(field, value) {
    if (field === 'is_expatriate') return Number(Boolean(value))
    if (NULLABLE_FIELDS.includes(field)) return String(value || '')
    if (NUMERIC_FIELDS.includes(field)) return Number(value || 0)
    return String(value ?? '')
  }

  function inputToDraft(input) {
    return {
      absent_days: input?.absent_days ?? 0,
      overtime_days: input?.overtime_days ?? 1,
      overtime_hours: input?.overtime_hours ?? 0,
      holiday_overtime_hours: input?.holiday_overtime_hours ?? 0,
      late_minutes: input?.late_minutes ?? 0,
      thr_amount: input?.thr_amount ?? 0,
      other_allowance: input?.other_allowance ?? 0,
      other_deduction: input?.other_deduction ?? 0,
      notes: input?.notes || ''
    }
  }

  function readCalculation(raw) {
    if (!raw) return {}
    try {
      const parsed = JSON.parse(raw)
      return parsed && typeof parsed === 'object' ? parsed : {}
    } catch {
      return {}
    }
  }

  async function fetchPayrollJournals() {
    const response = await request('/api/payroll/journals')
    return Array.isArray(response?.journals) ? response.journals : []
  }
</script>

<script>
  import { onMount } from 'svelte'
  import Icon from '../../lib/Icon.svelte'
  import Button from '../../lib/ui/Button.svelte'
  import Modal from '../../lib/ui/Modal.svelte'
  import ErrorNotice from '../../lib/ui/ErrorNotice.svelte'
  import CycleMetric from '../../lib/CycleMetric.svelte'
  import CycleStatus from '../../lib/CycleStatus.svelte'
  import CycleEmpty from '../../lib/CycleEmpty.svelte'
  import JournalList from '../../lib/JournalList.svelte'
  import CycleTabs from '../../lib/CycleTabs.svelte'

  let { notify = () => {}, user, view = 'summary', onViewChange = () => {} } = $props()

  let internalView = $state('summary')
  // Tab bisa dikendalikan dari sidebar (AppShell); tanpa prop, tetap mandiri.
  let employees = $state([])
  let periods = $state([])
  let parameters = $state(null)
  let journals = $state([])
  let changeRequests = $state([])
  let lines = $state([])
  let documents = $state([])
  let controls = $state([])
  let controlSuggested = $state({ payeeCount: 0, calculatedCount: 0, netTotal: 0, accountingTotal: 0 })
  let linesVersion = $state(0)
  let activePeriodId = $state(null)
  let loading = $state(true)
  let loadError = $state('')
  let busy = $state(false)
  let employeeModal = $state(null)
  let periodModal = $state(false)
  let periodDraft = $state({ period: todayISO().slice(0, 7), pay_date: '' })
  let inputModal = $state(null)
  let slipModal = $state(null)
  let documentModal = $state(null)
  let verificationDraft = $state({ verified_count: '', note: '' })
  let reconciliationDraft = $state({ bank_total: '', note: '' })
  let query = $state('')
  let fileInputRef = $state(null)
  let uploadTargetRef = $state(null)

  function setView(next) {
    internalView = next
    onViewChange(next)
  }

  async function loadAll() {
    loading = true
    const [employeeResult, periodResult, parameterResult, journalResult, requestResult] = await Promise.allSettled([
      request('/api/payroll/employees'),
      request('/api/payroll/periods'),
      request('/api/payroll/parameters'),
      fetchPayrollJournals(),
      request('/api/payroll/change-requests')
    ])
    const failures = []
    if (employeeResult.status === 'fulfilled') {
      employees = employeeResult.value?.employees || []
    } else {
      employees = []
      failures.push(`Data karyawan: ${employeeResult.reason?.message || 'gagal dimuat.'}`)
    }
    if (periodResult.status === 'fulfilled') {
      periods = periodResult.value?.periods || []
    } else {
      periods = []
      failures.push(`Data periode penggajian: ${periodResult.reason?.message || 'gagal dimuat.'} Pastikan server Finova sudah berjalan.`)
    }
    if (parameterResult.status === 'fulfilled') parameters = parameterResult.value
    if (journalResult.status === 'fulfilled') journals = journalResult.value || []
    if (requestResult.status === 'fulfilled') changeRequests = requestResult.value?.requests || []
    else failures.push(`Persetujuan perubahan: ${requestResult.reason?.message || 'gagal dimuat.'}`)
    loadError = failures.join(' ')
    loading = false
  }

  onMount(() => {
    loadAll()
  })

  $effect(() => {
    document.body.classList.toggle('payroll-print-slip', Boolean(slipModal))
    return () => document.body.classList.remove('payroll-print-slip')
  })

  $effect(() => {
    if (!periods.length) {
      if (activePeriodId !== null) activePeriodId = null
      return
    }
    if (!periods.some((period) => period.id === activePeriodId)) activePeriodId = periods[0].id
  })

  $effect(() => {
    const periodId = activePeriodId
    const refreshKey = linesVersion
    const notifier = notify
    void refreshKey
    if (periodId === null) {
      lines = []
      documents = []
      controls = []
      return
    }
    let cancelled = false
    Promise.allSettled([
      request(`/api/payroll/periods/${periodId}/lines`),
      request(`/api/payroll/periods/${periodId}/documents`),
      request(`/api/payroll/periods/${periodId}/controls`)
    ]).then(([lineResult, documentResult, controlResult]) => {
      if (cancelled) return
      lines = lineResult.status === 'fulfilled' ? lineResult.value?.lines || [] : []
      documents = documentResult.status === 'fulfilled' ? documentResult.value?.documents || [] : []
      if (lineResult.status === 'rejected') notifier(lineResult.reason?.message || 'Gagal memuat daftar gaji.', true)
      if (controlResult.status !== 'fulfilled') return
      const suggested = controlResult.value?.suggested || {}
      const checks = controlResult.value?.checks || []
      controlSuggested = {
        payeeCount: Number(suggested.payeeCount || 0),
        calculatedCount: Number(suggested.calculatedCount || 0),
        netTotal: Number(suggested.netTotal || 0),
        accountingTotal: Number(suggested.accountingTotal || 0)
      }
      controls = checks
      const verification = checks.find((check) => check.kind === 'PAYEE_VERIFICATION')
      const reconciliation = checks.find((check) => check.kind === 'RECONCILIATION')
      verificationDraft = {
        verified_count: verification ? String(verification.actual_value) : '',
        note: verification?.note || ''
      }
      reconciliationDraft = {
        bank_total: reconciliation ? String(reconciliation.actual_value) : '',
        note: reconciliation?.note || ''
      }
    })
    return () => { cancelled = true }
  })

  const activePeriod = $derived(periods.find((period) => period.id === activePeriodId) || null)
  const isDraft = $derived(activePeriod?.status === 'DRAFT')
  const activeCount = $derived(employees.filter((employee) => employee.status === 'ACTIVE').length)
  const grossTotal = $derived(lines.reduce((sum, line) => sum + Number(line.run?.gross_cash || 0), 0))
  const netTotal = $derived(lines.reduce((sum, line) => sum + Number(line.run?.net_pay || 0), 0))
  const calculatedCount = $derived(lines.filter((line) => line.run).length)
  const staleCount = $derived(lines.filter((line) => line.run && line.stale).length)
  const pendingRequests = $derived(changeRequests
    .filter((request) => request.status === 'PENDING')
    .sort((left, right) => {
      if (left.employee_id !== right.employee_id) return 0
      // Status nonaktif hanya valid setelah tanggal keluar diterapkan.
      if (left.field_name === 'exit_date' && right.field_name === 'status') return -1
      if (left.field_name === 'status' && right.field_name === 'exit_date') return 1
      return 0
    }))
  const eligibleIds = $derived(new Set(lines.map((line) => line.employee.id)))
  const pendingPeriodRequests = $derived(pendingRequests.filter((request) => eligibleIds.has(request.employee_id)))
  const verifiedDocuments = $derived(documents.filter((document) => document.status === 'VERIFIED').length)
  const verificationCheck = $derived(controls.find((check) => check.kind === 'PAYEE_VERIFICATION'))
  const reconciliationCheck = $derived(controls.find((check) => check.kind === 'RECONCILIATION'))
  const inputActiveDays = $derived(activeDaysOf(activePeriod?.period, inputModal?.line.employee))
  const canApprove = $derived(isDraft && lines.length > 0 && calculatedCount === lines.length && staleCount === 0 && pendingPeriodRequests.length === 0)
  const canControl = $derived(activePeriod?.status === 'APPROVED')
  const canPay = $derived(canControl && verificationCheck?.status === 'OK' && reconciliationCheck?.status === 'OK')

  const ptkpOptions = $derived(Object.keys(parameters?.ptkp || {}).length
    ? Object.keys(parameters.ptkp)
    : PTKP_FALLBACK)
  const jkkRates = $derived(parameters?.jkkRates || [])

  const filteredEmployees = $derived.by(() => {
    const needle = query.trim().toLocaleLowerCase('id')
    return employees.filter((employee) => !needle || [
      employee.employee_code,
      employee.name,
      employee.department,
      employee.position
    ].some((value) => String(value || '').toLocaleLowerCase('id').includes(needle)))
  })

  const periodJournals = $derived(journals.filter((entry) => {
    if (!activePeriod) return false
    const voucher = String(entry.voucher_no || '')
    const description = String(entry.description || '')
    return voucher.startsWith(`PAY-${activePeriod.period}-`) || description.includes(activePeriod.period)
  }))

  function refreshPeriodData() {
    linesVersion += 1
  }

  function openEmployeeModal(employee) {
    employeeModal = employee ? employeeToDraft(employee) : emptyEmployee()
  }

  function patchEmployee(key, value) {
    employeeModal = { ...employeeModal, [key]: value }
  }

  /** Ganti bagian: jabatan diisi ulang sesuai daftar jabatan bagian tersebut. */
  function patchDepartment(value) {
    const roles = DEPARTMENT_ROLES[value] || []
    const keep = roles.includes(employeeModal.position)
    employeeModal = { ...employeeModal, department: value, position: keep ? employeeModal.position : (roles[0] || '') }
  }

  async function saveEmployee(event) {
    event.preventDefault()
    const draft = employeeModal
    if (!draft) return
    if (!draft.employee_code.trim() || !draft.name.trim() || !draft.join_date) {
      notify('Kode karyawan, nama, dan tanggal masuk wajib diisi.', true)
      return
    }
    if (Number(draft.basic_salary || 0) < 0 || Number(draft.fixed_allowance || 0) < 0) {
      notify('Gaji pokok dan tunjangan tetap tidak boleh negatif.', true)
      return
    }
    const payload = {
      employee_code: draft.employee_code.trim().toUpperCase(),
      name: draft.name.trim(),
      department: draft.department,
      position: draft.position,
      employment_type: draft.employment_type,
      status: draft.status,
      join_date: draft.join_date,
      exit_date: draft.exit_date,
      ptkp_status: draft.ptkp_status,
      npwp: draft.npwp,
      bank_name: draft.bank_name,
      bank_account: draft.bank_account,
      basic_salary: Number(draft.basic_salary || 0),
      fixed_allowance: Number(draft.fixed_allowance || 0),
      jkk_risk_class: Number(draft.jkk_risk_class || 1),
      family_members: Number(draft.family_members || 0),
      is_expatriate: Boolean(draft.is_expatriate)
    }
    try {
      if (draft.id) {
        const reason = String(draft.reason || '').trim()
        if (!reason) {
          notify('Alasan perubahan wajib diisi agar perubahan dapat disetujui.', true)
          return
        }
        const changed = CHANGE_FIELDS.filter(
          (field) => comparable(field, draft.original?.[field]) !== comparable(field, payload[field])
        )
        if (!changed.length) {
          notify('Tidak ada perubahan yang diajukan.')
          employeeModal = null
          return
        }
        for (const field of changed) {
          await request('/api/payroll/change-requests', {
            method: 'POST',
            body: {
              employee_id: draft.id,
              field_name: field,
              new_value: payload[field],
              reason
            }
          })
        }
        notify(`${changed.length} perubahan diajukan untuk disetujui bagian terkait.`)
      } else {
        await request('/api/payroll/employees', { method: 'POST', body: payload })
        notify('Karyawan baru berhasil ditambahkan.')
      }
      employeeModal = null
      await loadAll()
      refreshPeriodData()
    } catch (err) {
      notify(err.message || 'Gagal memproses permintaan.', true)
    }
  }

  async function decideRequest(id, decision) {
    busy = true
    try {
      await request(`/api/payroll/change-requests/${id}/decide`, {
        method: 'POST',
        body: {
          decision,
          note: decision === 'APPROVED' ? 'Disetujui sesuai ketentuan perubahan data karyawan.' : 'Ditolak oleh penanggung jawab.'
        }
      })
      notify(decision === 'APPROVED' ? 'Perubahan disetujui dan diterapkan pada data karyawan.' : 'Perubahan ditolak.')
      await loadAll()
      refreshPeriodData()
    } catch (err) {
      notify(err.message || 'Gagal memproses persetujuan.', true)
    } finally {
      busy = false
    }
  }

  function requestDeactivation(employee) {
    if (!window.confirm(`Ajukan nonaktif untuk karyawan ${employee.name} (${employee.employee_code})?`)) return
    employeeModal = {
      ...employeeToDraft(employee),
      status: 'INACTIVE',
      exit_date: todayISO(),
      reason: 'Nonaktifkan karyawan sesuai data kepegawaian SDM.'
    }
  }

  function openPeriodModal() {
    const period = todayISO().slice(0, 7)
    periodDraft = { period, pay_date: lastDayOf(period) }
    periodModal = true
  }

  function patchPeriod(key, value) {
    periodDraft = { ...periodDraft, [key]: value }
  }

  async function savePeriod(event) {
    event.preventDefault()
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(periodDraft.period)) {
      notify('Periode harus berformat YYYY-MM.', true)
      return
    }
    try {
      const result = await request('/api/payroll/periods', {
        method: 'POST',
        body: { period: periodDraft.period, pay_date: periodDraft.pay_date || lastDayOf(periodDraft.period) }
      })
      notify('Periode penggajian berhasil dibuat.')
      periodModal = false
      await loadAll()
      activePeriodId = result.id
    } catch (err) {
      notify(err.message || 'Gagal memproses permintaan.', true)
    }
  }

  async function runAction(path, message, periodId) {
    busy = true
    try {
      const result = await request(path, { method: 'POST' })
      notify(message)
      if (Array.isArray(result?.warnings) && result.warnings.length) {
        notify(result.warnings.join(' '), true)
      }
      await loadAll()
      if (periodId === activePeriodId) refreshPeriodData()
    } catch (err) {
      notify(err.message || 'Gagal memproses permintaan.', true)
    } finally {
      busy = false
    }
  }

  function openInputModal(line) {
    const draft = inputToDraft(line.input)
    if (!line.input && line.thr_suggestion) draft.thr_amount = line.thr_suggestion
    inputModal = { line, draft }
  }

  function patchInput(key, value) {
    inputModal = { ...inputModal, draft: { ...inputModal.draft, [key]: value } }
  }

  async function saveInput(event) {
    event.preventDefault()
    if (!activePeriod || !inputModal) return
    const draft = inputModal.draft
    try {
      await request(`/api/payroll/periods/${activePeriod.id}/inputs/${inputModal.line.employee.id}`, {
        method: 'PUT',
        body: {
          absent_days: Number(draft.absent_days || 0),
          overtime_days: Number(draft.overtime_days || 1),
          overtime_hours: Number(draft.overtime_hours || 0),
          holiday_overtime_hours: Number(draft.holiday_overtime_hours || 0),
          late_minutes: Number(draft.late_minutes || 0),
          thr_amount: Number(draft.thr_amount || 0),
          other_allowance: Number(draft.other_allowance || 0),
          other_deduction: Number(draft.other_deduction || 0),
          notes: draft.notes
        }
      })
      notify('Input kehadiran dan lembur berhasil disimpan.')
      inputModal = null
      refreshPeriodData()
      await loadAll()
    } catch (err) {
      notify(err.message || 'Gagal memproses permintaan.', true)
    }
  }

  function openDocumentModal(document) {
    documentModal = {
      ...document,
      reference_no: document.reference_no || '',
      doc_date: document.doc_date || '',
      title: document.title || document.label,
      status: document.status || 'DRAFT',
      note: document.note || ''
    }
  }

  function patchDocument(key, value) {
    documentModal = { ...documentModal, [key]: value }
  }

  async function saveDocument(event) {
    event.preventDefault()
    if (!activePeriod || !documentModal) return
    try {
      await request(`/api/payroll/periods/${activePeriod.id}/documents`, {
        method: 'POST',
        body: {
          doc_type: documentModal.doc_type,
          reference_no: documentModal.reference_no,
          doc_date: documentModal.doc_date,
          title: documentModal.title,
          status: documentModal.status,
          note: documentModal.note
        }
      })
      notify('Dokumen periode berhasil disimpan.')
      documentModal = null
      refreshPeriodData()
    } catch (err) {
      notify(err.message || 'Gagal menyimpan dokumen.', true)
    }
  }

  async function deleteDocument(id) {
    if (!window.confirm('Hapus catatan dokumen ini?')) return
    try {
      await request(`/api/payroll/documents/${id}`, { method: 'DELETE' })
      notify('Catatan dokumen dihapus.')
      refreshPeriodData()
    } catch (err) {
      notify(err.message || 'Gagal menghapus dokumen.', true)
    }
  }

  function pickDocumentFile(document) {
    uploadTargetRef = document
    if (fileInputRef) {
      fileInputRef.value = ''
      fileInputRef.click()
    }
  }

  async function onDocumentFileChange(event) {
    const file = event.target.files?.[0]
    const target = uploadTargetRef
    uploadTargetRef = null
    if (!file || !target) return
    busy = true
    try {
      const form = new FormData()
      form.append('file', file)
      await request(`/api/payroll/documents/${target.id}/file`, { method: 'POST', body: form })
      notify(`Berkas ${target.label} berhasil disimpan.`)
      refreshPeriodData()
    } catch (err) {
      notify(err.message || 'Gagal mengunggah berkas dokumen.', true)
    } finally {
      busy = false
    }
  }

  async function removeDocumentFile(document) {
    if (!window.confirm(`Hapus berkas ${document.label} dari penyimpanan?`)) return
    try {
      await request(`/api/payroll/documents/${document.id}/file`, { method: 'DELETE' })
      notify('Berkas dokumen dihapus.')
      refreshPeriodData()
    } catch (err) {
      notify(err.message || 'Gagal menghapus berkas dokumen.', true)
    }
  }

  async function saveControl(kind, draft) {
    if (!activePeriod) return
    busy = true
    try {
      const body = kind === 'PAYEE_VERIFICATION'
        ? { kind, verified_count: Number(draft.verified_count || 0), note: draft.note }
        : { kind, bank_total: Number(draft.bank_total || 0), note: draft.note }
      const result = await request(`/api/payroll/periods/${activePeriod.id}/controls`, { method: 'POST', body })
      if (result.status === 'OK') {
        notify(kind === 'PAYEE_VERIFICATION' ? 'Daftar penerima gaji terverifikasi.' : 'Rekonsiliasi gaji dan bank sesuai.')
      } else {
        notify(`Pemeriksaan menyatakan selisih ${money(result.difference)}. Periksa kembali datanya.`, true)
      }
      refreshPeriodData()
    } catch (err) {
      notify(err.message || 'Gagal menyimpan pemeriksaan.', true)
    } finally {
      busy = false
    }
  }
</script>

{#snippet periodBadge(status)}
  {#if status === 'PAID'}
    <CycleStatus status="paid" label="Dibayar" />
  {:else if status === 'APPROVED'}
    <CycleStatus status="progress" label="Disetujui" />
  {:else}
    <CycleStatus status="planned" label="Draft" />
  {/if}
{/snippet}

{#snippet controlBadge(status, label)}
  {#if status === 'OK'}
    <span class="cycle-control-badge is-ok"><Icon name="CheckCircle2" size={12} /> {label || 'Sesuai'}</span>
  {:else if status === 'MISMATCH'}
    <span class="cycle-control-badge is-mismatch"><Icon name="XCircle" size={12} /> {label || 'Selisih'}</span>
  {:else}
    <span class="cycle-control-badge is-pending">{label || 'Belum diperiksa'}</span>
  {/if}
{/snippet}

{#snippet detailRow(label, note, value)}
  <div class="cycle-breakdown-row">
    <span>{label}</span>
    <span>{note}</span>
    <strong>{money(value)}</strong>
  </div>
{/snippet}

<CycleTabs value={view} items={PAYROLL_VIEWS} onChange={onViewChange} />

<div class="cycle-page-label">
  <span>{PAYROLL_VIEWS.find(([key]) => key === view)?.[1]}</span>
  <span>{activeCount} karyawan aktif <i>·</i> {periods.length} periode {#if activePeriod}<i>·</i> {periodLabel(activePeriod.period)}{/if}</span>
  <span class="cycle-inline-actions">
    <Button small variant="secondary" onclick={openPeriodModal}><Icon name="CalendarDays" size={14} /> Tambah periode</Button>
    <Button small onclick={() => openEmployeeModal(null)}><Icon name="Plus" size={14} /> Tambah karyawan</Button>
  </span>
</div>

<ErrorNotice error={loadError} />
{#if loading}
  <CycleEmpty>Memuat data penggajian dari server…</CycleEmpty>
{/if}

{#if !loading && view === 'summary'}
  <div class="cycle-metrics">
    <CycleMetric label="Karyawan aktif" value={activeCount} format="number" note={`${employees.length} karyawan terdaftar`} icon="Users" />
    <CycleMetric label="Gaji kotor periode ini" value={grossTotal} note={calculatedCount ? `${calculatedCount} dari ${lines.length} baris dihitung` : 'Belum ada hasil perhitungan'} icon="WalletCards" tone="is-amber" />
    <CycleMetric label="Gaji bersih periode ini" value={netTotal} note={activePeriod ? `Status ${activePeriod.status.toLowerCase()}` : 'Pilih periode terlebih dahulu'} icon="Banknote" tone="is-green" />
    <CycleMetric label="Dokumen terverifikasi" value={`${verifiedDocuments}/8`} note={activePeriod ? `Periode ${periodLabel(activePeriod.period)}` : 'Belum ada periode'} icon="FolderOpen" tone="is-blue" />
  </div>

  <div class="cycle-two-column">
    <section class="panel cycle-card">
      <div class="cycle-card-heading"><div><h2>Lima aktivitas siklus penggajian</h2><p>Alur dari data karyawan sampai pencatatan akuntansi.</p></div><Icon name="ClipboardList" size={18} /></div>
      {#each ACTIVITY_STEPS as [title, note, role], index (title)}
        <div class="cycle-check-row">
          <span class="cycle-check-mark">{String(index + 1).padStart(2, '0')}</span>
          <span><strong>{title}</strong><small>{note}</small></span>
          <span class="cycle-role-tag">{role}</span>
        </div>
      {/each}
    </section>

    <section class="panel cycle-card">
      <div class="cycle-card-heading"><div><h2>Tujuan & komponen perhitungan</h2><p>Tujuan siklus dan komponen perhitungan gaji.</p></div><Icon name="Calculator" size={18} /></div>
      <ul class="cycle-goal-list">
        {#each PAYROLL_GOALS as goal (goal)}
          <li>{goal}</li>
        {/each}
      </ul>
      <div class="cycle-formula"><strong>Gaji Bersih = Gaji Bruto − Total Potongan</strong></div>
      <div class="cycle-formula"><small>Bruto = gaji pokok + tunjangan + upah lembur</small></div>
      <div class="cycle-formula"><small>Potongan = PPh 21 + iuran BPJS karyawan + potongan lain</small></div>
    </section>
  </div>

  <section class="panel panel-tight cycle-recent" style="margin-top: 16px">
    <div class="cycle-table-heading"><div><h2>Periode terbaru</h2><p>Klik baris untuk memilih periode aktif.</p></div><Button small variant="ghost" onclick={() => setView('periods')}>Lihat semua</Button></div>
    <div class="cycle-table-wrap"><table class="cycle-table">
      <thead><tr><th>Periode</th><th>Tanggal bayar</th><th>Status</th><th>Disetujui</th><th>Dibayar</th></tr></thead>
      <tbody>
        {#each periods.slice(0, 5) as period (period.id)}
          <tr onclick={() => { activePeriodId = period.id }} style="cursor: pointer">
            <td><strong class="cycle-id">{periodLabel(period.period)}</strong><small>{period.id === activePeriodId ? `${period.period} · aktif` : period.period}</small></td>
            <td>{dateText(period.pay_date)}</td>
            <td>{@render periodBadge(period.status)}</td>
            <td>{dateText(period.approved_at)}</td>
            <td>{dateText(period.paid_at)}</td>
          </tr>
        {/each}
        {#if !periods.length}
          <tr><td class="cycle-empty" colspan="5">Belum ada periode penggajian.</td></tr>
        {/if}
      </tbody>
    </table></div>
  </section>
  <section class="panel cycle-card" style="margin-top: 16px">
    <div class="cycle-card-heading"><div><h2>Jurnal payroll terbaru</h2><p>Jurnal akrual dan pembayaran yang dibuat otomatis oleh sistem.</p></div><Icon name="FileText" size={18} /></div>
    <JournalList entries={journals} limit={3} />
  </section>
{/if}

{#if !loading && view === 'employees'}
  <section class="panel cycle-card" style="margin-bottom: 16px">
    <div class="cycle-card-heading"><div><h2>Persetujuan perubahan data karyawan</h2><p>Perubahan data karyawan dan gaji harus mendapat persetujuan sebelum periode disetujui.</p></div><Icon name="ShieldCheck" size={18} /></div>
    {#if pendingRequests.length}
      {#each pendingRequests as request (request.id)}
        <div class="cycle-check-row">
          <span class="cycle-check-mark">PR</span>
          <span>
            <strong>{request.employee_name} — {FIELD_LABELS[request.field_name] || request.field_name}</strong>
            <small>{String(request.old_value || '—')} → {String(request.new_value || '—')} · {request.reason} · diajukan oleh {request.requested_by_role}</small>
          </span>
          <span class="cycle-inline-actions">
            <Button small disabled={busy} onclick={() => decideRequest(request.id, 'APPROVED')}>Setujui</Button>
            <Button small variant="secondary" disabled={busy} onclick={() => decideRequest(request.id, 'REJECTED')}>Tolak</Button>
          </span>
        </div>
      {/each}
    {:else}
      <CycleEmpty>Tidak ada perubahan karyawan yang menunggu persetujuan.</CycleEmpty>
    {/if}
  </section>

  <section class="panel panel-tight cycle-table-panel">
    <div class="cycle-table-heading">
      <div><h2>Data induk karyawan</h2><p>Identitas, jabatan, status kepegawaian, dan gaji yang dipakai dalam perhitungan.</p></div>
      <label class="cycle-search"><span class="sr-only">Cari karyawan</span><input value={query} oninput={(event) => { query = event.currentTarget.value }} placeholder="Cari kode, nama, atau bagian" /></label>
    </div>
    <div class="cycle-table-wrap"><table class="cycle-table">
      <thead><tr><th>Kode</th><th>Nama</th><th>Bagian / jabatan</th><th>Kontrak</th><th>PTKP</th><th class="num">Gaji pokok</th><th class="num">Tunjangan</th><th>Status</th><th></th></tr></thead>
      <tbody>
        {#each filteredEmployees as employee (employee.id)}
          <tr>
            <td><strong class="cycle-id">{employee.employee_code}</strong></td>
            <td class="cycle-party"><strong>{employee.name}</strong><small>{employee.npwp || 'NPWP belum diisi'}</small></td>
            <td>{employee.department || '—'}<small>{employee.position || '—'}</small></td>
            <td>{employee.employment_type}</td>
            <td>{employee.ptkp_status}</td>
            <td class="num">{money(employee.basic_salary)}</td>
            <td class="num">{money(employee.fixed_allowance)}</td>
            <td><CycleStatus status={employee.status === 'ACTIVE' ? 'paid' : 'overdue'} label={employee.status === 'ACTIVE' ? 'Aktif' : 'Nonaktif'} /></td>
            <td class="cycle-action-cell">
              <Button small variant="ghost" onclick={() => openEmployeeModal(employee)} aria-label={`Ubah ${employee.name}`}><Icon name="Pencil" size={13} /> Ubah</Button>
              {#if employee.status === 'ACTIVE'}
                <Button small variant="secondary" onclick={() => requestDeactivation(employee)}>Ajukan nonaktif</Button>
              {/if}
            </td>
          </tr>
        {/each}
        {#if !filteredEmployees.length}
          <tr><td class="cycle-empty" colspan="9">Belum ada karyawan. Tambahkan karyawan untuk memulai.</td></tr>
        {/if}
      </tbody>
    </table></div>
  </section>
{/if}

{#if !loading && view === 'periods'}
  <section class="panel panel-tight cycle-table-panel">
    <div class="cycle-table-heading"><div><h2>Periode & kehadiran</h2><p>Klik baris untuk memilih periode aktif. Hitung → setujui → bayar sesuai lima aktivitas PPT.</p></div><Button small onclick={openPeriodModal}><Icon name="Plus" size={15} /> Tambah periode</Button></div>
    {#if pendingRequests.length > 0}
      <div class="cycle-form-hint" style="color: #8a5a2b">{pendingRequests.length} perubahan data karyawan masih menunggu persetujuan; periode belum dapat disetujui.</div>
    {/if}
    <div class="cycle-table-wrap"><table class="cycle-table">
      <thead><tr><th>Periode</th><th>Tanggal bayar</th><th>Status</th><th>Disetujui</th><th>Dibayar</th><th>Aksi</th></tr></thead>
      <tbody>
        {#each periods as period (period.id)}
          <tr onclick={() => { activePeriodId = period.id }} style="cursor: pointer">
            <td><strong class="cycle-id">{periodLabel(period.period)}</strong><small>{period.id === activePeriodId ? `${period.period} · aktif` : period.period}</small></td>
            <td>{dateText(period.pay_date)}</td>
            <td>{@render periodBadge(period.status)}</td>
            <td>{dateText(period.approved_at)}</td>
            <td>{dateText(period.paid_at)}</td>
            <td class="cycle-action-cell" onclick={(event) => event.stopPropagation()}>
              {#if period.status === 'DRAFT'}
                <Button small variant="secondary" disabled={busy} onclick={() => runAction(`/api/payroll/periods/${period.id}/run`, 'Perhitungan gaji selesai.', period.id)}><Icon name="Calculator" size={13} /> Hitung gaji</Button>
                <Button small disabled={busy || (period.id === activePeriodId && !canApprove)} title="Semua karyawan harus dihitung ulang dan tidak ada perhitungan basi" onclick={() => runAction(`/api/payroll/periods/${period.id}/approve`, 'Periode disetujui. Jurnal akrual telah dibuat.', period.id)}>Setujui</Button>
              {/if}
              {#if period.status === 'APPROVED'}
                <Button small disabled={busy || (period.id === activePeriodId && !canPay)} title="Selesaikan verifikasi penerima dan rekonsiliasi sebelum membayar" onclick={() => runAction(`/api/payroll/periods/${period.id}/pay`, 'Gaji dibayar. Jurnal pembayaran telah dibuat.', period.id)}>Bayar</Button>
              {/if}
              {#if period.status === 'PAID'}
                <span class="muted">Selesai</span>
              {/if}
            </td>
          </tr>
        {/each}
        {#if !periods.length}
          <tr><td class="cycle-empty" colspan="6">Belum ada periode. Buat periode untuk mulai mengolah daftar gaji.</td></tr>
        {/if}
      </tbody>
    </table></div>
  </section>
{/if}

{#if !loading && view === 'payroll'}
  {#if !activePeriod}
    <section class="panel panel-tight cycle-table-panel">
      <CycleEmpty>Belum ada periode penggajian. Buat periode terlebih dahulu untuk melihat daftar gaji.</CycleEmpty>
      <div style="padding: 0 20px 20px; text-align: center"><Button onclick={() => { setView('periods'); openPeriodModal() }}><Icon name="Plus" size={15} /> Buat periode</Button></div>
    </section>
  {:else}
    <section class="panel panel-tight cycle-table-panel">
      <div class="cycle-table-heading">
        <div><h2>Daftar gaji {periodLabel(activePeriod.period)}</h2><p>Status {activePeriod.status.toLowerCase()} · {calculatedCount} dari {lines.length} karyawan sudah dihitung. Gaji bersih = gaji bruto − total potongan.</p></div>
        <Button small variant="secondary" disabled={!isDraft || busy} onclick={() => runAction(`/api/payroll/periods/${activePeriod.id}/run`, 'Perhitungan gaji selesai.', activePeriod.id)}><Icon name="RefreshCw" size={13} /> Hitung ulang</Button>
      </div>
      {#if staleCount > 0}
        <div class="cycle-form-hint" style="color: #8a3a3a">{staleCount} perhitungan sudah tidak sesuai dengan data terbaru. Jalankan Hitung ulang sebelum menyetujui periode.</div>
      {/if}
      <div class="cycle-table-wrap"><table class="cycle-table">
        <thead><tr><th>Karyawan</th><th>Status pajak</th><th class="num">Telat</th><th class="num">Gaji kotor</th><th class="num">BPJS karyawan</th><th class="num">PPh 21</th><th class="num">Gaji bersih</th><th>Status hitung</th><th></th></tr></thead>
        <tbody>
          {#each lines as line (line.employee.id)}
            {@const run = line.run}
            {@const employeeBpjs = Number(run?.bpjs_kesehatan_employee || 0) + Number(run?.jht_employee || 0) + Number(run?.jp_employee || 0)}
            <tr>
              <td class="cycle-party"><strong>{line.employee.name}</strong><small>{line.employee.employee_code} · {line.employee.department || '—'}</small></td>
              <td>{run ? (run.tax_mode === 'TER' ? `TER · ${run.tax_category || '—'}` : 'Pasal 17 · tahunan') : '—'}</td>
              <td class="num">{line.input ? `${Number(line.input.late_minutes || 0)} mnt` : '—'}</td>
              <td class="num">{run ? money(run.gross_cash) : '—'}</td>
              <td class="num">{run ? money(employeeBpjs) : '—'}</td>
              <td class="num">{run ? money(run.pph21) : '—'}</td>
              <td class="num">{run ? money(run.net_pay) : '—'}</td>
              <td>
                {#if run}
                  {#if line.stale}
                    <CycleStatus status="hold" label="Perlu hitung ulang" />
                  {:else}
                    <CycleStatus status="complete" label="Dihitung" />
                  {/if}
                {:else}
                  <CycleStatus status="planned" label="Belum dihitung" />
                {/if}
              </td>
              <td class="cycle-action-cell">
                <Button small variant="ghost" disabled={!run} onclick={() => { slipModal = line }}>Lihat slip</Button>
                {#if isDraft}
                  <Button small variant="secondary" onclick={() => openInputModal(line)}><Icon name="ClipboardList" size={13} /> Input kehadiran</Button>
                {/if}
              </td>
            </tr>
          {/each}
          {#if !lines.length}
            <tr><td class="cycle-empty" colspan="9">Belum ada karyawan aktif untuk periode ini.</td></tr>
          {/if}
        </tbody>
      </table></div>
    </section>
  {/if}
{/if}

{#if !loading && view === 'documents'}
  {#if !activePeriod}
    <section class="panel panel-tight cycle-table-panel"><CycleEmpty>Buat periode terlebih dahulu untuk mengelola dokumen penggajian.</CycleEmpty></section>
  {:else}
    <section class="panel panel-tight cycle-table-panel">
      <div class="cycle-table-heading">
        <div><h2>Dokumen periode {periodLabel(activePeriod.period)}</h2><p>Delapan dokumen siklus penggajian. {verifiedDocuments} dari {documents.length || 8} sudah terverifikasi.</p></div>
      </div>
      <div class="cycle-table-wrap"><table class="cycle-table">
        <thead><tr><th>No</th><th>Dokumen</th><th>Nomor referensi</th><th>Tanggal</th><th>Berkas</th><th>Status</th><th></th></tr></thead>
        <tbody>
          {#each documents as document (document.doc_type)}
            <tr>
              <td><strong class="cycle-id">{String(document.order).padStart(2, '0')}</strong></td>
              <td class="cycle-party"><strong>{document.label}</strong><small>{document.description}</small></td>
              <td>{document.reference_no || '—'}<small>{document.title || ''}</small></td>
              <td>{dateText(document.doc_date)}</td>
              <td>
                {#if document.file_name}
                  <a
                    class="cycle-file-link"
                    href={`/api/payroll/documents/${document.id}/file?inline=1`}
                    target="_blank"
                    rel="noreferrer"
                    title={document.file_original || 'Buka berkas'}
                  >
                    <Icon name="Download" size={13} /> {String(document.file_original || 'Berkas').slice(0, 28)}
                  </a>
                  <small>{document.file_size ? `${Math.ceil(Number(document.file_size) / 1024)} KB` : ''}</small>
                {:else}
                  <span class="cycle-file-empty">Belum ada</span>
                {/if}
              </td>
              <td>
                {#if document.status === 'VERIFIED'}
                  <CycleStatus status="complete" label="Terverifikasi" />
                {:else}
                  <CycleStatus status="planned" label={document.id ? 'Draft' : 'Belum ada'} />
                {/if}
              </td>
              <td class="cycle-action-cell cycle-doc-actions">
                <Button small variant="ghost" disabled={activePeriod.status === 'PAID'} onclick={() => openDocumentModal(document)}><Icon name="Pencil" size={13} /> Isi</Button>
                {#if document.id}
                  <Button small variant="secondary" disabled={activePeriod.status === 'PAID'} onclick={() => pickDocumentFile(document)}><Icon name="Upload" size={13} /> Berkas</Button>
                {/if}
                {#if document.file_name}
                  <Button small variant="ghost" disabled={activePeriod.status === 'PAID'} onclick={() => removeDocumentFile(document)} title="Hapus berkas"><Icon name="Trash2" size={13} /></Button>
                {/if}
                {#if document.id}
                  <Button small variant="ghost" disabled={activePeriod.status === 'PAID'} onclick={() => deleteDocument(document.id)}>Hapus</Button>
                {/if}
              </td>
            </tr>
          {/each}
          {#if !documents.length}
            <tr><td class="cycle-empty" colspan="7">Dokumen tidak dapat dimuat dari server.</td></tr>
          {/if}
        </tbody>
      </table></div>
    </section>
  {/if}
{/if}

{#if !loading && view === 'journal'}
  <section class="panel cycle-card">
    <div class="cycle-card-heading"><div><h2>Jurnal payroll</h2><p>Jurnal akrual dibuat saat periode disetujui; jurnal pembayaran dibuat saat gaji dibayar.</p></div><Icon name="FileText" size={18} /></div>
    <JournalList entries={journals} />
  </section>
{/if}

{#if !loading && view === 'controls'}
  {#if !activePeriod}
    <section class="panel panel-tight cycle-table-panel"><CycleEmpty>Buat periode terlebih dahulu untuk melakukan pengendalian internal.</CycleEmpty></section>
  {:else}
    {#if !canControl}
      <div class="cycle-form-hint" style="color: #8a5a2b">Verifikasi penerima dan rekonsiliasi tersedia setelah periode disetujui, sebelum pembayaran.</div>
    {/if}
    <div class="cycle-two-column">
      <section class="panel cycle-card">
        <div class="cycle-card-heading"><div><h2>Pemisahan tugas</h2><p>SDM, pencatatan waktu, penggajian, dan pembayaran tidak digabung.</p></div><Icon name="ShieldCheck" size={18} /></div>
        {#each CONTROL_DUTIES as [role, note], index (role)}
          <div class="cycle-check-row">
            <span class="cycle-check-mark">{String(index + 1).padStart(2, '0')}</span>
            <span><strong>{role}</strong><small>{note}</small></span>
          </div>
        {/each}
        <p class="cycle-form-hint">Perubahan data karyawan diajukan oleh SDM dan diterapkan hanya setelah disetujui. Periode dengan perubahan pending tidak dapat disetujui.</p>
      </section>

      <section class="panel cycle-card">
        <div class="cycle-card-heading"><div><h2>Verifikasi daftar penerima gaji</h2><p>Pastikan jumlah penerima sesuai daftar gaji sebelum pembayaran.</p></div><Icon name="Users" size={18} /></div>
        <div style="margin-bottom: 10px">{@render controlBadge(verificationCheck?.status)}</div>
        <form class="cycle-form" onsubmit={(event) => { event.preventDefault(); saveControl('PAYEE_VERIFICATION', verificationDraft) }}>
          <div class="cycle-form-grid">
            <label class="cycle-field"><span>Jumlah penerima pada daftar gaji</span><input class="input" value={controlSuggested.payeeCount} readonly disabled={!canControl} /></label>
            <label class="cycle-field"><span>Jumlah penerima terverifikasi</span><input class="input" type="number" min="0" disabled={!canControl || busy} value={verificationDraft.verified_count} oninput={(event) => { verificationDraft = { ...verificationDraft, verified_count: event.currentTarget.value } }} /></label>
            <div class="cycle-field"><span>Petugas (dari sesi login)</span><input class="input" value={`${user?.name || '—'} · ${user?.role || '—'}`} readonly disabled /></div>
            <label class="cycle-field cycle-field-wide"><span>Catatan</span><input class="input" disabled={!canControl || busy} value={verificationDraft.note} oninput={(event) => { verificationDraft = { ...verificationDraft, note: event.currentTarget.value } }} placeholder="Nomor daftar hadir / berita acara verifikasi" /></label>
          </div>
          <Button type="submit" small disabled={!canControl || busy} style="margin-top: 10px">Simpan verifikasi</Button>
        </form>
      </section>
    </div>

    <section class="panel cycle-card" style="margin-top: 16px">
      <div class="cycle-card-heading"><div><h2>Rekonsiliasi gaji, akuntansi, dan rekening bank</h2><p>Total gaji direkonsiliasi dengan catatan akuntansi dan rekening bank.</p></div><Icon name="Landmark" size={18} /></div>
      <div style="margin-bottom: 10px">{@render controlBadge(reconciliationCheck?.status)}</div>
      <div class="cycle-breakdown">
        <div>
          {@render detailRow('Gaji bersih', 'Dari daftar gaji', controlSuggested.netTotal)}
          {@render detailRow('Utang gaji akrual', 'Akun 2110 · jurnal akrual', controlSuggested.accountingTotal)}
        </div>
        <div>
          {@render detailRow('Selisih', 'Bank − daftar gaji', Number(reconciliationDraft.bank_total || 0) - controlSuggested.netTotal)}
        </div>
      </div>
      <form class="cycle-form" onsubmit={(event) => { event.preventDefault(); saveControl('RECONCILIATION', reconciliationDraft) }}>
        <div class="cycle-form-grid">
          <label class="cycle-field"><span>Saldo/rekap transfer bank (Rp)</span><input class="input" type="number" min="0" step="0.01" disabled={!canControl || busy} value={reconciliationDraft.bank_total} oninput={(event) => { reconciliationDraft = { ...reconciliationDraft, bank_total: event.currentTarget.value } }} /></label>
          <div class="cycle-field"><span>Petugas (dari sesi login)</span><input class="input" value={`${user?.name || '—'} · ${user?.role || '—'}`} readonly disabled /></div>
          <label class="cycle-field cycle-field-wide"><span>Catatan rekonsiliasi</span><input class="input" disabled={!canControl || busy} value={reconciliationDraft.note} oninput={(event) => { reconciliationDraft = { ...reconciliationDraft, note: event.currentTarget.value } }} placeholder="Nomor bukti transfer / tanggal rekonsiliasi" /></label>
        </div>
        <Button type="submit" small disabled={!canControl || busy} style="margin-top: 10px">Simpan rekonsiliasi</Button>
      </form>
    </section>

    <section class="panel panel-tight cycle-table-panel" style="margin-top: 16px">
      <div class="cycle-table-heading"><div><h2>Pemeriksaan terbaru</h2><p>Status verifikasi dan rekonsiliasi terakhir untuk periode ini.</p></div></div>
      <div class="cycle-table-wrap"><table class="cycle-table">
        <thead><tr><th>Pemeriksaan</th><th>Harapan</th><th>Actual</th><th>Selisih</th><th>Status</th><th>Petugas</th><th>Waktu</th></tr></thead>
        <tbody>
          {#each controls as check (check.kind)}
            <tr>
              <td><strong>{check.kind === 'PAYEE_VERIFICATION' ? 'Verifikasi penerima' : 'Rekonsiliasi bank'}</strong></td>
              <td>{check.kind === 'PAYEE_VERIFICATION' ? check.expected_value : money(check.expected_value)}</td>
              <td>{check.kind === 'PAYEE_VERIFICATION' ? check.actual_value : money(check.actual_value)}</td>
              <td>{check.kind === 'PAYEE_VERIFICATION' ? check.difference : money(check.difference)}</td>
              <td>{@render controlBadge(check.status)}</td>
              <td>{check.operator_role || '—'}</td>
              <td>{dateText(check.checked_at)}</td>
            </tr>
          {/each}
          {#if !controls.length}
            <tr><td class="cycle-empty" colspan="7">Belum ada pemeriksaan untuk periode ini.</td></tr>
          {/if}
        </tbody>
      </table></div>
    </section>
  {/if}
{/if}

<input
  bind:this={fileInputRef}
  class="hidden-file-input"
  type="file"
  accept=".pdf,.png,.jpg,.jpeg,.doc,.docx,.xls,.xlsx,.csv,.txt"
  onchange={onDocumentFileChange}
  aria-label="Unggah berkas dokumen"
/>

{#if employeeModal}
  <Modal
    title={employeeModal.id ? 'Ajukan perubahan karyawan' : 'Tambah karyawan'}
    onClose={() => { employeeModal = null }}
    maxWidth="720px"
  >
    {#snippet footer()}
      <Button variant="secondary" onclick={() => { employeeModal = null }}>Batal</Button>
      <Button type="submit" form="cycle-employee-form"><Icon name="Plus" size={15} /> {employeeModal.id ? 'Ajukan perubahan' : 'Simpan karyawan'}</Button>
    {/snippet}
    <form id="cycle-employee-form" class="cycle-form" onsubmit={saveEmployee}>
      <p class="cycle-form-intro">{employeeModal.id
        ? 'Perubahan data karyawan dan gaji harus disetujui sebelum periode gaji disetujui. Isi alasan perubahan di bawah.'
        : 'Kode, nama, dan tanggal masuk wajib diisi. Gaji pokok dan tunjangan tetap tidak boleh negatif.'}</p>
      <div class="cycle-form-grid">
        <label class="cycle-field"><span>Kode karyawan</span><input class="input" required maxlength="30" value={employeeModal.employee_code} oninput={(event) => patchEmployee('employee_code', event.currentTarget.value)} placeholder="MC-001" /></label>
        <label class="cycle-field"><span>Nama karyawan</span><input class="input" required maxlength="100" value={employeeModal.name} oninput={(event) => patchEmployee('name', event.currentTarget.value)} /></label>
        <label class="cycle-field"><span>Bagian</span><select class="input" required value={employeeModal.department} onchange={(event) => patchDepartment(event.currentTarget.value)}><option value="" disabled>Pilih bagian kerja</option>{#each Object.keys(DEPARTMENT_ROLES) as department (department)}<option value={department}>{department}</option>{/each}{#if employeeModal.department && !Object.keys(DEPARTMENT_ROLES).includes(employeeModal.department)}<option value={employeeModal.department}>{employeeModal.department}</option>{/if}</select></label>
        <label class="cycle-field"><span>Jabatan</span><select class="input" required value={employeeModal.position} onchange={(event) => patchEmployee('position', event.currentTarget.value)}>{#if !employeeModal.department}<option value="" disabled>Pilih bagian dulu</option>{/if}{#each (DEPARTMENT_ROLES[employeeModal.department] || []) as role (role)}<option value={role}>{role}</option>{/each}{#if employeeModal.position && !(DEPARTMENT_ROLES[employeeModal.department] || []).includes(employeeModal.position)}<option value={employeeModal.position}>{employeeModal.position}</option>{/if}</select></label>
        <label class="cycle-field"><span>Jenis kontrak</span><select class="input" value={employeeModal.employment_type} onchange={(event) => patchEmployee('employment_type', event.currentTarget.value)}><option value="PKWTT">PKWTT</option><option value="PKWT">PKWT</option></select></label>
        <label class="cycle-field"><span>Status karyawan</span><select class="input" value={employeeModal.status} onchange={(event) => patchEmployee('status', event.currentTarget.value)}><option value="ACTIVE">Aktif</option><option value="INACTIVE">Nonaktif</option></select></label>
        <label class="cycle-field"><span>Tanggal masuk</span><input class="input" type="date" required value={employeeModal.join_date} oninput={(event) => patchEmployee('join_date', event.currentTarget.value)} /></label>
        <label class="cycle-field"><span>Tanggal keluar</span><input class="input" type="date" value={employeeModal.exit_date} oninput={(event) => patchEmployee('exit_date', event.currentTarget.value)} /></label>
        <label class="cycle-field"><span>Status PTKP</span><select class="input" value={employeeModal.ptkp_status} onchange={(event) => patchEmployee('ptkp_status', event.currentTarget.value)}>{#each ptkpOptions as status (status)}<option value={status}>{status} — {money(parameters?.ptkp?.[status] || 0)}</option>{/each}</select></label>
        <label class="cycle-field"><span>Kelas risiko JKK</span><select class="input" value={employeeModal.jkk_risk_class} onchange={(event) => patchEmployee('jkk_risk_class', Number(event.currentTarget.value))}>{#each [1, 2, 3, 4, 5] as risk (risk)}<option value={risk}>Kelas {risk}{jkkRates[risk - 1] !== undefined ? ` — ${String(jkkRates[risk - 1]).replace('.', ',')}%` : ''}</option>{/each}</select></label>
        <label class="cycle-field"><span>Gaji pokok (Rp)</span><input class="input" type="number" min="0" step="1000" value={employeeModal.basic_salary} oninput={(event) => patchEmployee('basic_salary', event.currentTarget.value)} /></label>
        <label class="cycle-field"><span>Tunjangan tetap (Rp)</span><input class="input" type="number" min="0" step="1000" value={employeeModal.fixed_allowance} oninput={(event) => patchEmployee('fixed_allowance', event.currentTarget.value)} /></label>
        <label class="cycle-field"><span>Jumlah tanggungan keluarga</span><input class="input" type="number" min="0" step="1" value={employeeModal.family_members} oninput={(event) => patchEmployee('family_members', event.currentTarget.value)} /></label>
        <label class="cycle-field"><span>NPWP</span><input class="input" value={employeeModal.npwp} oninput={(event) => patchEmployee('npwp', event.currentTarget.value)} /></label>
        <label class="cycle-field"><span>Nama bank</span><input class="input" value={employeeModal.bank_name} oninput={(event) => patchEmployee('bank_name', event.currentTarget.value)} /></label>
        <label class="cycle-field"><span>Nomor rekening</span><input class="input" value={employeeModal.bank_account} oninput={(event) => patchEmployee('bank_account', event.currentTarget.value)} /></label>
        <label class="cycle-field cycle-field-wide"><span><input type="checkbox" checked={employeeModal.is_expatriate} onchange={(event) => patchEmployee('is_expatriate', event.currentTarget.checked)} /> &nbsp;Karyawan ekspatriat (JP tidak dipotong)</span></label>
        {#if employeeModal.id}
          <label class="cycle-field cycle-field-wide"><span>Alasan perubahan <b>(wajib)</b></span><textarea class="input" rows="2" value={employeeModal.reason} oninput={(event) => patchEmployee('reason', event.currentTarget.value)} placeholder="Misalnya: SK kenaikan jabatan No. 12/2026"></textarea></label>
        {/if}
      </div>
    </form>
  </Modal>
{/if}

{#if periodModal}
  <Modal
    title="Tambah periode penggajian"
    onClose={() => { periodModal = false }}
    maxWidth="520px"
  >
    {#snippet footer()}
      <Button variant="secondary" onclick={() => { periodModal = false }}>Batal</Button>
      <Button type="submit" form="cycle-period-form"><Icon name="Plus" size={15} /> Simpan periode</Button>
    {/snippet}
    <form id="cycle-period-form" class="cycle-form" onsubmit={savePeriod}>
      <p class="cycle-form-intro">Periode digunakan untuk mengelompokkan perhitungan, dokumen, dan jurnal penggajian.</p>
      <div class="cycle-form-grid">
        <label class="cycle-field"><span>Periode gaji</span><input class="input" type="month" required value={periodDraft.period} oninput={(event) => patchPeriod('period', event.currentTarget.value)} /></label>
        <label class="cycle-field"><span>Tanggal bayar</span><input class="input" type="date" required value={periodDraft.pay_date} oninput={(event) => patchPeriod('pay_date', event.currentTarget.value)} /></label>
      </div>
    </form>
  </Modal>
{/if}

{#if inputModal}
  <Modal
    title={`Input kehadiran — ${inputModal.line.employee.name}`}
    onClose={() => { inputModal = null }}
    maxWidth="620px"
  >
    {#snippet footer()}
      <Button variant="secondary" onclick={() => { inputModal = null }}>Batal</Button>
      <Button type="submit" form="cycle-input-form"><Icon name="Plus" size={15} /> Simpan input</Button>
    {/snippet}
    <form id="cycle-input-form" class="cycle-form" onsubmit={saveInput}>
      <p class="cycle-form-intro">Periode {activePeriod?.period}. Absen 0–{inputActiveDays} hari; lembur biasa dan libur maksimal 80 jam; keterlambatan 0–1440 menit. Jam lembur pertama pada setiap hari lembur dikali 1,5.</p>
      <div class="cycle-form-grid">
        <label class="cycle-field"><span>Hari absen</span><input class="input" type="number" min="0" max={inputActiveDays} step="1" value={inputModal.draft.absent_days} oninput={(event) => patchInput('absent_days', event.currentTarget.value)} /></label>
        <label class="cycle-field"><span>Jumlah hari lembur biasa</span><input class="input" type="number" min="1" max={inputActiveDays} step="1" value={inputModal.draft.overtime_days} oninput={(event) => patchInput('overtime_days', event.currentTarget.value)} /></label>
        <label class="cycle-field"><span>Lembur biasa (jam)</span><input class="input" type="number" min="0" max="80" value={inputModal.draft.overtime_hours} oninput={(event) => patchInput('overtime_hours', event.currentTarget.value)} /></label>
        <label class="cycle-field"><span>Lembur libur (jam)</span><input class="input" type="number" min="0" max="80" value={inputModal.draft.holiday_overtime_hours} oninput={(event) => patchInput('holiday_overtime_hours', event.currentTarget.value)} /></label>
        <label class="cycle-field"><span>Keterlambatan (menit)</span><input class="input" type="number" min="0" max="1440" step="1" value={inputModal.draft.late_minutes} oninput={(event) => patchInput('late_minutes', event.currentTarget.value)} /><small>Dicatat sebagai data waktu kerja; tidak memotong gaji otomatis.</small></label>
        <div class="cycle-field"><span>THR / Tunjangan Hari Raya (Rp)</span><input class="input" type="number" min="0" step="0.01" value={inputModal.draft.thr_amount} oninput={(event) => patchInput('thr_amount', event.currentTarget.value)} /><small>Saran prorata: {money(inputModal.line.thr_suggestion || 0)} · <button type="button" class="button ghost small" onclick={() => patchInput('thr_amount', String(inputModal.line.thr_suggestion || 0))}>pakai</button></small></div>
        <label class="cycle-field"><span>Tunjangan lain (Rp)</span><input class="input" type="number" min="0" step="1000" value={inputModal.draft.other_allowance} oninput={(event) => patchInput('other_allowance', event.currentTarget.value)} /></label>
        <label class="cycle-field"><span>Potongan lain (Rp)</span><input class="input" type="number" min="0" step="1000" value={inputModal.draft.other_deduction} oninput={(event) => patchInput('other_deduction', event.currentTarget.value)} /></label>
        <label class="cycle-field cycle-field-wide"><span>Catatan</span><textarea class="input" rows="2" value={inputModal.draft.notes} oninput={(event) => patchInput('notes', event.currentTarget.value)}></textarea></label>
      </div>
      <p class="cycle-form-hint">Simpan input lalu jalankan Hitung gaji agar perubahan tercermin pada daftar gaji.</p>
    </form>
  </Modal>
{/if}

{#if documentModal}
  <Modal
    title={`Dokumen — ${documentModal.label}`}
    onClose={() => { documentModal = null }}
    maxWidth="560px"
  >
    {#snippet footer()}
      <Button variant="secondary" onclick={() => { documentModal = null }}>Batal</Button>
      <Button type="submit" form="cycle-document-form"><Icon name="Plus" size={15} /> Simpan dokumen</Button>
    {/snippet}
    <form id="cycle-document-form" class="cycle-form" onsubmit={saveDocument}>
      <p class="cycle-form-intro">{documentModal.description}</p>
      <div class="cycle-form-grid">
        <label class="cycle-field"><span>Nomor referensi</span><input class="input" value={documentModal.reference_no} oninput={(event) => patchDocument('reference_no', event.currentTarget.value)} placeholder="SK-12/2026" /></label>
        <label class="cycle-field"><span>Tanggal dokumen</span><input class="input" type="date" value={documentModal.doc_date} oninput={(event) => patchDocument('doc_date', event.currentTarget.value)} /></label>
        <label class="cycle-field cycle-field-wide"><span>Judul / keterangan</span><input class="input" value={documentModal.title} oninput={(event) => patchDocument('title', event.currentTarget.value)} /></label>
        <label class="cycle-field"><span>Status</span><select class="input" value={documentModal.status} onchange={(event) => patchDocument('status', event.currentTarget.value)}><option value="DRAFT">Draft</option><option value="VERIFIED">Terverifikasi</option></select></label>
        <label class="cycle-field cycle-field-wide"><span>Catatan</span><textarea class="input" rows="2" value={documentModal.note} oninput={(event) => patchDocument('note', event.currentTarget.value)}></textarea></label>
      </div>
    </form>
  </Modal>
{/if}

{#if slipModal}
  <Modal
    title={`Slip gaji — ${slipModal.employee.name}`}
    className="payslip-modal"
    onClose={() => { slipModal = null }}
    maxWidth="720px"
  >
    {#snippet footer()}
      <Button variant="secondary" onclick={() => { slipModal = null }}>Tutup</Button>
      <Button onclick={() => window.print()}><Icon name="Printer" size={15} /> Cetak / simpan PDF</Button>
    {/snippet}
    {#if slipModal.run}
      {@const run = slipModal.run}
      {@const calc = readCalculation(run.calculation_json)}
      {@const wageBasis = Number(calc.wageBasis ?? (Number(calc.basic || 0) + Number(calc.fixedAllowance || 0)))}
      {@const proratedWage = Number(calc.proratedWage ?? wageBasis)}
      {@const activeDays = Number(calc.activeDays ?? calc.calendarDays ?? 0)}
      {@const calendarDays = Number(calc.calendarDays ?? 0)}
      {@const employeeBpjs = Number(run.bpjs_kesehatan_employee || 0) + Number(run.jht_employee || 0) + Number(run.jp_employee || 0)}
      <p class="cycle-form-intro">{slipModal.employee.employee_code} · {slipModal.employee.department || '—'} · {activePeriod ? periodLabel(activePeriod.period) : '—'} · Pajak {run.tax_mode === 'TER' ? `TER kategori ${run.tax_category || '—'}` : 'Pasal 17 tahunan'}</p>
      <p class="cycle-form-hint">Keterlambatan tercatat: {Number(calc.lateMinutes ?? slipModal.input?.late_minutes ?? 0)} menit (data waktu kerja, bukan potongan otomatis).</p>
      <div class="cycle-breakdown">
        <div><p class="cycle-form-intro">Pendapatan</p>
          {@render detailRow('Gaji pokok', 'Upah dasar', calc.basic)}
          {@render detailRow('Tunjangan tetap', 'Komponen tetap', calc.fixedAllowance)}
          {@render detailRow('Penyesuaian hari aktif', `${activeDays || '—'} dari ${calendarDays || '—'} hari`, proratedWage - wageBasis)}
          {@render detailRow('Potongan absen', 'Dikurangkan dari upah prorata', -Number(calc.absenceDeduction || 0))}
          {@render detailRow('Uang lembur', 'Lembur biasa dan libur', run.overtime_pay)}
          {@render detailRow('THR', 'Kena PPh, tidak masuk basis BPJS', run.thr_amount)}
          {@render detailRow('Tunjangan lain', 'Input tambahan', run.other_allowance)}
          {@render detailRow('Gaji kotor', 'Total upah sebelum potongan', run.gross_cash)}
        </div>
        <div><p class="cycle-form-intro">Potongan karyawan</p>
          {@render detailRow('BPJS Kesehatan', `Dasar ${money(calc.healthBase)}`, run.bpjs_kesehatan_employee)}
          {@render detailRow('JHT', '2% dari upah', run.jht_employee)}
          {@render detailRow('JP', `Dasar ${money(calc.jpBase)}`, run.jp_employee)}
          {@render detailRow('Bruto pajak', 'Dasar PPh 21', run.tax_bruto)}
          {@render detailRow('PPh 21', run.tax_mode === 'TER' ? `TER kategori ${run.tax_category || '—'}` : 'Pasal 17 tahunan', run.pph21)}
          {@render detailRow('Potongan lain', 'Input tambahan', run.other_deduction)}
        </div>
        <div><p class="cycle-form-intro">Iuran pemberi kerja</p>
          {@render detailRow('BPJS Kesehatan', '4%', run.bpjs_kesehatan_employer)}
          {@render detailRow('JHT', '3,7%', run.jht_employer)}
          {@render detailRow('JP', '2%', run.jp_employer)}
          {@render detailRow('JKK', `Kelas risiko · ${String(Number(calc.jkkRate || 0) * 100).replace('.', ',')}%`, run.jkk_employer)}
          {@render detailRow('JKM', '0,3%', run.jkm_employer)}
          {@render detailRow('Total iuran employer', 'Di luar gaji kotor', run.employer_contribution)}
          {@render detailRow('Total biaya employer', 'Gaji kotor + iuran', run.employer_cost)}
        </div>
      </div>
      <div class="cycle-form-total"><span>Gaji bersih<small>Gaji kotor dikurangi BPJS karyawan ({money(employeeBpjs)}), PPh 21, dan potongan lain</small></span><strong>{money(run.net_pay)}</strong></div>
      <div class="cycle-form-total" style="margin-top: 8px"><span>Dasar perhitungan<small>Upah sejam = dasar upah / 173 · PTKP tahunan</small></span><strong>{money(Number(calc.wageBasis || 0) / 173)} <small style="display: block; text-align: right">PTKP {money(calc.ptkp)}</small></strong></div>
      <p class="cycle-form-hint">Jurnal yang dihasilkan: {periodJournals.length} jurnal payroll untuk periode ini.</p>
      <JournalList entries={periodJournals} limit={2} />
    {:else}
      <CycleEmpty>Periode ini belum dihitung untuk karyawan tersebut.</CycleEmpty>
    {/if}
  </Modal>
{/if}
