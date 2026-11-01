import type { ReactElement } from "react";
import type { Theme } from "@utils/Theme";
type ModalProps = { title: string; content: ReactElement };

type Key = "id";
export type { Key as LangKey };

type Props = {
    id: number;
    key: Key;
    name: string;
    shortName: string;
};
export type { Props as LangProps };

export const languages: Record<Key, Props> = {
    id: {
        id: 0,
        key: "id",
        name: "Indonesian",
        shortName: "ID",
    },
};

export type Translation = Readonly<{
    title: string;
    play: string;
    tutorial: string;
    start: string;
    back: string;
    playAgain: string;
    playAgainNewTheme: string;
    unsupported: string;
    microphone: string;
    allowMic: string;
    landscape: string;
    registration: {
        title: string; description: string; back: string; continue: string; start: string;
        playerOne: string; playerTwo: string; seatOne: string; seatTwo: string;
        name: string; schoolName: string; gradeLevel: string; copySchool: string;
        placeholders: { name: string; schoolName: string; gradeLevel: string };
        loadingVocabulary: string; loadingStorage: string; vocabularyError: string; storageError: string;
        loading: string; saving: string; retry: string; loadError: string; saveError: string; storageFull: string;
        localNotice: string; savedSessions: string; noSessions: string; theme: string; words: string;
    };
    themes: Record<Theme, string> & {
        choose: string;
    };
    modal: {
        confirm: string;
        cancel: string;
        quit: ModalProps;
    };
    gameplay: {
        yourTurn: string;
        oppTurn: string;
        wait: string;
        listen: string;
        gameEnd: string;
        winner: string;
        loser: string;
        winText: string;
        loseText: string;
    };
    credits: {
        button: string;
        developer: string;
        translator: string;
        founder: string;
    }
}>;

export const translations: Record<Key, Translation> = {
    id: {
        title: "Phonix Fun",
        play: "Bermain",
        tutorial: "Cara bermain",
        start: "Mulai permainan",
        back: "←",
        playAgain: "Mainkan ronde berikutnya",
        playAgainNewTheme: "Pilih tema yang berbeda",
        unsupported: "Game ini tidak didukung di peramban Anda saat ini. Coba perbarui ke versi terbaru atau gunakan Google Chrome atau Safari.",
        microphone: "Harap izinkan akses ke mikrofon anda.",
        allowMic: "Izinkan mikrofon",
        landscape: "Silakan ubah perangkat ke lanskap",
        registration: {
            title: "Siapa yang bermain?",
            description: "Isi data kedua pemain, lalu duduk di sisi papan dengan nama kalian.",
            back: "Kembali", continue: "Daftarkan pemain", start: "Mulai permainan",
            playerOne: "Pemain 1", playerTwo: "Pemain 2",
            seatOne: "Duduk di sisi bawah papan.", seatTwo: "Duduk di sisi atas papan, berhadapan dengan pemain 1.",
            name: "Nama", schoolName: "Nama sekolah", gradeLevel: "Kelas",
            placeholders: { name: "Contoh: Siti", schoolName: "Contoh: SD Merdeka", gradeLevel: "Contoh: 4A" },
            copySchool: "Salin sekolah dan kelas pemain 1",
            loadingVocabulary: "Memuat kosakata...", loadingStorage: "Menyiapkan penyimpanan lokal...",
            vocabularyError: "Kosakata belum tersedia. Periksa koneksi, lalu coba lagi.",
            storageError: "Penyimpanan lokal belum tersedia. Periksa pengaturan peramban dan tutup tab Phonix Fun lainnya, lalu coba lagi.",
            loading: "Memuat kosakata dan data tersimpan…", saving: "Menyimpan…", retry: "Coba lagi",
            loadError: "Kosakata atau penyimpanan lokal belum tersedia. Periksa koneksi dan pengaturan peramban, lalu coba lagi.",
            saveError: "Data belum berhasil disimpan. Periksa isian dan penyimpanan perangkat, lalu coba lagi.",
            storageFull: "Penyimpanan perangkat penuh. Kosongkan ruang, lalu coba lagi.",
            localNotice: "Data sesi disimpan di peramban pada perangkat ini. Menghapus data situs juga menghapus sesi tersimpan.",
            savedSessions: "Sesi & penilaian", noSessions: "Belum ada sesi tersimpan.", theme: "Tema", words: "kata",
        },
        themes: {
            choose: "Pilih tema",
            "1": "satu",
            "2": "dua",
            "3": "tiga",
            "4": "empat",
            "5": "lima",
        },
        modal: {
            confirm: "Ya",
            cancel: "Tidak",
            quit: {
                title: "Berhenti",
                content: <>Apakah anda yakin ingin keluar dari permainan?</>,
            }
        },
        gameplay: {
            "yourTurn": "Giliranmu",
            "oppTurn": "Giliran lawan",
            "wait": "Harap tunggu sementara lawan Anda bermain.",
            "listen": "🔊",
            "gameEnd": "Permainan berakhir",
            "winner": "Menang",
            "loser": "Kalah",
            "winText": "Selamat, anda menang! Anda mendapatkan $COUNT(kerang|kerang)!",
            "loseText": "Anda hanya memiliki $COUNT(kerang|kerang).",

        },
        credits: {
            "button": "Credits",
            "developer": "Developer",
            "translator": "Translator",
            "founder": "Founder",
        },
    },
} as const;
