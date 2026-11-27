import { json } from '@sveltejs/kit';
import { requireRole } from '$lib/server/guard';
import { cekKonfirmasiPesanan } from '$lib/server/services/pemesanan';
import { handleSubmitPaymentProof } from '$lib/server/validators/payment';

export async function GET(event) {
	const user = requireRole(event, 'member', 'operator', 'admin');
	const idPesan = Number(event.params.id);

	if (!idPesan || Number.isNaN(idPesan)) {
		return json(
			{ error: { code: 'INVALID_ID', message: 'ID pesanan tidak valid' } },
			{ status: 400 }
		);
	}

	try {
		const data = await cekKonfirmasiPesanan({ id_pesan: idPesan, user });
		return json({ data });
	} catch (err) {
		const status = err.status || 500;
		return json(
			{ error: { code: err.code || 'CONFIRMATION_ERROR', message: err.message } },
			{ status }
		);
	}
}

export const POST = handleSubmitPaymentProof;
