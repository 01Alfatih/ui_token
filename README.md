# Limit Monitor — Ollama Cloud

Halaman web kecil untuk melihat **sisa limit API key Ollama Cloud**: kuota jendela 5 jam,
kuota mingguan, waktu reset, dan pemakaian 7 hari terakhir — tanpa bolak-balik membuka situs penyedia.

Bisa dipakai untuk key Anda sendiri, atau untuk membantu teman mengecek key mereka.
Cukup tempel beberapa key sekaligus (satu per baris, maksimal 10).

![Tampilan Limit Monitor](preview.png)

---

## 1. Yang perlu disiapkan

| Kebutuhan | Keterangan |
|---|---|
| Python 3.8 atau lebih baru | Untuk menjalankan server. Tidak perlu `pip install` apa pun |
| Node.js 18 atau lebih baru | Hanya untuk **membangun** tampilan dari kode TypeScript, sekali saja di awal |
| Koneksi internet | Data diambil langsung dari `ollama.com` |
| API key Ollama Cloud | Buat di <https://ollama.com/settings> → menu **API keys** |

Tidak ada Docker dan tidak ada database.

---

## 2. Menjalankan di Windows

Buka **PowerShell** (atau Command Prompt) di folder ini.

**Langkah 1 — sekali saja, bangun tampilan dari TypeScript:**

```powershell
npm install
npm run build
```

**Langkah 2 — jalankan web:**

```powershell
py server.py
```

> Ganti `C:\folder-web\limit-monitor` dengan lokasi folder ini di komputer Anda.
> Cara cepat: buka foldernya di File Explorer, klik kolom alamat di atas, ketik `powershell`, lalu tekan Enter.

Kalau perintah `py` tidak dikenali, pakai:

```powershell
python server.py
```

Akan muncul tulisan:

```
Limit Monitor jalan di http://127.0.0.1:8787  (Ctrl+C untuk berhenti)
```

Lalu buka browser dan kunjungi: **<http://127.0.0.1:8787>**

Untuk menghentikan web, kembali ke jendela PowerShell dan tekan `Ctrl + C`.

---

## 3. Menjalankan di WSL / Linux / macOS

Buka terminal di folder ini. Sesuaikan alamat foldernya dengan tempat Anda menyimpan folder ini:

```bash
cd /mnt/c/folder-web/limit-monitor    # WSL
# cd ~/folder-web/limit-monitor       # Linux / macOS biasa

npm install     # sekali saja, untuk membangun tampilan
npm run build   # sekali saja (ulangi setiap kali src/app.ts diubah)

python3 server.py
```

Buka **<http://127.0.0.1:8787>** di browser. Berhentikan dengan `Ctrl + C`.

> Di WSL, alamat `127.0.0.1` otomatis bisa dibuka dari browser Windows.

---

## 4. Cara pakai

1. Jalankan server seperti di atas, buka <http://127.0.0.1:8787>.
2. Tempel API key di kotak input. Untuk mengecek beberapa key sekaligus, tulis **satu key per baris**.
3. Klik **Cek limit**.
4. Setiap key muncul sebagai satu kartu berisi:
   - **Jendela 5 jam** — persentase sisa kuota jendela pendek, plus hitungan mundur ke reset.
   - **Kuota mingguan** — persentase sisa kuota mingguan, plus hitungan mundur ke reset.
   - **Total request 7 hari** dan **saldo kredit** (kalau Anda punya saldo berbayar).
   - **Grafik request per hari** selama 7 hari terakhir.
   - **Pemakaian per model** (versi model seperti `:1214` dan `:1017` digabung menjadi satu baris).

### Arti angkanya

- Persentase yang ditampilkan adalah **SISA** kuota, bukan yang sudah terpakai. `99%` berarti masih lega, `5%` berarti hampir habis.
- Waktu reset ditampilkan dua cara: hitungan mundur dan jam **WIB** (Asia/Jakarta).
- Kuota mingguan biasanya habis jauh lebih cepat daripada jendela 5 jam — itulah yang perlu dipantau.
- Angka diambil dari endpoint resmi Ollama, jadi bisa tertinggal beberapa menit dari pemakaian paling akhir.

---

## 5. Mengganti port

Kalau port `8787` sudah dipakai aplikasi lain:

**PowerShell**

```powershell
$env:PORT=9000; py server.py
```

**CMD**

```cmd
set PORT=9000 && python server.py
```

**WSL / Linux / macOS**

```bash
PORT=9000 python3 server.py
```

Buka `http://127.0.0.1:9000`.

---

## 6. Keamanan (penting)

- **API key tidak disimpan di mana pun.** Tidak ada database, cookie, atau file log yang memuat key. Key hanya hidup di memori server selama satu permintaan.
- **Key tidak pernah ditulis ke terminal/log.** Server hanya mencatat metode dan alamat halaman yang dibuka.
- **Key hanya dikirim ke `https://ollama.com`** dengan header `Authorization: Bearer ...`, tidak ke pihak lain.
- **Server hanya mendengarkan di `127.0.0.1`** (komputer Anda sendiri), jadi tidak bisa diakses dari jaringan lain.
- Halaman memakai CSP ketat, tidak memuat skrip atau font dari internet, dan tidak menyimpan key di browser.
- Jangan mengubah `HOST` menjadi `0.0.0.0` lalu membukanya ke internet — server ini tidak punya sistem login. Kalau perlu akses dari perangkat lain, gunakan SSH tunnel.
- Kebiasaan baik: kalau selesai mengecek key teman, tutup tab dan tekan `Ctrl+C` di terminal. Kalau key bocor, hapus dan buat key baru di <https://ollama.com/settings>.

---

## 7. Kalau ada masalah

| Gejala | Penyebab & solusi |
|---|---|
| `Address already in use` | Port 8787 terpakai. Jalankan dengan port lain (lihat bagian 5). |
| `API key ditolak (tidak valid atau sudah dicabut)` | Key salah ketik, ada spasi, atau sudah dihapus di situs Ollama. Buat key baru. |
| `Terlalu banyak permintaan ke Ollama...` | Endpoint Ollama dibatasi ±10 permintaan/menit per akun. Tunggu sesuai hitungan, lalu cek lagi. |
| `Gagal menghubungi ollama.com` | Tidak ada internet, atau koneksi lewat proxy/VPN yang memblokir. Coba buka <https://ollama.com> di browser. |
| `'python' is not recognized` (Windows) | Python belum terpasang atau belum masuk PATH. Pasang dari <https://python.org> lalu buka ulang terminal. |
| Halaman kosong saat dibuka | Pastikan alamatnya `http://127.0.0.1:8787`, bukan `https://` dan bukan file `index.html` yang dibuka langsung. |
| Muncul tulisan **"Halaman belum dibangun"** | `dist/app.js` belum dibuat. Jalankan `npm install` lalu `npm run build` di folder ini (butuh Node.js), kemudian muat ulang halaman. |
| Angka 7 hari kosong | Akun gratis/legacy hanya mengirim jumlah request, tanpa rincian token atau biaya. Yang tampil itulah yang tersedia. |

---

## 8. Struktur file

```
limit-monitor/
├── server.py        # server lokal + proxy ke API Ollama (Python stdlib, tanpa dependensi)
├── index.html       # struktur halaman
├── css/
│   └── style.css    # seluruh styling + token warna/ukuran
├── fonts/           # fonta self-host (woff2), tanpa request ke Google
├── src/
│   └── app.ts       # seluruh logika halaman (TypeScript)
├── dist/
│   └── app.js       # hasil build dari src/app.ts — dibuat `npm run build`, tidak ikut repo
├── tsconfig.json    # pengaturan compiler TypeScript
├── package.json     # perintah build (npm run build)
├── preview.png      # tangkapan layar untuk README
├── docs/
│   └── assets/      # tangkapan layar sebelum & sesudah perbaikan tampilan
├── README.md        # dokumen ini
└── .gitignore       # mengecualikan node_modules/ dan dist/
```

Endpoint internal yang dipakai halaman:

- `GET /` → menampilkan halaman.
- `GET /css/style.css` → berkas tampilan.
- `GET /app.js` → hasil build TypeScript (`dist/app.js`) yang dijalankan browser.
- `POST /api/check` dengan body `{"keys": ["key1", "key2"]}` → membalas daftar hasil per key.

Server memanggil dua endpoint resmi Ollama untuk setiap key:

- `GET https://ollama.com/api/balance` → sisa kuota jendela 5 jam + mingguan.
- `GET https://ollama.com/api/usage?range=7d&group_by=model` → pemakaian 7 hari terakhir.

---

## 9. Uji cepat tanpa browser

```bash
python server.py --selftest     # Windows
python3 server.py --selftest    # WSL / Linux / macOS
```

Perintah ini memeriksa validasi format key, penyamaran key, dan pengolahan data tanpa memanggil internet.

---

## 10. Mengubah kode halaman (TypeScript)

Seluruh logika halaman ada di **`src/app.ts`** dan ditulis dengan TypeScript (mode `strict`).
Tidak ada berkas JavaScript yang disimpan di repo ini.

### Kenapa harus ada proses build

Browser hanya mengerti JavaScript, bukan TypeScript. Jadi `src/app.ts` harus diterjemahkan
(di-*compile*) menjadi JavaScript sebelum bisa dijalankan browser. Hasilnya ada di `dist/app.js`,
dan folder `dist/` **tidak ikut diunggah ke GitHub** (lihat `.gitignore`), karena isinya hanya
salinan otomatis dari `src/app.ts`.

Karena itu, setelah mengunduh repo ini, jalankan sekali:

```powershell
npm install       # memasang compiler TypeScript
npm run build     # menghasilkan dist/app.js
```

Kalau `dist/app.js` belum ada, halaman akan menampilkan pesan **"Halaman belum dibangun"**.

### Alur kerja setelah itu

| Yang diubah | Yang perlu dilakukan |
|---|---|
| `src/app.ts` | `npm run build`, lalu muat ulang browser |
| `css/style.css` | langsung muat ulang browser (tanpa build) |
| `index.html` | langsung muat ulang browser (tanpa build) |
| `server.py` | `Ctrl + C` di terminal, lalu `py server.py` lagi |

Supaya tidak perlu mengetik `npm run build` terus-menerus:

```powershell
npm run watch     # build otomatis setiap src/app.ts disimpan
```

> Berkas `.ts` di folder `src/` **tidak** disajikan oleh server, jadi kode sumber TypeScript
> tidak ikut terkirim ke browser — yang dikirim hanya `dist/app.js` yang sudah jadi.

---

## 11. Batasan

- Khusus **Ollama Cloud**. Penyedia lain punya endpoint kuota yang berbeda dan tidak dibaca oleh aplikasi ini.
- Hanya menampilkan angka yang memang disediakan API; tidak menghitung atau menaksir biaya sendiri.
- Bukan aplikasi multi-pengguna: tidak ada login dan tidak ada penyimpanan riwayat. Ini memang disengaja supaya tidak ada data key yang tersisa di komputer.

---

## 12. Catatan tampilan

- Warna, jarak, radius, dan tipografi disimpan sebagai **token CSS** di bagian `:root` pada `css/style.css`. Mengubah satu nilai di sana mengganti seluruh halaman — tidak ada nilai warna yang ditulis ulang di tengah aturan.
- Palet: **dark mode (OLED)** — latar slate gelap dengan aksen hijau; font **JetBrains Mono** untuk angka/kode dan **IBM Plex Sans** untuk teks.
- Fonta **di-host sendiri** di folder `fonts/` (5 berkas `.woff2`), jadi halaman tidak memanggil Google Fonts dan tetap rapi saat offline. Ini juga sebabnya CSP memakai `font-src 'self'`.
- Aksesibilitas: kontras teks minimal 4,5:1, fokus keyboard terlihat (`:focus-visible`), tombol/kolom input minimal 44 px, animasi dimatikan otomatis bila pengguna memilih *reduce motion*, dan hasil pengecekan diumumkan lewat `aria-live`.
- Tampilan sebelum dan sesudah perbaikan ada di `docs/assets/tampilan-sebelum.png` dan `docs/assets/tampilan-sesudah.png`.
