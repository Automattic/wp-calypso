/**
 * @vitest-environment jsdom
 */

import { loadScript } from '@automattic/load-script';
import { vi } from 'vitest';
import { BING_TRACKING_SCRIPT_URL, TRACKING_IDS, TWITTER_TRACKING_SCRIPT_URL } from '../constants';
import { loadTrackingScripts } from '../load-tracking-scripts';

vi.mock( '@automattic/load-script', () => ( { loadScript: vi.fn() } ) );
vi.mock( '@automattic/calypso-analytics', () => ( { getCurrentUser: () => null } ) );
vi.mock( 'calypso/lib/akismet/is-akismet-checkout', () => ( { default: () => false } ) );
vi.mock( 'calypso/lib/jetpack/is-jetpack-checkout', () => ( { default: () => false } ) );
vi.mock( 'calypso/lib/jetpack/is-jetpack-cloud', () => ( { default: () => false } ) );
vi.mock( '../../tracker-buckets', () => ( {
	mayWeInitTracker: () => false,
	mayWeTrackByTracker: ( tracker: string ) => tracker === 'bing' || tracker === 'twitter',
} ) );
vi.mock( '../../utils', () => ( { hashPii: vi.fn() } ) );
vi.mock( '../setup', () => ( { setup: vi.fn() } ) );

afterEach( () => {
	vi.unstubAllGlobals();
} );

test( 'a blocked script initializes loaded trackers and leaves callers waiting for a successful retry', async () => {
	const twq = vi.fn();
	vi.stubGlobal( 'twq', twq );
	const scripts = [ BING_TRACKING_SCRIPT_URL, TWITTER_TRACKING_SCRIPT_URL ];
	const { promise: remainingScript, resolve: finishLoading } = Promise.withResolvers< void >();
	vi.mocked( loadScript )
		.mockResolvedValue( undefined )
		.mockRejectedValueOnce( new Error( 'Blocked by client' ) )
		.mockReturnValueOnce( remainingScript );

	const attempt = loadTrackingScripts.settled();
	const onLoaded = vi.fn();
	const result = loadTrackingScripts();
	void result.then( onLoaded );
	const onSettled = vi.fn();
	void attempt.then( onSettled );

	await Promise.resolve();
	expect( onSettled ).not.toHaveBeenCalled();
	finishLoading();
	await expect( attempt ).resolves.toBeUndefined();
	expect( vi.mocked( loadScript ).mock.calls ).toEqual( scripts.map( ( src ) => [ src ] ) );
	expect( onLoaded ).not.toHaveBeenCalled();
	expect( twq ).toHaveBeenCalledExactlyOnceWith( 'init', TRACKING_IDS.twitterPixelId );

	expect( loadTrackingScripts() ).toBe( result );
	await expect( result ).resolves.toEqual( scripts );
	expect( onLoaded ).toHaveBeenCalledWith( scripts );
	expect( twq ).toHaveBeenCalledTimes( 1 );
} );
