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

## Bagian 1. Menyiapkan Firebase (sekitar 15 menit, sekali saja)

Semua langkah ini memakai akun Google Anda dan gratis di paket Spark.

### 1. Buat proyek
1. Buka https://console.firebase.google.com lalu tekan **Add project**.
2. Beri nama, misalnya `papan-skor-lomba`. Google Analytics boleh dimatikan.

### 2. Daftarkan aplikasi web
1. Di halaman proyek, tekan ikon web `</>`.
2. Beri nama aplikasi (bebas), tidak perlu mencentang Firebase Hosting, lalu tekan **Register app**.
3. Firebase menampilkan blok `firebaseConfig`. Salin nilainya ke file `firebase-config.js`, menggantikan semua nilai yang diawali `ISI_`.

### 3. Aktifkan login
1. Menu **Build > Authentication > Get started**.
2. Tab **Sign-in method**, pilih **Email/Password**, aktifkan, lalu **Save**.

### 4. Buat 4 akun peran
Tab **Users > Add user**. Buat tepat empat akun ini. Email harus persis seperti tabel, dan kolom password diisi PIN yang Anda tentukan sendiri.

| Peran | Email | Password (PIN) |
| --- | --- | --- |
| Operator | `operator@papanskor.example` | PIN pilihan Anda |
| Juri Program | `program@papanskor.example` | PIN pilihan Anda |
| Juri UI/UX | `uiux@papanskor.example` | PIN pilihan Anda |
| Juri Presentasi | `presentasi@papanskor.example` | PIN pilihan Anda |

Catatan penting:
- **PIN minimal 6 karakter.** Firebase menolak yang lebih pendek. Pakai 6 angka, misalnya `482915`.
- Setiap peran sebaiknya punya PIN berbeda.
- Alamat `@papanskor.example` hanya nama akun. Tidak ada email yang dikirim ke sana.
- Catat keempat PIN lalu bagikan ke juri masing-masing.

### 5. Buat database
1. Menu **Build > Firestore Database > Create database**.
2. Pilih lokasi terdekat, misalnya `asia-southeast2` (Jakarta). Lokasi tidak bisa diganti setelah dibuat.
3. Pilih **Production mode**, lalu **Enable**.

### 6. Pasang aturan keamanan
1. Di Firestore Database, buka tab **Rules**.
2. Hapus isinya, tempel seluruh isi file `firestore.rules`, lalu tekan **Publish**.

Tanpa langkah ini aplikasi tidak bisa membaca atau menulis data.

## Bagian 2. Mencoba di komputer sendiri

Halaman memakai modul JavaScript, jadi tidak bisa dibuka dengan klik dua kali pada `index.html`. Jalankan server kecil di dalam folder ini:

```
python3 -m http.server 8000
```

Lalu buka http://localhost:8000.

## Bagian 3. Menaruh di internet

Pilih salah satu.

### Netlify (paling mudah)
1. Buka https://app.netlify.com/drop.
2. Seret seluruh folder ini ke halaman itu.
3. Netlify memberi alamat seperti `nama-acak.netlify.app`. Alamat bisa diganti di Site settings.

### GitHub Pages
1. Buat repositori baru di GitHub, lalu unggah semua file di folder ini ke bagian paling atas repositori.
2. Buka **Settings > Pages**, pada Source pilih **Deploy from a branch**, branch `main`, folder `/ (root)`, lalu **Save**.
3. Alamatnya `https://namaakun.github.io/namarepo/`.

## Bagian 4. Pemakaian pertama

1. Buka alamat situs, pilih **Operator**, masukkan PIN operator.
2. Karena data masih kosong, muncul layar penyiapan. Isi nama lomba dan daftar grup tiap kategori (Basic 1, Basic 2, Intermediate, Advance). Semuanya bisa diubah lagi di tab **Pengaturan**.
3. Bagikan alamat situs ke juri. Tiap juri memilih perannya dan memasukkan PIN masing-masing.
4. Di tab **Sesi**, operator memilih kategori lalu grup yang akan dinilai. Nama grup otomatis muncul di layar ketiga juri.
5. Setelah ketiga juri mengirim skor, tekan **Kunci dan selesaikan grup**, lalu pilih grup berikutnya. Urutan kategori bebas.
6. Setelah semua grup satu kategori selesai, buka **Pengaturan > Hasil akhir untuk peserta** dan tekan **Terbitkan** pada kategori itu.
7. Bagikan alamat situs ke peserta dan orang tua. Mereka menekan **Lihat pemenang**. Tambahkan `#pemenang` di akhir alamat agar langsung terbuka di halaman pemenang.

Sebelum hari lomba, lakukan satu putaran latihan dengan 2 grup. Setelah itu bersihkan datanya: di Pengaturan, tekan **Tarik** pada kategori yang sudah diterbitkan, lalu **Hapus semua skor**.

## Mengganti PIN

PIN dikelola di Firebase, bukan di aplikasi. Buka **Authentication > Users**, hapus akun peran yang PIN-nya ingin diganti, lalu buat ulang dengan email yang sama dan PIN baru.

## Keamanan, singkatnya

- Kunci di `firebase-config.js` memang terlihat publik. Itu normal. Yang melindungi data adalah login dan `firestore.rules`.
- Juri hanya bisa menulis skor perannya sendiri, hanya untuk grup yang sedang dinilai, dan tidak bisa menulis setelah grup dikunci. Aturan ini dijaga di sisi server, bukan hanya di tampilan.
- Peserta dan orang tua hanya bisa membaca hasil yang diterbitkan. Mereka tidak bisa membaca skor mentah juri.
- Jangan bagikan PIN operator ke juri.

## Kuota gratis

Paket gratis Firebase (Spark) biasanya jauh di atas kebutuhan satu lomba seperti ini. Cek batas terbarunya di halaman harga Firebase jika jumlah penonton hasil sangat besar.

## Jika ada masalah

| Gejala | Kemungkinan penyebab |
| --- | --- |
| Muncul "Konfigurasi Firebase belum diisi" | `firebase-config.js` masih berisi nilai `ISI_` |
| "PIN salah, atau akun peran ini belum dibuat" | PIN keliru, atau akun belum dibuat dengan email yang persis sama |
| "Login Email/Password belum diaktifkan" | Langkah 3 belum dilakukan |
| "Tidak bisa membaca data lomba" | Aturan di `firestore.rules` belum dipublikasikan, atau database belum dibuat |
| Juri gagal mengirim skor, muncul pesan tidak diizinkan | Grup sudah dikunci, atau operator belum memilih grup itu |
| Halaman kosong saat dibuka dari file | Buka lewat server (Bagian 2) atau lewat hosting |
