<script>
	let { href = '/api/auth/google', label = 'Masuk dengan Google', disabled = false } = $props();
</script>

<div class="oauth-divider" role="separator">
	<span class="oauth-divider-line"></span>
	<span class="oauth-divider-text">atau</span>
	<span class="oauth-divider-line"></span>
</div>

<button
	type="button"
	class="btn-google"
	{disabled}
	onclick={() => {
		if (!disabled) {
			window.location.href = href;
		}
	}}
>
	<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
		<path
			fill="#4285F4"
			d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
		/>
		<path
			fill="#34A853"
			d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
		/>
		<path
			fill="#FBBC05"
			d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
		/>
		<path
			fill="#EA4335"
			d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
		/>
	</svg>
	<span>{label}</span>
</button>

<style>
	.oauth-divider {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		margin: 1.1rem 0;
	}

	.oauth-divider-line {
		flex: 1;
		height: 1px;
		background-color: #e2e8f0;
	}

	.oauth-divider-text {
		font-size: 12px;
		font-weight: 500;
		color: #94a3b8;
		text-transform: lowercase;
	}

	.btn-google {
		width: 100%;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.65rem;
		background-color: #ffffff;
		color: #0f172a;
		border: 1px solid #cbd5e1;
		border-radius: 14px;
		padding: 0.8rem 1.25rem;
		font-size: 14px;
		font-weight: 600;
		text-decoration: none;
		cursor: pointer;
		box-sizing: border-box;
		transition:
			background-color 0.15s ease,
			border-color 0.15s ease,
			box-shadow 0.15s ease,
			transform 0.1s ease;
		font-family: inherit;
	}

	.btn-google:hover:not(:disabled) {
		background-color: #f8fafc;
		border-color: #94a3b8;
		box-shadow: 0 2px 6px rgba(15, 23, 42, 0.06);
	}

	.btn-google:active:not(:disabled) {
		transform: scale(0.99);
	}

	.btn-google:disabled {
		opacity: 0.6;
		cursor: not-allowed;
	}
</style>
