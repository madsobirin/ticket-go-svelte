import { redirect } from '@sveltejs/kit';
import {
	GOOGLE_OAUTH_COOKIE,
	buildGoogleAuthUrl,
	encodeOAuthStateCookie,
	generateOAuthState,
	getGoogleOAuthConfig,
	sanitizeRedirectPath
} from '$lib/server/google-oauth';

/** @type {import('./$types').RequestHandler} */
export async function GET({ url, cookies }) {
	const config = getGoogleOAuthConfig(url.origin);
	const targetRedirect = sanitizeRedirectPath(url.searchParams.get('redirect'));

	if (!config.isConfigured) {
		throw redirect(302, '/login?error=google_not_configured');
	}

	const { state, codeVerifier, codeChallenge } = generateOAuthState();
	const signedCookie = encodeOAuthStateCookie({
		state,
		codeVerifier,
		redirect: targetRedirect
	});

	cookies.set(GOOGLE_OAUTH_COOKIE, signedCookie, {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		maxAge: 60 * 10,
		secure: process.env.NODE_ENV === 'production'
	});

	const authUrl = buildGoogleAuthUrl({
		clientId: config.clientId,
		redirectUri: config.redirectUri,
		state,
		codeChallenge
	});

	throw redirect(302, authUrl, { external: ['https://accounts.google.com'] });
}
