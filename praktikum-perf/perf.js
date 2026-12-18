// perf.js - Skenario pengujian k6 untuk CilacapMart (Modul 4.2.8)
// Jalankan: k6 run perf.js            (default 32 VU)
//           k6 run -e VU_MAKS=100 perf.js

// 1. IMPORT MODUL k6
// 'http' untuk mengirim request HTTP (GET, POST, dll.)
import http from 'k6/http';
// 'check' untuk validasi respons, 'sleep' untuk think time
import { check, sleep } from 'k6';

// 2. KONFIGURASI ENVIRONMENT VARIABEL
// Alamat server dari CLI (-e BASE_URL=...), default localhost:8080
const BASE = __ENV.BASE_URL || 'http://127.0.0.1:8080';
// Jumlah pengguna virtual maksimal (-e VU_MAKS=...), default 32
const VU_MAKS = Number(__ENV.VU_MAKS || 32);

// 3. PENGATURAN SKENARIO BEBAN & BATAS KELULUSAN (OPTIONS)
export const options = {
  // 'stages' mengatur pola naik-turun jumlah Virtual Users (VU)
  stages: [
    { duration: '10s', target: VU_MAKS }, // Ramp-up: 0 -> VU_MAKS dalam 10 detik
    { duration: '60s', target: VU_MAKS }, // Sustain: tahan beban puncak 60 detik
    { duration: '5s', target: 0 },        // Ramp-down: turun kembali ke 0
  ],

  // 'thresholds' adalah kriteria kelulusan (SLO). Jika dilanggar, k6
  // menandainya silang (x) dan memberi exit code bukan nol (99).
  thresholds: {
    // Tingkat kegagalan HTTP (4xx/5xx) seluruh request < 1% (0.01)
    http_req_failed: ['rate<0.01'],

    // p95 tiap endpoint yang diberi tag:
    'http_req_duration{name:daftar}': ['p(95)<200'],   // GET daftar produk < 200 ms
    'http_req_duration{name:detail}': ['p(95)<200'],   // GET detail produk < 200 ms
    'http_req_duration{name:pesanan}': ['p(95)<500'],  // POST pesanan < 500 ms
  },
};

// 4. ALUR PERILAKU PENGGUNA VIRTUAL (DEFAULT FUNCTION)
// Dijalankan berulang-ulang (iterasi) oleh setiap VU selama pengujian.
export default function () {
  // LANGKAH 1: Membuka katalog daftar produk
  const daftar = http.get(`${BASE}/api/produk`, { tags: { name: 'daftar' } });
  check(daftar, { 'daftar produk 200': (r) => r.status === 200 });

  // Think time: jeda pengguna membaca daftar (acak 0,5 s/d 1,5 detik)
  sleep(Math.random() + 0.5);

  // LANGKAH 2: Melihat detail salah satu produk (ID acak 1 s/d 5)
  const id = Math.floor(Math.random() * 5) + 1;
  const detail = http.get(`${BASE}/api/produk/${id}`, { tags: { name: 'detail' } });
  check(detail, { 'detail produk 200': (r) => r.status === 200 });

  // Think time: jeda pengguna membaca detail (acak 0,5 s/d 1,5 detik)
  sleep(Math.random() + 0.5);

  // LANGKAH 3: Membuat pesanan baru (transaksi tulis ke DB)
  const pesanan = http.post(
    `${BASE}/api/pesanan`,
    JSON.stringify({ produkId: id, jumlah: 1 }),
    { headers: { 'Content-Type': 'application/json' }, tags: { name: 'pesanan' } }
  );
  check(pesanan, { 'pesanan 201': (r) => r.status === 201 });

  // Think time sebelum iterasi belanja berikutnya (acak 0,5 s/d 1,5 detik)
  sleep(Math.random() + 0.5);
}
