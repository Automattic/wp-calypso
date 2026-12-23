/**
 * @vitest-environment jsdom
 */
import { recordTracksEvent } from '@automattic/calypso-analytics';
import { browserLocation } from '@automattic/calypso-url';
import { vi } from 'vitest';
import {
	getMcpOAuthQuery,
	getRecordedSteps,
} from 'calypso/login/magic-login/test/fixtures/mcp-oauth-query';
import { getMcpOAuthLoginAttempt } from 'calypso/login/mcp-oauth-context';
import { rebootAfterLogin } from '../reboot-after-login';
import type { McpOAuthAttempt } from 'calypso/lib/login/mcp-oauth-attempt';

vi.mock( '@automattic/calypso-analytics', async ( importOriginal ) => ( {
	...( await importOriginal() ),
	getTrackingPrefs: () => ( { buckets: { analytics: true } } ),
	recordTracksEvent: vi.fn(),
} ) );
vi.mock( 'calypso/lib/user/store', () => ( {
	clearStore: vi.fn(),
	getStoredUserId: () => null,
} ) );

const reboot = async ( sanitizedRedirectTo: string | null ) => {
	const getState = () => ( { login: { redirectTo: { sanitized: sanitizedRedirectTo } } } );
	await rebootAfterLogin( {} )( vi.fn(), getState );
	expect( browserLocation.assign ).toHaveBeenCalledTimes( 1 );
	return vi.mocked( browserLocation.assign ).mock.calls[ 0 ][ 0 ];
};

describe( 'rebootAfterLogin', () => {
	beforeEach( () => {
		vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );
	} );

	afterEach( () => {
		vi.restoreAllMocks();
	} );

	it( 'marks a post on a WordPress.com site so iOS keeps it in the browser', async () => {
		expect( await reboot( 'https://example.wordpress.com/2024/05/01/my-post/#comment-55' ) ).toBe(
			'https://example.wordpress.com/2024/05/01/my-post/?open_in_browser=1#comment-55'
		);
	} );

	it( 'falls back to /home without a redirect', async () => {
		expect( await reboot( null ) ).toBe( '/home' );
	} );

	it( 'flags an OAuth authorize redirect as coming from the login flow', async () => {
		expect(
			await reboot( 'https://public-api.wordpress.com/oauth2/authorize?client_id=123' )
		).toBe( 'https://public-api.wordpress.com/oauth2/authorize?client_id=123&login_flow=true' );
	} );

	it.each( [
		[
			'records the final sign-in of an MCP login',
			getMcpOAuthQuery,
			undefined,
			[
				{
					step: 'signed_in',
					result: 'success',
					method: 'unknown',
					entry: 'unknown',
					path: 'unknown',
				},
			],
		],
		[
			'records no final sign-in when another trip follows',
			getMcpOAuthQuery,
			'https://example.com/next',
			[],
		],
		[ 'records nothing for a login outside MCP', () => ( {} ), undefined, [] ],
	] )( '%s', async ( _, getQuery, nextUrl, expected ) => {
		vi.mocked( recordTracksEvent ).mockClear();
		const query = getQuery();

		await rebootAfterLogin(
			{},
			nextUrl,
			getMcpOAuthLoginAttempt( query )
		)( vi.fn(), () => ( {
			login: { redirectTo: {} },
			route: { query: { current: query } },
		} ) );

		expect( browserLocation.assign ).toHaveBeenCalledWith( nextUrl ?? '/home' );
		expect( getRecordedSteps( vi.mocked( recordTracksEvent ) ) ).toEqual( expected );
	} );

	it.each( [
		[ 'the login gave no attempt', () => undefined ],
		[
			'another login is open',
			( open: McpOAuthAttempt ) => ( { ...open, attempt_id: 'b'.repeat( 32 ) } ),
		],
	] )( 'does not credit the open page when %s', async ( _, getAttempt ) => {
		vi.mocked( recordTracksEvent ).mockClear();
		const query = getMcpOAuthQuery();
		const attempt = getAttempt( getMcpOAuthLoginAttempt( query )! );

		await rebootAfterLogin(
			{},
			undefined,
			attempt
		)( vi.fn(), () => ( {
			login: { redirectTo: {} },
			route: { query: { current: query } },
		} ) );

		expect( browserLocation.assign ).toHaveBeenCalledWith( '/home' );
		expect( getRecordedSteps( vi.mocked( recordTracksEvent ) ) ).toEqual( [] );
	} );
} );
