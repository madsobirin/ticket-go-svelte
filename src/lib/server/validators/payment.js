import { json } from '@sveltejs/kit';
import { z } from 'zod';
import { requireRole } from '$lib/server/guard';
import { kirimBuktiKeLoket } from '$lib/server/services/pemesanan';

const SAFE_IMAGE_DATA_URL_REGEX = /^data:image\/(webp|jpeg|jpg|png);base64,[A-Za-z0-9+/=]+$/;

export const paymentProofSchema = z.object({
	id_pesan_list: z.array(z.number().int().positive()).min(1).max(8).optional(),
	metode_bayar: z.enum(['qris', 'bank']).optional(),
	kanal_bayar: z.string().trim().max(24, 'Kanal pembayaran maksimal 24 karakter').optional(),
	no_resi: z.string().trim().max(50).optional(),
	no_rek: z
		.string()
		.trim()
		.min(1, 'Identitas / nomor rekening pengirim wajib diisi')
		.max(95, 'Identitas / nomor rekening maksimal 95 karakter'),
	tgl_transfer: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal pembayaran YYYY-MM-DD'),
	jam_transfer: z
		.string()
		.regex(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/, 'Format jam pembayaran HH:MM'),
	bukti_gambar: z
		.string()
		.max(1_500_000, 'Ukuran gambar bukti terlalu besar (maksimal ~1 MB)')
		.regex(SAFE_IMAGE_DATA_URL_REGEX, 'Format gambar harus berupa PNG, JPG, atau WebP')
		.nullable()
		.optional()
});

/**
 * Handler bersama untuk POST /api/member/pesanan/[id]/kirim dan /konfirmasi.
 *
 * @param {import('@sveltejs/kit').RequestEvent} event
 */
export async function handleSubmitPaymentProof(event) {
	const user = requireRole(event, 'member');
	const idPesan = Number(event.params.id);

	if (!idPesan || Number.isNaN(idPesan)) {
		return json(
			{ error: { code: 'INVALID_ID', message: 'ID pesanan tidak valid' } },
			{ status: 400 }
		);
	}

	let body;
	try {
		body = await event.request.json();
	} catch {
		return json(
			{ error: { code: 'INVALID_JSON', message: 'Request tidak valid' } },
			{ status: 400 }
		);
	}

	const parsed = paymentProofSchema.safeParse(body);
	if (!parsed.success) {
		const firstIssue = parsed.error.issues?.[0] ?? parsed.error.errors?.[0];
		const message = firstIssue?.message ?? 'Data bukti pembayaran tidak valid';
		return json({ error: { code: 'VALIDATION', message } }, { status: 400 });
	}

	let jam = parsed.data.jam_transfer;
	if (jam.length === 5) {
		jam += ':00';
	}

	try {
		const result = await kirimBuktiKeLoket({
			id_pesan: idPesan,
			id_pesan_list: parsed.data.id_pesan_list,
			id_member: user.id,
			metode_bayar: parsed.data.metode_bayar,
			kanal_bayar: parsed.data.kanal_bayar,
			no_rek: parsed.data.no_rek,
			tgl_transfer: parsed.data.tgl_transfer,
			jam_transfer: jam,
			bukti_gambar: parsed.data.bukti_gambar ?? null
		});
		return json({ data: result }, { status: 201 });
	} catch (err) {
		const status = err.status || 500;
		return json(
			{ error: { code: err.code || 'PAYMENT_ERROR', message: err.message } },
			{ status }
		);
	}
}
