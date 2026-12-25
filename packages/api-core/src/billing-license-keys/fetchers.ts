import { wpcom } from '../wpcom-fetcher';
import type { AkismetApiKey, JetpackUserLicense, JetpackUserLicenseApi } from './types';

export async function fetchAkismetApiKey(): Promise< AkismetApiKey > {
	const key: AkismetApiKey = await wpcom.req.get( {
		path: '/akismet/get-key',
		apiNamespace: 'wpcom/v2',
	} );
	return key;
}

export async function fetchJetpackUserLicense(
	subscriptionId: number
): Promise< JetpackUserLicense > {
	const raw: JetpackUserLicenseApi = await wpcom.req.get( {
		path: `/jetpack-licensing/user/subscription/${ subscriptionId }`,
		apiNamespace: 'wpcom/v2',
	} );
	return {
		licenseKey: raw.license_key,
		issuedAt: raw.issued_at,
		revokedAt: raw.revoked_at,
		subscriptionId: raw.subscription_id,
	};
}
