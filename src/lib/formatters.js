/**
 * Format angka ke mata uang Rupiah tanpa desimal.
 * @param {number | string | null | undefined} num
 * @returns {string}
 */
export function formatRupiah(num) {
	return new Intl.NumberFormat('id-ID', {
		style: 'currency',
		currency: 'IDR',
		maximumFractionDigits: 0
	}).format(Number(num) || 0);
}

/**
 * Format string tanggal YYYY-MM-DD ke bahasa Indonesia.
 * @param {string | null | undefined} dateStr
 * @param {'short' | 'long'} [monthStyle='short']
 * @returns {string}
 */
export function formatTanggalIndo(dateStr, monthStyle = 'short') {
	if (!dateStr) return '';
	const date = new Date(dateStr);
	if (Number.isNaN(date.getTime())) return String(dateStr);
	return new Intl.DateTimeFormat('id-ID', {
		weekday: 'long',
		day: 'numeric',
		month: monthStyle,
		year: 'numeric'
	}).format(date);
}
