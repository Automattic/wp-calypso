/**
 * @vitest-environment jsdom
 */

import { render, screen } from '@testing-library/react';
import { vi } from 'vitest';
import { AppBanner, getiOSDeepLink, buildDeepLinkFragment } from 'calypso/blocks/app-banner';
import { HOME, NOTES, READER, STATS, getCurrentSection } from 'calypso/blocks/app-banner/utils';

vi.mock( 'calypso/components/animated-icon', () => ( { default: () => null } ) );
vi.mock( 'calypso/lib/analytics/track-component-view', () => ( { default: () => null } ) );

const DESKTOP_USER_AGENT =
	'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const IPHONE_USER_AGENT =
	'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const ANDROID_USER_AGENT =
	'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';

describe( 'AppBanner', () => {
	const renderBanner = ( userAgent ) =>
		render(
			<AppBanner
				shouldDisplayAppBanner
				currentSection={ HOME }
				translate={ ( text ) => text }
				userAgent={ userAgent }
			/>
		);

	test( 'does not render on a desktop browser', () => {
		renderBanner( DESKTOP_USER_AGENT );
		expect( screen.queryByText( 'Open in the Jetpack app' ) ).not.toBeInTheDocument();
	} );

	test( 'renders on an iPhone', () => {
		renderBanner( IPHONE_USER_AGENT );
		expect( screen.getByText( 'Open in the Jetpack app' ) ).toBeVisible();
	} );

	test( 'renders on an Android phone', () => {
		renderBanner( ANDROID_USER_AGENT );
		expect( screen.getByText( 'Open in the Jetpack app' ) ).toBeVisible();
	} );
} );

describe( 'iOS deep link fragments', () => {
	test( 'properly encodes tricky fragments', () => {
		const funnyFragment = '?://&#';
		expect( buildDeepLinkFragment( funnyFragment, STATS ) ).toEqual(
			encodeURIComponent( funnyFragment )
		);
	} );

	test( 'returns a fragment for a null path', () => {
		expect( buildDeepLinkFragment( null, STATS ).length ).toBeTruthy();
	} );

	test( 'returns a fragment for each section', () => {
		[ STATS, READER, NOTES ].forEach( ( section ) =>
			expect( buildDeepLinkFragment( '/test', section ) ).toMatchSnapshot()
		);
	} );

	test( 'returns an empty fragment for other sections', () => {
		expect( buildDeepLinkFragment( 'test', 'example' ).length ).toBeFalsy();
	} );

	test( 'returns a valid Reader URI for the root of the Reader section', () => {
		expect( buildDeepLinkFragment( '/reader', READER ) ).toBe( '%2Fread' );
	} );

	test( 'passes through a non-root Reader path', () => {
		expect( buildDeepLinkFragment( '/reader/feeds/12345/posts/6789', READER ) ).toBe(
			encodeURIComponent( '/read/feeds/12345/posts/6789' )
		);
	} );

	test( 'passes through a Stats path', () => {
		const path = '/stats/day/discover.wordpress.com';
		expect( buildDeepLinkFragment( path, STATS ) ).toBe( encodeURIComponent( path ) );
	} );
} );

describe( 'iOS deep links', () => {
	test( 'returns a URI even if the path is null', () => {
		expect( getiOSDeepLink( null, STATS ) ).toBeTruthy();
	} );

	test( 'returns URIs for each path', () => {
		[ STATS, READER, NOTES ].forEach( ( section ) =>
			expect( getiOSDeepLink( '/test', section ) ).toMatchSnapshot()
		);
	} );

	test( 'includes fragment in URI', () => {
		expect( getiOSDeepLink( '/test', STATS ).includes( '#' ) ).toBeTruthy();
		expect( getiOSDeepLink( '/test', STATS ).split( '#' )[ 1 ].length ).toBeTruthy();
	} );
} );

describe( 'getCurrentSection', () => {
	test( 'returns stats if in stats section', () => {
		expect( getCurrentSection( STATS, false, '/stats/123' ) ).toBe( STATS );
	} );

	test( 'returns notes if notes is open', () => {
		expect( getCurrentSection( STATS, true, '/stats/123' ) ).toBe( NOTES );
	} );

	test( 'returns reader if in reader section', () => {
		expect( getCurrentSection( READER, false, '/' ) ).toBe( READER );
	} );

	test( 'returns null if in a disallowed section', () => {
		expect( getCurrentSection( 'plugins', false, '/plugins/123' ) ).toBe( null );
	} );
} );
