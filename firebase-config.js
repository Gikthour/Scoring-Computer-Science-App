// Konfigurasi Firebase untuk Papan Skor Terra Alert.
//
// Cara mengisi (detail lengkap ada di README.md):
//  1. Buka Firebase Console > Project settings (ikon roda gigi) > bagian "Your apps".
//  2. Pilih aplikasi web Anda dan salin nilai di bawah "firebaseConfig".
//  3. Ganti semua nilai yang diawali ISI_ di bawah ini.
//
// Nilai ini memang tampil di kode halaman web. Itu normal untuk Firebase.
// Yang melindungi data Anda adalah login juri dan aturan di firestore.rules, bukan kerahasiaan kunci ini.

export const firebaseConfig = {
  apiKey: "AIzaSyCwqGNov9KD5acU0hLSryE-cDHJO12OmFA",
  authDomain: "papan-skor-lomba.firebaseapp.com",
  projectId: "papan-skor-lomba",
  storageBucket: "papan-skor-lomba.firebasestorage.ap",
  messagingSenderId: "358878560629",
  appId: "I1:358878560629:web:9acb70f0f689f9a345933cD",
  measurementId: "G-P197Z5C1D4"
};
