CREATE TABLE IF NOT EXISTS kampanye (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nama_kampanye VARCHAR(150) NOT NULL,
  deskripsi TEXT NULL,
  tanggal_mulai DATE NULL,
  tanggal_selesai DATE NULL,
  dibuat_pada TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS tugas_konten (
  id INT AUTO_INCREMENT PRIMARY KEY,
  kampanye_id INT NULL,
  judul_konten VARCHAR(200) NOT NULL,
  platform VARCHAR(50) NOT NULL DEFAULT 'Instagram',
  caption TEXT NULL,
  tanggal_publikasi DATETIME NOT NULL,
  status ENUM('To Do', 'Dikerjakan', 'Menunggu disetujui', 'Revisi', 'Disetujui') NOT NULL DEFAULT 'To Do',
  dibuat_pada TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  diperbarui_pada TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_tugas_kampanye
    FOREIGN KEY (kampanye_id) REFERENCES kampanye(id)
    ON DELETE SET NULL
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO kampanye (nama_kampanye, deskripsi, tanggal_mulai, tanggal_selesai) VALUES
  ('Peluncuran Produk Q1', 'Rangkaian konten edukasi dan promosi awal tahun', '2027-01-01', '2027-01-31'),
  ('Edukasi Fitur Utama', 'Konten panduan singkat penggunaan layanan untuk pengguna baru', '2027-01-10', '2027-02-10');

INSERT INTO tugas_konten (kampanye_id, judul_konten, platform, caption, tanggal_publikasi, status) VALUES
  (1, 'Teaser Peluncuran Januari', 'Instagram', 'Siapkan jadwal konten lebih rapi mulai awal tahun.', '2027-01-05 10:00:00', 'Disetujui'),
  (1, 'Infografis Alur Penjadwalan', 'LinkedIn', 'Ringkasan tiga langkah menyusun kalender publikasi mingguan.', '2027-01-08 13:00:00', 'Menunggu disetujui'),
  (2, 'Tips Menulis Caption Ringkas', 'TikTok', 'Tiga pola kalimat pembuka agar pesan utama cepat terbaca.', '2027-01-12 19:00:00', 'To Do');