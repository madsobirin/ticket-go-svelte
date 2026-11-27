import { redirect } from '@sveltejs/kit';
import { dev } from '$app/environment';
import { setSession } from '$lib/server/auth';
import {
	GOOGLE_OAUTH_COOKIE,
	decodeOAuthStateCookie,
	exchangeCodeForTokens,
	fetchGoogleUserInfo,
	getGoogleOAuthConfig,
	isValidStateMatch,
	sanitizeRedirectPath
} from '$lib/server/google-oauth';
import { findOrCreateGoogleMember } from '$lib/server/repositories/member';

/** @type {import('./$types').RequestHandler} */
export async function GET(event) {
	const { url, cookies } = event;

	const oauthError = url.searchParams.get('error');
	if (oauthError) {
		cookies.delete(GOOGLE_OAUTH_COOKIE, { path: '/' });
		throw redirect(302, '/login?error=google_cancelled');
	}

	const rawStateCookie = cookies.get(GOOGLE_OAUTH_COOKIE);
	cookies.delete(GOOGLE_OAUTH_COOKIE, { path: '/' });

	const stored = decodeOAuthStateCookie(rawStateCookie);
	const code = url.searchParams.get('code');
	const state = url.searchParams.get('state');

	if (!stored || !code || !state || !isValidStateMatch(state, stored.state)) {
		throw redirect(302, '/login?error=google_invalid_state');
	}

	const config = getGoogleOAuthConfig(url.origin);
	if (!config.isConfigured) {
		throw redirect(302, '/login?error=google_not_configured');
	}

	let userInfo;
	try {
		const tokens = await exchangeCodeForTokens({
			code,
			codeVerifier: stored.codeVerifier,
			clientId: config.clientId,
			clientSecret: config.clientSecret,
			redirectUri: config.redirectUri
		});

		userInfo = await fetchGoogleUserInfo({ accessToken: tokens.access_token });
	} catch (err) {
		console.error('Google OAuth callback error:', err);
		const detail = dev && err?.message ? `&detail=${encodeURIComponent(err.message)}` : '';
		throw redirect(302, `/login?error=google_token_failed${detail}`);
	}

	if (!userInfo.email_verified) {
		throw redirect(302, '/login?error=google_email_unverified');
	}

	try {
		const member = await findOrCreateGoogleMember({
			googleId: userInfo.sub,
			email: userInfo.email,
			name: userInfo.name
		});

		setSession(event, { role: 'member', id: member.id_member });
	} catch (err) {
		console.error('Google member sync error:', err);
		const detail = dev && err?.message ? `&detail=${encodeURIComponent(err.message)}` : '';
		throw redirect(302, `/login?error=google_db_failed${detail}`);
	}

	throw redirect(302, sanitizeRedirectPath(stored.redirect));
}
