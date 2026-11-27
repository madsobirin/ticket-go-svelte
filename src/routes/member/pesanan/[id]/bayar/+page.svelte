<script>
	import Toast from '$lib/components/Toast.svelte';
	import BankTransferPanel from '$lib/components/payment/BankTransferPanel.svelte';
	import OrderBillSummary from '$lib/components/payment/OrderBillSummary.svelte';
	import PaymentProofModal from '$lib/components/payment/PaymentProofModal.svelte';
	import QrisPaymentPanel from '$lib/components/payment/QrisPaymentPanel.svelte';

	let { data } = $props();

	let activeMethod = $state('qris'); // 'qris' | 'bank'
	let selectedBankIndex = $state(0);
	let showModal = $state(false);
	let cancelling = $state(false);

	let toastMsg = $state('');
	let toastType = $state('error');

	const groupOrders = $derived(data.groupOrders?.length ? data.groupOrders : [data.order]);
	const resiLabel = $derived(
		groupOrders.length > 1
			? `${groupOrders[0].resi_pesan} (+${groupOrders.length - 1} Kursi)`
			: data.order.resi_pesan || `PSN-${String(data.order.id_pesan).padStart(4, '0')}`
	);

	function handleKeydown(e) {
		if (e.key === 'Escape' && showModal) {
			showModal = false;
		}
	}

	function handleModalSuccess(msg) {
		toastType = 'success';
		toastMsg = msg;
		setTimeout(() => {
			window.location.href = `/member/pesanan/${data.order.id_pesan}`;
		}, 700);
	}

	function handleModalError(msg) {
		toastType = 'error';
		toastMsg = msg;
	}

	async function handleCancelOrder() {
		const count = groupOrders.length;
		const confirmText =
			count > 1
				? `Batalkan ${count} pesanan kursi yang belum dibayar pada jadwal ini?`
				: 'Batalkan pesanan yang belum dibayar ini?';

		if (!window.confirm(confirmText)) return;

		cancelling = true;
		toastMsg = '';
		try {
			const idsParam = groupOrders.map((o) => o.id_pesan).join(',');
			const res = await fetch(
				`/api/member/pesanan/${data.order.id_pesan}?ids=${encodeURIComponent(idsParam)}`,
				{ method: 'DELETE' }
			);
			const json = await res.json();
			if (!res.ok) {
				cancelling = false;
				toastType = 'error';
				toastMsg = json.error?.message ?? 'Gagal membatalkan pesanan';
				return;
			}

			toastType = 'success';
			toastMsg = 'Pesanan berhasil dibatalkan.';
			setTimeout(() => {
				window.location.href = '/member/pesanan';
			}, 500);
		} catch {
			cancelling = false;
			toastType = 'error';
			toastMsg = 'Terjadi kesalahan jaringan saat membatalkan pesanan';
		}
	}

	function handlePrint() {
		window.print();
	}
</script>

<svelte:window onkeydown={handleKeydown} />

<svelte:head>
	<title>Instruksi Pembayaran - #{resiLabel} | PT Ticket Go</title>
</svelte:head>

<div class="p-3 sm:p-5 lg:p-6 max-w-6xl mx-auto space-y-4 text-slate-800">
	<!-- Top Bar: Company Branding & Status -->
	<div
		class="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2 border-b border-slate-100"
	>
		<div class="flex items-center gap-2.5">
			<img src="/logo.png" alt="Ticket Go Logo" class="h-8 w-auto object-contain shrink-0" />
			<div>
				<div class="flex items-center gap-1.5">
					<span class="font-black text-slate-900 text-xs sm:text-sm tracking-tight uppercase">
						PT Ticket Go
					</span>
					<span class="w-1.5 h-1.5 rounded-full bg-purple-600 inline-block"></span>
				</div>
				<p class="text-[10px] text-slate-400">
					Instruksi Pembayaran QRIS &amp; Transfer Resmi Loket
				</p>
			</div>
		</div>

		<div class="flex items-center gap-2 self-start sm:self-auto text-xs">
			<span
				class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 text-[11px] font-bold border border-amber-200"
			>
				<span class="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse"></span>
				<span>{data.order.status || 'Belum Bayar'}</span>
			</span>
			<span
				class="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-mono font-bold text-[11px]"
			>
				#{resiLabel}
			</span>
		</div>
	</div>

	<!-- Main 2-Column Layout -->
	<div class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
		<!-- Left: Payment Method Tabs + Active Method Card -->
		<div class="lg:col-span-6 space-y-3">
			<!-- Method Tabs -->
			<div
				class="bg-white p-1.5 rounded-2xl border border-slate-200 shadow-2xs grid grid-cols-2 gap-1.5 print:hidden"
			>
				<button
					type="button"
					onclick={() => (activeMethod = 'qris')}
					class={`py-2.5 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 ${
						activeMethod === 'qris'
							? 'bg-slate-900 text-white shadow-xs'
							: 'text-slate-600 hover:bg-slate-50'
					}`}
				>
					<span
						class={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${
							activeMethod === 'qris'
								? 'bg-rose-500 text-white'
								: 'bg-rose-50 text-rose-700 border border-rose-200'
						}`}
					>
						QRIS
					</span>
					<span>E-Wallet &amp; M-Banking</span>
				</button>

				<button
					type="button"
					onclick={() => (activeMethod = 'bank')}
					class={`py-2.5 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 ${
						activeMethod === 'bank'
							? 'bg-slate-900 text-white shadow-xs'
							: 'text-slate-600 hover:bg-slate-50'
					}`}
				>
					<span>Transfer Bank Manual</span>
				</button>
			</div>

			<!-- Both panels stay in SSR DOM for zero-latency tab switch & SSR completeness -->
			<div class={activeMethod === 'qris' ? 'block' : 'hidden'}>
				<QrisPaymentPanel
					qris={data.qris}
					resiPesan={data.order.resi_pesan || `PSN-${String(data.order.id_pesan).padStart(4, '0')}`}
				/>
			</div>

			<div class={activeMethod === 'bank' ? 'block' : 'hidden'}>
				<BankTransferPanel banks={data.banks} bind:selectedBankIndex />
			</div>
		</div>

		<!-- Right: Official Billing Summary -->
		<div class="lg:col-span-6 space-y-3">
			<OrderBillSummary
				order={data.order}
				{groupOrders}
				totalHarga={data.totalHarga}
				takenSeats={data.takenSeats}
				paymentInfo={data.paymentInfo}
				{cancelling}
				onopenmodal={() => (showModal = true)}
				oncancel={handleCancelOrder}
				onprint={handlePrint}
			/>
		</div>
	</div>

	<PaymentProofModal
		bind:open={showModal}
		initialMethod={activeMethod}
		order={data.order}
		{groupOrders}
		onsuccess={handleModalSuccess}
		onerror={handleModalError}
	/>

	{#if toastMsg}
		<Toast message={toastMsg} type={toastType} onclose={() => (toastMsg = '')} />
	{/if}
</div>
