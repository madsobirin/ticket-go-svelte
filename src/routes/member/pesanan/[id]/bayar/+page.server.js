import { error, redirect } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { parsePaymentProof } from '$lib/payment-info';
import { banks } from '$lib/server/config/bank';
import { buildOrderQris } from '$lib/server/qris';
import {
	findBookedSeatsByJadwal,
	findPesananById,
	findPesananByIds,
	findUnpaidGroupByJadwal
} from '$lib/server/repositories/pesan';

/** @type {import('./$types').PageServerLoad} */
export async function load({ params, locals, url }) {
	const id = Number(params.id);
	if (!id || Number.isNaN(id)) {
		throw error(400, 'ID pesanan tidak valid');
	}

	const order = await findPesananById(id);
	if (!order) {
		throw error(404, 'Pesanan tidak ditemukan');
	}

	if (
		order.id_member !== locals.user.id &&
		locals.user.role !== 'admin' &&
		locals.user.role !== 'operator'
	) {
		throw error(403, 'Akses ditolak: bukan pesanan Anda');
	}

	if (order.status === 'Lunas') {
		throw redirect(303, `/member/pesanan/${id}/tiket`);
	}

	// Kelompokkan seluruh kursi 'Belum Bayar' milik member pada jadwal yang sama
	let groupOrders = [order];
	if (order.status === 'Belum Bayar') {
		const rawIds = url.searchParams.get('ids');
		if (rawIds) {
			const parsedIds = rawIds
				.split(',')
				.map((s) => Number(s.trim()))
				.filter((n) => Number.isInteger(n) && n > 0);
			if (parsedIds.length > 0) {
				const rows = await findPesananByIds(parsedIds);
				const validRows = rows.filter(
					(r) =>
						r.id_member === order.id_member &&
						r.id_jadwal === order.id_jadwal &&
						r.status === 'Belum Bayar'
				);
				if (validRows.length > 0) {
					groupOrders = validRows;
				}
			}
		} else {
			const siblings = await findUnpaidGroupByJadwal({
				id_member: order.id_member,
				id_jadwal: order.id_jadwal
			});
			if (siblings.length > 0) {
				groupOrders = siblings;
			}
		}
	}

	// Cek real-time Model 1: apakah ada kursi di grup ini yang sudah keduluan dibayar penumpang lain
	let takenSeats = [];
	if (order.status === 'Belum Bayar') {
		const bookedSeats = await findBookedSeatsByJadwal(order.id_jadwal);
		const bookedSet = new Set(bookedSeats);
		takenSeats = groupOrders
			.map((o) => Number(o.nomor_kursi))
			.filter((seat) => bookedSet.has(seat));
	}

	const totalHarga = groupOrders.reduce((sum, item) => sum + Number(item.harga || 0), 0);

	const qris = await buildOrderQris({
		amount: totalHarga || Number(order.harga),
		staticPayload: env.QRIS_STATIC_PAYLOAD
	});

	return {
		order,
		groupOrders,
		totalHarga,
		takenSeats,
		banks,
		qris,
		paymentInfo: parsePaymentProof(order.no_rek)
	};
}
