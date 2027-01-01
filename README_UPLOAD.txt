EARTH IN TRANSITION — V13 / TERRAIN EXPLORER

Paket UPDATE, bukan full website. Basis: V12 + V12.1 About Update.
Tidak mengganti index.html; About Me dan semua styling lama tetap.
File yang diunggah ada di folder UPLOAD/:
  terrain.html                       (baru, root repository)
  data/projects.json                 (ganti file lama)
  assets/karanganyar/cover.webp      (baru, dengan struktur folder yang sama)

GitHub:
1. Ekstrak ZIP.
2. Buka repository earth-in-transition. Di root pilih Add file > Upload files.
3. Dari dalam folder UPLOAD, unggah terrain.html serta folder data dan assets
   sehingga posisi file sama dengan daftar di atas. Jangan upload folder UPLOAD
   itu sendiri / ZIP. Jika menggunakan upload per folder, buat atau pilih subfolder
   yang sesuai. Jangan mengganti file lain secara manual.
4. Commit. Vercel akan melakukan redeploy jika auto-deploy Git aktif.
5. Uji homepage > Spatial Studies > Reading the Terrain, filter Terrain Analysis,
   Study locations > Karanganyar, dan halaman /terrain.html.

PENTING: projects.json berbasis 7 studi sebelumnya (Rawa Pening, Gajah Mungkur,
Sintang, Bekasi, Yogyakarta, Garut, Jakarta). Update menambah 1 studi (total 8).
Jika projects.json terbaru di GitHub sudah punya tambahan/perubahan di luar 7 itu,
jangan timpa langsung. Tambahkan objek baru dari file merge di luar UPLOAD
ke awal array JSON yang sedang digunakan, tanpa mengubah proyek lain.
Jika ragu kirimkan file projects.json terbaru untuk digabungkan.

Tidak perlu pengaturan Vercel baru, API key, GEE, atau layanan server tambahan.
Data dan aplikasi mandiri ada dalam terrain.html. Atribusi dipertahankan.
