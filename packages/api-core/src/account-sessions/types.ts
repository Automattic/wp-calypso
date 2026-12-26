export interface WebSession {
	session_id: string;
	is_current: boolean | null;
	login_at: string | null;
	expires_at: string;
	active: boolean;
	ip: string | null;
	region: string | null;
	country_code: string | null;
	device: {
		platform: string | null;
		browser: string | null;
		version: string | null;
	};
}
