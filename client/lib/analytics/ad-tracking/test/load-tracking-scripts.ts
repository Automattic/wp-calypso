/**
 * @vitest-environment jsdom
 */

import { loadScript } from '@automattic/load-script';
import { vi } from 'vitest';
import { mayWeTrackByTracker } from '../../tracker-buckets';
import { BING_TRACKING_SCRIPT_URL, TRACKING_IDS, TWITTER_TRACKING_SCRIPT_URL } from '../constants';

vi.mock( '@automattic/load-script', () => ( { loadScript: vi.fn() } ) );
vi.mock( '@automattic/calypso-analytics', () => ( { getCurrentUser: () => null } ) );
vi.mock( 'calypso/lib/akismet/is-akismet-checkout', () => ( { default: () => false } ) );
vi.mock( 'calypso/lib/jetpack/is-jetpack-checkout', () => ( { default: () => false } ) );
vi.mock( 'calypso/lib/jetpack/is-jetpack-cloud', () => ( { default: () => false } ) );
vi.mock( '../../tracker-buckets', () => ( {
	mayWeInitTracker: () => false,
	mayWeTrackByTracker: vi.fn(),
} ) );
vi.mock( '../../utils', () => ( { hashPii: vi.fn() } ) );
vi.mock( '../setup', () => ( { setup: vi.fn() } ) );

async function importLoadTrackingScripts() {
	vi.resetModules();
	return ( await import( '../load-tracking-scripts' ) ).loadTrackingScripts;
}

beforeEach( () => {
	vi.mocked( loadScript ).mockReset().mockResolvedValue( undefined );
	vi.mocked( mayWeTrackByTracker ).mockImplementation(
		( tracker ) => tracker === 'bing' || tracker === 'twitter'
	);
	vi.stubGlobal( 'twq', vi.fn() );
} );

afterEach( () => {
	vi.unstubAllGlobals();
} );

test( 'resolves and initializes the loaded trackers when another script is blocked', async () => {
	const loadTrackingScripts = await importLoadTrackingScripts();
	vi.mocked( loadScript ).mockRejectedValueOnce( new Error( 'Blocked by client' ) );

	await expect( loadTrackingScripts() ).resolves.toEqual( [
		BING_TRACKING_SCRIPT_URL,
		TWITTER_TRACKING_SCRIPT_URL,
	] );
	expect( loadScript ).toHaveBeenCalledTimes( 2 );
	expect( window.twq ).toHaveBeenCalledExactlyOnceWith( 'init', TRACKING_IDS.twitterPixelId );
} );

test( 'initializes the newly allowed trackers when reloaded after consent', async () => {
	const loadTrackingScripts = await importLoadTrackingScripts();
	vi.mocked( mayWeTrackByTracker ).mockReturnValue( false );

	await expect( loadTrackingScripts() ).resolves.toEqual( [] );
	expect( window.twq ).not.toHaveBeenCalled();

	vi.mocked( mayWeTrackByTracker ).mockImplementation( ( tracker ) => tracker === 'twitter' );

	await expect( loadTrackingScripts( true ) ).resolves.toEqual( [ TWITTER_TRACKING_SCRIPT_URL ] );
	expect( window.twq ).toHaveBeenCalledExactlyOnceWith( 'init', TRACKING_IDS.twitterPixelId );
} );
