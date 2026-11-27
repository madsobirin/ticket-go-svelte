import crypto from 'node:crypto';
import { env } from '$env/dynamic/private';

export const GOOGLE_OAUTH_COOKIE = 'google_oauth_state';
const GOOGLE_AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
const GOOGLE_USERINFO_ENDPOINT = 'https://openidconnect.googleapis.com/v1/userinfo';
const DEFAULT_SESSION_SECRET = 'super_secret_session_key_ticket_go_2026';

/**
 * Bersihkan whitespace dan tanda kutip pembungkus pada nilai env.
 * @param {string | undefined | null} val
 * @returns {string}
 */
function cleanEnv(val) {
	if (val === undefined || val === null) return '';
	const trimmed = String(val).trim();
	if (
		(trimmed.startsWith("'") && trimmed.endsWith("'")) ||
		(trimmed.startsWith('"') && trimmed.endsWith('"'))
	) {
		return trimmed.slice(1, -1).trim();
	}
	return trimmed;
}

/**
 * Ambil konfigurasi Google OAuth dari environment variables.
 * @param {string} origin Origin URL aktif (misal http://localhost:5173)
 * @param {Record<string, string | undefined>} [envSource]
 * @returns {{ clientId: string, clientSecret: string, redirectUri: string, isConfigured: boolean }}
 */
export function getGoogleOAuthConfig(origin, envSource = env) {
	const clientId = cleanEnv(envSource?.GOOGLE_CLIENT_ID);
	const clientSecret = cleanEnv(envSource?.GOOGLE_CLIENT_SECRET);
	const configuredRedirect = cleanEnv(envSource?.GOOGLE_REDIRECT_URI);
	const redirectUri = configuredRedirect || `${origin}/api/auth/google/callback`;

	return {
		clientId,
		clientSecret,
		redirectUri,
		isConfigured: Boolean(clientId && clientSecret)
	};
}

/**
 * Validasi agar path redirect aman (hanya path internal relatif).
 * @param {string | null | undefined} raw
 * @param {string} [fallback='/member']
 * @returns {string}
 */
export function sanitizeRedirectPath(raw, fallback = '/member') {
	if (typeof raw !== 'string') return fallback;
	const trimmed = raw.trim();
	if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
		return fallback;
	}
	return trimmed;
}

/**
 * Buat pasangan state CSRF dan PKCE code verifier / challenge (S256).
 * @returns {{ state: string, codeVerifier: string, codeChallenge: string }}
 */
export function generateOAuthState() {
	const state = crypto.randomBytes(32).toString('base64url');
	const codeVerifier = crypto.randomBytes(32).toString('base64url');
	const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
	return { state, codeVerifier, codeChallenge };
}

function getSigningSecret(envSource = env) {
	return cleanEnv(envSource?.SESSION_SECRET) || DEFAULT_SESSION_SECRET;
}

/**
 * Encode dan tandatangani payload OAuth state dengan HMAC-SHA256.
 * @param {{ state: string, codeVerifier: string, redirect: string }} payload
 * @param {Record<string, string | undefined>} [envSource]
 * @returns {string}
 */
export function encodeOAuthStateCookie(payload, envSource = env) {
	const data = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
	const sig = crypto.createHmac('sha256', getSigningSecret(envSource)).update(data).digest('base64url');
	return `${data}.${sig}`;
}

/**
 * Verifikasi tanda tangan dan decode cookie OAuth state.
 * @param {string | undefined | null} cookieValue
 * @param {Record<string, string | undefined>} [envSource]
 * @returns {{ state: string, codeVerifier: string, redirect: string } | null}
 */
export function decodeOAuthStateCookie(cookieValue, envSource = env) {
	if (!cookieValue || typeof cookieValue !== 'string') return null;
	const parts = cookieValue.split('.');
	if (parts.length !== 2) return null;

	const [data, sig] = parts;
	if (!data || !sig) return null;

	const expectedSig = crypto
		.createHmac('sha256', getSigningSecret(envSource))
		.update(data)
		.digest('base64url');

	const sigBuf = Buffer.from(sig, 'utf8');
	const expectedBuf = Buffer.from(expectedSig, 'utf8');
	if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
		return null;
	}

	try {
		const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
		if (!parsed?.state || !parsed?.codeVerifier) return null;
		return {
			state: String(parsed.state),
			codeVerifier: String(parsed.codeVerifier),
			redirect: sanitizeRedirectPath(parsed.redirect)
		};
	} catch {
		return null;
	}
}

/**
 * Bandingkan state query dengan state cookie secara timing-safe.
 * @param {string | null | undefined} a
 * @param {string | null | undefined} b
 * @returns {boolean}
 */
export function isValidStateMatch(a, b) {
	if (!a || !b || typeof a !== 'string' || typeof b !== 'string') return false;
	const bufA = Buffer.from(a, 'utf8');
	const bufB = Buffer.from(b, 'utf8');
	return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Bangun URL otorisasi Google OAuth 2.0.
 * @param {{ clientId: string, redirectUri: string, state: string, codeChallenge: string }} params
 * @returns {string}
 */
export function buildGoogleAuthUrl({ clientId, redirectUri, state, codeChallenge }) {
	const url = new URL(GOOGLE_AUTH_ENDPOINT);
	url.searchParams.set('client_id', clientId);
	url.searchParams.set('redirect_uri', redirectUri);
	url.searchParams.set('response_type', 'code');
	url.searchParams.set('scope', 'openid email profile');
	url.searchParams.set('state', state);
	url.searchParams.set('code_challenge', codeChallenge);
	url.searchParams.set('code_challenge_method', 'S256');
	url.searchParams.set('prompt', 'select_account');
	return url.toString();
}

/**
 * Tukar authorization code dengan access token dari Google.
 * @param {{ code: string, codeVerifier: string, clientId: string, clientSecret: string, redirectUri: string, fetchFn?: typeof fetch }} params
 * @returns {Promise<{ access_token: string, id_token?: string }>}
 */
export async function exchangeCodeForTokens({
	code,
	codeVerifier,
	clientId,
	clientSecret,
	redirectUri,
	fetchFn = fetch
}) {
	const body = new URLSearchParams({
		code,
		client_id: clientId,
		client_secret: clientSecret,
		redirect_uri: redirectUri,
		grant_type: 'authorization_code',
		code_verifier: codeVerifier
	});

	const res = await fetchFn(GOOGLE_TOKEN_ENDPOINT, {
		method: 'POST',
		headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
		body: body.toString()
	});

	const data = await res.json().catch(() => ({}));
	if (!res.ok || !data?.access_token) {
		throw new Error(data?.error_description || data?.error || 'Gagal menukar kode otorisasi Google');
	}

	return data;
}

/**
 * Ambil profil user dari Google OpenID Connect userinfo endpoint.
 * @param {{ accessToken: string, fetchFn?: typeof fetch }} params
 * @returns {Promise<{ sub: string, email: string, email_verified: boolean, name: string, picture?: string }>}
 */
export async function fetchGoogleUserInfo({ accessToken, fetchFn = fetch }) {
	const res = await fetchFn(GOOGLE_USERINFO_ENDPOINT, {
		headers: { Authorization: `Bearer ${accessToken}` }
	});

	const data = await res.json().catch(() => ({}));
	if (!res.ok || !data?.sub || !data?.email) {
		throw new Error('Gagal mengambil profil akun Google');
	}

	return {
		sub: String(data.sub),
		email: String(data.email).trim().toLowerCase(),
		email_verified: Boolean(data.email_verified),
		name: typeof data.name === 'string' && data.name.trim() ? data.name.trim() : '',
		picture: typeof data.picture === 'string' ? data.picture : undefined
	};
}
