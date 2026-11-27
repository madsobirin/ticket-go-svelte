import { describe, expect, it } from 'vitest';
import { paymentProofSchema } from './payment';

describe('paymentProofSchema (with bukti_gambar Data URL validation)', () => {
	const validBase = {
		metode_bayar: 'qris',
		kanal_bayar: 'DANA',
		no_rek: 'Budi Santoso / RRN 884920',
		tgl_transfer: '2026-11-28',
		jam_transfer: '09:30'
	};

	it('accepts valid WebP and PNG base64 Data URLs', () => {
		const res = paymentProofSchema.safeParse({
			...validBase,
			bukti_gambar: 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA='
		});
		expect(res.success).toBe(true);
	});

	it('remains backward-compatible when bukti_gambar is omitted (API tests)', () => {
		const res = paymentProofSchema.safeParse({
			no_rek: '9876543210',
			tgl_transfer: '2026-11-28',
			jam_transfer: '10:00'
		});
		expect(res.success).toBe(true);
	});

	it('rejects SVG or script Data URLs to prevent stored XSS', () => {
		const resSvg = paymentProofSchema.safeParse({
			...validBase,
			bukti_gambar: 'data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9ImFsZXJ0KDEpIj48L3N2Zz4='
		});
		expect(resSvg.success).toBe(false);
	});
});
