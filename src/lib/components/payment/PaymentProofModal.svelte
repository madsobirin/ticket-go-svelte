<script>
	import { compressProofImage } from '$lib/image-compress';
	import { qrisChannels, senderBankOptions } from '$lib/payment-info';

	let {
		open = $bindable(false),
		initialMethod = 'qris',
		order,
		groupOrders = [order],
		onsuccess,
		onerror
	} = $props();

	let method = $state('qris');
	let qrisChannel = $state('DANA');
	let bankChannel = $state('BCA');
	let senderRef = $state('');
	let tglTransfer = $state(new Date().toISOString().split('T')[0]);
	let jamTransfer = $state(new Date().toTimeString().slice(0, 5));

	let proofDataUrl = $state(null);
	let proofMeta = $state(null); // { name, sizeKb }
	let compressing = $state(false);
	let loading = $state(false);

	$effect(() => {
		if (open) {
			method = initialMethod === 'bank' ? 'bank' : 'qris';
		}
	});

	async function handleFileChange(e) {
		const file = e.currentTarget.files?.[0];
		if (!file) return;

		compressing = true;
		try {
			const compressed = await compressProofImage(file);
			proofDataUrl = compressed.dataUrl;
			proofMeta = {
				name: file.name,
				sizeKb: Math.max(1, Math.round(compressed.sizeBytes / 1024))
			};
		} catch (err) {
			proofDataUrl = null;
			proofMeta = null;
			onerror?.(err.message || 'Gagal memproses gambar bukti pembayaran');
		} finally {
			compressing = false;
		}
	}

	function clearProofImage() {
		proofDataUrl = null;
		proofMeta = null;
	}

	async function handleSubmit(e) {
		e.preventDefault();
		const trimmedRef = senderRef.trim();
		if (!trimmedRef) {
			onerror?.(
				method === 'qris'
					? 'Nama akun / nomor referensi QRIS wajib diisi'
					: 'Nomor rekening pengirim wajib diisi'
			);
			return;
		}

		if (!proofDataUrl) {
			onerror?.('Mohon unggah foto / screenshot bukti pembayaran terlebih dahulu');
			return;
		}

		loading = true;
		try {
			const idList = (groupOrders?.length ? groupOrders : [order]).map((o) => Number(o.id_pesan));
			const res = await fetch(`/api/member/pesanan/${order.id_pesan}/kirim`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					id_pesan_list: idList,
					metode_bayar: method,
					kanal_bayar: method === 'qris' ? qrisChannel : bankChannel,
					no_rek: trimmedRef,
					tgl_transfer: tglTransfer,
					jam_transfer: jamTransfer,
					bukti_gambar: proofDataUrl
				})
			});

			const json = await res.json();
			if (!res.ok) {
				loading = false;
				onerror?.(json.error?.message ?? 'Gagal mengirim bukti pembayaran');
				return;
			}

			loading = false;
			open = false;
			onsuccess?.('Foto & data bukti pembayaran berhasil dikirim ke meja loket!');
		} catch {
			loading = false;
			onerror?.('Terjadi kesalahan jaringan saat mengirim bukti');
		}
	}
</script>

{#if open}
	<div
		class="fixed inset-0 bg-slate-900/40 backdrop-blur-xs z-50 flex items-center justify-center p-4 overflow-y-auto"
		role="dialog"
		aria-modal="true"
	>
		<button
			type="button"
			tabindex="0"
			class="fixed inset-0 w-full h-full cursor-default bg-transparent border-none"
			onclick={() => (open = false)}
			aria-label="Tutup modal"
		></button>

		<div
			class="relative bg-white rounded-2xl shadow-xl border border-slate-100 w-full max-w-md p-5 sm:p-6 space-y-4 z-10 my-auto"
		>
			<!-- Header -->
			<div class="flex items-center justify-between pb-3 border-b border-slate-100">
				<div>
					<h3 class="text-sm font-bold text-slate-900">Kirim Bukti Pembayaran</h3>
					<p class="text-[11px] text-slate-400">
						PT Ticket Go • #{order.resi_pesan || `PSN-${String(order.id_pesan).padStart(4, '0')}`}
						{#if groupOrders?.length > 1}
							<span class="text-purple-700 font-semibold">({groupOrders.length} Kursi)</span>
						{/if}
					</p>
				</div>
				<button
					type="button"
					onclick={() => (open = false)}
					class="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition"
					aria-label="Tutup"
				>
					<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
						<path
							stroke-linecap="round"
							stroke-linejoin="round"
							stroke-width="2"
							d="M6 18L18 6M6 6l12 12"
						/>
					</svg>
				</button>
			</div>

			<!-- Method Switcher inside Modal -->
			<div class="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl text-xs">
				<button
					type="button"
					onclick={() => (method = 'qris')}
					class={`py-1.5 px-3 rounded-lg font-bold transition ${
						method === 'qris'
							? 'bg-white text-slate-900 shadow-2xs'
							: 'text-slate-500 hover:text-slate-800'
					}`}
				>
					QRIS (E-Wallet / Bank)
				</button>
				<button
					type="button"
					onclick={() => (method = 'bank')}
					class={`py-1.5 px-3 rounded-lg font-bold transition ${
						method === 'bank'
							? 'bg-white text-slate-900 shadow-2xs'
							: 'text-slate-500 hover:text-slate-800'
					}`}
				>
					Transfer Rekening
				</button>
			</div>

			<!-- Form -->
			<form onsubmit={handleSubmit} class="space-y-3.5 text-xs">
				{#if method === 'qris'}
					<div>
						<label for="qris_channel" class="block font-semibold text-slate-700 mb-1">
							Aplikasi Pembayar QRIS <span class="text-rose-500">*</span>
						</label>
						<select
							id="qris_channel"
							bind:value={qrisChannel}
							class="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900 transition"
						>
							{#each qrisChannels as ch (ch.code)}
								<option value={ch.code}>{ch.name} ({ch.category})</option>
							{/each}
						</select>
					</div>

					<div>
						<label for="sender_ref" class="block font-semibold text-slate-700 mb-1">
							Nama Pengirim / No. Referensi (RRN) <span class="text-rose-500">*</span>
						</label>
						<input
							id="sender_ref"
							type="text"
							bind:value={senderRef}
							required
							maxlength="60"
							placeholder="Contoh: Budi Santoso / RRN 482910"
							class="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 font-mono text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900 transition"
						/>
					</div>
				{:else}
					<div>
						<label for="bank_channel" class="block font-semibold text-slate-700 mb-1">
							Bank Pengirim <span class="text-rose-500">*</span>
						</label>
						<select
							id="bank_channel"
							bind:value={bankChannel}
							class="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900 transition"
						>
							{#each senderBankOptions as b (b.code)}
								<option value={b.code}>{b.name}</option>
							{/each}
						</select>
					</div>

					<div>
						<label for="no_rek" class="block font-semibold text-slate-700 mb-1">
							Nomor Rekening Pengirim <span class="text-rose-500">*</span>
						</label>
						<input
							id="no_rek"
							type="text"
							bind:value={senderRef}
							required
							maxlength="40"
							placeholder="Contoh: 1140029381029 a.n Budi"
							class="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 font-mono text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900 transition"
						/>
					</div>
				{/if}

				<!-- Upload Foto / Screenshot Bukti Pembayaran -->
				<div>
					<span class="block font-semibold text-slate-700 mb-1">
						Foto / Screenshot Struk Pembayaran <span class="text-rose-500">*</span>
					</span>

					{#if proofDataUrl}
						<div class="rounded-xl border border-emerald-200 bg-emerald-50/40 p-2.5 space-y-2">
							<div class="relative rounded-lg overflow-hidden bg-slate-900/5 border border-slate-200 max-h-44 flex items-center justify-center">
								<img
									src={proofDataUrl}
									alt="Pratinjau bukti pembayaran"
									class="max-h-44 w-auto object-contain"
								/>
							</div>
							<div class="flex items-center justify-between gap-2 text-[11px]">
								<div class="truncate text-emerald-900 font-medium">
									<span class="font-bold">Siap dikirim</span>
									{#if proofMeta}
										<span class="text-emerald-700"> • {proofMeta.sizeKb} KB (Terkompresi)</span>
									{/if}
								</div>
								<button
									type="button"
									onclick={clearProofImage}
									class="px-2.5 py-1 rounded-lg bg-white border border-rose-200 text-rose-600 font-semibold hover:bg-rose-50 transition shrink-0"
								>
									Ganti Foto
								</button>
							</div>
						</div>
					{:else}
						<label
							for="bukti_gambar_input"
							class="flex flex-col items-center justify-center gap-1.5 p-4 rounded-xl border-2 border-dashed border-slate-300 hover:border-purple-500 bg-slate-50/70 hover:bg-purple-50/30 cursor-pointer transition text-center"
						>
							{#if compressing}
								<span class="w-5 h-5 border-2 border-purple-600 border-t-transparent rounded-full animate-spin"></span>
								<span class="font-semibold text-purple-800">Mengompres gambar struk...</span>
							{:else}
								<svg class="w-6 h-6 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
									<path
										stroke-linecap="round"
										stroke-linejoin="round"
										stroke-width="2"
										d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
									/>
								</svg>
								<span class="font-bold text-slate-800">Klik untuk pilih screenshot QRIS / M-Banking</span>
								<span class="text-[10px] text-slate-400">PNG, JPG, atau WebP (otomatis dikompres ringan)</span>
							{/if}
							<input
								id="bukti_gambar_input"
								type="file"
								accept="image/png,image/jpeg,image/webp"
								onchange={handleFileChange}
								class="sr-only"
							/>
						</label>
					{/if}
				</div>

				<div class="grid grid-cols-2 gap-3">
					<div>
						<label for="tgl_transfer" class="block font-semibold text-slate-700 mb-1">
							Tanggal Bayar <span class="text-rose-500">*</span>
						</label>
						<input
							id="tgl_transfer"
							type="date"
							bind:value={tglTransfer}
							required
							class="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900 transition"
						/>
					</div>
					<div>
						<label for="jam_transfer" class="block font-semibold text-slate-700 mb-1">
							Jam Bayar <span class="text-rose-500">*</span>
						</label>
						<input
							id="jam_transfer"
							type="time"
							bind:value={jamTransfer}
							required
							class="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900 transition"
						/>
					</div>
				</div>

				<div class="pt-2 flex items-center justify-end gap-2">
					<button
						type="button"
						onclick={() => (open = false)}
						class="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 transition"
					>
						Batal
					</button>
					<button
						type="submit"
						disabled={loading || compressing}
						class="px-5 py-2 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-bold shadow-xs transition disabled:opacity-50 flex items-center gap-1.5"
					>
						{#if loading}
							<span>Mengirim...</span>
						{:else}
							<span>Kirim Bukti Sekarang</span>
							<svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
								<path
									stroke-linecap="round"
									stroke-linejoin="round"
									stroke-width="2"
									d="M14 5l7 7m0 0l-7 7m7-7H3"
								/>
							</svg>
						{/if}
					</button>
				</div>
			</form>
		</div>
	</div>
{/if}
