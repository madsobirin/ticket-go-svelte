import { describe, expect, it } from 'vitest';
import { encodePaymentProof, parsePaymentProof } from './payment-info';

describe('Payment Proof Encoder & Parser', () => {
	it('encodes and parses structured QRIS proofs accurately', () => {
		const encoded = encodePaymentProof({
			method: 'qris',
			channel: 'GOPAY',
			senderRef: 'Budi / RRN 991204'
		});
		expect(encoded).toBe('QRIS|GOPAY|Budi / RRN 991204');
		expect(encoded.length).toBeLessThanOrEqual(100);

		const parsed = parsePaymentProof(encoded);
		expect(parsed.method).toBe('qris');
		expect(parsed.badgeCode).toBe('QRIS');
		expect(parsed.channelLabel).toBe('QRIS • GoPay');
		expect(parsed.senderRef).toBe('Budi / RRN 991204');
	});

	it('encodes and parses structured Bank Transfer proofs accurately', () => {
		const encoded = encodePaymentProof({
			method: 'bank',
			channel: 'BCA',
			senderRef: '8105991234'
		});
		expect(encoded).toBe('BANK|BCA|8105991234');

		const parsed = parsePaymentProof(encoded);
		expect(parsed.method).toBe('bank');
		expect(parsed.badgeCode).toBe('BCA');
		expect(parsed.channelLabel).toBe('Bank BCA');
		expect(parsed.senderRef).toBe('8105991234');
	});

	it('handles legacy raw account numbers without mislabeling bank name', () => {
		const parsed = parsePaymentProof('9876543210');
		expect(parsed.isEmpty).toBe(false);
		expect(parsed.method).toBe('bank');
		expect(parsed.badgeCode).toBe('TF');
		expect(parsed.channelLabel).toBe('Transfer Antar-Bank');
		expect(parsed.senderRef).toBe('9876543210');
	});

	it('handles empty/unpaid orders cleanly', () => {
		const parsed = parsePaymentProof(null);
		expect(parsed.isEmpty).toBe(true);
		expect(parsed.badgeCode).toBe('-');
		expect(parsed.channelLabel).toBe('Menunggu Pembayaran');
	});
});
