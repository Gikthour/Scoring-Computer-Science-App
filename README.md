# Papan Skor Terra Alert (versi hosting)

Aplikasi penilaian lomba Computer Science Fun & Fine Learning Centre. Juri menilai lewat HP, operator mengatur sesi, hasil tiap kategori terurut otomatis, dan peserta atau orang tua melihat pemenang tanpa login.

Berbeda dengan versi di Claude, versi ini berjalan di hosting biasa (GitHub Pages atau Netlify) dan memakai Firebase untuk login serta penyimpanan data. Juri dan operator tidak perlu akun Claude.

## Isi folder

| File | Fungsi |
| --- | --- |
| `index.html` | Halaman utama |
| `style.css` | Tampilan |
| `app.js` | Logika aplikasi |
| `firebase-config.js` | Kunci proyek Firebase Anda (diisi sendiri) |
| `firestore.rules` | Aturan keamanan database (ditempel di Firebase) |
| `logo.webp` | Logo |

Halaman memuat Firebase dan font dari internet, jadi perangkat yang membukanya harus online.


