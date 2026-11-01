/** Short, translatable captions; the drawings carry the children's instructions. */
export const playerSteps = [
    { id: "prepare", title: "Kenalan dulu!", caption: "Pilih tema. Isi nama, sekolah, dan kelasmu bersama guru.", imageLabel: "Dua kartu pemain berisi nama, sekolah, dan kelas." },
    { id: "seats", title: "Cari namamu", caption: "Duduk berhadapan. Cari namamu di sisi papan!", imageLabel: "Dua anak duduk berhadapan: pemain 2 di atas papan, pemain 1 di bawah." },
    { id: "choose", title: "Ketuk lubangmu", caption: "Saat giliranmu, ketuk lubang berisi kerang. Lalu tekan Konfirmasi.", imageLabel: "Jari menunjuk lubang berisi kerang di sisi bawah, lalu tombol Konfirmasi." },
    { id: "listen", title: "Dengarkan dulu", caption: "Ada kata di layar? Tekan Dengarkan contoh.", imageLabel: "Seorang anak mendengarkan contoh kata Going dari tombol pengeras suara." },
    { id: "record", title: "Sekarang, ucapkan!", caption: "Tekan Rekam. Ucapkan katanya sebelum waktu habis!", imageLabel: "Tombol Rekam, anak berbicara, dan contoh hitung mundur 3, 2, 1." },
    { id: "finish", title: "Sampai selesai!", caption: "Kumpulkan kerang sebanyak-banyaknya. Ucapkan kata yang tersisa, lalu panggil guru!", imageLabel: "Lumbung berisi kerang, daftar kata yang selesai direkam, dan bintang." },
] as const;
export type GuideStepId = typeof playerSteps[number]["id"];

export const teacherSteps = [
    { title: "Siapkan", text: "Pilih tema, isi data kedua anak, lalu bantu izinkan mikrofon lewat Aktifkan mikrofon. Izin belum memulai rekaman." },
    { title: "Dengarkan & nilai", text: "Buka Sesi & penilaian, pilih pemain, putar rekamannya, lalu beri nilai tiap kata. Nilai tersimpan otomatis." },
    { title: "Selesai & simpan", text: "Lengkapi semua kata dan nilai, lalu tekan Selesai menilai pemain ini. Ekspor CSV atau Tampilkan QR nilai. Ulangi untuk pemain kedua." },
];

export const teacherDetails = [
    { title: "Rekaman & penyimpanan", lines: [
        "Rekaman biasanya 3 detik; ikuti durasi pada layar. Jika gagal, ulangi rekaman atau tekan Coba simpan lagi.",
        "Setiap anak perlu satu rekaman tersimpan untuk setiap kata. Setelah papan selesai, game meminta kata yang masih kurang.",
        "Data hanya ada di peramban ini. Ekspor paket audio ZIP untuk mencadangkan suara; CSV dan QR hanya membawa nilai. Ekspor sebelum menghapus sesi atau data situs.",
        "QR perlu halaman penerima yang dapat diakses perangkat lain. Jika sulit dipindai, gunakan CSV atau Bagikan file.",
    ] },
    { title: "Aturan papan & tombol", lines: [
        "Masing-masing sisi: 7 lubang berisi 7 kerang. Kerang berjalan otomatis searah jarum jam; lumbung lawan dilewati.",
        "Kerang terakhir di lumbung sendiri: main lagi. Di lubang berisi: ambil dan lanjutkan pembagian.",
        "Di lubang kosong sendiri: ambil kerang tepat di seberangnya ke lumbung; kerang terakhir tetap. Di lubang kosong lawan: giliran berganti.",
        "Saat satu sisi habis setelah pembagian selesai, sisa kerang masuk lumbung pemiliknya. Kerang terbanyak menang; sama berarti seri. Hasil papan terpisah dari nilai pelafalan.",
        "Papan ketik: buka Pilih lubang dengan tombol, pilih dengan Tab, lalu Enter atau Spasi dan Konfirmasi. Tombol jeda menghentikan permainan sementara.",
    ] },
];

export const rubric = [
    { score: 0, label: "Salah / tidak ada respons" },
    { score: 1, label: "Sebagian benar", detail: "Misalnya, bunyi awal benar tetapi vokal salah." },
    { score: 2, label: "Benar" },
];
