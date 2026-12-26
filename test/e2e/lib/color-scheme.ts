import type { Page } from '@playwright/test';

export type ColorScheme = 'light' | 'dark';

const COLOR_SCHEME_PREFERENCE = 'hosting-dashboard-color-scheme';
const ACCOUNT_RECOVERY_SNOOZE_PREFERENCE = 'account-recovery-interstitial-snoozed-until';

function clearPersistedCalypsoState() {
	const persistedStatePattern = /^(redux-state|query-state)-/;

	try {
		window.localStorage.removeItem( 'REACT_QUERY_OFFLINE_CACHE' );

		for ( const key of Object.keys( window.localStorage ) ) {
			if ( persistedStatePattern.test( key ) ) {
				window.localStorage.removeItem( key );
			}
		}
	} catch {
		// Ignore storage access errors so the test can still rely on the API response override.
	}
}

function addColorSchemePreference(
	response: Record< string, unknown > | undefined,
	scheme: ColorScheme
): Record< string, unknown > {
	const preferencesResponse = response ?? {};
	const responseBody = preferencesResponse.body;
	const calypsoPreferences =
		typeof preferencesResponse.calypso_preferences === 'object' &&
		preferencesResponse.calypso_preferences !== null
			? preferencesResponse.calypso_preferences
			: {};

	const schemePreferencesResponse = {
		...preferencesResponse,
		calypso_preferences: {
			...calypsoPreferences,
			[ COLOR_SCHEME_PREFERENCE ]: scheme,
			// Snooze the account-recovery interstitial (a unix timestamp, in seconds)
			// so it doesn't mount over the dashboard routes under test.
			[ ACCOUNT_RECOVERY_SNOOZE_PREFERENCE ]:
				Math.floor( Date.now() / 1000 ) + 10 * 365 * 24 * 60 * 60,
		},
	};

	if (
		typeof responseBody === 'object' &&
		responseBody !== null &&
		! Array.isArray( responseBody )
	) {
		return {
			...schemePreferencesResponse,
			body: addColorSchemePreference( responseBody as Record< string, unknown >, scheme ),
		};
	}

	return schemePreferencesResponse;
}

export async function forceColorSchemePreference( page: Page, scheme: ColorScheme ) {
	await page.addInitScript( clearPersistedCalypsoState );
	await page.evaluate( clearPersistedCalypsoState ).catch( () => undefined );

	await page.context().route( '**/me/preferences**', async ( route ) => {
		const url = new URL( route.request().url() );
		const isPreferencesApiRequest = /\/(?:(?:rest|wpcom)\/v[\d.]+\/)?me\/preferences\/?$/.test(
			url.pathname
		);

		if ( route.request().method() !== 'GET' || ! isPreferencesApiRequest ) {
			await route.continue();
			return;
		}

		let preferencesResponse: Record< string, unknown >;
		try {
			const response = await route.fetch();
			preferencesResponse = await response.json();
		} catch {
			preferencesResponse = {};
		}

		await route.fulfill( {
			contentType: 'application/json',
			status: 200,
			body: JSON.stringify( addColorSchemePreference( preferencesResponse, scheme ) ),
		} );
	} );
}
