import { pool } from '$lib/server/db';

/**
 * Cek apakah konfirmasi pembayaran untuk suatu pesanan sudah ada.
 * @param {number} id_pesan
 * @param {any} conn
 */
export async function findKonfirmasiByPesananId(id_pesan, conn = pool) {
	const [rows] = await conn.query(
		'SELECT id_konfirmasi, no_resi, no_rek, tgl_transfer, jam_transfer, bukti_gambar, id_pesan, created_at FROM konfirmasi_pesan WHERE id_pesan = ?',
		[id_pesan]
	);
	return rows[0] ?? null;
}

/**
 * Cek nomor resi.
 * @param {string} no_resi
 * @param {any} conn
 */
export async function findKonfirmasiByResi(no_resi, conn = pool) {
	const [rows] = await conn.query(
		'SELECT id_konfirmasi, no_resi, id_pesan FROM konfirmasi_pesan WHERE no_resi = ?',
		[no_resi]
	);
	return rows[0] ?? null;
}

/**
 * Insert konfirmasi pembayaran beserta foto bukti struk opsional (Data URL WebP/JPEG/PNG).
 * @param {{ no_resi: string, no_rek: any, tgl_transfer: string, jam_transfer: string, bukti_gambar?: string | null, id_pesan: number }} data
 * @param {any} conn
 */
export async function createKonfirmasi(data, conn = pool) {
	const noRekStr = String(data.no_rek ?? '').trim();
	const buktiGambar = data.bukti_gambar ? String(data.bukti_gambar).trim() : null;

	await conn.query(
		`
		INSERT INTO konfirmasi_pesan (no_resi, no_rek, tgl_transfer, jam_transfer, bukti_gambar, id_pesan)
		VALUES (?, ?, ?, ?, ?, ?)
	`,
		[data.no_resi, noRekStr, data.tgl_transfer, data.jam_transfer, buktiGambar, data.id_pesan]
	);

	return true;
}
