import { LOCKED_SEAT_STATUSES, SEAT_CAPACITY } from '$lib/booking-constants';
import { encodePaymentProof, parsePaymentProof } from '$lib/payment-info';
import { pool } from '$lib/server/db';
import { findJadwalById } from '$lib/server/repositories/jadwal';
import {
	createKonfirmasi,
	findKonfirmasiByPesananId,
	findKonfirmasiByResi
} from '$lib/server/repositories/konfirmasi';
import { findPesananById, formatResi } from '$lib/server/repositories/pesan';

/**
 * Pesan kursi sesuai Model 1 (Siapa Cepat Bayar Dapat):
 * - Kursi hanya ditolak saat checkout jika sudah berstatus 'Dalam Proses' atau 'Lunas'.
 * - Jika member yang sama sudah punya pesanan 'Belum Bayar' di kursi & jadwal tersebut,
 *   sistem memakai ulang baris pesanan tersebut agar tidak duplikat.
 *
 * @param {{ id_jadwal: number, id_member: number, kursiList: number[] }} param0
 * @returns {Promise<{ created: number[], id_jadwal: number, first_id_pesan: number }>}
 */
export async function pesanKursi({ id_jadwal, id_member, kursiList }) {
	const uniqueSeats = [...new Set((kursiList || []).map(Number))];

	if (uniqueSeats.length === 0) {
		const err = new Error('Pilih minimal 1 kursi');
		err.status = 400;
		throw err;
	}
	if (uniqueSeats.length > SEAT_CAPACITY) {
		const err = new Error(`Maksimal pemesanan ${SEAT_CAPACITY} kursi`);
		err.status = 400;
		throw err;
	}

	for (const seat of uniqueSeats) {
		if (!Number.isInteger(seat) || seat < 1 || seat > SEAT_CAPACITY) {
			const err = new Error(`Nomor kursi harus antara 1 sampai ${SEAT_CAPACITY}`);
			err.status = 400;
			throw err;
		}
	}

	// 1. Cek jadwal
	const jadwal = await findJadwalById(id_jadwal);
	if (!jadwal) {
		const err = new Error('Jadwal tidak ditemukan');
		err.status = 404;
		throw err;
	}

	const departureTime = new Date(`${jadwal.tgl_berangkat}T${jadwal.jam_berangkat}:00`);
	if (departureTime < new Date()) {
		const err = new Error('Jadwal keberangkatan ini sudah lewat');
		err.status = 400;
		throw err;
	}

	// 2. Buka koneksi transaksi
	const conn = await pool.getConnection();
	try {
		await conn.beginTransaction();

		const createdIds = [];

		for (const seat of uniqueSeats) {
			const [existingRows] = await conn.query(
				'SELECT id_pesan, id_member, status FROM pesan WHERE id_jadwal = ? AND nomor_kursi = ? FOR UPDATE',
				[id_jadwal, seat]
			);

			// Tolak hanya jika kursi sudah terkunci ('Dalam Proses' / 'Lunas')
			const locked = existingRows.find((r) => LOCKED_SEAT_STATUSES.includes(r.status));
			if (locked) {
				const err = new Error(`Kursi #${seat} sudah dibayar penumpang lain`);
				err.status = 409;
				throw err;
			}

			// Pakai ulang pesanan 'Belum Bayar' milik member sendiri jika sudah ada
			const ownUnpaid = existingRows.find(
				(r) => r.id_member === id_member && r.status === 'Belum Bayar'
			);
			if (ownUnpaid) {
				createdIds.push(ownUnpaid.id_pesan);
				continue;
			}

			const [result] = await conn.query(
				'INSERT INTO pesan (nomor_kursi, status, id_jadwal, id_member) VALUES (?, ?, ?, ?)',
				[seat, 'Belum Bayar', id_jadwal, id_member]
			);
			createdIds.push(result.insertId);
		}

		await conn.commit();
		return { created: createdIds, id_jadwal, first_id_pesan: createdIds[0] };
	} catch (err) {
		await conn.rollback();
		throw err;
	} finally {
		conn.release();
	}
}

/**
 * Kirim bukti pembayaran (1 kursi atau grup multi-kursi) ke meja loket.
 * Model 1 (Siapa Cepat Bayar Dapat):
 * - Mengunci kursi dengan SELECT ... FOR UPDATE.
 * - Jika salah satu kursi sudah keduluan masuk 'Dalam Proses' / 'Lunas' oleh orang lain, tolak 409.
 * - Jika menang cepat, ubah seluruh kursi grup ke 'Dalam Proses' dan gugurkan pesanan
 *   'Belum Bayar' milik penumpang lain yang kalah cepat pada kursi yang sama.
 *
 * @param {{
 *   id_pesan: number,
 *   id_pesan_list?: number[],
 *   id_member: number,
 *   metode_bayar?: 'qris' | 'bank',
 *   kanal_bayar?: string,
 *   no_rek: string,
 *   tgl_transfer: string,
 *   jam_transfer: string,
 *   bukti_gambar?: string | null
 * }} param0
 */
export async function kirimBuktiKeLoket({
	id_pesan,
	id_pesan_list,
	id_member,
	metode_bayar,
	kanal_bayar,
	no_rek,
	tgl_transfer,
	jam_transfer,
	bukti_gambar = null
}) {
	const targetIds =
		Array.isArray(id_pesan_list) && id_pesan_list.length > 0
			? [...new Set(id_pesan_list.map(Number))]
			: [Number(id_pesan)];

	const rawRek = String(no_rek ?? '').trim();
	const storedRek =
		metode_bayar && !rawRek.startsWith('QRIS|') && !rawRek.startsWith('BANK|')
			? encodePaymentProof({
					method: metode_bayar,
					channel: kanal_bayar,
					senderRef: rawRek
				})
			: rawRek;

	const conn = await pool.getConnection();
	try {
		await conn.beginTransaction();

		// 1. Lock baris pesanan milik member
		const idPlaceholders = targetIds.map(() => '?').join(', ');
		const [targetRows] = await conn.query(
			`SELECT id_pesan, id_member, id_jadwal, nomor_kursi, status FROM pesan WHERE id_pesan IN (${idPlaceholders}) ORDER BY nomor_kursi ASC FOR UPDATE`,
			targetIds
		);

		if (targetRows.length !== targetIds.length) {
			const err = new Error('Pesanan tidak ditemukan atau sudah gugur karena keduluan penumpang lain');
			err.status = 404;
			throw err;
		}

		const idJadwal = targetRows[0].id_jadwal;

		for (const row of targetRows) {
			if (row.id_member !== id_member) {
				const err = new Error('Akses ditolak: bukan pesanan milik Anda');
				err.status = 403;
				throw err;
			}
			if (row.id_jadwal !== idJadwal) {
				const err = new Error('Grup pembayaran harus berasal dari jadwal keberangkatan yang sama');
				err.status = 400;
				throw err;
			}
			if (row.status !== 'Belum Bayar') {
				const err = new Error('Bukti pembayaran hanya bisa dikirim untuk pesanan berstatus Belum Bayar');
				err.status = 409;
				throw err;
			}
		}

		// 2. Lock seluruh baris pada jadwal & nomor kursi terkait untuk cek pemenang cepat bayar
		const seatNumbers = targetRows.map((r) => Number(r.nomor_kursi));
		const seatPlaceholders = seatNumbers.map(() => '?').join(', ');
		const [competingRows] = await conn.query(
			`SELECT id_pesan, id_member, nomor_kursi, status FROM pesan WHERE id_jadwal = ? AND nomor_kursi IN (${seatPlaceholders}) FOR UPDATE`,
			[idJadwal, ...seatNumbers]
		);

		const takenSeats = [
			...new Set(
				competingRows
					.filter((r) => LOCKED_SEAT_STATUSES.includes(r.status))
					.map((r) => Number(r.nomor_kursi))
			)
		];

		if (takenSeats.length > 0) {
			const seatLabel = takenSeats.map((s) => `#${s}`).join(', ');
			const err = new Error(
				`Maaf, Kursi ${seatLabel} baru saja dibayar oleh penumpang lain. Silakan pilih kursi lain yang masih tersedia.`
			);
			err.status = 409;
			err.code = 'SEAT_TAKEN';
			throw err;
		}

		// 3. Catat konfirmasi untuk seluruh kursi dalam grup & kunci status ke 'Dalam Proses'
		const resiList = [];
		for (const row of targetRows) {
			const existingKonfirmasi = await findKonfirmasiByPesananId(row.id_pesan, conn);
			if (existingKonfirmasi) {
				const err = new Error(`Bukti pembayaran untuk Kursi #${row.nomor_kursi} sudah pernah dikirim`);
				err.status = 409;
				throw err;
			}

			const no_resi = formatResi(row.id_pesan);
			const existingResi = await findKonfirmasiByResi(no_resi, conn);
			if (existingResi) {
				const err = new Error(`Nomor resi ${no_resi} sudah terdaftar`);
				err.status = 409;
				throw err;
			}

			await createKonfirmasi(
				{
					no_resi,
					no_rek: storedRek,
					tgl_transfer,
					jam_transfer,
					bukti_gambar,
					id_pesan: row.id_pesan
				},
				conn
			);
			resiList.push(no_resi);
		}

		await conn.query(
			`UPDATE pesan SET status = 'Dalam Proses' WHERE id_pesan IN (${idPlaceholders})`,
			targetIds
		);

		// 4. Gugurkan otomatis pesanan 'Belum Bayar' milik penumpang lain di kursi yang sama
		await conn.query(
			`DELETE FROM pesan WHERE id_jadwal = ? AND nomor_kursi IN (${seatPlaceholders}) AND status = 'Belum Bayar' AND id_pesan NOT IN (${idPlaceholders})`,
			[idJadwal, ...seatNumbers, ...targetIds]
		);

		await conn.commit();
		const parsed = parsePaymentProof(storedRek);
		return {
			ok: true,
			id_pesan: targetIds[0],
			updated_ids: targetIds,
			no_resi: resiList[0],
			resi_list: resiList,
			status: 'Dalam Proses',
			metode_bayar: parsed.method || 'bank',
			has_bukti_gambar: Boolean(bukti_gambar)
		};
	} catch (err) {
		await conn.rollback();
		throw err;
	} finally {
		conn.release();
	}
}

export const konfirmasiPembayaran = kirimBuktiKeLoket;

/**
 * Batalkan pesanan milik member yang masih berstatus 'Belum Bayar'.
 *
 * @param {{ id_pesan: number, id_pesan_list?: number[], id_member: number }} param0
 */
export async function batalkanPesanan({ id_pesan, id_pesan_list, id_member }) {
	const targetIds =
		Array.isArray(id_pesan_list) && id_pesan_list.length > 0
			? [...new Set(id_pesan_list.map(Number))]
			: [Number(id_pesan)];

	const conn = await pool.getConnection();
	try {
		await conn.beginTransaction();

		const placeholders = targetIds.map(() => '?').join(', ');
		const [rows] = await conn.query(
			`SELECT id_pesan, id_member, status FROM pesan WHERE id_pesan IN (${placeholders}) FOR UPDATE`,
			targetIds
		);

		if (rows.length === 0) {
			const err = new Error('Pesanan tidak ditemukan');
			err.status = 404;
			throw err;
		}

		for (const row of rows) {
			if (row.id_member !== id_member) {
				const err = new Error('Akses ditolak: bukan pesanan milik Anda');
				err.status = 403;
				throw err;
			}
			if (row.status !== 'Belum Bayar') {
				const err = new Error(
					`Pesanan berstatus "${row.status}" tidak dapat dibatalkan sendiri`
				);
				err.status = 409;
				throw err;
			}
		}

		await conn.query(
			`DELETE FROM pesan WHERE id_pesan IN (${placeholders}) AND id_member = ? AND status = 'Belum Bayar'`,
			[...targetIds, id_member]
		);

		await conn.commit();
		return { ok: true, cancelled_ids: rows.map((r) => r.id_pesan) };
	} catch (err) {
		await conn.rollback();
		throw err;
	} finally {
		conn.release();
	}
}

/**
 * Ambil status & detail konfirmasi pembayaran suatu pesanan.
 *
 * @param {{ id_pesan: number, user: { id: number, role: string } }} param0
 */
export async function cekKonfirmasiPesanan({ id_pesan, user }) {
	const order = await findPesananById(id_pesan);
	if (!order) {
		const err = new Error('Pesanan tidak ditemukan');
		err.status = 404;
		throw err;
	}

	if (order.id_member !== user.id && user.role !== 'admin' && user.role !== 'operator') {
		const err = new Error('Akses ditolak: bukan pesanan milik Anda');
		err.status = 403;
		throw err;
	}

	const konfirmasi = await findKonfirmasiByPesananId(id_pesan);
	return {
		id_pesan,
		status: order.status,
		resi_pesan: order.resi_pesan,
		submitted: Boolean(konfirmasi),
		payment_info: parsePaymentProof(konfirmasi?.no_rek ?? null),
		konfirmasi
	};
}

/**
 * Operator mengubah status pesanan.
 *
 * @param {{ id_pesan: number, newStatus: 'Lunas' | 'Belum Bayar' }} param0
 */
export async function operatorUbahStatus({ id_pesan, newStatus }) {
	if (newStatus !== 'Lunas' && newStatus !== 'Belum Bayar') {
		const err = new Error('Status baru harus "Lunas" atau "Belum Bayar"');
		err.status = 400;
		throw err;
	}

	const conn = await pool.getConnection();
	try {
		await conn.beginTransaction();

		const [rows] = await conn.query(
			'SELECT id_pesan, status FROM pesan WHERE id_pesan = ? FOR UPDATE',
			[id_pesan]
		);
		const pesan = rows[0];

		if (!pesan) {
			const err = new Error('Pesanan tidak ditemukan');
			err.status = 404;
			throw err;
		}

		if (pesan.status !== 'Dalam Proses') {
			const err = new Error(
				`Perubahan status ditolak: operator hanya dapat mengubah pesanan dari status Dalam Proses (status saat ini: ${pesan.status})`
			);
			err.status = 409;
			throw err;
		}

		if (newStatus === 'Lunas') {
			await conn.query('UPDATE pesan SET status = ? WHERE id_pesan = ?', ['Lunas', id_pesan]);
		} else if (newStatus === 'Belum Bayar') {
			await conn.query('DELETE FROM konfirmasi_pesan WHERE id_pesan = ?', [id_pesan]);
			await conn.query('UPDATE pesan SET status = ? WHERE id_pesan = ?', [
				'Belum Bayar',
				id_pesan
			]);
		}

		await conn.commit();
		return { id_pesan, status: newStatus };
	} catch (err) {
		await conn.rollback();
		throw err;
	} finally {
		conn.release();
	}
}
