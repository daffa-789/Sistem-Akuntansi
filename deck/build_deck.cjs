/* Finova — Sistem Akuntansi Maid Caffe
 * Deck akuntansi (tanpa materi teknis informatika).
 * Canvas 13.333 x 7.5 in (1280 x 720 px @96dpi).
 */
const pptxgen = require("pptxgenjs");

const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE";
pres.author = "Finova";
pres.company = "Finova";
pres.subject = "Sistem Akuntansi Maid Caffe";
pres.title = "Finova — Sistem Akuntansi Maid Caffe";

const C = {
  bg: "FDF7F2",
  ink: "2B211E",
  rose: "B04A5A",
  roseDark: "73303B",
  blush: "F6E7E1",
  mocha: "6E5B55",
  line: "E4D3CB",
  white: "FFFFFF",
};

const M = 0.625;
const TITLE_W = 12.08;
const ST = pres.ShapeType;

function newSlide(bgColor) {
  const s = pres.addSlide();
  s.background = { color: bgColor || C.bg };
  return s;
}

function text(s, str, o) {
  s.addText(str, Object.assign({
    fontFace: "Calibri",
    fontSize: 14,
    color: C.ink,
    margin: 0,
    valign: "top",
    isTextBox: true,
  }, o));
}

function kicker(s, str) {
  text(s, str, {
    x: M, y: 0.54, w: 9, h: 0.24,
    fontSize: 9, bold: true, color: C.rose, charSpacing: 2.2,
  });
}

function title(s, str, h) {
  text(s, str, {
    x: M, y: 0.82, w: TITLE_W, h: h || 0.95,
    fontFace: "Cambria", fontSize: 26, bold: true, color: C.ink,
    lineSpacing: 30,
  });
}

function footer(s, n) {
  text(s, "Finova · Sistem Akuntansi Maid Caffe", {
    x: M, y: 7.06, w: 7.5, h: 0.2, fontSize: 9, color: C.mocha,
  });
  s.addShape(ST.ellipse, {
    x: 12.4, y: 6.95, w: 0.31, h: 0.31,
    fill: { color: C.rose }, line: { color: C.rose, width: 0 },
  });
  text(s, String(n), {
    x: 12.4, y: 6.95, w: 0.31, h: 0.31,
    fontSize: 9, bold: true, color: C.white, align: "center", valign: "middle",
  });
}

function card(s, x, y, w, h, opts) {
  const o = opts || {};
  s.addShape(ST.roundRect, {
    x, y, w, h,
    fill: { color: o.fill || C.white },
    line: o.line === null ? { color: o.fill || C.white, width: 0 }
      : { color: o.line || C.line, width: o.lineWidth || 1, dashType: o.dash || "solid" },
    rectRadius: o.radius === undefined ? 0.06 : o.radius,
  });
}

function hline(s, x, y, w, color, width) {
  s.addShape(ST.line, {
    x, y, w, h: 0,
    line: { color: color || C.line, width: width || 1 },
  });
}

function arrow(s, x, y, w, color) {
  s.addShape(ST.line, {
    x, y, w, h: 0,
    line: { color: color || C.rose, width: 1.5, endArrowType: "triangle" },
  });
}

/* ------------------------------------------------------------------ 01 COVER */
{
  const s = newSlide();

  s.addShape(ST.rect, {
    x: 8.35, y: 0, w: 4.983, h: 7.5,
    fill: { color: C.rose }, line: { color: C.rose, width: 0 },
  });
  s.addShape(ST.ellipse, {
    x: 9.0, y: 2.05, w: 3.7, h: 3.7,
    fill: { color: C.rose }, line: { color: C.bg, width: 1.5 },
  });
  s.addShape(ST.ellipse, {
    x: 9.72, y: 2.77, w: 2.26, h: 2.26,
    fill: { color: C.bg }, line: { color: C.bg, width: 0 },
  });
  s.addShape(ST.ellipse, {
    x: 11.78, y: 3.5, w: 0.56, h: 0.56,
    fill: { color: C.rose }, line: { color: C.bg, width: 2 },
  });
  text(s, "MAID CAFFE FINOVA", {
    x: 9.0, y: 6.2, w: 3.7, h: 0.25,
    fontSize: 9, bold: true, color: C.bg, align: "center", charSpacing: 3,
  });

  text(s, "PROYEK SISTEM AKUNTANSI · SEMESTER 7", {
    x: 0.9, y: 1.22, w: 7.0, h: 0.24,
    fontSize: 9, bold: true, color: C.rose, charSpacing: 2.2,
  });
  text(s, "Finova", {
    x: 0.9, y: 1.58, w: 7.0, h: 1.35,
    fontFace: "Cambria", fontSize: 76, bold: true, color: C.ink,
  });
  text(s, "Sistem Akuntansi Maid Caffe", {
    x: 0.9, y: 3.02, w: 7.0, h: 0.5,
    fontFace: "Cambria", fontSize: 24, color: C.roseDark,
  });
  text(s, "Siklus pendapatan, pengeluaran, dan penggajian berbagi satu buku besar: 14 akun, jurnal debit–kredit seimbang, dan jejak audit.", {
    x: 0.9, y: 3.72, w: 6.3, h: 0.95,
    fontSize: 14, color: C.mocha, lineSpacing: 21,
  });

  const metaY = 5.95;
  text(s, "Siklus B · C · E", { x: 0.9, y: metaY, w: 2.2, h: 0.24, fontSize: 11, bold: true, color: C.ink });
  text(s, "14 akun", { x: 3.25, y: metaY, w: 2.0, h: 0.24, fontSize: 11, bold: true, color: C.ink });
  text(s, "Desember 2026", { x: 5.45, y: metaY, w: 2.2, h: 0.24, fontSize: 11, bold: true, color: C.ink });
  hline(s, 0.9, 6.32, 6.6, C.line, 1);
  text(s, "Disusun mengacu pada BAB V — Siklus Utama dalam Sistem Informasi Akuntansi.", {
    x: 0.9, y: 6.48, w: 6.6, h: 0.3, fontSize: 10.5, color: C.mocha,
  });
}

/* ------------------------------------------------------- 02 MASALAH / KONTEKS */
{
  const s = newSlide();
  kicker(s, "01 · KONTEKS");
  title(s, "Tiga siklus kafe maid berjalan tanpa catatan yang saling mengunci", 1.05);

  text(s, "3", {
    x: M, y: 1.95, w: 3.3, h: 2.1,
    fontFace: "Cambria", fontSize: 128, bold: true, color: C.rose, lineSpacing: 132,
  });
  text(s, "siklus utama", {
    x: M, y: 4.12, w: 3.3, h: 0.3, fontSize: 15, bold: true, color: C.ink,
  });
  text(s, "Pendapatan, pengeluaran, dan penggajian memakai buku besar yang sama, sehingga satu transaksi tidak bisa berdiri sendiri.", {
    x: M, y: 4.5, w: 3.4, h: 1.2, fontSize: 13.5, color: C.mocha, lineSpacing: 19,
  });

  s.addShape(ST.line, { x: 4.45, y: 2.05, w: 0, h: 4.25, line: { color: C.line, width: 1 } });

  const items = [
    ["01", "Pendapatan cepat, pencatatan tertinggal", "Pesanan tunai, member, dan korporat bercampur. Penjualan kredit berjalan tanpa persetujuan dan tanpa cek limit piutang."],
    ["02", "Belanja tanpa pencocokan dokumen", "Bahan kopi, kostum maid, dan utilitas dibeli lewat PO, diterima gudang, lalu ditagih pemasok dengan angka yang tidak selalu sama."],
    ["03", "Gaji shift rawan salah hitung", "Lembur, THR prorata, enam program BPJS, dan PPh 21 dengan dua metode berbeda menumpuk di satu periode."],
  ];
  items.forEach(([no, head, body], i) => {
    const y = 2.0 + i * 1.42;
    text(s, no, { x: 4.88, y, w: 0.6, h: 0.24, fontSize: 10, bold: true, color: C.rose, charSpacing: 1.5 });
    text(s, head, { x: 5.45, y: y - 0.02, w: 7.2, h: 0.32, fontSize: 16.5, bold: true, color: C.ink });
    text(s, body, { x: 5.45, y: y + 0.36, w: 7.2, h: 0.8, fontSize: 13.5, color: C.mocha, lineSpacing: 19 });
  });

  footer(s, 2);
}

/* ------------------------------------------------------------- 03 RUANG LINGKUP */
{
  const s = newSlide();
  kicker(s, "01 · RUANG LINGKUP");
  title(s, "Tiga siklus, satu buku besar", 0.7);

  const rows = [
    ["B", "Siklus pendapatan", "Pesanan menu → penyajian → faktur tunai atau kredit → penerimaan kas → setoran bank."],
    ["C", "Siklus pengeluaran", "Permintaan pembelian → PO → penerimaan barang → faktur pemasok → pembayaran."],
    ["E", "Penggajian / SDM", "Data karyawan → kehadiran dan lembur → hitung gaji → dua kontrol → pembayaran."],
  ];
  rows.forEach(([code, head, body], i) => {
    const y = 1.95 + i * 1.4;
    text(s, code, {
      x: M, y: y - 0.08, w: 0.7, h: 0.7,
      fontFace: "Cambria", fontSize: 34, bold: true, color: C.rose,
    });
    text(s, head, { x: 1.38, y, w: 6.4, h: 0.32, fontSize: 17, bold: true, color: C.ink });
    text(s, body, { x: 1.38, y: y + 0.36, w: 6.4, h: 0.68, fontSize: 13.5, color: C.mocha, lineSpacing: 19 });
    hline(s, M, y + 1.16, 7.25, C.line, 1);
  });

  card(s, 8.35, 1.95, 4.35, 4.45, { fill: C.blush, line: null, radius: 0.08 });
  text(s, "BUKU BESAR BERSAMA", {
    x: 8.7, y: 2.22, w: 3.7, h: 0.24, fontSize: 9, bold: true, color: C.rose, charSpacing: 2,
  });
  const infra = [
    ["14 akun", "Kas, bank, piutang, utang, pendapatan, dan beban."],
    ["Jurnal seimbang", "Setiap posting diperiksa debit = kredit."],
    ["Periode akuntansi", "Posting hanya ke periode yang terbuka."],
    ["Jejak audit", "Aktivitas mencatat pelaku, waktu, dan status."],
  ];
  infra.forEach(([head, body], i) => {
    const y = 2.62 + i * 0.88;
    text(s, head, { x: 8.7, y, w: 3.7, h: 0.28, fontSize: 14.5, bold: true, color: C.ink });
    text(s, body, { x: 8.7, y: y + 0.3, w: 3.65, h: 0.45, fontSize: 11.5, color: C.mocha, lineSpacing: 16 });
  });

  footer(s, 3);
}

/* ------------------------------------------------------------- 04 ALUR AKUNTANSI */
{
  const s = newSlide();
  kicker(s, "02 · ALUR AKUNTANSI");
  title(s, "Setiap transaksi melewati empat tahap sebelum menjadi laporan", 0.7);

  const steps = [
    ["01", "Bukti transaksi", "Faktur, bukti kas masuk, bukti kas keluar, slip gaji."],
    ["02", "Jurnal", "Debit dan kredit dicatat seimbang pada akun yang tepat."],
    ["03", "Buku besar", "Saldo setiap akun diperbarui dari jurnal."],
    ["04", "Laporan", "Laba rugi, neraca, dan arus kas."],
  ];
  const nodeW = 2.7;
  const gap = 0.42;
  steps.forEach(([no, head, body], i) => {
    const x = 0.665 + i * (nodeW + gap);
    card(s, x, 2.0, nodeW, 1.8, { fill: C.white, line: C.line });
    text(s, no, { x: x + 0.2, y: 2.16, w: 0.5, h: 0.22, fontSize: 9, bold: true, color: C.rose, charSpacing: 1.5 });
    text(s, head, { x: x + 0.2, y: 2.44, w: nodeW - 0.35, h: 0.32, fontSize: 15, bold: true, color: C.ink });
    text(s, body, { x: x + 0.2, y: 2.86, w: nodeW - 0.38, h: 0.8, fontSize: 11.5, color: C.mocha, lineSpacing: 16 });
    if (i < steps.length - 1) arrow(s, x + nodeW + 0.06, 2.9, 0.3);
  });

  hline(s, M, 4.28, TITLE_W, C.line, 1);

  text(s, "Tanpa bukti", {
    x: M, y: 4.5, w: 5.4, h: 0.3, fontSize: 14, bold: true, color: C.ink,
  });
  text(s, "jurnal tidak dapat dipertanggungjawabkan saat diperiksa.", {
    x: M, y: 4.84, w: 5.4, h: 0.6, fontSize: 12.5, color: C.mocha, lineSpacing: 17,
  });

  text(s, "Tanpa posting", {
    x: 6.6, y: 4.5, w: 5.9, h: 0.3, fontSize: 14, bold: true, color: C.ink,
  });
  text(s, "saldo akun tidak pernah terbentuk, sehingga laporan tidak bisa disusun.", {
    x: 6.6, y: 4.84, w: 5.9, h: 0.6, fontSize: 12.5, color: C.mocha, lineSpacing: 17,
  });

  text(s, "Empat tahap ini berlaku sama untuk pesanan menu, pembelian bahan, maupun gaji karyawan.", {
    x: M, y: 5.95, w: TITLE_W, h: 0.3, fontSize: 12, color: C.mocha,
  });

  footer(s, 4);
}

/* ------------------------------------------------------------------ 05 JURNAL */
{
  const s = newSlide();
  kicker(s, "02 · BUKU BESAR");
  title(s, "Setiap transaksi meninggalkan dua jejak yang seimbang", 0.7);

  const head = (t, align) => ({ text: t, options: { bold: true, color: C.white, fill: { color: C.rose }, align: align || "left", fontSize: 11.5 } });
  const cell = (t, align, bold) => ({ text: t, options: { align: align || "left", bold: !!bold, fontSize: 11.5 } });

  s.addTable([
    [head("Akun"), head("Debit (Rp)", "right"), head("Kredit (Rp)", "right")],
    [cell("1130  Piutang Usaha"), cell("4.500.000", "right"), cell("–", "right")],
    [cell("4100  Pendapatan Menu & Layanan"), cell("–", "right"), cell("4.500.000", "right")],
    [cell("Total", "left", true), cell("4.500.000", "right", true), cell("4.500.000", "right", true)],
  ], {
    x: M, y: 2.0, w: 7.35, colW: [3.55, 1.9, 1.9],
    rowH: [0.46, 0.52, 0.52, 0.52],
    border: { type: "solid", pt: 1, color: C.line },
    fontFace: "Calibri", color: C.ink, valign: "middle", margin: 0.08,
    fill: { color: C.white },
  });
  text(s, "Faktur kredit FJ-… · sumber: siklus pendapatan", {
    x: M, y: 4.22, w: 7.3, h: 0.24, fontSize: 10, color: C.mocha,
  });

  text(s, "Piutang bertambah, pendapatan diakui. Saat kas diterima, saldo berpindah dari 1130 ke 1110 tanpa mengubah pendapatan.", {
    x: M, y: 4.62, w: 7.3, h: 0.9, fontSize: 13.5, color: C.mocha, lineSpacing: 19,
  });

  s.addShape(ST.line, { x: 8.35, y: 2.0, w: 0, h: 4.2, line: { color: C.line, width: 1 } });

  const rules = [
    ["Debit = kredit", "Selisih sekecil apa pun membuat jurnal tidak seimbang."],
    ["Satu transaksi, satu jurnal", "Jurnal penjualan, pembelian, dan gaji dipisah per sumber."],
    ["Periode terkunci", "Jurnal hanya masuk ke periode yang masih terbuka."],
  ];
  rules.forEach(([head2, body], i) => {
    const y = 2.0 + i * 1.42;
    text(s, head2, { x: 8.7, y, w: 3.9, h: 0.3, fontSize: 14.5, bold: true, color: C.ink });
    text(s, body, { x: 8.7, y: y + 0.34, w: 3.9, h: 0.7, fontSize: 12, color: C.mocha, lineSpacing: 17 });
  });

  footer(s, 5);
}

/* -------------------------------------------------------- 06 SIKLUS PENDAPATAN */
{
  const s = newSlide();
  kicker(s, "03 · SIKLUS PENDAPATAN");
  title(s, "Pesanan tidak menjadi faktur sebelum disajikan", 0.7);

  const steps = [
    ["01", "Pesanan", "Penjualan", "Menu, pelanggan, tunai atau kredit"],
    ["02", "Konfirmasi", "Penjualan", "Pesanan disetujui, ketersediaan dicek"],
    ["03", "Penyajian", "Gudang", "Pesanan disajikan, waktu dicatat"],
    ["04", "Faktur", "Akuntansi", "FJ-… tunai atau piutang"],
    ["05", "Kas", "Keuangan", "BKM-… lalu setoran bank"],
  ];
  const nodeW = 2.16;
  const gap = 0.3;
  steps.forEach(([no, head, role, body], i) => {
    const x = 0.665 + i * (nodeW + gap);
    card(s, x, 2.1, nodeW, 1.8, { fill: C.white, line: C.line });
    text(s, no, { x: x + 0.18, y: 2.24, w: 0.5, h: 0.22, fontSize: 9, bold: true, color: C.rose, charSpacing: 1.5 });
    text(s, head, { x: x + 0.18, y: 2.5, w: nodeW - 0.3, h: 0.3, fontSize: 14, bold: true, color: C.ink });
    text(s, body, { x: x + 0.18, y: 2.86, w: nodeW - 0.32, h: 0.62, fontSize: 10.5, color: C.mocha, lineSpacing: 14 });
    text(s, role.toUpperCase(), { x: x + 0.18, y: 3.55, w: nodeW - 0.3, h: 0.22, fontSize: 8.5, bold: true, color: C.roseDark, charSpacing: 1.2 });
    if (i < steps.length - 1) arrow(s, x + nodeW + 0.04, 3.0, 0.22);
  });

  hline(s, M, 4.28, TITLE_W, C.line, 1);
  const notes = [
    ["Kredit", "Manajer menyetujui setelah limit piutang berjalan diperiksa; melebihi limit ditolak."],
    ["Tunai", "Faktur langsung membentuk bukti penerimaan kas dan jurnal kas."],
    ["Setoran", "Kas di tangan 1120 disetor ke bank 1110; rekonsiliasi dilakukan per bulan."],
  ];
  notes.forEach(([head, body], i) => {
    const y = 4.48 + i * 0.72;
    text(s, head, { x: M, y, w: 1.1, h: 0.26, fontSize: 11, bold: true, color: C.rose });
    text(s, body, { x: 1.85, y, w: 10.8, h: 0.3, fontSize: 13, color: C.ink });
  });

  footer(s, 6);
}

/* ------------------------------------------------------- 07 SIKLUS PENGELUARAN */
{
  const s = newSlide();
  kicker(s, "03 · SIKLUS PENGELUARAN");
  title(s, "Tiga dokumen harus cocok sebelum pembayaran keluar", 0.7);

  const docs = [
    ["PO-…", "Pesanan pembelian", 2.15],
    ["LPB-…", "Laporan penerimaan barang", 3.05],
    ["Faktur", "Tagihan pemasok", 3.95],
  ];
  docs.forEach(([code, label, y]) => {
    card(s, 0.7, y, 3.1, 0.72, { fill: C.white, line: C.line });
    text(s, code, { x: 0.9, y: y + 0.12, w: 1.2, h: 0.24, fontSize: 12, bold: true, color: C.ink });
    text(s, label, { x: 0.9, y: y + 0.38, w: 2.7, h: 0.22, fontSize: 10, color: C.mocha });
    s.addShape(ST.line, { x: 3.8, y: y + 0.36, w: 0.2, h: 0, line: { color: C.rose, width: 1.2 } });
  });

  s.addShape(ST.line, { x: 4.0, y: 2.51, w: 0, h: 1.8, line: { color: C.rose, width: 1.2 } });
  arrow(s, 4.0, 3.41, 0.28);

  card(s, 4.28, 2.95, 1.35, 1.0, { fill: C.rose, line: null, radius: 0.06 });
  text(s, "COCOK", { x: 4.28, y: 3.12, w: 1.35, h: 0.26, fontSize: 12, bold: true, color: C.white, align: "center", charSpacing: 1 });
  text(s, "3 dokumen", { x: 4.28, y: 3.4, w: 1.35, h: 0.22, fontSize: 8.5, color: C.white, align: "center" });

  arrow(s, 5.65, 3.45, 0.35);
  card(s, 6.02, 3.1, 1.5, 0.7, { fill: C.white, line: C.line });
  text(s, "BKK-…", { x: 6.02, y: 3.2, w: 1.5, h: 0.24, fontSize: 12, bold: true, color: C.ink, align: "center" });
  text(s, "Kas keluar", { x: 6.02, y: 3.45, w: 1.5, h: 0.2, fontSize: 9, color: C.mocha, align: "center" });

  s.addShape(ST.line, { x: 7.62, y: 2.0, w: 0, h: 4.2, line: { color: C.line, width: 1 } });

  text(s, "SYARAT PEMBAYARAN", { x: 7.95, y: 2.0, w: 4.5, h: 0.24, fontSize: 9, bold: true, color: C.rose, charSpacing: 2 });
  const rules = [
    ["Kuantitas sama", "Jumlah pada PO, LPB, dan faktur harus identik."],
    ["Harga sama", "Harga faktur tidak boleh melebihi harga PO."],
    ["Hanya faktur cocok", "Keuangan membayar setelah ketiga dokumen sesuai."],
    ["Beban per kategori", "Bahan 5100, utilitas 5300, kostum 5400, jasa 5500."],
  ];
  rules.forEach(([head, body], i) => {
    const y = 2.35 + i * 0.95;
    text(s, head, { x: 7.95, y, w: 4.6, h: 0.28, fontSize: 13.5, bold: true, color: C.ink });
    text(s, body, { x: 7.95, y: y + 0.3, w: 4.6, h: 0.45, fontSize: 11.5, color: C.mocha, lineSpacing: 16 });
  });

  text(s, "Selisih kuantitas atau harga harus diselesaikan sebelum faktur dicatat.", {
    x: M, y: 6.3, w: TITLE_W, h: 0.3, fontSize: 12, color: C.mocha,
  });

  footer(s, 7);
}

/* ---------------------------------------------------------- 08 SIKLUS PENGGAJIAN */
{
  const s = newSlide();
  kicker(s, "03 · PENGGAJIAN");
  title(s, "Tarif berubah setiap tahun; urutan perhitungannya tetap", 0.7);

  card(s, M, 1.95, 4.7, 4.55, { fill: C.blush, line: C.line, dash: "dash", radius: 0.05 });
  text(s, "SLIP GAJI · KOMPONEN", { x: 1.0, y: 2.18, w: 3.9, h: 0.24, fontSize: 9, bold: true, color: C.rose, charSpacing: 2 });

  const comps = [
    ["Gaji pokok", "+ tunjangan tetap"],
    ["Lembur", "jam × upah/173"],
    ["THR", "prorata masa kerja"],
    ["BPJS", "6 program, plafon"],
    ["PPh 21", "TER / Pasal 17"],
    ["Absensi", "potongan hari"],
  ];
  comps.forEach(([head, body], i) => {
    const y = 2.55 + i * 0.53;
    text(s, head, { x: 1.0, y, w: 1.9, h: 0.24, fontSize: 11.5, bold: true, color: C.ink });
    text(s, body, { x: 2.9, y, w: 2.3, h: 0.24, fontSize: 11, color: C.mocha, align: "right" });
    hline(s, 1.0, y + 0.38, 4.1, C.line, 0.75);
  });

  hline(s, 1.0, 5.72, 4.1, C.rose, 1);
  text(s, "Take home pay", { x: 1.0, y: 5.84, w: 2.0, h: 0.26, fontSize: 12.5, bold: true, color: C.ink });
  text(s, "gaji − potongan", { x: 3.25, y: 5.86, w: 1.85, h: 0.24, fontSize: 10, color: C.mocha, align: "right" });
  text(s, "Ilustrasi komponen, bukan nominal aktual.", { x: 1.0, y: 6.16, w: 3.9, h: 0.22, fontSize: 8.5, color: C.mocha });

  const rules = [
    ["Januari–November", "PPh 21 memakai tarif efektif bulanan (TER) sesuai kategori PTKP."],
    ["Desember atau berhenti", "Dihitung ulang dengan Pasal 17 atas penghasilan setahun."],
    ["Lembur", "1,5× untuk jam pertama, 2× untuk jam berikutnya, dasar upah/173."],
    ["BPJS", "Enam program dengan plafon upah berbeda; potongan karyawan dan beban perusahaan dipisah."],
  ];
  rules.forEach(([head, body], i) => {
    const y = 2.0 + i * 1.15;
    text(s, head, { x: 5.75, y, w: 6.8, h: 0.3, fontSize: 14, bold: true, color: C.ink });
    text(s, body, { x: 5.75, y: y + 0.32, w: 6.8, h: 0.55, fontSize: 12, color: C.mocha, lineSpacing: 17 });
  });

  footer(s, 8);
}

/* ------------------------------------------------------- 09 PEMISAHAN TUGAS */
{
  const s = newSlide();
  kicker(s, "04 · PENGENDALIAN");
  title(s, "Satu orang tidak boleh menguasai satu transaksi dari awal sampai akhir", 1.05);

  const hcell = (t) => ({ text: t, options: { bold: true, color: C.white, fill: { color: C.rose }, align: "center", fontSize: 10.5 } });
  const rowLabel = (t) => ({ text: t, options: { bold: true, fontSize: 10.5, align: "left" } });
  const dot = { text: "●", options: { color: C.rose, align: "center", fontSize: 12, bold: true } };
  const nil = { text: "–", options: { color: C.line, align: "center", fontSize: 11 } };

  s.addTable([
    [{ text: "Aktivitas", options: { bold: true, color: C.white, fill: { color: C.rose }, align: "left", fontSize: 10.5 } },
      hcell("Penjualan"), hcell("Gudang"), hcell("Akuntansi"), hcell("Keuangan"), hcell("Penggajian"), hcell("SDM"), hcell("Manajer")],
    [rowLabel("Konfirmasi pesanan"), dot, nil, nil, nil, nil, nil, nil],
    [rowLabel("Catat penyajian"), nil, dot, nil, nil, nil, nil, nil],
    [rowLabel("Terbitkan faktur"), nil, nil, dot, nil, nil, nil, nil],
    [rowLabel("Terima kas & setor bank"), nil, nil, nil, dot, nil, nil, nil],
    [rowLabel("Setujui penjualan kredit"), nil, nil, nil, nil, nil, nil, dot],
    [rowLabel("Setujui periode gaji"), nil, nil, nil, nil, dot, nil, nil],
    [rowLabel("Bayar gaji"), nil, nil, nil, dot, nil, nil, nil],
    [rowLabel("Ubah data karyawan"), nil, nil, nil, nil, nil, dot, nil],
  ], {
    x: M, y: 2.0, w: TITLE_W,
    colW: [3.08, 1.2, 1.05, 1.35, 1.3, 1.4, 1.05, 1.65],
    rowH: [0.44, 0.44, 0.44, 0.44, 0.44, 0.44, 0.44, 0.44, 0.44],
    border: { type: "solid", pt: 0.75, color: C.line },
    fontFace: "Calibri", color: C.ink, valign: "middle", margin: 0.06,
    fill: { color: C.white },
  });

  text(s, "Kewenangan melekat pada peran, bukan pada orang yang mengisi formulir.", {
    x: M, y: 6.28, w: TITLE_W, h: 0.3, fontSize: 12, color: C.mocha,
  });

  footer(s, 9);
}

/* -------------------------------------------------- 10 DAMPAK KE LAPORAN */
{
  const s = newSlide();
  kicker(s, "04 · LAPORAN KEUANGAN");
  title(s, "Setiap siklus berakhir di akun dan laporan yang berbeda", 0.7);

  const cols = [
    ["SIKLUS", M, 2.6],
    ["AKUN YANG TERSENTUH", 3.45, 5.6],
    ["LAPORAN", 9.35, 3.3],
  ];
  cols.forEach(([label, x, w]) => {
    text(s, label, { x, y: 1.95, w, h: 0.24, fontSize: 9, bold: true, color: C.rose, charSpacing: 2 });
  });
  hline(s, M, 2.24, TITLE_W, C.rose, 1);

  const rows = [
    ["Pendapatan", "1110 Kas di Bank · 1120 Kas di Tangan · 1130 Piutang Usaha · 4100 Pendapatan", "Laba rugi: pendapatan\nNeraca: kas dan piutang"],
    ["Pengeluaran", "5100 Bahan · 5300 Utilitas · 5400 Kostum · 5500 Jasa · 2120 Utang Usaha", "Laba rugi: beban operasional\nNeraca: utang usaha"],
    ["Penggajian", "5200 Beban Gaji · 2110 Utang Gaji · 2130 Utang BPJS · 2140 Utang PPh 21", "Laba rugi: beban gaji\nNeraca: utang gaji dan pajak"],
  ];
  rows.forEach(([head, accounts, report], i) => {
    const y = 2.45 + i * 1.4;
    text(s, head, { x: M, y, w: 2.55, h: 0.32, fontSize: 15, bold: true, color: C.ink });
    text(s, accounts, { x: 3.45, y, w: 5.6, h: 0.9, fontSize: 12, color: C.mocha, lineSpacing: 17 });
    text(s, report, { x: 9.35, y, w: 3.35, h: 0.8, fontSize: 11.5, color: C.roseDark, lineSpacing: 16 });
    if (i < rows.length - 1) hline(s, M, y + 1.18, TITLE_W, C.line, 1);
  });

  text(s, "Karena akunnya terpisah, tiga siklus bisa diperiksa sendiri-sendiri tanpa menunggu tutup buku.", {
    x: M, y: 6.3, w: TITLE_W, h: 0.3, fontSize: 12, color: C.mocha,
  });

  footer(s, 10);
}

/* ---------------------------------------------------------------- 11 STANDAR */
{
  const s = newSlide();
  kicker(s, "04 · PENILAIAN");
  title(s, "Kontrol akuntansinya sudah benar, pelaporannya belum lengkap", 1.05);

  text(s, "SUDAH SESUAI PRINSIP", { x: M, y: 1.95, w: 5.6, h: 0.24, fontSize: 9, bold: true, color: C.rose, charSpacing: 2 });
  const good = [
    ["Pencatatan berpasangan", "Setiap transaksi punya debit dan kredit."],
    ["Pengakuan pendapatan", "Diakui saat faktur, bukan saat pesanan."],
    ["Pencocokan tiga arah", "PO, penerimaan, dan faktur harus sama."],
    ["Pemisahan tugas", "Satu peran, satu kewenangan."],
    ["Rekonsiliasi", "Kas dan utang dicek setiap bulan."],
  ];
  good.forEach(([head, body], i) => {
    const y = 2.3 + i * 0.68;
    text(s, "✓", { x: M, y: y - 0.02, w: 0.25, h: 0.24, fontSize: 12, bold: true, color: C.rose });
    text(s, head, { x: 0.95, y: y - 0.02, w: 5.3, h: 0.24, fontSize: 12, bold: true, color: C.ink });
    text(s, body, { x: 0.95, y: y + 0.24, w: 5.3, h: 0.24, fontSize: 10.5, color: C.mocha });
  });

  s.addShape(ST.line, { x: 6.6, y: 2.0, w: 0, h: 3.35, line: { color: C.line, width: 1 } });

  text(s, "BELUM TERSEDIA", { x: 6.95, y: 1.95, w: 5.5, h: 0.24, fontSize: 9, bold: true, color: C.mocha, charSpacing: 2 });
  const gapItems = [
    ["Laporan laba rugi", "Pendapatan dan beban belum disusun per periode."],
    ["Neraca", "Posisi aset, utang, dan modal belum tampil."],
    ["Arus kas", "Belum ada laporan arus kas."],
    ["Tutup buku", "Jurnal penutup dan laba ditahan belum tersedia."],
  ];
  gapItems.forEach(([head, body], i) => {
    const y = 2.3 + i * 0.8;
    text(s, "–", { x: 6.95, y: y - 0.02, w: 0.25, h: 0.24, fontSize: 12, bold: true, color: C.mocha });
    text(s, head, { x: 7.3, y: y - 0.02, w: 5.1, h: 0.24, fontSize: 12, bold: true, color: C.ink });
    text(s, body, { x: 7.3, y: y + 0.24, w: 5.1, h: 0.24, fontSize: 10.5, color: C.mocha });
  });

  s.addShape(ST.roundRect, {
    x: M, y: 5.72, w: TITLE_W, h: 0.62,
    fill: { color: C.rose }, line: { color: C.rose, width: 0 }, rectRadius: 0.04,
  });
  text(s, "Untuk demonstrasi siklus, memadai; untuk pelaporan ke pemilik dan pajak, belum.", {
    x: M + 0.28, y: 5.86, w: TITLE_W - 0.5, h: 0.3, fontSize: 13, bold: true, color: C.white,
  });

  footer(s, 11);
}

/* -------------------------------------------------------------- 12 REKOMENDASI */
{
  const s = newSlide();
  kicker(s, "04 · REKOMENDASI");
  title(s, "Tiga langkah melengkapi siklus akuntansinya", 0.7);

  const steps = [
    ["01", "Susun tiga laporan pokok", "Laba rugi, neraca, dan arus kas disusun dari saldo akun pada akhir periode.", "Wajib"],
    ["02", "Tutup buku setiap periode", "Jurnal penutup memindahkan saldo nominal ke laba ditahan, lalu periode dikunci.", "Penting"],
    ["03", "Rutinkan rekonsiliasi dan arsip pajak", "Cocokkan kas, piutang, dan utang bulanan; simpan bukti PPh 21 dan BPJS.", "Berikutnya"],
  ];
  steps.forEach(([no, head, body, tag], i) => {
    const y = 2.0 + i * 1.35;
    text(s, no, {
      x: M, y: y - 0.05, w: 0.7, h: 0.5,
      fontFace: "Cambria", fontSize: 28, bold: true, color: C.rose,
    });
    text(s, head, { x: 1.45, y, w: 7.6, h: 0.3, fontSize: 16, bold: true, color: C.ink });
    text(s, body, { x: 1.45, y: y + 0.34, w: 8.0, h: 0.6, fontSize: 12, color: C.mocha, lineSpacing: 17 });
    card(s, 10.15, y + 0.02, 1.55, 0.36, { fill: C.blush, line: null, radius: 0.18 });
    text(s, tag, { x: 10.15, y: y + 0.08, w: 1.55, h: 0.22, fontSize: 9.5, bold: true, color: C.roseDark, align: "center" });
    if (i < steps.length - 1) hline(s, M, y + 1.16, TITLE_W, C.line, 1);
  });

  text(s, "Ketiganya melengkapi siklus akuntansi, bukan mengubah pencatatan yang sudah berjalan.", {
    x: M, y: 6.22, w: TITLE_W, h: 0.3, fontSize: 12, color: C.mocha,
  });

  footer(s, 12);
}

/* ------------------------------------------------------------------ 13 PENUTUP */
{
  const s = newSlide(C.rose);
  text(s, "Catatan yang rapi\nmembuat kafe bisa tumbuh.", {
    x: 0.9, y: 1.7, w: 11.5, h: 1.9,
    fontFace: "Cambria", fontSize: 48, bold: true, color: C.bg, lineSpacing: 56,
  });
  s.addShape(ST.line, { x: 0.9, y: 4.05, w: 3.2, h: 0, line: { color: C.bg, width: 1 } });
  text(s, "Finova — Sistem Akuntansi Maid Caffe", {
    x: 0.9, y: 4.28, w: 11.0, h: 0.35, fontSize: 16, color: C.bg,
  });
  text(s, "Siklus pendapatan · pengeluaran · penggajian dalam satu buku besar", {
    x: 0.9, y: 4.7, w: 11.0, h: 0.3, fontSize: 12, color: C.blush,
  });
  text(s, "Terima kasih · pertanyaan dan diskusi", {
    x: 0.9, y: 6.55, w: 8.0, h: 0.3, fontSize: 11, color: C.blush,
  });
}

pres.writeFile({
  fileName: "C:/Users/Daffa/Desktop/Folder Space AI/Folder Space Semester 7/Sistem Akuntansi/deck/Finova_Sistem_Akuntansi_Maid_Caffe/Finova_Sistem_Akuntansi_Maid_Caffe.pptx",
}).then((f) => console.log("written", f));
