import { describe, expect, it, vi } from 'vitest';
import { isRedirect } from '@sveltejs/kit';
import {
	buildGoogleAuthUrl,
	decodeOAuthStateCookie,
	encodeOAuthStateCookie,
	exchangeCodeForTokens,
	fetchGoogleUserInfo,
	generateOAuthState,
	getGoogleOAuthConfig,
	isValidStateMatch,
	sanitizeRedirectPath
} from './google-oauth.js';
import { generateUniqueGoogleUsername } from './repositories/member.js';
import { GET as googleAuthGet } from '../../routes/api/auth/google/+server.js';

describe('google-oauth helpers', () => {
	it('resolves OAuth config and default redirect URI from origin', () => {
		const unconfigured = getGoogleOAuthConfig('http://localhost:5173', {});
		expect(unconfigured.isConfigured).toBe(false);
		expect(unconfigured.redirectUri).toBe('http://localhost:5173/api/auth/google/callback');

		const configured = getGoogleOAuthConfig('http://localhost:5173', {
			GOOGLE_CLIENT_ID: ' "client-123" ',
			GOOGLE_CLIENT_SECRET: " 'secret-456' ",
			GOOGLE_REDIRECT_URI: 'https://ticketgo.example.com/api/auth/google/callback'
		});
		expect(configured).toEqual({
			clientId: 'client-123',
			clientSecret: 'secret-456',
			redirectUri: 'https://ticketgo.example.com/api/auth/google/callback',
			isConfigured: true
		});
	});

	it('sanitizes redirect paths to safe internal paths only', () => {
		expect(sanitizeRedirectPath('/member/jadwal/1')).toBe('/member/jadwal/1');
		expect(sanitizeRedirectPath('//evil.com')).toBe('/member');
		expect(sanitizeRedirectPath('https://evil.com')).toBe('/member');
		expect(sanitizeRedirectPath('/\\evil.com')).toBe('/member');
		expect(sanitizeRedirectPath(null)).toBe('/member');
	});

	it('generates state + PKCE verifier/challenge and builds valid Google auth URL', () => {
		const { state, codeVerifier, codeChallenge } = generateOAuthState();
		expect(state.length).toBeGreaterThan(20);
		expect(codeVerifier.length).toBeGreaterThan(20);
		expect(codeChallenge).not.toBe(codeVerifier);

		const authUrl = new URL(
			buildGoogleAuthUrl({
				clientId: 'my-client-id',
				redirectUri: 'http://localhost:5173/api/auth/google/callback',
				state,
				codeChallenge
			})
		);

		expect(authUrl.origin + authUrl.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
		expect(authUrl.searchParams.get('client_id')).toBe('my-client-id');
		expect(authUrl.searchParams.get('redirect_uri')).toBe('http://localhost:5173/api/auth/google/callback');
		expect(authUrl.searchParams.get('response_type')).toBe('code');
		expect(authUrl.searchParams.get('scope')).toBe('openid email profile');
		expect(authUrl.searchParams.get('state')).toBe(state);
		expect(authUrl.searchParams.get('code_challenge')).toBe(codeChallenge);
		expect(authUrl.searchParams.get('code_challenge_method')).toBe('S256');
	});

	it('signs and verifies OAuth state cookie and rejects tampered cookies', () => {
		const envMock = { SESSION_SECRET: 'test-secret-key' };
		const encoded = encodeOAuthStateCookie(
			{ state: 'state-abc', codeVerifier: 'verifier-xyz', redirect: '/member/pesanan' },
			envMock
		);

		const decoded = decodeOAuthStateCookie(encoded, envMock);
		expect(decoded).toEqual({
			state: 'state-abc',
			codeVerifier: 'verifier-xyz',
			redirect: '/member/pesanan'
		});

		const tampered = `${encoded.slice(0, -1)}x`;
		expect(decodeOAuthStateCookie(tampered, envMock)).toBeNull();
		expect(decodeOAuthStateCookie(encoded, { SESSION_SECRET: 'wrong-secret' })).toBeNull();
		expect(isValidStateMatch('state-abc', 'state-abc')).toBe(true);
		expect(isValidStateMatch('state-abc', 'state-abd')).toBe(false);
	});

	it('exchanges authorization code for tokens and fetches userinfo', async () => {
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce({
				ok: true,
				json: async () => ({ access_token: 'access-tok-123', id_token: 'id-tok' })
			})
			.mockResolvedValueOnce({
				ok: true,
				json: async () => ({
					sub: 'google-sub-999',
					email: 'User.Test@Gmail.com ',
					email_verified: true,
					name: 'Budi Google'
				})
			});

		const tokens = await exchangeCodeForTokens({
			code: 'auth-code-1',
			codeVerifier: 'verifier-1',
			clientId: 'cid',
			clientSecret: 'csec',
			redirectUri: 'http://localhost:5173/api/auth/google/callback',
			fetchFn: fetchMock
		});
		expect(tokens.access_token).toBe('access-tok-123');

		const profile = await fetchGoogleUserInfo({
			accessToken: tokens.access_token,
			fetchFn: fetchMock
		});
		expect(profile).toEqual({
			sub: 'google-sub-999',
			email: 'user.test@gmail.com',
			email_verified: true,
			name: 'Budi Google',
			picture: undefined
		});
	});

	it('generates unique usernames <= 20 chars from email', async () => {
		const taken = new Set(['budi_santoso']);
		const u1 = await generateUniqueGoogleUsername('Andi@gmail.com', async (c) => taken.has(c));
		expect(u1).toBe('andi');

		const u2 = await generateUniqueGoogleUsername('budi.santoso@gmail.com', async (c) => taken.has(c));
		expect(u2).toBe('budisantoso');

		taken.add('budisantoso');
		const u3 = await generateUniqueGoogleUsername('budi.santoso@gmail.com', async (c) => taken.has(c));
		expect(u3).not.toBe('budisantoso');
		expect(u3.length).toBeLessThanOrEqual(20);
	});

	it('GET /api/auth/google redirects externally to accounts.google.com when configured', async () => {
		const cookiesSet = [];
		const mockEvent = {
			url: new URL('http://localhost:5173/api/auth/google?redirect=/member/pesanan'),
			cookies: {
				set: (name, value, opts) => cookiesSet.push({ name, value, opts })
			}
		};

		let caught;
		try {
			await googleAuthGet(mockEvent);
		} catch (err) {
			caught = err;
		}

		expect(isRedirect(caught)).toBe(true);
		expect(caught.status).toBe(302);
		// If .env has credentials, redirects to accounts.google.com; if not, redirects to /login?error=google_not_configured
		expect(
			caught.location.startsWith('https://accounts.google.com/o/oauth2/v2/auth') ||
				caught.location === '/login?error=google_not_configured'
		).toBe(true);
	});
});
