import { defineEnvVars } from '@sveltejs/kit/env';
import { z } from 'zod';

export const variables = defineEnvVars({
	DB_HOST: { schema: z.string().default('127.0.0.1') },
	DB_USER: { schema: z.string().default('travel') },
	DB_PASSWORD: { schema: z.string().default('travel123') },
	DB_NAME: { schema: z.string().default('db_tiket') },
	SESSION_SECRET: { schema: z.string().default('super_secret_session_key_ticket_go_2026') },
	QRIS_STATIC_PAYLOAD: {
		schema: z
			.string()
			.default(
				'00020101021126570011ID.DANA.WWW011893600915303662084402090366208440303UMI51440014ID.CO.QRIS.WWW0215ID10266300376080303UMI5204599953033605802ID5912hita, Retail6009Indramayu6105452526304C322'
			)
	},
	GOOGLE_CLIENT_ID: { schema: z.string().optional().default('') },
	GOOGLE_CLIENT_SECRET: { schema: z.string().optional().default('') },
	GOOGLE_REDIRECT_URI: { schema: z.string().optional().default('') }
});
