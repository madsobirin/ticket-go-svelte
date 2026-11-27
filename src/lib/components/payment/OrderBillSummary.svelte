<script>
	import { formatRupiah, formatTanggalIndo } from '$lib/formatters';

	let {
		order,
		groupOrders = [order],
		totalHarga = order.harga,
		takenSeats = [],
		paymentInfo,
		cancelling = false,
		onopenmodal,
		oncancel,
		onprint
	} = $props();

	const seatNumbers = $derived(
		(groupOrders?.length ? groupOrders : [order])
			.map((o) => Number(o.nomor_kursi))
			.sort((a, b) => a - b)
	);
	const passengerCount = $derived(seatNumbers.length || 1);
	const isPendingVerification = $derived(order.status === 'Dalam Proses');
	const hasSeatConflict = $derived(Array.isArray(takenSeats) && takenSeats.length > 0);
</script>

<div class="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 sm:p-5 space-y-3.5">
	<!-- Company Header on Bill Card -->
	<div class="flex items-center justify-between pb-3 border-b border-slate-100">
		<div class="flex items-center gap-2">
			<div
				class="w-7 h-7 rounded-lg bg-slate-900 flex items-center justify-center text-white font-bold text-xs"
			>
				TG
			</div>
			<div>
				<h2 class="text-xs sm:text-sm font-black text-slate-900 tracking-tight">
					Ringkasan Tagihan Tiket
				</h2>
				<p class="text-[10px] text-slate-400">PT Ticket Go</p>
			</div>
		</div>

		<span
			class={`text-[10px] font-mono font-bold px-2.5 py-0.5 rounded ${
				passengerCount > 1
					? 'bg-purple-100 text-purple-800 border border-purple-200'
					: 'bg-slate-100 text-slate-700'
			}`}
		>
			{passengerCount} PENUMPANG
		</span>
	</div>

	<!-- Compact Ticket Info Grid -->
	<div class="space-y-2 text-xs">
		<div class="flex justify-between items-center py-1 border-b border-slate-50">
			<span class="text-slate-400">Rute Perjalanan</span>
			<strong class="text-slate-900 font-bold">
				{order.nm_kota_asal} → {order.nm_kota_tujuan}
			</strong>
		</div>

		<div class="flex justify-between items-center py-1 border-b border-slate-50">
			<span class="text-slate-400">Jadwal Keberangkatan</span>
			<span class="text-slate-800 font-semibold">
				{formatTanggalIndo(order.tgl_berangkat)} • {order.jam_berangkat} WIB
			</span>
		</div>

		<div class="flex justify-between items-center gap-2 py-1 border-b border-slate-50">
			<span class="text-slate-400 shrink-0">Nomor Kursi</span>
			<div class="flex flex-wrap justify-end gap-1">
				{#each seatNumbers as seat (seat)}
					<span
						class={`px-2 py-0.5 rounded-md font-mono font-bold text-xs ${
							takenSeats.includes(seat)
								? 'bg-rose-100 text-rose-800 line-through'
								: 'bg-purple-100 text-purple-800'
						}`}
					>
						Kursi #{seat}
					</span>
				{/each}
			</div>
		</div>

		<div class="flex justify-between items-center py-1 border-b border-slate-50">
			<span class="text-slate-400">Nama Pemesan</span>
			<span class="text-slate-800 font-semibold">{order.nama_member}</span>
		</div>

		<div class="flex justify-between items-center py-1 border-b border-slate-50">
			<span class="text-slate-400">Armada Travel</span>
			<span class="text-slate-800 font-semibold">
				{order.jenis_mobil} ({order.nomor_polisi})
			</span>
		</div>

		{#if passengerCount > 1}
			<div class="flex justify-between items-center py-1 border-b border-slate-50">
				<span class="text-slate-400">Rincian Harga Kursi</span>
				<span class="font-mono font-semibold text-slate-700">
					{passengerCount} × {formatRupiah(order.harga)}
				</span>
			</div>
		{/if}

		<div class="flex justify-between items-center py-1">
			<span class="text-slate-400">Biaya Layanan &amp; Asuransi</span>
			<span class="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
				Gratis (Termasuk Jasa Raharja)
			</span>
		</div>
	</div>

	<!-- Total Transfer Banner -->
	<div
		class="bg-purple-50/80 rounded-xl p-3 border border-purple-100 flex items-center justify-between"
	>
		<div>
			<p class="text-[10px] font-bold uppercase tracking-wider text-purple-700">
				Total Pembayaran Resmi ({passengerCount} Kursi)
			</p>
			<p class="text-xl sm:text-2xl font-black text-purple-700 mt-0.5">
				{formatRupiah(totalHarga)}
			</p>
		</div>

		<span class="px-2.5 py-1 rounded-full bg-purple-200 text-purple-900 text-[10px] font-bold">
			Pas Tanpa Kode Unik
		</span>
	</div>

	<!-- Model 1 Notice or Seat Conflict Alert -->
	{#if hasSeatConflict}
		<div class="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-900 space-y-1">
			<p class="font-bold text-rose-800">
				Kursi #{takenSeats.join(', #')} Sudah Dibayar Penumpang Lain!
			</p>
			<p class="text-[11px] text-rose-700 leading-relaxed">
				Sesuai aturan siapa cepat bayar dapat, kursi tersebut baru saja dikunci oleh penumpang lain.
				Silakan batalkan pesanan ini dan pilih nomor kursi lain yang masih tersedia.
			</p>
		</div>
	{:else if isPendingVerification}
		<div class="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 space-y-1">
			<p class="font-bold text-amber-900">Bukti Pembayaran Sedang Diverifikasi Kasir</p>
			<p class="text-[11px] text-amber-800">
				Kanal: <strong>{paymentInfo.channelLabel}</strong> • Pengirim:
				<strong class="font-mono">{paymentInfo.senderRef}</strong>. Kursi Anda sudah dikunci.
			</p>
		</div>
	{:else}
		<div class="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200/80 text-[11px] text-slate-600 flex items-center gap-2">
			<span class="w-2 h-2 rounded-full bg-emerald-500 shrink-0"></span>
			<span>
				<strong>Sistem Cepat Bayar:</strong> Kursi otomatis dikunci begitu bukti bayar dikirim ke loket.
			</span>
		</div>
	{/if}

	<!-- Action Buttons -->
	<div class="space-y-2 pt-1 print:hidden">
		<button
			type="button"
			disabled={isPendingVerification || hasSeatConflict}
			onclick={onopenmodal}
			class="w-full bg-slate-900 hover:bg-black disabled:bg-slate-300 disabled:text-slate-600 disabled:cursor-not-allowed text-white font-bold py-2.5 px-4 rounded-xl flex items-center justify-center gap-2 text-xs shadow-xs transition"
		>
			<span>
				{#if hasSeatConflict}
					Kursi Tidak Tersedia • Pilih Kursi Lain
				{:else if isPendingVerification}
					Bukti Terkirim • Menunggu Verifikasi Loket
				{:else}
					Kirim Bukti ke Meja Loket
				{/if}
			</span>
			{#if isPendingVerification || hasSeatConflict}
				<span class="sr-only">Kirim Bukti ke Meja Loket</span>
			{:else}
				<svg class="w-4 h-4 text-purple-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
					<path
						stroke-linecap="round"
						stroke-linejoin="round"
						stroke-width="2"
						d="M14 5l7 7m0 0l-7 7m7-7H3"
					/>
				</svg>
			{/if}
		</button>

		<div class="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 pt-1">
			<button
				type="button"
				onclick={onprint}
				class="flex-1 py-1.5 px-3 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 text-[11px] font-medium transition text-center"
			>
				Unduh Bukti Tagihan / Booking Slip
			</button>
			<a
				href={`/member/pesanan/${order.id_pesan}`}
				class="flex-1 py-1.5 px-3 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 text-[11px] font-medium transition text-center"
			>
				Cek Status Loket
			</a>
		</div>

		{#if order.status === 'Belum Bayar' && oncancel}
			<button
				type="button"
				disabled={cancelling}
				onclick={oncancel}
				class="w-full py-2 px-3 rounded-xl border border-rose-200 bg-rose-50/50 hover:bg-rose-50 text-rose-700 text-xs font-semibold transition disabled:opacity-50"
			>
				{cancelling
					? 'Membatalkan Pesanan...'
					: passengerCount > 1
						? `Batalkan Pesanan Grup (${passengerCount} Kursi)`
						: 'Batalkan Pesanan'}
			</button>
		{/if}
	</div>

	<!-- Help Support Footer -->
	<div
		class="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px] text-slate-500 print:hidden"
	>
		<span>Kendala saat transfer? Hubungi kasir loket:</span>
		<a
			href="https://wa.me/628117200999"
			target="_blank"
			rel="noreferrer"
			class="font-bold text-emerald-700 hover:text-emerald-800 transition"
		>
			WhatsApp 0811-7200-999
		</a>
	</div>
</div>
