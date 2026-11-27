import { describe, expect, it } from 'vitest';
import {
	DEFAULT_STATIC_QRIS,
	buildOrderQris,
	computeQrisCrc16,
	createDynamicQrisPayload,
	extractQrisMerchantInfo,
	parseEmvTags,
	verifyQrisPayload
} from './qris';

describe('EMVCo Real QRIS & Dynamic Amount Converter', () => {
	it('verifies CRC-16/CCITT-FALSE of merchant real static QRIS (C322)', () => {
		expect(verifyQrisPayload(DEFAULT_STATIC_QRIS)).toBe(true);
		expect(computeQrisCrc16(DEFAULT_STATIC_QRIS.slice(0, -4))).toBe('C322');
	});

	it('extracts accurate merchant metadata (hita, Retail & ID1026630037608)', () => {
		const info = extractQrisMerchantInfo(DEFAULT_STATIC_QRIS);
		expect(info.merchantName).toBe('hita, Retail');
		expect(info.merchantCity).toBe('Indramayu');
		expect(info.postalCode).toBe('45252');
		expect(info.nmid).toBe('ID1026630037608');
		expect(info.printedBy).toBe('93600915');
	});

	it('converts static QRIS (010211) into valid dynamic QRIS (010212) with locked amount (Tag 54)', () => {
		const dynamic = createDynamicQrisPayload(DEFAULT_STATIC_QRIS, 220000);
		expect(verifyQrisPayload(dynamic)).toBe(true);

		const tags = new Map(parseEmvTags(dynamic).map((t) => [t.tag, t.value]));
		expect(tags.get('01')).toBe('12');
		expect(tags.get('53')).toBe('360');
		expect(tags.get('54')).toBe('220000');
		expect(tags.get('59')).toBe('hita, Retail');
	});

	it('generates valid SVG and PNG Data URL for dynamic QRIS', async () => {
		const qris = await buildOrderQris({ amount: 60000 });
		expect(qris.amount).toBe(60000);
		expect(verifyQrisPayload(qris.payload)).toBe(true);
		expect(qris.svg).toContain('<svg');
		expect(qris.pngDataUrl).toMatch(/^data:image\/png;base64,/);
		expect(qris.merchant.nmid).toBe('ID1026630037608');
	});

	it('rejects tampered QRIS payloads or non-positive amounts', () => {
		expect(() => createDynamicQrisPayload(`${DEFAULT_STATIC_QRIS.slice(0, -4)}0000`, 50000)).toThrow(
			/CRC-16/
		);
		expect(() => createDynamicQrisPayload(DEFAULT_STATIC_QRIS, 0)).toThrow(/Nominal/);
	});
});
