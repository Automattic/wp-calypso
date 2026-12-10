/**
 * @vitest-environment jsdom
 */
import config from '@automattic/calypso-config';
import { type Mock, vi } from 'vitest';
import wpcom from 'calypso/lib/wp';
import {
	getBuildWowGraph,
	getDesignCandidate,
	getBuildWowSiteIdentifier,
	getBuildWowSiteSpecUrl,
	isBuildWowSiteEditorReady,
	isPreviewBuildEnabled,
	isPreviewBuildStarted,
	isPreviewBuildTest,
	requestBuildWowSite,
	requestPreviewBuild,
} from '../build-wow';

vi.mock( '@automattic/calypso-config', () => ( {
	__esModule: true,
	default: { isEnabled: vi.fn( () => false ) },
} ) );

vi.mock( 'calypso/lib/logstash', () => ( {
	logToLogstash: vi.fn( () => Promise.resolve() ),
} ) );

vi.mock( 'calypso/lib/wp', () => ( {
	__esModule: true,
	default: {
		req: {
			get: vi.fn(),
			post: vi.fn(),
		},
	},
} ) );

describe( 'build-wow utilities', () => {
	it( 'prefers the site slug as the site identifier', () => {
		expect(
			getBuildWowSiteIdentifier( {
				siteSlug: 'example.wordpress.com',
				siteId: 123,
			} )
		).toBe( 'example.wordpress.com' );
	} );

	it( 'falls back to a non-zero site id as the site identifier', () => {
		expect(
			getBuildWowSiteIdentifier( {
				siteSlug: '',
				siteId: 123,
			} )
		).toBe( '123' );
		expect(
			getBuildWowSiteIdentifier( {
				siteSlug: '',
				siteId: 0,
			} )
		).toBeNull();
	} );

	it( 'builds the Site Spec URL for the existing site build-wow flow', () => {
		const destination = getBuildWowSiteSpecUrl( {
			siteSlug: 'example.wordpress.com',
			siteId: 123,
			ref: 'referrer',
			source: 'vega',
		} );
		const url = new URL( destination, 'https://wordpress.com' );

		expect( url.pathname ).toBe( '/setup/ai-site-builder-spec/site-spec' );
		expect( url.searchParams.get( 'build_wow' ) ).toBe( '1' );
		expect( url.searchParams.get( 'siteSlug' ) ).toBe( 'example.wordpress.com' );
		expect( url.searchParams.get( 'siteId' ) ).toBe( '123' );
		expect( url.searchParams.get( 'ref' ) ).toBe( 'referrer' );
		expect( url.searchParams.get( 'source' ) ).toBe( 'vega' );
		expect( url.searchParams.has( 'prompt' ) ).toBe( false );
		expect( url.searchParams.has( 'graph' ) ).toBe( false );
	} );

	it( 'carries a graph on the Site Spec URL when one is given', () => {
		const url = new URL(
			getBuildWowSiteSpecUrl( { siteSlug: 'example.wordpress.com', graph: 'dsl' } ),
			'https://wordpress.com'
		);

		expect( url.searchParams.get( 'graph' ) ).toBe( 'dsl' );
	} );

	it( 'carries a prompt on the Site Spec URL when one is given', () => {
		const url = new URL(
			getBuildWowSiteSpecUrl( { siteSlug: 'example.wordpress.com', prompt: 'a bakery website' } ),
			'https://wordpress.com'
		);

		expect( url.searchParams.get( 'prompt' ) ).toBe( 'a bakery website' );
	} );

	it( 'treats Atomic sites with a ready remote option as editor-ready', () => {
		expect(
			isBuildWowSiteEditorReady( {
				atomic: {
					is_atomic: true,
				},
				remote_option_ready: true,
			} )
		).toBe( true );

		expect(
			isBuildWowSiteEditorReady( {
				atomic: {
					is_atomic: false,
				},
				remote_option_ready: true,
			} )
		).toBe( false );
	} );

	it( 'reads the requested graph and ignores anything it does not know', () => {
		expect( getBuildWowGraph( new URLSearchParams( 'graph=blocks-first' ) ) ).toBe(
			'blocks-first'
		);
		expect( getBuildWowGraph( new URLSearchParams( 'graph=dsl' ) ) ).toBe( 'dsl' );

		// The server takes this as an enum and 400s on anything else, so a typo
		// has to read as "no graph" rather than break the build request.
		expect( getBuildWowGraph( new URLSearchParams( 'graph=html-first' ) ) ).toBeUndefined();
		expect( getBuildWowGraph( new URLSearchParams( 'graph=' ) ) ).toBeUndefined();
		expect( getBuildWowGraph( new URLSearchParams( '' ) ) ).toBeUndefined();
	} );

	it( 'reads a design candidate from 1 to 4 and ignores anything else', () => {
		expect( getDesignCandidate( '1' ) ).toBe( '1' );
		expect( getDesignCandidate( '4' ) ).toBe( '4' );
		expect( getDesignCandidate( '5' ) ).toBeUndefined();
		expect( getDesignCandidate( 'candidate-1' ) ).toBeUndefined();
		expect( getDesignCandidate( 2 ) ).toBeUndefined();
		expect( getDesignCandidate( null ) ).toBeUndefined();
	} );

	it( 'sends the design candidate only on the call that queues a build', async () => {
		const post = wpcom.req.post as Mock;
		post.mockReset();
		post.mockResolvedValue( {} );

		await requestBuildWowSite( '123', 'spec-1', 'dsl', undefined, '3' );
		expect( post.mock.calls[ 0 ][ 1 ] ).toEqual( {
			spec_id: 'spec-1',
			graph: 'dsl',
			design_candidate: 3,
		} );

		await requestBuildWowSite( '123', undefined, undefined, undefined, '3' );
		expect( post.mock.calls[ 1 ][ 1 ] ).toEqual( {} );
	} );

	it( 'sends the graph only on the call that queues a build', async () => {
		const post = wpcom.req.post as Mock;
		post.mockReset();
		post.mockResolvedValue( {} );

		await requestBuildWowSite( '123', 'spec-1', 'dsl' );
		expect( post.mock.calls[ 0 ][ 1 ] ).toEqual( { spec_id: 'spec-1', graph: 'dsl' } );

		// No spec means nothing is queued, so there is no build to record a
		// graph against.
		await requestBuildWowSite( '123', undefined, 'dsl' );
		expect( post.mock.calls[ 1 ][ 1 ] ).toEqual( {} );

		await requestBuildWowSite( '123', 'spec-1' );
		expect( post.mock.calls[ 2 ][ 1 ] ).toEqual( { spec_id: 'spec-1' } );
	} );

	describe( 'live feed opt-in', () => {
		const post = wpcom.req.post as Mock;

		beforeEach( () => {
			post.mockReset();
			post.mockResolvedValue( {} );
			vi.mocked( config.isEnabled ).mockReturnValue( true );
		} );

		afterEach( () => {
			vi.mocked( config.isEnabled ).mockReturnValue( false );
		} );

		it( 'asks for the feed where streaming is on, whoever builds', async () => {
			await requestBuildWowSite( '123', 'spec-1', 'dsl' );

			expect( config.isEnabled ).toHaveBeenCalledWith( 'site-spec/build-wow-streaming' );
			expect( post.mock.calls[ 0 ][ 1 ] ).toEqual( {
				spec_id: 'spec-1',
				graph: 'dsl',
				stream_events: true,
			} );
		} );

		it( 'does not ask for the feed on a call that queues no build', async () => {
			await requestBuildWowSite( '123' );

			expect( post.mock.calls[ 0 ][ 1 ] ).toEqual( {} );
		} );

		it( 'does not ask for the feed where streaming is off', async () => {
			vi.mocked( config.isEnabled ).mockReturnValue( false );

			await requestBuildWowSite( '123', 'spec-1' );

			expect( post.mock.calls[ 0 ][ 1 ] ).toEqual( { spec_id: 'spec-1' } );
		} );
	} );

	describe( 'isPreviewBuildEnabled', () => {
		afterEach( () => {
			window.sessionStorage.clear();
			window.history.replaceState( null, '', '/' );
			vi.mocked( config.isEnabled ).mockReturnValue( false );
		} );

		it( 'is on with the flag, or in a tab opened with ?preview_build_test=1 until =0', () => {
			expect( isPreviewBuildEnabled() ).toBe( false );

			vi.mocked( config.isEnabled ).mockImplementation(
				( flag: string ) => flag === 'site-spec/preview-build'
			);
			expect( isPreviewBuildEnabled() ).toBe( true );
			vi.mocked( config.isEnabled ).mockReturnValue( false );

			window.history.replaceState(
				null,
				'',
				'/setup/ai-site-builder-onboarding?preview_build_test=1'
			);
			expect( isPreviewBuildEnabled() ).toBe( true );

			window.history.replaceState( null, '', '/setup/ai-site-builder-spec/site-spec' );
			expect( isPreviewBuildEnabled() ).toBe( true );

			window.history.replaceState(
				null,
				'',
				'/setup/ai-site-builder-onboarding?preview_build_test=0'
			);
			expect( isPreviewBuildEnabled() ).toBe( false );
		} );

		const enablePreviewBuildFlag = () =>
			vi
				.mocked( config.isEnabled )
				.mockImplementation( ( flag: string ) => flag === 'site-spec/preview-build' );

		it( 'saves an explicit =1 where the flag is already on', () => {
			enablePreviewBuildFlag();
			window.history.replaceState(
				null,
				'',
				'/setup/ai-site-builder-onboarding?preview_build_test=1'
			);
			expect( isPreviewBuildEnabled() ).toBe( true );

			window.history.replaceState( null, '', '/setup/ai-site-builder-spec/site-spec' );
			expect( isPreviewBuildTest() ).toBe( true );
		} );

		it( 'clears a saved test with an explicit =0 where the flag is already on', () => {
			window.history.replaceState(
				null,
				'',
				'/setup/ai-site-builder-onboarding?preview_build_test=1'
			);
			expect( isPreviewBuildEnabled() ).toBe( true );

			enablePreviewBuildFlag();
			window.history.replaceState(
				null,
				'',
				'/setup/ai-site-builder-onboarding?preview_build_test=0'
			);
			expect( isPreviewBuildEnabled() ).toBe( true );

			window.history.replaceState( null, '', '/setup/ai-site-builder-spec/site-spec' );
			expect( isPreviewBuildTest() ).toBe( false );
		} );
	} );

	describe( 'requestPreviewBuild', () => {
		const post = wpcom.req.post as Mock;

		afterEach( () => {
			window.sessionStorage.clear();
			window.history.replaceState( null, '', '/' );
		} );

		beforeEach( () => {
			post.mockReset();
			post.mockResolvedValue( {} );
			vi.mocked( config.isEnabled ).mockReturnValue( false );
		} );

		afterEach( () => {
			vi.mocked( config.isEnabled ).mockReturnValue( false );
		} );

		it( 'sends a preview build to the account-level route', async () => {
			await requestPreviewBuild( 'spec-1' );

			expect( post ).toHaveBeenCalledTimes( 1 );
			expect( post ).toHaveBeenCalledWith(
				{
					path: '/big-sky/preview-build',
					apiNamespace: 'wpcom/v2',
				},
				{ spec_id: 'spec-1' }
			);
			expect( Object.keys( post.mock.calls[ 0 ][ 1 ] ) ).toEqual( [ 'spec_id' ] );
		} );

		it( 'asks for the feed on a preview build only where streaming is on', async () => {
			vi.mocked( config.isEnabled ).mockReturnValue( true );

			await requestPreviewBuild( 'spec-1' );

			expect( config.isEnabled ).toHaveBeenCalledWith( 'site-spec/build-wow-streaming' );
			expect( post.mock.calls[ 0 ][ 1 ] ).toEqual( {
				spec_id: 'spec-1',
				stream_events: true,
			} );

			vi.mocked( config.isEnabled ).mockReturnValue( false );

			await requestPreviewBuild( 'spec-2' );

			expect( post.mock.calls[ 1 ][ 1 ] ).toEqual( { spec_id: 'spec-2' } );
			expect( 'stream_events' in post.mock.calls[ 1 ][ 1 ] ).toBe( false );
		} );

		it( 'sends the graph and design candidate on a preview build', async () => {
			await requestPreviewBuild( 'spec-1', 'dsl', '3' );

			expect( post.mock.calls[ 0 ][ 1 ] ).toEqual( {
				spec_id: 'spec-1',
				graph: 'dsl',
				design_candidate: 3,
			} );
			expect( typeof post.mock.calls[ 0 ][ 1 ].design_candidate ).toBe( 'number' );

			await requestPreviewBuild( 'spec-2' );

			expect( post.mock.calls[ 1 ][ 1 ] ).toEqual( { spec_id: 'spec-2' } );
			expect( 'graph' in post.mock.calls[ 1 ][ 1 ] ).toBe( false );
			expect( 'design_candidate' in post.mock.calls[ 1 ][ 1 ] ).toBe( false );
		} );

		it( 'leaves test mode when the server refuses the test, and keeps it on other errors', async () => {
			window.history.replaceState(
				null,
				'',
				'/setup/ai-site-builder-onboarding?preview_build_test=1'
			);
			isPreviewBuildEnabled();
			window.history.replaceState( null, '', '/setup/ai-site-builder-spec/site-spec' );

			post.mockRejectedValueOnce( { code: 'build_rate_limited', statusCode: 429 } );
			await expect( requestPreviewBuild( 'spec-1' ) ).rejects.toMatchObject( {
				code: 'build_rate_limited',
			} );
			expect( isPreviewBuildEnabled() ).toBe( true );

			post.mockRejectedValueOnce( { code: 'preview_build_disabled', statusCode: 403 } );
			await expect( requestPreviewBuild( 'spec-1' ) ).rejects.toMatchObject( {
				code: 'preview_build_disabled',
			} );
			expect( isPreviewBuildEnabled() ).toBe( false );
		} );

		it( 'asks the server for an Automattician test only in a tab testing preview builds', async () => {
			window.history.replaceState(
				null,
				'',
				'/setup/ai-site-builder-onboarding?preview_build_test=1'
			);
			isPreviewBuildEnabled();
			// Drops the arg, as the redirect, the login and the build screen do.
			window.history.replaceState( null, '', '/setup/ai-site-builder-spec/site-spec' );

			await requestPreviewBuild( 'spec-1' );

			expect( post ).toHaveBeenCalledWith(
				{ path: '/big-sky/preview-build', apiNamespace: 'wpcom/v2' },
				{ preview_build_test: 1 },
				{ spec_id: 'spec-1' }
			);
		} );

		it.each( [
			[
				'missing blog_id',
				{ site_slug: 'stub4242.wordpress.com', state: 'building', reason_code: '' },
			],
			[
				'failed state',
				{
					blog_id: 4242,
					site_slug: 'stub4242.wordpress.com',
					state: 'failed',
					reason_code: 'build_not_started',
				},
			],
		] )( 'reports whether a preview build started (%s)', ( _label, notStarted ) => {
			expect(
				isPreviewBuildStarted( {
					blog_id: 4242,
					site_slug: 'stub4242.wordpress.com',
					state: 'building',
					reason_code: '',
				} )
			).toBe( true );
			expect( isPreviewBuildStarted( notStarted ) ).toBe( false );
		} );
	} );
} );
