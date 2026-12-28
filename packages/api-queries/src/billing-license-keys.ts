import { fetchAkismetApiKey, fetchJetpackUserLicense } from '@automattic/api-core';
import { queryOptions } from '@tanstack/react-query';

export const akismetApiKeyQuery = () =>
	queryOptions( {
		queryKey: [ 'akismet-api-key' ],
		queryFn: () => fetchAkismetApiKey(),
		meta: { persist: false },
	} );

export const jetpackUserLicenseQuery = ( subscriptionId: number ) =>
	queryOptions( {
		queryKey: [ 'jetpack-user-license', subscriptionId ],
		queryFn: () => fetchJetpackUserLicense( subscriptionId ),
		meta: { persist: false },
	} );
