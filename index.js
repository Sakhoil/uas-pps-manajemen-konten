require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');
const mysql = require('mysql2/promise');

const app = express();
const PORT = Number(process.env.PORT) || 3000;

const DAFTAR_STATUS = [
  'To Do',
  'Dikerjakan',
  'Menunggu disetujui',
  'Revisi',
  'Disetujui'
];

const pool = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'db_manajemen_konten',
  waitForConnections: true,
  connectionLimit: 10,
  timezone: '+07:00',
  dateStrings: true
});

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

function normalisasiTanggalWaktu(nilai) {
  if (typeof nilai !== 'string') return null;
  let bersih = nilai.trim().replace('T', ' ');
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(bersih)) {
    bersih += ':00';
  }
  if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(bersih)) {
    return null;
  }
  return bersih;
}

function parseIdPositif(raw) {
  const angka = Number(raw);
  if (!Number.isInteger(angka) || angka <= 0) return null;
  return angka;
}

app.get('/api/health', async (req, res, next) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', database: 'terhubung' });
  } catch (err) {
    next(err);
  }
});

app.get('/api/kampanye', async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      'SELECT id, nama_kampanye, deskripsi, tanggal_mulai, tanggal_selesai, dibuat_pada FROM kampanye ORDER BY id DESC'
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

app.post('/api/kampanye', async (req, res, next) => {
  try {
    const namaKampanye = typeof req.body?.nama_kampanye === 'string'
      ? req.body.nama_kampanye.trim()
      : '';
    if (!namaKampanye) {
      return res.status(400).json({ pesan: 'Kolom nama_kampanye wajib diisi.' });
    }

    const deskripsi = req.body?.deskripsi ? String(req.body.deskripsi).trim() : null;
    const tanggalMulai = req.body?.tanggal_mulai || null;
    const tanggalSelesai = req.body?.tanggal_selesai || null;

    const [hasil] = await pool.query(
      'INSERT INTO kampanye (nama_kampanye, deskripsi, tanggal_mulai, tanggal_selesai) VALUES (?, ?, ?, ?)',
      [namaKampanye, deskripsi, tanggalMulai, tanggalSelesai]
    );
    const [rows] = await pool.query('SELECT * FROM kampanye WHERE id = ?', [hasil.insertId]);
    res.status(201).json({ pesan: 'Kampanye berhasil ditambahkan.', data: rows[0] });
  } catch (err) {
    next(err);
  }
});

app.get('/api/tugas', async (req, res, next) => {
  try {
    const syarat = [];
    const parameter = [];

    if (req.query.status) {
      if (!DAFTAR_STATUS.includes(req.query.status)) {
        return res.status(400).json({ pesan: 'Nilai filter status tidak valid.' });
      }
      syarat.push('t.status = ?');
      parameter.push(req.query.status);
    }

    if (req.query.kampanye_id) {
      const kampanyeId = parseIdPositif(req.query.kampanye_id);
      if (!kampanyeId) {
        return res.status(400).json({ pesan: 'Parameter kampanye_id harus berupa angka positif.' });
      }
      syarat.push('t.kampanye_id = ?');
      parameter.push(kampanyeId);
    }

    const klausaWhere = syarat.length ? `WHERE ${syarat.join(' AND ')}` : '';
    const [rows] = await pool.query(
      `SELECT t.id, t.kampanye_id, k.nama_kampanye, t.judul_konten, t.platform,
              t.caption, t.tanggal_publikasi, t.status, t.dibuat_pada, t.diperbarui_pada
       FROM tugas_konten t
       LEFT JOIN kampanye k ON k.id = t.kampanye_id
       ${klausaWhere}
       ORDER BY t.tanggal_publikasi ASC, t.id DESC`,
      parameter
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

app.get('/api/tugas/:id', async (req, res, next) => {
  try {
    const id = parseIdPositif(req.params.id);
    if (!id) {
      return res.status(400).json({ pesan: 'ID tugas harus berupa angka positif.' });
    }

    const [rows] = await pool.query(
      `SELECT t.id, t.kampanye_id, k.nama_kampanye, t.judul_konten, t.platform,
              t.caption, t.tanggal_publikasi, t.status, t.dibuat_pada, t.diperbarui_pada
       FROM tugas_konten t
       LEFT JOIN kampanye k ON k.id = t.kampanye_id
       WHERE t.id = ?`,
      [id]
    );
    if (!rows.length) {
      return res.status(404).json({ pesan: 'Tugas konten tidak ditemukan.' });
    }
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

async function buatTugasHandler(req, res, next) {
  try {
    const body = req.body || {};
    const judulKonten = typeof body.judul_konten === 'string' ? body.judul_konten.trim() : '';
    const tanggalPublikasi = normalisasiTanggalWaktu(body.tanggal_publikasi);

    if (!judulKonten) {
      return res.status(400).json({ pesan: 'Kolom judul_konten wajib diisi.' });
    }
    if (!tanggalPublikasi) {
      return res.status(400).json({
        pesan: 'Kolom tanggal_publikasi wajib diisi dengan format YYYY-MM-DD HH:mm:ss.'
      });
    }

    let kampanyeId = null;
    if (body.kampanye_id !== undefined && body.kampanye_id !== null && body.kampanye_id !== '') {
      kampanyeId = parseIdPositif(body.kampanye_id);
      if (!kampanyeId) {
        return res.status(400).json({ pesan: 'Kolom kampanye_id harus berupa angka positif.' });
      }
    }

    const platform = typeof body.platform === 'string' && body.platform.trim()
      ? body.platform.trim()
      : 'Instagram';
    const caption = typeof body.caption === 'string' && body.caption.trim()
      ? body.caption.trim()
      : null;
    const status = body.status || 'To Do';

    if (!DAFTAR_STATUS.includes(status)) {
      return res.status(400).json({
        pesan: `Status tidak valid. Pilihan: ${DAFTAR_STATUS.join(', ')}.`
      });
    }

    const [hasil] = await pool.query(
      `INSERT INTO tugas_konten
         (kampanye_id, judul_konten, platform, caption, tanggal_publikasi, status)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [kampanyeId, judulKonten, platform, caption, tanggalPublikasi, status]
    );

    const [rows] = await pool.query(
      `SELECT t.id, t.kampanye_id, k.nama_kampanye, t.judul_konten, t.platform,
              t.caption, t.tanggal_publikasi, t.status, t.dibuat_pada, t.diperbarui_pada
       FROM tugas_konten t
       LEFT JOIN kampanye k ON k.id = t.kampanye_id
       WHERE t.id = ?`,
      [hasil.insertId]
    );
    res.status(201).json({ pesan: 'Jadwal konten berhasil disimpan.', data: rows[0] });
  } catch (err) {
    if (err.code === 'ER_NO_REFERENCED_ROW_2') {
      return res.status(400).json({ pesan: 'ID kampanye tidak ditemukan di tabel kampanye.' });
    }
    next(err);
  }
}

app.post('/api/tugas', buatTugasHandler);
app.post('/api/penambahan-jadwal-publikasi', buatTugasHandler);

app.put('/api/tugas/:id', async (req, res, next) => {
  try {
    const id = parseIdPositif(req.params.id);
    if (!id) {
      return res.status(400).json({ pesan: 'ID tugas harus berupa angka positif.' });
    }

    const [lamaRows] = await pool.query('SELECT * FROM tugas_konten WHERE id = ?', [id]);
    if (!lamaRows.length) {
      return res.status(404).json({ pesan: 'Tugas konten tidak ditemukan.' });
    }
    const lama = lamaRows[0];
    const body = req.body || {};

    let kampanyeId = lama.kampanye_id;
    if (body.kampanye_id !== undefined) {
      if (body.kampanye_id === null || body.kampanye_id === '') {
        kampanyeId = null;
      } else {
        kampanyeId = parseIdPositif(body.kampanye_id);
        if (!kampanyeId) {
          return res.status(400).json({ pesan: 'Kolom kampanye_id harus berupa angka positif.' });
        }
      }
    }

    const judulKonten = body.judul_konten !== undefined
      ? String(body.judul_konten).trim()
      : lama.judul_konten;
    if (!judulKonten) {
      return res.status(400).json({ pesan: 'Kolom judul_konten tidak boleh kosong.' });
    }

    const platform = body.platform !== undefined
      ? String(body.platform).trim() || lama.platform
      : lama.platform;

    const caption = body.caption !== undefined
      ? (String(body.caption).trim() || null)
      : lama.caption;

    let tanggalPublikasi = lama.tanggal_publikasi;
    if (body.tanggal_publikasi !== undefined) {
      tanggalPublikasi = normalisasiTanggalWaktu(body.tanggal_publikasi);
      if (!tanggalPublikasi) {
        return res.status(400).json({
          pesan: 'Format tanggal_publikasi tidak valid (gunakan YYYY-MM-DD HH:mm:ss).'
        });
      }
    }

    const status = body.status !== undefined ? body.status : lama.status;
    if (!DAFTAR_STATUS.includes(status)) {
      return res.status(400).json({
        pesan: `Status tidak valid. Pilihan: ${DAFTAR_STATUS.join(', ')}.`
      });
    }

    await pool.query(
      `UPDATE tugas_konten
       SET kampanye_id = ?, judul_konten = ?, platform = ?, caption = ?,
           tanggal_publikasi = ?, status = ?
       WHERE id = ?`,
      [kampanyeId, judulKonten, platform, caption, tanggalPublikasi, status, id]
    );

    const [rows] = await pool.query(
      `SELECT t.id, t.kampanye_id, k.nama_kampanye, t.judul_konten, t.platform,
              t.caption, t.tanggal_publikasi, t.status, t.dibuat_pada, t.diperbarui_pada
       FROM tugas_konten t
       LEFT JOIN kampanye k ON k.id = t.kampanye_id
       WHERE t.id = ?`,
      [id]
    );
    res.json({ pesan: 'Tugas konten berhasil diperbarui.', data: rows[0] });
  } catch (err) {
    if (err.code === 'ER_NO_REFERENCED_ROW_2') {
      return res.status(400).json({ pesan: 'ID kampanye tidak ditemukan di tabel kampanye.' });
    }
    next(err);
  }
});

app.delete('/api/tugas/:id', async (req, res, next) => {
  try {
    const id = parseIdPositif(req.params.id);
    if (!id) {
      return res.status(400).json({ pesan: 'ID tugas harus berupa angka positif.' });
    }

    const [hasil] = await pool.query('DELETE FROM tugas_konten WHERE id = ?', [id]);
    if (!hasil.affectedRows) {
      return res.status(404).json({ pesan: 'Tugas konten tidak ditemukan.' });
    }
    res.json({ pesan: 'Tugas konten berhasil dihapus permanen.', id });
  } catch (err) {
    next(err);
  }
});

app.use('/api', (req, res) => {
  res.status(404).json({ pesan: 'Endpoint API tidak ditemukan.' });
});

app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ pesan: 'Format body JSON tidak valid.' });
  }
  console.error(err);
  res.status(500).json({ pesan: 'Terjadi kesalahan pada server.' });
});

app.listen(PORT, () => {
  console.log(`Server berjalan di http://localhost:${PORT}`);
});