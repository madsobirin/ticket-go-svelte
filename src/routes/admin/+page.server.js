import { getAdminDashboardOverview } from '$lib/server/repositories/admin';

/** @type {import('./$types').PageServerLoad} */
export async function load() {
	return getAdminDashboardOverview();
}
