// Membangun deck Finova (fokus siklus penggajian) lewat DeckCraft CLI.
// Jalankan: node deck/build_deckcraft.cjs lalu
//   deckcraft-cli run --cmd-file deck/deckcraft-commands.txt --save deck/Finova_Sistem_Penggajian_Maid_Caffe.pptx
const fs = require('node:fs')
const path = require('node:path')

const CREAM = 'FDF7F2'
const ROSE = 'B04A5A'
const ROSE_DARK = '8E3746'
const BLUSH = 'F6E7E1'
const MOCHA = '6E5B55'
const INK = '2B2320'
const MUTED = '8A7A72'
const WHITE = 'FFFFFF'
const GOLD = 'C2A05A'

const HEAD = 'Cambria'
const BODY = 'Calibri'

const cmds = []
const add = (id, params) => cmds.push(params === undefined ? id : `${id}=${JSON.stringify(params)}`)

let firstBg = true
function bg(color) {
  if (!firstBg) add('slide.new', { layout: 'blank' })
  firstBg = false
  add('design.background', { color })
}

function box(x, y, w, h, fill, opts = {}) {
  add('shape.insert', { preset: opts.preset || 'roundRect', rect: [x, y, w, h] })
  if (fill) add('shape.fill', { color: fill })
  else add('shape.fill', { none: true })
  if (opts.line) add('shape.line', { color: opts.line, width: opts.lw || 1 })
  else add('shape.line', { none: true })
  if (opts.shadow === false) add('shape.effects', { shadow: 'none' })
}

function text(x, y, w, h, str, o = {}) {
  add('insert.textBox', { rect: [x, y, w, h], text: str })
  add('format.fontDialog', {
    family: o.font || BODY,
    size: o.size || 14,
    bold: Boolean(o.bold),
    italic: Boolean(o.italic),
    color: o.color || INK
  })
  add('format.align', { align: o.align || 'left' })
  add('format.anchor', { anchor: o.anchor || 'top' })
  if (o.spacing) add('format.lineSpacing', { lines: o.spacing })
  if (o.spaceAfter !== undefined) add('format.paragraph', { spaceAfter: o.spaceAfter })
  if (o.bullets) add('format.bullets', { on: true, char: '•', color: o.bulletColor || ROSE })
}

function slide(name) {
  add('slide.new', { layout: 'blank' })
  if (name) add('slide.rename', { name })
}

function chrome(n, section) {
  add('shape.insert', { preset: 'rect', rect: [0, 0, 960, 6] })
  add('shape.fill', { color: ROSE })
  add('shape.line', { none: true })
  text(64, 500, 520, 18, `FINOVA · ${section.toUpperCase()}`, { size: 8, color: MUTED, bold: true })
  text(860, 500, 36, 18, String(n).padStart(2, '0'), { size: 9, color: ROSE, bold: true, align: 'right' })
}

function kicker(x, y, str) {
  text(x, y, 520, 16, str.toUpperCase(), { size: 9, bold: true, color: ROSE, spacing: 1 })
}

function title(x, y, str, size = 34, w = 780) {
  text(x, y, w, size + 14, str, { size, bold: true, color: INK, font: HEAD, spacing: 1.05 })
}

function card(x, y, w, h, fill = WHITE, line = 'EADFD8') {
  box(x, y, w, h, fill, { line, lw: 0.75 })
}

// ---------- 1. Sampul ----------
add('file.new', { blank: true, size: [960, 540] })
add('slide.new', { layout: 'blank' })
add('slide.rename', { name: 'Sampul' })
bg(CREAM)
box(0, 0, 356, 540, ROSE, { preset: 'rect' })
add('shape.insert', { preset: 'ellipse', rect: [92, 172, 236, 236] })
add('shape.fill', { none: true })
add('shape.line', { color: 'E7C9CE', width: 1 })
add('shape.insert', { preset: 'ellipse', rect: [180, 300, 40, 40] })
add('shape.fill', { color: CREAM })
add('shape.line', { none: true })
text(96, 474, 260, 30, 'MAID CAFFE FINOVA', { size: 8, bold: true, color: 'F3D9DD', spacing: 2 })
text(404, 84, 500, 16, 'PROYEK SISTEM AKUNTANSI · SEMESTER 7', { size: 9, bold: true, color: ROSE, spacing: 1.4 })
text(404, 112, 500, 92, 'Finova', { size: 62, bold: true, color: INK, font: HEAD })
text(404, 208, 480, 40, 'Sistem Penggajian & SDM Maid Caffe', { size: 20, color: ROSE_DARK, font: HEAD })
text(404, 262, 470, 64, 'Satu siklus, dikerjakan tuntas: data karyawan, kehadiran, perhitungan, pembayaran, dan jurnal penggajian.', { size: 12, color: MOCHA, spacing: 1.35 })
add('shape.insert', { preset: 'rect', rect: [404, 392, 44, 2] })
add('shape.fill', { color: GOLD })
add('shape.line', { none: true })
text(404, 408, 460, 16, 'SIKLUS PENGGAJIAN · DESEMBER 2026', { size: 9, bold: true, color: MOCHA })
text(404, 432, 480, 16, 'Disusun mengacu pada BAB V — Sistem Penggajian atau SDM', { size: 9, color: MUTED })

// ---------- 2. Fokus ----------
bg(CREAM)
kicker(64, 54, 'Ruang lingkup')
title(64, 76, 'Fokus pada siklus penggajian')
text(64, 130, 780, 40, 'Tiga siklus sekaligus membuat analisis dangkal. Siklus penggajian dipilih karena paling padat aturan: pajak, BPJS, lembur, prorata, dan jejak audit.', { size: 11.5, color: MOCHA, spacing: 1.3 })

const reasons = [
  ['Beban administratif', 'Gaji 9 karyawan dihitung manual setiap bulan: prorata, lembur, THR, dan potongan.'],
  ['Risiko salah bayar', 'Karyawan yang sudah keluar masih bisa terbayar bila data induk tidak terkendali.'],
  ['Kepatuhan', 'TER, Pasal 17, dan enam program BPJS punya tarif serta plafon berbeda.']
]
reasons.forEach(([h, b], i) => {
  const x = 64 + i * 288
  card(x, 204, 264, 168)
  text(x + 20, 222, 40, 16, `0${i + 1}`, { size: 10, bold: true, color: ROSE })
  text(x + 20, 244, 224, 24, h, { size: 14, bold: true, color: INK })
  text(x + 20, 274, 224, 82, b, { size: 10, color: MOCHA, spacing: 1.25 })
})
text(64, 400, 800, 24, 'Konsekuensi: modul pendapatan dan pengeluaran disembunyikan dari navigasi, bukan dihapus.', { size: 10, italic: true, color: MUTED })
chrome(2, 'Ruang lingkup')

// ---------- 3. Tujuan ----------
bg(CREAM)
kicker(64, 54, 'Tujuan')
title(64, 76, 'Apa yang harus dijamin sistem')
const goals = [
  ['Gaji tepat waktu', 'Periode, tanggal bayar, dan status persetujuan terkendali.'],
  ['Nilai akurat', 'Gaji, tunjangan, lembur, dan potongan dihitung dari data, bukan salinan manual.'],
  ['Tidak ada karyawan fiktif', 'Hanya karyawan aktif pada periode yang masuk daftar penerima.'],
  ['Kerahasiaan', 'Akses per peran; slip hanya untuk karyawan yang bersangkutan.'],
  ['Informasi biaya tenaga kerja', 'Beban gaji dan iuran pemberi kerja siap masuk laporan keuangan.']
]
goals.forEach(([h, b], i) => {
  const y = 146 + i * 66
  add('shape.insert', { preset: 'ellipse', rect: [64, y + 4, 16, 16] })
  add('shape.fill', { color: BLUSH })
  add('shape.line', { none: true })
  text(64, y + 3, 16, 16, String(i + 1), { size: 8, bold: true, color: ROSE, align: 'center' })
  text(96, y, 300, 20, h, { size: 12.5, bold: true, color: INK })
  text(96, y + 20, 720, 34, b, { size: 10, color: MOCHA })
})
chrome(3, 'Tujuan')

// ---------- 4. Lima aktivitas ----------
bg(CREAM)
kicker(64, 54, 'Alur kerja')
title(64, 76, 'Lima aktivitas siklus penggajian')
const acts = [
  ['Data karyawan', 'SDM mencatat identitas, kontrak, PTKP, dan rekening.'],
  ['Kehadiran & jam kerja', 'Absensi, keterlambatan, lembur, dan hari aktif.'],
  ['Perhitungan gaji', 'Prorata, lembur, THR, BPJS, dan PPh 21.'],
  ['Pembayaran', 'Transfer bank setelah daftar penerima diverifikasi.'],
  ['Pencatatan akuntansi', 'Jurnal akrual dan pembayaran otomatis.']
]
acts.forEach(([h, b], i) => {
  const x = 64 + i * 172
  card(x, 150, 156, 214, i === 2 ? BLUSH : WHITE, i === 2 ? 'DCC3C8' : 'EADFD8')
  text(x + 16, 168, 32, 16, `0${i + 1}`, { size: 9, bold: true, color: ROSE })
  text(x + 16, 192, 124, 44, h, { size: 12, bold: true, color: INK, spacing: 1.1 })
  text(x + 16, 246, 124, 100, b, { size: 9.5, color: MOCHA, spacing: 1.25 })
})
add('shape.insert', { preset: 'rightArrow', rect: [64, 392, 780, 10] })
add('shape.fill', { color: BLUSH })
add('shape.line', { none: true })
text(64, 414, 800, 18, 'Setiap aktivitas menghasilkan dokumen: data induk, daftar hadir, daftar gaji, bukti transfer, dan jurnal.', { size: 9.5, color: MUTED })
chrome(4, 'Alur kerja')

// ---------- 5. Data karyawan ----------
bg(CREAM)
kicker(64, 54, 'Data induk')
title(64, 76, 'Menambah, mengubah, dan memberhentikan')
const emp = [
  ['Tambah', 'Formulir data induk: kode, nama, bagian, jabatan, kontrak, PTKP, NPWP, bank, gaji pokok, tunjangan.', 'Langsung tersimpan sebagai karyawan aktif.'],
  ['Ubah', 'Perubahan gaji atau data pribadi diajukan, bukan langsung menimpa.', 'Menunggu persetujuan ADMIN, AKUNTANSI, atau Manajer SDM.'],
  ['Pecat / nonaktif', 'Status menjadi INACTIVE dengan tanggal keluar (exit_date) dan alasan.', 'Otomatis keluar dari perhitungan periode setelah tanggal itu.']
]
emp.forEach(([h, a, b], i) => {
  const x = 64 + i * 288
  card(x, 146, 264, 236)
  text(x + 20, 164, 224, 18, h, { size: 13, bold: true, color: ROSE_DARK })
  text(x + 20, 192, 224, 100, a, { size: 10, color: INK, spacing: 1.25 })
  text(x + 20, 300, 224, 64, b, { size: 9, italic: true, color: MUTED, spacing: 1.2 })
})
card(64, 400, 832, 54, BLUSH, 'E4CBD0')
text(84, 412, 792, 32, 'Tidak ada tombol hapus permanen: karyawan diberhentikan, bukan dihapus, agar riwayat gaji dan jurnal tetap dapat ditelusuri.', { size: 10, bold: true, color: ROSE_DARK })
chrome(5, 'Data karyawan')

// ---------- 6. Komponen ----------
bg(CREAM)
kicker(64, 54, 'Perhitungan')
title(64, 76, 'Tiga lapis angka pada satu slip')
const comps = [
  ['Pendapatan', ['Gaji pokok', 'Tunjangan tetap', 'Penyesuaian hari aktif', 'Lembur (upah / 173)', 'THR prorata', 'Tunjangan lain'], WHITE],
  ['Potongan karyawan', ['BPJS Kesehatan 1%', 'JHT 2%', 'JP 1%', 'PPh 21 (TER / Pasal 17)', 'Potongan absen', 'Potongan lain'], BLUSH],
  ['Iuran pemberi kerja', ['BPJS Kesehatan 4%', 'JHT 3,7%', 'JP 2%', 'JKK sesuai kelas risiko', 'JKM 0,3%', 'Bukan pengurang gaji'], WHITE]
]
comps.forEach(([h, items, fill], i) => {
  const x = 64 + i * 288
  card(x, 146, 264, 268, fill)
  text(x + 20, 164, 224, 18, h, { size: 12.5, bold: true, color: INK })
  text(x + 20, 196, 224, 190, items.join('\n'), { size: 10.5, color: MOCHA, spacing: 1.55 })
})
text(64, 432, 820, 18, 'Gaji bersih = gaji kotor − potongan karyawan. Iuran pemberi kerja menambah biaya perusahaan, bukan mengurangi gaji.', { size: 9.5, color: MUTED })
chrome(6, 'Perhitungan')

// ---------- 7. Pajak & BPJS ----------
bg(CREAM)
kicker(64, 54, 'Kepatuhan 2026')
title(64, 76, 'Pajak dan BPJS berganti aturan di Desember')
card(64, 146, 396, 200)
text(84, 164, 356, 20, 'Januari – November', { size: 11, bold: true, color: ROSE })
text(84, 188, 356, 26, 'TER bulanan', { size: 18, bold: true, color: INK, font: HEAD })
text(84, 224, 356, 96, 'Tarif efektif rata-rata per kategori PTKP. Cepat, tetapi bukan penghitungan tahunan.', { size: 10, color: MOCHA, spacing: 1.3 })

card(500, 146, 396, 200, BLUSH, 'E4CBD0')
text(520, 164, 356, 20, 'Desember / bulan keluar', { size: 11, bold: true, color: ROSE_DARK })
text(520, 188, 356, 26, 'Pasal 17 tahunan', { size: 18, bold: true, color: INK, font: HEAD })
text(520, 224, 356, 96, 'Penghitungan setahun penuh, dikurangi PPh yang sudah dipotong. Selisih bisa kurang atau lebih bayar.', { size: 10, color: MOCHA, spacing: 1.3 })

text(64, 372, 300, 18, 'PLAFON BPJS', { size: 8.5, bold: true, color: MUTED, spacing: 1.2 })
text(64, 392, 820, 48, 'Kesehatan: dasar upah maksimum Rp 12.000.000 · Jaminan Pensiun: maksimum Rp 10.547.400 · JKK/JKM: seluruh upah.', { size: 11, color: INK })
chrome(7, 'Kepatuhan')

// ---------- 8. Slip gaji ----------
bg(CREAM)
kicker(64, 54, 'Keluaran')
title(64, 76, 'Slip gaji yang bisa dipertanggungjawabkan')
const slip = [
  ['Kop', 'Nama dan alamat perusahaan, periode, nomor slip.'],
  ['Identitas', 'Kode, jabatan, bagian, kontrak, PTKP, NPWP, rekening, hari aktif.'],
  ['Rincian', 'Pendapatan dan potongan berpasangan dengan subtotal.'],
  ['Take-home pay', 'Nilai bersih + terbilang, agar tidak salah baca.'],
  ['Pengesahan', 'Kolom pembuat dan penerima, catatan kerahasiaan.']
]
slip.forEach(([h, b], i) => {
  const y = 146 + i * 62
  text(64, y, 20, 18, `0${i + 1}`, { size: 9, bold: true, color: ROSE })
  text(96, y, 220, 18, h, { size: 11.5, bold: true, color: INK })
  text(96, y + 18, 400, 34, b, { size: 9.5, color: MOCHA })
})

card(540, 146, 356, 300, WHITE, 'E0D3CC')
text(560, 162, 316, 18, 'MAID CAFFE FINOVA', { size: 11, bold: true, color: INK, font: HEAD })
text(560, 182, 200, 14, 'SLIP GAJI · Desember 2026', { size: 8, color: MUTED })
add('shape.insert', { preset: 'rect', rect: [560, 202, 316, 1] })
add('shape.fill', { color: 'E0D3CC' })
add('shape.line', { none: true })
text(560, 212, 150, 14, 'Ayu Lestari · MC-001', { size: 8.5, color: MOCHA })
text(560, 228, 150, 14, 'Maid · Pelayanan', { size: 8.5, color: MOCHA })
text(560, 252, 130, 14, 'Gaji pokok', { size: 8.5, color: MOCHA })
text(730, 252, 146, 14, 'Rp 3.500.000', { size: 8.5, color: INK, align: 'right' })
text(560, 268, 130, 14, 'Tunjangan tetap', { size: 8.5, color: MOCHA })
text(730, 268, 146, 14, 'Rp 300.000', { size: 8.5, color: INK, align: 'right' })
text(560, 284, 130, 14, 'BPJS + PPh 21', { size: 8.5, color: MOCHA })
text(730, 284, 146, 14, '− Rp 49.032', { size: 8.5, color: ROSE_DARK, align: 'right' })
box(560, 310, 316, 56, ROSE)
text(576, 322, 180, 14, 'GAJI BERSIH', { size: 8, bold: true, color: 'F3D9DD' })
text(576, 338, 250, 18, 'Rp 1.176.774', { size: 14, bold: true, color: WHITE })
text(560, 380, 316, 28, 'Terbilang: satu juta seratus tujuh puluh enam ribu tujuh ratus tujuh puluh empat rupiah.', { size: 7.5, italic: true, color: MUTED })
text(560, 412, 316, 20, 'Dibuat oleh Bagian Penggajian · Diterima oleh karyawan', { size: 7.5, color: MUTED })
chrome(8, 'Keluaran')

// ---------- 9. Jurnal ----------
bg(CREAM)
kicker(64, 54, 'Akuntansi')
title(64, 76, 'Jurnal terbentuk otomatis')
card(64, 146, 832, 96)
text(84, 160, 260, 18, 'Akrual gaji', { size: 11, bold: true, color: ROSE })
text(84, 184, 792, 44, 'Dr 5200 Beban Gaji & Upah   ·   Cr 2110 Utang Gaji   ·   Cr 2130 Utang BPJS   ·   Cr 2140 Utang PPh 21', { size: 10.5, color: INK })
card(64, 254, 832, 96, BLUSH, 'E4CBD0')
text(84, 268, 260, 18, 'Pembayaran gaji', { size: 11, bold: true, color: ROSE_DARK })
text(84, 292, 792, 44, 'Dr 2110 Utang Gaji   ·   Cr 1110 Kas / Bank   ·   selisih potongan dibersihkan saat pembayaran', { size: 10.5, color: INK })
text(64, 372, 820, 40, 'Nominal jurnal mengikuti hasil perhitungan per karyawan, sehingga total daftar gaji, utang, dan beban selalu sama.', { size: 10, color: MUTED })
chrome(9, 'Akuntansi')

// ---------- 10. Pengendalian ----------
bg(CREAM)
kicker(64, 54, 'Pengendalian internal')
title(64, 76, 'Empat peran, dua kontrol wajib')
const roles = [['SDM', 'Data induk & pengajuan perubahan'], ['Pencatat waktu', 'Kehadiran, lembur, hari aktif'], ['Penggajian', 'Hitung, setujui, hasilkan slip'], ['Keuangan', 'Verifikasi & transfer bank']]
roles.forEach(([h, b], i) => {
  const x = 64 + i * 210
  card(x, 146, 190, 110)
  text(x + 16, 160, 158, 18, h, { size: 11, bold: true, color: ROSE })
  text(x + 16, 184, 158, 56, b, { size: 9, color: MOCHA, spacing: 1.2 })
})
card(64, 276, 400, 150)
text(84, 292, 360, 18, 'Verifikasi daftar penerima', { size: 11, bold: true, color: INK })
text(84, 316, 360, 96, 'Jumlah penerima dan nominal dicocokkan dengan daftar gaji sebelum transfer. Hasil verifikasi disimpan sebagai bukti.', { size: 9.5, color: MOCHA, spacing: 1.25 })
card(496, 276, 400, 150, BLUSH, 'E4CBD0')
text(516, 292, 360, 18, 'Rekonsiliasi bank', { size: 11, bold: true, color: INK })
text(516, 316, 360, 96, 'Total gaji bersih, utang gaji akrual, dan saldo rekening harus berselisih nol sebelum periode ditutup.', { size: 9.5, color: MOCHA, spacing: 1.25 })
chrome(10, 'Pengendalian')

// ---------- 11. Kesesuaian ----------
bg(CREAM)
kicker(64, 54, 'Penilaian')
title(64, 76, 'Sejauh mana memenuhi BAB V')
card(64, 146, 400, 300)
text(84, 162, 360, 18, 'Sudah tersedia', { size: 12, bold: true, color: ROSE })
text(84, 192, 360, 230, 'Data induk karyawan\nPerhitungan gaji, lembur, THR, dan prorata\nEnam program BPJS + PPh 21\nPersetujuan perubahan data\nPemisahan tugas & verifikasi penerima\nJurnal akrual dan pembayaran\nSlip gaji siap cetak', { size: 10, color: INK, spacing: 1.55 })
card(496, 146, 400, 300, BLUSH, 'E4CBD0')
text(516, 162, 360, 18, 'Belum tersedia', { size: 12, bold: true, color: ROSE_DARK })
text(516, 192, 360, 230, 'Buku besar & buku pembantu piutang/utang\nNeraca saldo sebelum & sesudah penyesuaian\nJurnal penyesuaian dan jurnal penutup\nLaporan keuangan: laba rugi, neraca, arus kas\nIntegrasi bank & pelaporan pajak elektronik\nPortal karyawan mandiri', { size: 10, color: INK, spacing: 1.55 })
text(64, 462, 820, 16, 'Kesenjangan ini disengaja: fokus pada pengendalian dan akuntansi, bukan integrasi pihak ketiga.', { size: 9, italic: true, color: MUTED })
chrome(11, 'Penilaian')

// ---------- 12. Penutup ----------
bg(ROSE_DARK)
text(64, 96, 700, 16, 'PENUTUP', { size: 9, bold: true, color: 'EBC9CE', spacing: 2 })
text(64, 132, 760, 96, 'Satu siklus, dikerjakan tuntas.', { size: 40, bold: true, color: WHITE, font: HEAD, spacing: 1.1 })
text(64, 246, 720, 80, 'Data karyawan yang terkendali, perhitungan yang dapat diaudit, dan jurnal yang seimbang — itulah nilai sistem penggajian.', { size: 13, color: 'F6E2E5', spacing: 1.4 })
add('shape.insert', { preset: 'rect', rect: [64, 356, 44, 2] })
add('shape.fill', { color: 'EBC9CE' })
add('shape.line', { none: true })
text(64, 376, 560, 18, 'Langkah berikutnya', { size: 9, bold: true, color: 'EBC9CE', spacing: 1.4 })
text(64, 398, 700, 60, 'Mengisi profil perusahaan, melengkapi delapan dokumen periode, lalu menjalankan siklus Desember 2026 sampai pembayaran.', { size: 11, color: WHITE, spacing: 1.3 })
text(64, 486, 400, 16, 'FINOVA · MAID CAFFE FINOVA', { size: 8, bold: true, color: 'EBC9CE', spacing: 2 })

const out = path.join(__dirname, 'deckcraft-commands.txt')
fs.writeFileSync(out, cmds.join('\n') + '\n', 'utf8')
console.log(`Wrote ${cmds.length} commands to ${out}`)
