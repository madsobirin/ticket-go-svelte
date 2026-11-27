<script>
	import { formatRupiah } from '$lib/formatters';

	let { qris, resiPesan } = $props();

	let copiedPayload = $state(false);

	const supportedWallets = [
		'GoPay',
		'DANA',
		'OVO',
		'ShopeePay',
		'BCA mobile',
		"Livin' Mandiri",
		'BRImo',
		'BNI Mobile'
	];

	function copyQrisPayload() {
		if (typeof navigator !== 'undefined' && navigator.clipboard && qris?.payload) {
			navigator.clipboard.writeText(qris.payload);
			copiedPayload = true;
			setTimeout(() => (copiedPayload = false), 2000);
		}
	}
</script>

<div class="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 sm:p-5 space-y-4">
	<!-- Header QRIS Resmi -->
	<div class="flex items-center justify-between pb-3 border-b border-slate-100">
		<div>
			<div class="flex items-center gap-2">
				<span class="px-2 py-0.5 rounded bg-rose-600 text-white font-black text-[10px] tracking-wider">
					QRIS
				</span>
				<h2 class="text-xs sm:text-sm font-bold text-slate-900">
					Scan QRIS Dinamis (Nominal Otomatis)
				</h2>
			</div>
			<p class="text-[11px] text-slate-500 mt-0.5">
				Mendukung seluruh E-Wallet &amp; Mobile Banking berlogo QRIS / GPN
			</p>
		</div>
		<span
			class="text-[10px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-100 shrink-0"
		>
			GPN Resmi
		</span>
	</div>

	<!-- Kartu Standar QRIS Nasional -->
	<div
		class="relative rounded-2xl border border-slate-200 bg-gradient-to-b from-slate-50 to-white p-4 sm:p-5 text-center space-y-3"
	>
		<div class="space-y-0.5">
			<p class="text-sm sm:text-base font-black text-slate-900 tracking-tight">
				{qris.merchant.merchantName}
			</p>
			<p class="text-[11px] font-mono text-slate-500">
				NMID: {qris.merchant.nmid} • A01
			</p>
			{#if qris.merchant.merchantCity}
				<p class="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">
					{qris.merchant.merchantCity}
				</p>
			{/if}
		</div>

		<!-- Bingkai SVG QRIS -->
		<div
			class="mx-auto w-56 h-56 sm:w-64 sm:h-64 bg-white p-2.5 rounded-2xl border-2 border-slate-900/10 shadow-xs flex items-center justify-center [&>svg]:w-full [&>svg]:h-full"
		>
			<!-- eslint-disable-next-line svelte/no-at-html-tags -->
			{@html qris.svg}
		</div>

		<!-- Nominal Terkunci Otomatis -->
		<div
			class="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-purple-50 border border-purple-200 text-purple-900 text-xs"
		>
			<span class="text-[11px] text-purple-700 font-medium">Nominal Otomatis:</span>
			<strong class="font-mono font-black text-purple-950">{formatRupiah(qris.amount)}</strong>
		</div>

		<!-- Tombol Aksi QRIS -->
		<div class="flex flex-wrap items-center justify-center gap-2 pt-1 print:hidden">
			<a
				href={qris.pngDataUrl}
				download={`QRIS-${resiPesan}.png`}
				class="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-black text-white text-xs font-semibold shadow-xs transition"
			>
				<svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
					<path
						stroke-linecap="round"
						stroke-linejoin="round"
						stroke-width="2"
						d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
					/>
				</svg>
				<span>Unduh Gambar QRIS</span>
			</a>

			<button
				type="button"
				onclick={copyQrisPayload}
				class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition"
			>
				{#if copiedPayload}
					<span class="text-emerald-700">Payload Tersalin!</span>
				{:else}
					<span>Salin String QRIS</span>
				{/if}
			</button>
		</div>
	</div>

	<!-- Daftar E-Wallet & M-Banking -->
	<div class="space-y-1.5">
		<p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">
			Bisa Di-scan Dari Semua Aplikasi:
		</p>
		<div class="flex flex-wrap gap-1.5">
			{#each supportedWallets as app (app)}
				<span
					class="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-semibold border border-slate-200/70"
				>
					{app}
				</span>
			{/each}
		</div>
	</div>

	<!-- Panduan Singkat -->
	<div
		class="p-3 rounded-xl bg-purple-50/70 border border-purple-100 flex items-start gap-2.5 text-xs text-purple-950"
	>
		<svg
			class="w-4 h-4 text-purple-600 shrink-0 mt-0.5"
			fill="none"
			stroke="currentColor"
			viewBox="0 0 24 24"
		>
			<path
				stroke-linecap="round"
				stroke-linejoin="round"
				stroke-width="2"
				d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
			/>
		</svg>
		<p class="text-[11px] leading-relaxed text-slate-700">
			Scan kode QRIS di atas (atau unduh gambarnya lalu pilih <em>Upload QR dari Galeri</em> di
			aplikasi M-Banking / E-Wallet Anda). Nominal <strong>{formatRupiah(qris.amount)}</strong> akan
			terisi otomatis. Setelah berhasil bayar, klik <strong>"Kirim Bukti ke Meja Loket"</strong>.
		</p>
	</div>
</div>
