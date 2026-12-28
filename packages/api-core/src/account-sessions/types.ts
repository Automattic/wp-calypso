interface SessionDetails {
	ip: string | null;
	location: string | null;
	region: string | null;
	country_code: string | null;
	device: {
		platform: string | null;
		browser: string | null;
		version: string | null;
	};
}

interface WebSession extends SessionDetails {
	// Older responses omit both type and can_revoke for web sessions.
	type?: 'web' | 'service';
	can_revoke?: boolean;
	session_id: string;
	is_current: boolean | null;
	login_at: string | null;
	expires_at: string;
	active: boolean;
}

interface MobileAppAuthorization extends SessionDetails {
	type: 'mobile_app';
	can_revoke: false;
	app: string;
	authorized_at: string;
	session_id: null;
	is_current: null;
	login_at: null;
	expires_at: string | null;
	active: null;
}

export type AccountSession = WebSession | MobileAppAuthorization;
