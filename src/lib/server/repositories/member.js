import crypto from 'node:crypto';
import bcrypt from 'bcrypt';
import { pool } from '$lib/server/db';

let ensureGoogleColumnsPromise = null;

/**
 * Pastikan kolom `email` dan `google_id` tersedia di tabel `member`.
 * Aman dipanggil berulang kali dan kompatibel dengan MySQL 8.0 maupun TiDB.
 */
export async function ensureMemberGoogleColumns() {
	if (!ensureGoogleColumnsPromise) {
		ensureGoogleColumnsPromise = (async () => {
			const [cols] = await pool.query(
				`SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
				 WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'member' AND COLUMN_NAME IN ('email', 'google_id')`
			);
			const existingCols = new Set(cols.map((c) => c.COLUMN_NAME));

			if (!existingCols.has('email')) {
				try {
					await pool.query('ALTER TABLE member ADD COLUMN email VARCHAR(100) DEFAULT NULL');
					await pool.query('ALTER TABLE member ADD UNIQUE INDEX idx_member_email (email)');
				} catch (err) {
					if (err?.code !== 'ER_DUP_FIELDNAME' && err?.code !== 'ER_DUP_KEYNAME') throw err;
				}
			}

			if (!existingCols.has('google_id')) {
				try {
					await pool.query('ALTER TABLE member ADD COLUMN google_id VARCHAR(100) DEFAULT NULL');
					await pool.query('ALTER TABLE member ADD UNIQUE INDEX idx_member_google_id (google_id)');
				} catch (err) {
					if (err?.code !== 'ER_DUP_FIELDNAME' && err?.code !== 'ER_DUP_KEYNAME') throw err;
				}
			}
		})().catch((err) => {
			ensureGoogleColumnsPromise = null;
			throw err;
		});
	}

	return ensureGoogleColumnsPromise;
}

/**
 * Cari member berdasarkan username.
 * @param {string} username
 * @returns {Promise<{ id_member: number, nama: string, username: string, password: string } | null>}
 */
export async function findMemberByUsername(username) {
	const [rows] = await pool.query('SELECT id_member, nama, username, password FROM member WHERE username = ?', [username]);
	return rows[0] ?? null;
}

/**
 * Cari member berdasarkan Google ID (`sub`).
 * @param {string} googleId
 */
export async function findMemberByGoogleId(googleId) {
	const [rows] = await pool.query(
		'SELECT id_member, nama, username, email, google_id FROM member WHERE google_id = ?',
		[googleId]
	);
	return rows[0] ?? null;
}

/**
 * Cari member berdasarkan email.
 * @param {string} email
 */
export async function findMemberByEmail(email) {
	const [rows] = await pool.query(
		'SELECT id_member, nama, username, email, google_id FROM member WHERE email = ?',
		[email]
	);
	return rows[0] ?? null;
}

/**
 * Tautkan akun member yang sudah ada dengan Google ID dan email.
 * @param {number} idMember
 * @param {string} googleId
 * @param {string} email
 */
export async function linkMemberGoogleAccount(idMember, googleId, email) {
	await pool.query('UPDATE member SET google_id = ?, email = COALESCE(email, ?) WHERE id_member = ?', [
		googleId,
		email,
		idMember
	]);
}

/**
 * Cari member berdasarkan ID.
 * @param {number} id
 */
export async function findMemberById(id) {
	const [rows] = await pool.query('SELECT id_member, nama, alamat, telepon, jen_kelamin, username FROM member WHERE id_member = ?', [id]);
	return rows[0] ?? null;
}

/**
 * Update password member (untuk konversi plaintext ke hash).
 * @param {number} id
 * @param {string} hashedPassword
 */
export async function updateMemberPassword(id, hashedPassword) {
	await pool.query('UPDATE member SET password = ? WHERE id_member = ?', [hashedPassword, id]);
}

/**
 * Buat member baru. Kembalikan id_member yang baru.
 * @param {{ nama: string, alamat: string, telepon: string, jen_kelamin: string, username: string, password: string, email?: string | null, google_id?: string | null }} data
 * @returns {Promise<number>}
 */
export async function createMember(data) {
	if (data.email || data.google_id) {
		const [result] = await pool.query(
			'INSERT INTO member (nama, alamat, telepon, jen_kelamin, username, email, google_id, password) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
			[
				data.nama,
				data.alamat,
				data.telepon,
				data.jen_kelamin,
				data.username,
				data.email ?? null,
				data.google_id ?? null,
				data.password
			]
		);
		return result.insertId;
	}

	const [result] = await pool.query(
		'INSERT INTO member (nama, alamat, telepon, jen_kelamin, username, password) VALUES (?, ?, ?, ?, ?, ?)',
		[data.nama, data.alamat, data.telepon, data.jen_kelamin, data.username, data.password]
	);
	return result.insertId;
}

/**
 * Hasilkan username unik <= 20 karakter dari alamat email Google.
 * @param {string} email
 * @param {(candidate: string) => Promise<boolean>} isTaken
 * @returns {Promise<string>}
 */
export async function generateUniqueGoogleUsername(email, isTaken) {
	const localPart = (email.split('@')[0] || 'member').toLowerCase().replace(/[^a-z0-9_]/g, '');
	const base = (localPart || 'member').slice(0, 14);

	if (base.length >= 3 && !(await isTaken(base))) {
		return base;
	}

	for (let i = 0; i < 10; i++) {
		const suffix = crypto.randomBytes(2).toString('hex');
		const candidate = `${base.slice(0, 15)}_${suffix}`.slice(0, 20);
		if (!(await isTaken(candidate))) {
			return candidate;
		}
	}

	return `g_${crypto.randomBytes(4).toString('hex')}`.slice(0, 20);
}

/**
 * Cari member berdasarkan Google ID / email, atau buat member baru otomatis.
 * @param {{ googleId: string, email: string, name?: string }} profile
 */
export async function findOrCreateGoogleMember({ googleId, email, name }) {
	await ensureMemberGoogleColumns();

	const normalizedEmail = email.trim().toLowerCase();

	const byGoogleId = await findMemberByGoogleId(googleId);
	if (byGoogleId) {
		return byGoogleId;
	}

	const byEmail = await findMemberByEmail(normalizedEmail);
	if (byEmail) {
		await linkMemberGoogleAccount(byEmail.id_member, googleId, normalizedEmail);
		return {
			...byEmail,
			google_id: googleId,
			email: byEmail.email ?? normalizedEmail
		};
	}

	const username = await generateUniqueGoogleUsername(normalizedEmail, async (candidate) => {
		const existing = await findMemberByUsername(candidate);
		return Boolean(existing);
	});

	const randomPassword = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10);
	const displayName = (name && name.trim() ? name.trim() : normalizedEmail.split('@')[0] || 'Member Google').slice(
		0,
		100
	);

	const insertId = await createMember({
		nama: displayName,
		alamat: '',
		telepon: '',
		jen_kelamin: '',
		username,
		email: normalizedEmail,
		google_id: googleId,
		password: randomPassword
	});

	return {
		id_member: insertId,
		nama: displayName,
		username,
		email: normalizedEmail,
		google_id: googleId
	};
}
