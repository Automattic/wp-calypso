/**
 * @vitest-environment jsdom
 */

import {
	getNewsletterPageUrl,
	getSubscribersUrl,
	hasNewsletterSubscribersPage,
} from '../get-subscribers-url';
import type { AppState } from 'calypso/types';

const SITE_ID = 1;
const SITE_URL = 'https://example.com';
const ADMIN_URL = `${ SITE_URL }/wp-admin/`;
const NEWSLETTER_URL = `${ ADMIN_URL }admin.php?page=jetpack-newsletter`;
const SUBSCRIBERS_URL = `${ NEWSLETTER_URL }&p=%2F%3Ftab%3Dsubscribers`;

function makeState( {
	jetpack = false,
	jetpackConnection = jetpack,
	isAtomic = false,
	isWpcomFlex = false,
	isGarden = false,
	jetpackVersion,
	adminUrl = ADMIN_URL,
}: {
	jetpack?: boolean;
	jetpackConnection?: boolean;
	isAtomic?: boolean;
	isWpcomFlex?: boolean;
	isGarden?: boolean;
	jetpackVersion?: string;
	adminUrl?: string | null;
} = {} ) {
	return {
		sites: {
			items: {
				[ SITE_ID ]: {
					ID: SITE_ID,
					URL: SITE_URL,
					slug: 'example.com',
					jetpack,
					jetpack_connection: jetpackConnection,
					is_wpcom_flex: isWpcomFlex,
					is_garden: isGarden,
					options: {
						admin_url: adminUrl,
						is_wpcom_atomic: isAtomic,
						jetpack_version: jetpackVersion,
					},
				},
			},
		},
	} as unknown as AppState;
}

describe( 'getSubscribersUrl()', () => {
	test( 'sends a Simple site to the Subscribers tab of the wp-admin Newsletter page', () => {
		expect( getSubscribersUrl( makeState(), SITE_ID ) ).toBe( SUBSCRIBERS_URL );
	} );

	test( 'sends an Atomic site to wp-admin even when its Jetpack version is unknown', () => {
		expect( getSubscribersUrl( makeState( { jetpack: true, isAtomic: true } ), SITE_ID ) ).toBe(
			SUBSCRIBERS_URL
		);
	} );

	test( 'sends self-hosted Jetpack 16.1 and above to wp-admin', () => {
		expect(
			getSubscribersUrl( makeState( { jetpack: true, jetpackVersion: '16.1' } ), SITE_ID )
		).toBe( SUBSCRIBERS_URL );
	} );

	test( 'keeps self-hosted Jetpack below 16.1 on Jetpack Cloud', () => {
		expect(
			getSubscribersUrl( makeState( { jetpack: true, jetpackVersion: '16.0.1' } ), SITE_ID )
		).toBe( 'https://cloud.jetpack.com/subscribers/example.com' );
	} );

	test( 'keeps a prerelease of 16.1 on Jetpack Cloud, as the backend does', () => {
		expect(
			getSubscribersUrl( makeState( { jetpack: true, jetpackVersion: '16.1-beta' } ), SITE_ID )
		).toBe( 'https://cloud.jetpack.com/subscribers/example.com' );
	} );

	test( 'keeps self-hosted Jetpack on Jetpack Cloud when the version is unknown', () => {
		expect( getSubscribersUrl( makeState( { jetpack: true } ), SITE_ID ) ).toBe(
			'https://cloud.jetpack.com/subscribers/example.com'
		);
	} );

	test( 'nests the subscriber and user id in the encoded route param', () => {
		expect(
			getSubscribersUrl( makeState(), SITE_ID, { subscriptionId: 944012532, userId: 266514373 } )
		).toBe(
			`${ NEWSLETTER_URL }&p=%2F%3Ftab%3Dsubscribers%26subscriber%3D944012532%26u%3D266514373`
		);
	} );

	test( 'omits the user id for email-only subscribers', () => {
		expect( getSubscribersUrl( makeState(), SITE_ID, { subscriptionId: 944012532 } ) ).toBe(
			`${ NEWSLETTER_URL }&p=%2F%3Ftab%3Dsubscribers%26subscriber%3D944012532`
		);
	} );

	test( 'asks for the Add subscribers modal with the hash the page listens for', () => {
		expect( getSubscribersUrl( makeState(), SITE_ID, { addSubscribers: true } ) ).toBe(
			`${ SUBSCRIBERS_URL }#add-subscribers`
		);
	} );

	test( 'keeps the Add subscribers hash on the Jetpack Cloud list below 16.1', () => {
		expect(
			getSubscribersUrl( makeState( { jetpack: true, jetpackVersion: '16.0' } ), SITE_ID, {
				addSubscribers: true,
			} )
		).toBe( 'https://cloud.jetpack.com/subscribers/example.com#add-subscribers' );
	} );

	test( 'appends the subscriber id to the Jetpack Cloud path below 16.1', () => {
		expect(
			getSubscribersUrl( makeState( { jetpack: true, jetpackVersion: '16.0' } ), SITE_ID, {
				subscriptionId: 944012532,
			} )
		).toBe( 'https://cloud.jetpack.com/subscribers/example.com/944012532' );
	} );

	test( 'builds wp-admin from the given site URL when the admin URL is missing', () => {
		expect(
			getSubscribersUrl( makeState( { adminUrl: null } ), SITE_ID, { fallbackSiteUrl: SITE_URL } )
		).toBe( `${ SITE_URL }/wp-admin/admin.php?page=jetpack-newsletter&p=%2F%3Ftab%3Dsubscribers` );
	} );

	test( 'falls back to the Calypso route when nothing says where wp-admin is', () => {
		expect( getSubscribersUrl( makeState( { adminUrl: null } ), SITE_ID ) ).toBe(
			'https://wordpress.com/subscribers/example.com'
		);
	} );

	test( 'keeps the subscriber id on the Calypso fallback when wp-admin is unknown', () => {
		expect(
			getSubscribersUrl( makeState( { adminUrl: null } ), SITE_ID, {
				subscriptionId: 944012532,
			} )
		).toBe( 'https://wordpress.com/subscribers/example.com/944012532' );
	} );

	test( 'keeps a disconnected self-hosted site on Calypso', () => {
		const state = makeState( {
			jetpack: false,
			jetpackConnection: true,
			jetpackVersion: '16.1',
		} );

		expect( getSubscribersUrl( state, SITE_ID ) ).toBe(
			'https://wordpress.com/subscribers/example.com'
		);
		expect(
			getSubscribersUrl( state, SITE_ID, {
				subscriptionId: 944012532,
				addSubscribers: true,
			} )
		).toBe( 'https://wordpress.com/subscribers/example.com/944012532#add-subscribers' );
	} );

	test.each( [
		[ 'Atomic', { jetpackConnection: true, isAtomic: true } ],
		[ 'Flex', { jetpackConnection: true, isWpcomFlex: true } ],
		[ 'Garden', { jetpackConnection: true, isGarden: true } ],
	] )( 'still sends a %s site with jetpack_connection to wp-admin', ( _, site ) => {
		expect( getSubscribersUrl( makeState( site ), SITE_ID ) ).toBe( SUBSCRIBERS_URL );
	} );
} );

describe( 'hasNewsletterSubscribersPage()', () => {
	test( 'returns false for a disconnected self-hosted site', () => {
		expect(
			hasNewsletterSubscribersPage(
				makeState( { jetpack: false, jetpackConnection: true, jetpackVersion: '16.1' } ),
				SITE_ID
			)
		).toBe( false );
	} );
} );

describe( 'getNewsletterPageUrl()', () => {
	test( 'names the tab inside the encoded route', () => {
		expect( getNewsletterPageUrl( makeState(), SITE_ID, { tab: 'settings' } ) ).toBe(
			`${ NEWSLETTER_URL }&p=%2F%3Ftab%3Dsettings`
		);
	} );

	test( 'returns null when the site wp-admin location is unknown', () => {
		expect(
			getNewsletterPageUrl( makeState( { adminUrl: null } ), SITE_ID, { tab: 'settings' } )
		).toBeNull();
	} );
} );
