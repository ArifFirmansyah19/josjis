// Jenis data untuk template, import, dan export Excel (dipakai server dan halaman).
export const PAKET = [
  { id: "pk", nama: "Data PK", keterangan: "PK beserta pasangan, pihak terkait, agunan, pemilik agunan, asuransi, dan pengikatan", tabel: ["pk", "pk_pasangan", "pk_related_party", "pk_agunan", "pk_agunan_pemilik", "pk_asuransi", "agunan_pengikatan"] },
  { id: "agunan-lunas", nama: "Agunan Lunas", keterangan: "Agunan lunas, rincian, pihak lain, dan pengambil", tabel: ["agunan_lunas_data", "agunan_lunas_detail", "agunan_lunas_pihak_lain", "agunan_lunas_pengambil"] },
  { id: "pending-notaris", nama: "Pending Notaris", keterangan: "Pending notaris dan agunannya", tabel: ["pending_notaris", "pending_notaris_agunan"] },
  { id: "order-agunan", nama: "Order Agunan (Siatomic)", keterangan: "Data Siatomic, order agunan manual dan DMS", tabel: ["siatomic_data"] },
  { id: "migrasi-legal", nama: "Daftar Migrasi Legal", keterangan: "Agunan yang menunggu migrasi legal", tabel: ["daftar_migrasi_legal"] },
  { id: "surat-keluar", nama: "Surat Keluar Unit", keterangan: "Nomor surat keluar per unit dan tahun", tabel: ["surat_keluar"] },
  { id: "master", nama: "Master Data", keterangan: "Cabang, unit, pegawai, MKS, notaris, asuradur", tabel: ["cabang", "unit", "pegawai", "mks", "notaris", "asuradur"] },
];
