# Praktikum Modul 7: Performance dan Load Testing CilacapMart

Repo ini berisi layanan target lokal untuk praktikum pengujian kinerja. Server HTTP di `src/main/kotlin/com/praktikum/testing/Main.kt` memakai server bawaan JDK, tanpa library tambahan. Server hanya terikat ke `127.0.0.1:8080`. Rencana uji JMeter dan skrip k6 ada di folder `praktikum-perf/`.

## Cara menjalankan server target

Syarat: JDK 21.

```bash
./gradlew run
```

Di Windows perintahnya `.\gradlew.bat run`. Biarkan terminal ini tetap terbuka. Server mencetak `Layanan target aktif di http://127.0.0.1:8080` saat sudah siap.

| Variable | Default | Fungsi |
|---|---:|---|
| `PORT` | 8080 | Port server |
| `POOL_PEKERJA` | 8 | Jumlah worker thread yang boleh melayani request bersamaan |
| `POOL_DB` | 2 | Jumlah koneksi basis data yang boleh dipakai bersamaan |

Contoh menjalankan dengan pool DB 6 di Linux: `POOL_DB=6 ./gradlew run`. Di PowerShell Windows: `$env:POOL_DB=6` lalu `.\gradlew.bat run`.

| Endpoint | Isi respons |
|---|---|
| `GET /health` | Status hidup server, tidak memakai worker pool |
| `GET /api/produk` | Daftar 5 produk, waktu proses sekitar 20 ms |
| `GET /api/produk/{id}` | Detail satu produk berdasarkan id 1 sampai 5 |
| `POST /api/pesanan` | Menerima pesanan, waktu proses sekitar 100 ms |
| `GET /api/laporan` | Laporan, waktu proses sekitar 300 ms |
| `GET /metrics` | Total request, request ditolak, worker aktif, koneksi DB aktif |

Semua endpoint `/api/...` harus mendapat satu worker. Bila dalam 300 ms tidak ada worker yang kosong, server membalas HTTP 503. `POST /api/pesanan` juga harus mendapat satu koneksi DB dengan batas tunggu yang sama. Contoh pemeriksaan manual di Linux:

```bash
curl http://127.0.0.1:8080/health
curl http://127.0.0.1:8080/api/produk
curl -X POST http://127.0.0.1:8080/api/pesanan -d "{}"
curl http://127.0.0.1:8080/metrics; echo
```

Di PowerShell Windows pakai `curl.exe` untuk perintah di atas.

## Rencana uji JMeter

File `praktikum-perf/rencana.jmx` berisi satu thread group "User CilacapMart" dengan tiga sampler: `GET daftar produk`, `GET detail produk` (id dari `praktikum-perf/ids.csv`), dan `POST pesanan`. Jumlah thread, ramp-up, dan durasi dibaca dari properti JMeter `pengguna`, `rampup`, dan `durasi`. Nilai bawaannya adalah 1, 1, dan 30.

Mode GUI hanya dipakai untuk merancang rencana uji. Eksekusi beban memakai mode CLI. Listener View Results Tree di file ini sudah nonaktif dan jangan diaktifkan saat uji beban.

Contoh baseline 1 pengguna selama 45 detik di Linux:

```bash
mkdir -p hasil
jmeter -n -t praktikum-perf/rencana.jmx -Jpengguna=1 -Jdurasi=45 -l hasil/baseline.jtl -e -o hasil/baseline
```

Di Windows ganti `jmeter` dengan path `jmeter.bat` di folder instalasi JMeter, dan pakai garis miring terbalik untuk path folder. Laporan HTML dibuka dari `hasil/baseline/index.html`. Folder keluaran `-o` harus kosong atau belum ada.

## Skrip k6

File `praktikum-perf/perf.js` menjalankan urutan yang sama: GET daftar produk, GET detail produk dengan id acak 1 sampai 5, lalu POST pesanan. Setiap VU berhenti 0,5 sampai 1,5 detik di antara request. Pengaturan bebannya adalah ramp-up 10 detik ke jumlah VU maksimum, tahan 60 detik, lalu turun selama 5 detik.

```bash
k6 run perf.js
k6 run -e VU_MAKS=100 perf.js
```

Jumlah VU maksimum bisa diubah lewat `-e VU_MAKS=...` dan alamat server lewat `-e BASE_URL=...`. Threshold di skrip ini adalah error rate di bawah 1%, p95 GET daftar produk dan GET detail produk di bawah 200 ms, serta p95 POST pesanan di bawah 500 ms. Sesudah k6 selesai, Linux membaca exit code dengan `echo $?` sebagai perintah berikutnya. Nilai 0 berarti semua threshold lolos. Nilai 99 berarti ada threshold yang dilanggar.

## Hasil pengujian

p95 di bawah ini diambil dari kolom "95th pct" pada tabel Statistics laporan JMeter. Throughput adalah kolom Transactions/s pada baris Total.

| Pengujian | p95 GET daftar | p95 GET detail | p95 POST pesanan | Error total | Throughput |
|---|---:|---:|---:|---:|---:|
| Baseline (1 pengguna, 45 detik) | 68 ms | 32 ms | 114 ms | 0,00% | 0,90 req/s |
| Load (32 pengguna, 90 detik) | 31 ms | 31 ms | 190 ms | 0,00% | 27,84 req/s |
| Stress 10 pengguna | 31 ms | 31 ms | 112 ms | 0,00% | 8,62 req/s |
| Stress 30 pengguna | 31 ms | 31 ms | 186 ms | 0,00% | 25,38 req/s |
| Stress 60 pengguna | 75 ms | 68 ms | 402 ms | 0,60% | 49,07 req/s |
| Stress 100 pengguna | 320 ms | 321 ms | 661 ms | 16,39% | 68,86 req/s |
| Spike 150 pengguna | 324 ms | 325 ms | 676 ms | 41,10% | 109,62 req/s |
| Pemulihan (1 pengguna, 30 detik) | 56 ms | 31 ms | 111 ms | 0,00% | 1,00 req/s |

Load 32 pengguna memenuhi threshold di atas. Stress 60 pengguna mulai menolak request pada POST pesanan (error POST 1,85%). Pada stress 100 pengguna, semua sampler memburuk dan server menolak 500 request dengan HTTP 503.

## Bottleneck yang ditemukan

POST pesanan adalah sampler pertama yang memburuk pada stress 60 dan 100 pengguna. Pantauan `/metrics` tiap 3 detik selama stress 100 menunjukkan pekerjaAktif mencapai 8 dari 8 dan dbAktif mencapai 2 dari 2. Pesanan yang berhasil pada stress 100 adalah 17,36 per detik, dekat dengan kapasitas teoretis DB sebesar 2 dibagi 0,1 detik, yaitu 20 pesanan per detik. Ubah satu variabel ke `POOL_DB=6` lalu ulangi stress 100: error menjadi 0%, p95 POST pesanan turun dari 661 ms menjadi 128 ms, dan throughput total naik menjadi 85,49 req/s. Hasil ini mendukung kesimpulan bahwa pool koneksi DB adalah penyempitan utama pada konfigurasi default.

Sesudah DB diperbesar, batas berikutnya muncul pada spike 250 pengguna dengan `POOL_DB=6`. Error total pada pengujian itu 19,32%, terdiri dari 1365 HTTP 503 dan 75 kegagalan koneksi di sisi klien, sedangkan pantauan menunjukkan pekerjaAktif 8/8 dan dbAktif 6/6. Temuan ini dicatat di issue https://github.com/cyberforge-sec/cilacapmart-target/issues/1.

## Screenshot hasil

Dashboard stress 100 dengan konfigurasi default. POST pesanan mencatat 984 sampel, error 20,63%, dan p95 661 ms.

![Dashboard JMeter stress 100](https://github.com/cyberforge-sec/cilacapmart-target/releases/download/bukti-pengujian/stress-100.png)

Pantauan `/metrics` tiap 3 detik. PekerjaAktif menyentuh 8/8 dan dbAktif menyentuh batas pool pada keempat pengujian yang dipantau.

![Tabel puncak pekerjaAktif dan dbAktif](https://github.com/cyberforge-sec/cilacapmart-target/releases/download/bukti-pengujian/monitor-metrics.png)

Dashboard stress 100 dengan `POOL_DB=6`. Error total menjadi 0% dalam pengujian ini.

![Dashboard JMeter stress 100 POOL_DB 6](https://github.com/cyberforge-sec/cilacapmart-target/releases/download/bukti-pengujian/stress-100-db6.png)

Dashboard spike 250 pengguna dengan `POOL_DB=6`. Error tercatat pada ketiga sampler.

![Dashboard JMeter spike 250 POOL_DB 6](https://github.com/cyberforge-sec/cilacapmart-target/releases/download/bukti-pengujian/spike-250-db6.png)

## Struktur repo

```text
src/main/kotlin/com/praktikum/testing/Main.kt  server target lokal
praktikum-perf/rencana.jmx                     rencana uji JMeter
praktikum-perf/perf.js                         skrip pengujian k6
praktikum-perf/ids.csv                         id produk untuk sampler detail dan pesanan
build.gradle.kts                               plugin Kotlin JVM dan konfigurasi aplikasi
settings.gradle.kts                            nama project dan foojay resolver
```
