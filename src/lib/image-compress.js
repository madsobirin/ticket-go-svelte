/**
 * Kompres file gambar bukti pembayaran (screenshot QRIS / struk ATM / M-Banking)
 * di sisi browser menggunakan Canvas ke format WebP (~40-90 KB) agar cepat disimpan
 * ke TiDB/MySQL di lingkungan Serverless tanpa storage eksternal.
 *
 * @param {File} file
 * @param {{ maxDimension?: number, quality?: number }} [options]
 * @returns {Promise<{ dataUrl: string, sizeBytes: number, width: number, height: number }>}
 */
export async function compressProofImage(file, { maxDimension = 960, quality = 0.8 } = {}) {
	if (!file || !file.type.startsWith('image/')) {
		throw new Error('File yang dipilih harus berupa gambar (PNG, JPG, atau WebP)');
	}

	if (file.size > 10 * 1024 * 1024) {
		throw new Error('Ukuran file gambar mentah maksimal 10 MB');
	}

	const bitmapUrl = URL.createObjectURL(file);
	try {
		const img = await new Promise((resolve, reject) => {
			const el = new Image();
			el.onload = () => resolve(el);
			el.onerror = () => reject(new Error('Gagal membaca file gambar'));
			el.src = bitmapUrl;
		});

		let { naturalWidth: width, naturalHeight: height } = img;
		if (!width || !height) {
			throw new Error('Dimensi gambar tidak valid');
		}

		if (width > maxDimension || height > maxDimension) {
			if (width >= height) {
				height = Math.round((height * maxDimension) / width);
				width = maxDimension;
			} else {
				width = Math.round((width * maxDimension) / height);
				height = maxDimension;
			}
		}

		const canvas = document.createElement('canvas');
		canvas.width = width;
		canvas.height = height;

		const ctx = canvas.getContext('2d');
		if (!ctx) {
			throw new Error('Browser tidak mendukung pemrosesan gambar Canvas');
		}

		// Latar putih untuk berjaga bila PNG transparan di-export ke JPEG fallback
		ctx.fillStyle = '#ffffff';
		ctx.fillRect(0, 0, width, height);
		ctx.drawImage(img, 0, 0, width, height);

		let dataUrl = canvas.toDataURL('image/webp', quality);
		if (!dataUrl.startsWith('data:image/webp')) {
			dataUrl = canvas.toDataURL('image/jpeg', quality);
		}

		// Jika masih di atas ~950 KB, turunkan kualitas sekali lagi
		if (dataUrl.length > 1_300_000) {
			dataUrl = canvas.toDataURL('image/jpeg', 0.62);
		}

		const approxBytes = Math.round(((dataUrl.split(',')[1]?.length || 0) * 3) / 4);
		return {
			dataUrl,
			sizeBytes: approxBytes,
			width,
			height
		};
	} finally {
		URL.revokeObjectURL(bitmapUrl);
	}
}
