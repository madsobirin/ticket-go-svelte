/** Kapasitas kursi standar armada travel (kursi 1 s/d 8). */
export const SEAT_CAPACITY = 8;

/**
 * Model 1 (Siapa Cepat Bayar Dapat):
 * Kursi baru terkunci pada denah & kuota ketika bukti pembayaran telah dikirim
 * ('Dalam Proses') atau telah disetujui kasir ('Lunas').
 */
export const LOCKED_SEAT_STATUSES = ['Dalam Proses', 'Lunas'];
