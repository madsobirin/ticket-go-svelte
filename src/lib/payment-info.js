export const qrisChannels = [
	{ code: 'GOPAY', name: 'GoPay', category: 'E-Wallet' },
	{ code: 'DANA', name: 'DANA', category: 'E-Wallet' },
	{ code: 'OVO', name: 'OVO', category: 'E-Wallet' },
	{ code: 'SHOPEEPAY', name: 'ShopeePay', category: 'E-Wallet' },
	{ code: 'BCA_QRIS', name: 'myBCA / BCA mobile', category: 'M-Banking' },
	{ code: 'LIVIN_QRIS', name: "Livin' Mandiri", category: 'M-Banking' },
	{ code: 'BRIMO_QRIS', name: 'BRImo', category: 'M-Banking' },
	{ code: 'BNI_QRIS', name: 'wondr / BNI Mobile', category: 'M-Banking' },
	{ code: 'LINKAJA', name: 'LinkAja', category: 'E-Wallet' },
	{ code: 'OTHER_QRIS', name: 'Aplikasi QRIS Lainnya', category: 'QRIS' }
];

export const senderBankOptions = [
	{ code: 'MANDIRI', name: 'Bank Mandiri' },
	{ code: 'BRI', name: 'Bank BRI' },
	{ code: 'BCA', name: 'Bank BCA' },
	{ code: 'BNI', name: 'Bank BNI' },
	{ code: 'CIMB', name: 'Bank CIMB Niaga' },
	{ code: 'BSI', name: 'Bank Syariah Indonesia (BSI)' },
	{ code: 'SEABANK', name: 'SeaBank' },
	{ code: 'JAGO', name: 'Bank Jago' },
	{ code: 'PERMATA', name: 'PermataBank' },
	{ code: 'TF', name: 'Bank Lainnya' }
];

const qrisChannelMap = new Map(qrisChannels.map((c) => [c.code, c.name]));
const senderBankMap = new Map(senderBankOptions.map((b) => [b.code, b.name]));

/**
 * Format bukti pembayaran ke string ringkas (<= 100 karakter) untuk kolom `konfirmasi_pesan.no_rek`.
 * Tetap backward-compatible dengan input nomor rekening biasa.
 *
 * @param {{ method: 'qris' | 'bank', channel?: string, senderRef: string }} input
 * @returns {string}
 */
export function encodePaymentProof({ method, channel, senderRef }) {
	const cleanRef = String(senderRef ?? '')
		.replace(/\|/g, '/')
		.trim()
		.slice(0, 64);

	const cleanChannel = String(channel ?? '')
		.replace(/[^A-Za-z0-9_-]/g, '')
		.toUpperCase()
		.slice(0, 16);

	if (method === 'qris') {
		return `QRIS|${cleanChannel || 'OTHER_QRIS'}|${cleanRef}`;
	}

	return `BANK|${cleanChannel || 'TF'}|${cleanRef}`;
}

/**
 * Parse nilai `konfirmasi_pesan.no_rek` (baik format baru berstruktur maupun format lama angka mentah)
 * menjadi informasi pembayaran yang konsisten di halaman Member & Meja Operator.
 *
 * @param {string | null | undefined} rawValue
 */
export function parsePaymentProof(rawValue) {
	const raw = String(rawValue ?? '').trim();

	if (!raw) {
		return {
			isEmpty: true,
			method: null,
			badgeCode: '-',
			methodLabel: 'Belum Ada Bukti',
			channelLabel: 'Menunggu Pembayaran',
			senderLabel: 'Pengirim',
			senderRef: '-',
			destinationLabel: '-'
		};
	}

	if (raw.startsWith('QRIS|')) {
		const [, channelCode = 'OTHER_QRIS', ...rest] = raw.split('|');
		const senderRef = rest.join('|').trim() || '-';
		const appName = qrisChannelMap.get(channelCode) || channelCode;
		return {
			isEmpty: false,
			method: 'qris',
			badgeCode: 'QRIS',
			methodLabel: 'QRIS Nasional',
			channelLabel: `QRIS • ${appName}`,
			senderLabel: 'Pengirim / No. Ref QRIS',
			senderRef,
			destinationLabel: 'QRIS hita, Retail (ID1026630037608)'
		};
	}

	if (raw.startsWith('BANK|')) {
		const [, bankCode = 'TF', ...rest] = raw.split('|');
		const senderRef = rest.join('|').trim() || '-';
		const bankName = senderBankMap.get(bankCode) || `Bank ${bankCode}`;
		return {
			isEmpty: false,
			method: 'bank',
			badgeCode: bankCode === 'MANDIRI' ? 'MDR' : bankCode.slice(0, 4),
			methodLabel: 'Transfer Bank',
			channelLabel: bankName,
			senderLabel: 'Rekening Pengirim',
			senderRef,
			destinationLabel: 'Rekening Resmi PT Ticket Go'
		};
	}

	// Fallback data lama (legacy raw string / API test langsung kirim nomor rekening)
	const lower = raw.toLowerCase();
	if (lower.includes('qris')) {
		return {
			isEmpty: false,
			method: 'qris',
			badgeCode: 'QRIS',
			methodLabel: 'QRIS Nasional',
			channelLabel: 'Pembayaran QRIS',
			senderLabel: 'Pengirim / No. Ref QRIS',
			senderRef: raw,
			destinationLabel: 'QRIS hita, Retail (ID1026630037608)'
		};
	}
	if (lower.includes('bca')) {
		return {
			isEmpty: false,
			method: 'bank',
			badgeCode: 'BCA',
			methodLabel: 'Transfer Bank',
			channelLabel: 'Bank BCA',
			senderLabel: 'Rekening Pengirim',
			senderRef: raw,
			destinationLabel: 'Rekening Resmi PT Ticket Go'
		};
	}
	if (lower.includes('bri')) {
		return {
			isEmpty: false,
			method: 'bank',
			badgeCode: 'BRI',
			methodLabel: 'Transfer Bank',
			channelLabel: 'Bank BRI',
			senderLabel: 'Rekening Pengirim',
			senderRef: raw,
			destinationLabel: 'Rekening Resmi PT Ticket Go'
		};
	}
	if (lower.includes('bni')) {
		return {
			isEmpty: false,
			method: 'bank',
			badgeCode: 'BNI',
			methodLabel: 'Transfer Bank',
			channelLabel: 'Bank BNI',
			senderLabel: 'Rekening Pengirim',
			senderRef: raw,
			destinationLabel: 'Rekening Resmi PT Ticket Go'
		};
	}
	if (lower.includes('mandiri')) {
		return {
			isEmpty: false,
			method: 'bank',
			badgeCode: 'MDR',
			methodLabel: 'Transfer Bank',
			channelLabel: 'Bank Mandiri',
			senderLabel: 'Rekening Pengirim',
			senderRef: raw,
			destinationLabel: 'Rekening Resmi PT Ticket Go'
		};
	}

	return {
		isEmpty: false,
		method: 'bank',
		badgeCode: 'TF',
		methodLabel: 'Transfer Bank',
		channelLabel: 'Transfer Antar-Bank',
		senderLabel: 'Rekening Pengirim',
		senderRef: raw,
		destinationLabel: 'Rekening Resmi PT Ticket Go'
	};
}
