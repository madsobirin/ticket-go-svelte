import QRCode from 'qrcode';

/**
 * Default real static QRIS payload milik merchant (hita, Retail - NMID ID1026630037608).
 * Dapat di-override melalui environment variable `QRIS_STATIC_PAYLOAD`.
 */
export const DEFAULT_STATIC_QRIS =
	'00020101021126570011ID.DANA.WWW011893600915303662084402090366208440303UMI51440014ID.CO.QRIS.WWW0215ID10266300376080303UMI5204599953033605802ID5912hita, Retail6009Indramayu6105452526304C322';

/**
 * Hitung checksum CRC-16/CCITT-FALSE sesuai spesifikasi EMVCo QRIS (poly 0x1021, init 0xFFFF).
 *
 * @param {string} str
 * @returns {string} 4 karakter hex uppercase
 */
export function computeQrisCrc16(str) {
	let crc = 0xffff;
	for (let i = 0; i < str.length; i++) {
		crc ^= (str.charCodeAt(i) & 0xff) << 8;
		for (let bit = 0; bit < 8; bit++) {
			if ((crc & 0x8000) !== 0) {
				crc = ((crc << 1) ^ 0x1021) & 0xffff;
			} else {
				crc = (crc << 1) & 0xffff;
			}
		}
	}
	return crc.toString(16).toUpperCase().padStart(4, '0');
}

/**
 * Parse string TLV EMVCo level atas maupun sub-tag.
 *
 * @param {string} payload
 * @returns {Array<{ tag: string, value: string }>}
 */
export function parseEmvTags(payload) {
	const raw = String(payload ?? '').trim();
	const tags = [];
	let idx = 0;

	while (idx < raw.length) {
		if (idx + 4 > raw.length) {
			throw new Error('Format TLV QRIS tidak valid (header tag terpotong)');
		}
		const tag = raw.slice(idx, idx + 2);
		const lenStr = raw.slice(idx + 2, idx + 4);
		if (!/^\d{2}$/.test(lenStr)) {
			throw new Error(`Panjang tag QRIS "${tag}" tidak valid: "${lenStr}"`);
		}
		const len = Number(lenStr);
		const start = idx + 4;
		const end = start + len;
		if (end > raw.length) {
			throw new Error(`Nilai tag QRIS "${tag}" melebihi panjang payload`);
		}
		tags.push({ tag, value: raw.slice(start, end) });
		idx = end;
	}

	return tags;
}

/**
 * Validasi keutuhan struktur TLV dan CRC-16 dari payload QRIS.
 *
 * @param {string} payload
 * @returns {boolean}
 */
export function verifyQrisPayload(payload) {
	const raw = String(payload ?? '').trim();
	if (raw.length < 16 || raw.slice(-8, -4) !== '6304') {
		return false;
	}
	try {
		parseEmvTags(raw);
	} catch {
		return false;
	}
	const expected = computeQrisCrc16(raw.slice(0, -4));
	return expected === raw.slice(-4).toUpperCase();
}

/**
 * Ekstrak informasi merchant (Nama, Kota, NMID, Pencetak) langsung dari payload QRIS.
 *
 * @param {string} payload
 */
export function extractQrisMerchantInfo(payload) {
	const tags = parseEmvTags(payload);
	const map = new Map(tags.map((t) => [t.tag, t.value]));

	let nmid = '';
	let criteria = '';
	if (map.has('51')) {
		const sub51 = new Map(parseEmvTags(map.get('51')).map((t) => [t.tag, t.value]));
		nmid = sub51.get('02') || '';
		criteria = sub51.get('03') || '';
	}

	let acquirer = '';
	let printedBy = '';
	if (map.has('26')) {
		const sub26 = new Map(parseEmvTags(map.get('26')).map((t) => [t.tag, t.value]));
		acquirer = sub26.get('00') || '';
		const mpan = sub26.get('01') || '';
		printedBy = mpan.slice(0, 8);
	}

	return {
		merchantName: map.get('59') || 'Merchant QRIS',
		merchantCity: map.get('60') || '',
		postalCode: map.get('61') || '',
		nmid,
		criteria,
		acquirer,
		printedBy
	};
}

/**
 * Konversi QRIS Statis (010211) menjadi QRIS Dinamis (010212) dengan nominal terkunci (Tag 54)
 * serta hitung ulang checksum CRC-16 (Tag 63).
 *
 * @param {string} staticPayload
 * @param {number} amount Nominal Rupiah bulat (> 0)
 * @returns {string}
 */
export function createDynamicQrisPayload(staticPayload, amount) {
	const cleanStatic = String(staticPayload || DEFAULT_STATIC_QRIS).trim();
	if (!verifyQrisPayload(cleanStatic)) {
		throw new Error('Payload QRIS statis tidak valid (CRC-16 tidak cocok)');
	}

	const intAmount = Math.round(Number(amount));
	if (!Number.isFinite(intAmount) || intAmount <= 0) {
		throw new Error('Nominal QRIS dinamis harus lebih besar dari Rp 0');
	}

	const originalTags = parseEmvTags(cleanStatic).filter(
		(t) => t.tag !== '63' && t.tag !== '54'
	);

	const nextTags = [];
	let insertedAmount = false;
	let hasInitiationTag = false;

	for (const item of originalTags) {
		if (item.tag === '01') {
			nextTags.push({ tag: '01', value: '12' });
			hasInitiationTag = true;
			continue;
		}

		// Jika tidak ada tag 53, pastikan tag 54 tetap masuk sebelum tag 58 (Country Code)
		if (!insertedAmount && item.tag === '58') {
			nextTags.push({ tag: '54', value: String(intAmount) });
			insertedAmount = true;
		}

		nextTags.push(item);

		if (item.tag === '53' && !insertedAmount) {
			nextTags.push({ tag: '54', value: String(intAmount) });
			insertedAmount = true;
		}
	}

	if (!hasInitiationTag) {
		nextTags.splice(1, 0, { tag: '01', value: '12' });
	}
	if (!insertedAmount) {
		nextTags.push({ tag: '54', value: String(intAmount) });
	}

	const serialized = nextTags
		.map(({ tag, value }) => `${tag}${String(value.length).padStart(2, '0')}${value}`)
		.join('');

	const payloadWithCrcHeader = `${serialized}6304`;
	const crc = computeQrisCrc16(payloadWithCrcHeader);
	return `${payloadWithCrcHeader}${crc}`;
}

/**
 * Bangun data QRIS Dinamis siap pakai (payload + SVG + dataURL PNG + info merchant) untuk halaman bayar.
 *
 * @param {{ amount: number, staticPayload?: string }} options
 */
export async function buildOrderQris({ amount, staticPayload }) {
	const basePayload = (
		staticPayload ||
		process.env.QRIS_STATIC_PAYLOAD ||
		DEFAULT_STATIC_QRIS
	).trim();

	const payload = createDynamicQrisPayload(basePayload, amount);
	const merchant = extractQrisMerchantInfo(payload);

	const [svg, pngDataUrl] = await Promise.all([
		QRCode.toString(payload, {
			type: 'svg',
			errorCorrectionLevel: 'M',
			margin: 2,
			width: 280,
			color: {
				dark: '#0f172a',
				light: '#ffffff'
			}
		}),
		QRCode.toDataURL(payload, {
			errorCorrectionLevel: 'M',
			margin: 3,
			width: 600,
			color: {
				dark: '#0f172a',
				light: '#ffffff'
			}
		})
	]);

	return {
		payload,
		amount: Math.round(Number(amount)),
		svg,
		pngDataUrl,
		merchant
	};
}
