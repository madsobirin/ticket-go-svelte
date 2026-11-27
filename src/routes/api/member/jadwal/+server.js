import { json } from '@sveltejs/kit';
import { findActiveJadwalWithQuota } from '$lib/server/repositories/jadwal';

export async function GET(event) {
	const url = event.url;
	const idKotaAsal = url.searchParams.get('id_kota_asal');
	const idKotaTujuan = url.searchParams.get('id_kota_tujuan');
	const tanggal = url.searchParams.get('tanggal');

	try {
		const rows = await findActiveJadwalWithQuota({
			idKotaAsal,
			idKotaTujuan,
			tanggal
		});
		return json({ data: rows });
	} catch (err) {
		console.error('API member jadwal error:', err);
		return json(
			{ error: { code: 'DATABASE_ERROR', message: `Database error: ${err.message}` } },
			{ status: 500 }
		);
	}
}
