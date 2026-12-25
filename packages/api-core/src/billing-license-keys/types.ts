export type AkismetApiKey = string;

export interface JetpackUserLicenseApi {
	license_key: string;
	issued_at: string;
	revoked_at: string | null;
	subscription_id: number;
}

export interface JetpackUserLicense {
	licenseKey: string;
	issuedAt: string;
	revokedAt: string | null;
	subscriptionId: number;
}
