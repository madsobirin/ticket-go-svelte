<script>
	let { banks, selectedBankIndex = $bindable(0) } = $props();

	let selectedBank = $derived(banks[selectedBankIndex] || banks[0]);
	let copied = $state(false);

	function selectBank(idx) {
		selectedBankIndex = idx;
	}

	function copyAccount() {
		if (typeof navigator !== 'undefined' && navigator.clipboard && selectedBank) {
			navigator.clipboard.writeText(selectedBank.accountNumber);
			copied = true;
			setTimeout(() => (copied = false), 2000);
		}
	}
</script>

<div class="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 sm:p-5 space-y-3.5">
	<!-- Header -->
	<div class="flex items-center justify-between pb-2 border-b border-slate-100">
		<div>
			<h2 class="text-xs sm:text-sm font-bold text-slate-900">Pilihan Rekening Bank Tujuan</h2>
			<p class="text-[11px] text-slate-500 mt-0.5">
				Pilih salah satu bank tujuan transfer manual di bawah:
			</p>
		</div>
		<span
			class="text-[10px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-100 shrink-0"
		>
			Akun Terverifikasi
		</span>
	</div>

	<!-- Bank Selector Grid -->
	<div class="grid grid-cols-2 sm:grid-cols-5 gap-2">
		{#each banks as bank, idx (bank.id)}
			{@const isSelected = selectedBank?.id === bank.id}
			<button
				type="button"
				onclick={() => selectBank(idx)}
				class={`p-2 rounded-xl border text-center transition flex flex-col items-center justify-center gap-0.5 ${
					isSelected
						? 'bg-purple-50 border-purple-600 text-purple-900 ring-2 ring-purple-100 shadow-xs'
						: 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
				}`}
			>
				<span class="font-mono font-black text-xs">{bank.code || bank.name}</span>
				<span class="text-[10px] text-slate-500 truncate max-w-full font-medium">{bank.name}</span>
				<span class="sr-only">{bank.fullName}</span>
			</button>
		{/each}
	</div>

	<!-- Active Selected Bank Card -->
	{#if selectedBank}
		<div class="bg-slate-50 rounded-xl p-3.5 border border-slate-200/80 space-y-2.5">
			<div class="flex items-center justify-between">
				<span class="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
					{selectedBank.fullName}
				</span>
				<span class="text-[10px] text-slate-400 font-medium">
					{selectedBank.branch || 'Cab. Raden Intan Lampung'}
				</span>
			</div>

			<div
				class="flex items-center justify-between gap-2 bg-white p-2.5 rounded-lg border border-slate-200"
			>
				<div>
					<p class="text-[10px] text-slate-400">Nomor Rekening Tujuan:</p>
					<p class="text-lg sm:text-xl font-mono font-black text-slate-900 tracking-wider">
						{selectedBank.accountNumber}
					</p>
				</div>

				<button
					type="button"
					onclick={copyAccount}
					class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-black text-white text-xs font-semibold shadow-xs transition active:scale-95"
				>
					{#if copied}
						<svg
							class="w-3.5 h-3.5 text-emerald-400"
							fill="none"
							stroke="currentColor"
							viewBox="0 0 24 24"
						>
							<path
								stroke-linecap="round"
								stroke-linejoin="round"
								stroke-width="2"
								d="M5 13l4 4L19 7"
							/>
						</svg>
						<span>Tersalin!</span>
					{:else}
						<svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
							<rect x="9" y="9" width="13" height="13" rx="2" stroke-width="2" />
							<path
								d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"
								stroke-width="2"
							/>
						</svg>
						<span>Salin No. Rekening</span>
					{/if}
				</button>
			</div>

			<div class="flex items-center justify-between text-xs text-slate-600 pt-0.5">
				<span>Atas Nama Penerima:</span>
				<strong class="text-slate-900 font-bold">{selectedBank.accountHolder}</strong>
			</div>
		</div>
	{/if}

	<!-- Quick Notice -->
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
			Setelah mentransfer via ATM / M-Banking sesuai nominal tagihan, klik tombol
			<strong>"Kirim Bukti ke Meja Loket"</strong> untuk mencatat rekening pengirim Anda.
		</p>
	</div>
</div>
