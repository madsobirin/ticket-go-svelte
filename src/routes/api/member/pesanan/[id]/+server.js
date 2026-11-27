import { json } from '@sveltejs/kit';
import { requireRole } from '$lib/server/guard';
import { findPesananById } from '$lib/server/repositories/pesan';
import { batalkanPesanan } from '$lib/server/services/pemesanan';

export async function GET(event) {
	const user = requireRole(event, 'member');
	const id = Number(event.params.id);

	if (!id || Number.isNaN(id)) {
		return json(
			{ error: { code: 'INVALID_ID', message: 'ID pesanan tidak valid' } },
			{ status: 400 }
		);
	}

	const order = await findPesananById(id);
	if (!order) {
		return json(
			{ error: { code: 'NOT_FOUND', message: 'Pesanan tidak ditemukan' } },
			{ status: 404 }
		);
	}

	if (order.id_member !== user.id) {
		return json(
			{ error: { code: 'FORBIDDEN', message: 'Akses ditolak: bukan pesanan Anda' } },
			{ status: 403 }
		);
	}

	return json({ data: order });
}

export async function DELETE(event) {
	const user = requireRole(event, 'member');
	const id = Number(event.params.id);

	if (!id || Number.isNaN(id)) {
		return json(
			{ error: { code: 'INVALID_ID', message: 'ID pesanan tidak valid' } },
			{ status: 400 }
		);
	}

	const rawIds = event.url.searchParams.get('ids');
	const idPesanList = rawIds
		? rawIds
				.split(',')
				.map((v) => Number(v.trim()))
				.filter((n) => Number.isInteger(n) && n > 0)
		: undefined;

	try {
		const result = await batalkanPesanan({
			id_pesan: id,
			id_pesan_list: idPesanList,
			id_member: user.id
		});
		return json({ data: result });
	} catch (err) {
		const status = err.status || 500;
		return json(
			{ error: { code: err.code || 'CANCEL_ERROR', message: err.message } },
			{ status }
		);
	}
}
