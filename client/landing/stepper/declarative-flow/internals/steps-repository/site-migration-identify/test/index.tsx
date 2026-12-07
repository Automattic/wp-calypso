/**
 * @vitest-environment jsdom
 */
import { createRequire } from 'node:module';
import { setTimeout as realSetTimeout } from 'timers';
import config from '@automattic/calypso-config';
import { act, configure, getConfig, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useViewportMatch } from '@wordpress/compose';
import nock from 'nock';
import { MemoryRouter } from 'react-router';
import { vi } from 'vitest';
import { useSiteSlug } from 'calypso/landing/stepper/hooks/use-site-slug';
import { uploadExportFile } from 'calypso/state/imports/actions';
import SiteMigrationIdentify from '..';
import { UrlData } from '../../../../../../../blocks/import/types';
import { StepProps } from '../../../types';
import { RenderStepOptions, mockStepProps, renderStep } from '../../test/helpers';
import type superagent from 'superagent';

const mockFlowState = new Map< string, unknown >();

vi.mock( 'calypso/landing/stepper/declarative-flow/internals/state-manager/store', () => ( {
	useFlowState: vi.fn( () => ( {
		get: vi.fn( ( key: string ) => mockFlowState.get( key ) ),
		set: vi.fn( ( key: string, value: unknown ) => mockFlowState.set( key, value ) ),
	} ) ),
} ) );
vi.mock( 'calypso/landing/stepper/hooks/use-site-slug' );
// The importer upload returns the browser's XMLHttpRequest, which Node's transport lacks.
vi.mock( 'calypso/state/imports/actions', () => ( {
	uploadExportFile: vi.fn( () => Promise.resolve( {} ) ),
} ) );
vi.mock( 'calypso/landing/stepper/hooks/use-site', () => ( {
	useSite: () => ( { ID: 123 } ),
	useSiteQuery: () => ( { data: { ID: 123 } } ),
} ) );
vi.mock( '@wordpress/compose', async ( importOriginal ) => ( {
	...( await importOriginal< typeof import( '@wordpress/compose' ) >() ),
	useViewportMatch: vi.fn( () => false ),
} ) );
vi.mock( '../../components/site-preview/mshot', () => ( {
	createSitePreviewScreenshot: vi.fn(),
} ) );

const mockApi = () => nock( 'https://public-api.wordpress.com:443' );

const render = ( props?: Partial< StepProps >, renderOptions?: RenderStepOptions ) => {
	const combinedProps = { ...mockStepProps( props ) };
	return renderStep( <SiteMigrationIdentify { ...combinedProps } />, renderOptions );
};

const API_RESPONSE_WORDPRESS_PLATFORM: UrlData = {
	url: 'https://example.com',
	platform: 'wordpress',
	meta: {
		title: 'Site Title',
		favicon: 'https://example.com/favicon.ico',
	},
};

const API_RESPONSE_WITH_OTHER_PLATFORM: UrlData = {
	url: 'https://example.com',
	platform: 'unknown',
	meta: {
		title: 'Site Title',
		favicon: 'https://example.com/favicon.ico',
	},
};

const MOCK_WORDPRESS_SITE_SLUG = 'test-example.wordpress.com';
const getInput = () => screen.getByLabelText( /Site address/ );

describe( 'SiteMigrationIdentify', () => {
	let user: ReturnType< typeof userEvent.setup >;

	const realTick = () => new Promise( ( resolve ) => realSetTimeout( resolve, 1 ) );
	const { asyncUtilTimeout, unstable_advanceTimersWrapper: advanceTimers } = getConfig();

	beforeAll( () => {
		nock.disableNetConnect();
		// The Reprint flow keeps each check on screen for a moment, so the clock is faked. nock still
		// answers on real ticks, so let one pass each time waitFor moves the clock.
		configure( {
			asyncUtilTimeout: 3000,
			unstable_advanceTimersWrapper: async ( callback ) => {
				const result = await advanceTimers( callback );
				await realTick();
				return result;
			},
		} );
	} );
	afterAll( () => configure( { asyncUtilTimeout, unstable_advanceTimersWrapper: advanceTimers } ) );
	beforeEach( () => {
		vi.clearAllMocks();
		vi.mocked( useViewportMatch ).mockReturnValue( false );
		mockFlowState.clear();
		mockFlowState.set( 'flow', { entryPoint: 'goals' } );
		vi.useFakeTimers( { toNotFake: [ 'nextTick', 'setImmediate' ] } );
		user = userEvent.setup( { advanceTimers: vi.advanceTimersByTime } );
	} );
	afterEach( () => {
		nock.cleanAll();
		vi.useRealTimers();
		vi.restoreAllMocks();
	} );

	describe( 'static site zip upload', () => {
		const endpoint = '/wpcom/v2/static-site-import-session';
		const uploadLabel = 'Site file';
		const sizeMessage =
			'This zip is over 20 MB. If your site is online, enter its address above instead.';
		const zip = new File( [ 'zip contents' ], 'my site.zip', { type: 'application/zip' } );
		const renderUpload = ( query = '?siteSlug=destination.example.com' ) => {
			const submit = vi.fn();
			render(
				{ navigation: { submit } },
				{
					initialEntry: `/some-path${ query }`,
					initialState: { currentUser: { id: 7 } },
				}
			);
			return submit;
		};

		beforeEach( () => {
			config.enable( 'migration/non-wordpress-source' );
			// Node's superagent accepts a Buffer rather than the DOM File passed by wpcom-xhr-request.
			const require = createRequire( import.meta.url );
			const transportRequire = createRequire( require.resolve( 'wpcom-xhr-request' ) );
			const transport: typeof superagent = transportRequire( 'superagent' );
			const prototype: Pick< superagent.Request, 'attach' > = Object.getPrototypeOf(
				transport.post( 'https://public-api.wordpress.com' )
			);
			const attach = prototype.attach;
			vi.spyOn( prototype, 'attach' ).mockImplementation( function (
				this: superagent.Request,
				field,
				file
			) {
				if ( file instanceof File ) {
					return attach.call( this, field, Buffer.from( 'zip contents' ), file.name );
				}
				return attach.call( this, field, file );
			} );
		} );
		afterEach( () => config.disable( 'migration/non-wordpress-source' ) );

		it( 'requires the feature flag, a destination, and a signed-in customer', () => {
			const signedOut = render(
				{},
				{
					initialEntry: '/some-path?siteSlug=destination.example.com',
					initialState: { currentUser: { id: null } },
				}
			);
			expect( screen.queryByRole( 'button', { name: /upload a file/i } ) ).not.toBeInTheDocument();
			signedOut.unmount();
			renderUpload( '' );
			expect( screen.queryByRole( 'button', { name: /upload a file/i } ) ).not.toBeInTheDocument();
			config.disable( 'migration/non-wordpress-source' );
			renderUpload();
			expect( screen.queryByRole( 'button', { name: /upload a file/i } ) ).not.toBeInTheDocument();
		} );

		it( 'posts only website_zip and hands off the resulting session', async () => {
			const request = mockApi()
				.matchHeader( 'content-type', /^multipart\/form-data; boundary=/ )
				.post( endpoint, ( body ) => {
					const multipart = String( body );
					return (
						/name="website_zip"; filename="my site\.zip"[\s\S]*zip contents/.test( multipart ) &&
						! multipart.includes( 'name="source_url"' )
					);
				} )
				.query( true )
				.reply( 200, { session_id: 'zip123', state: 'capture_queued' } );
			const submit = renderUpload();

			await user.upload( screen.getByLabelText( uploadLabel ), zip );

			await waitFor( () =>
				expect( submit ).toHaveBeenCalledWith( {
					action: 'upload_zip',
					importSessionId: 'zip123',
					sourceZipName: 'my site.zip',
				} )
			);
			expect( request.isDone() ).toBe( true );
		} );

		it.each( [
			[
				400,
				{ code: 'static_site_import_bundle_rejected', message: 'No HTML files found.' },
				'application/json',
				'No HTML files found.',
			],
			[ 413, '<html>Request Entity Too Large</html>', 'text/html', sizeMessage ],
			[ 413, { message: 'Other message.' }, 'application/json', sizeMessage ],
		] )(
			'shows an error for a refused upload (%i, %j) and stays on the step',
			async ( status, body, type, message ) => {
				const request = mockApi()
					.post( endpoint )
					.query( true )
					.reply( status, body, { 'content-type': type } );
				const submit = renderUpload();

				await user.upload( screen.getByLabelText( uploadLabel ), zip );

				expect( await screen.findByRole( 'alert' ) ).toHaveTextContent( message );
				expect( request.isDone() ).toBe( true );
				expect( submit ).not.toHaveBeenCalled();
			}
		);

		it( 'uploads a WordPress export to the WordPress importer and hands off to it', async () => {
			const submit = renderUpload();
			const file = new File( [ '<rss/>' ], 'export.xml', { type: 'text/xml' } );

			await user.upload( screen.getByLabelText( uploadLabel ), file );

			await waitFor( () =>
				expect( submit ).toHaveBeenCalledWith( { action: 'upload_wordpress_file' } )
			);
			expect( uploadExportFile ).toHaveBeenCalledWith( 123, {
				importStatus: expect.objectContaining( {
					importStatus: 'importer-ready-for-upload',
					siteId: 123,
					type: 'wordpress',
				} ),
				file,
			} );
		} );

		it( 'explains files no importer reads, without sending them', async () => {
			const request = mockApi().post( /.*/ ).query( true ).reply( 200, {} );
			const submit = renderUpload();

			await user.upload(
				screen.getByLabelText( uploadLabel ),
				new File( [ 'backup' ], 'site.wpress' )
			);

			expect( await screen.findByRole( 'alert' ) ).toHaveTextContent(
				'.wpress files can’t be imported.'
			);
			expect( request.isDone() ).toBe( false );
			expect( submit ).not.toHaveBeenCalled();
		} );

		it( 'rejects an oversized zip without sending a request or navigating', async () => {
			const request = mockApi()
				.post( endpoint )
				.query( true )
				.reply( 200, { session_id: 'zip123' } );
			const submit = renderUpload();
			const oversizedZip = new File( [ new ArrayBuffer( 20_905_985 ) ], 'large.zip' );

			await user.upload( screen.getByLabelText( uploadLabel ), oversizedZip );

			expect( await screen.findByRole( 'alert' ) ).toHaveTextContent( sizeMessage );
			expect( request.isDone() ).toBe( false );
			expect( submit ).not.toHaveBeenCalled();
		} );
	} );

	describe( 'renderV2', () => {
		const renderV2 = ( props?: Partial< StepProps > ) =>
			renderStep( <SiteMigrationIdentify { ...mockStepProps( props ) } renderV2 /> );

		it( 'shows the brand panel beside the form on large screens', () => {
			vi.mocked( useViewportMatch ).mockReturnValue( true );
			renderV2();

			expect( screen.getByRole( 'heading', { name: "Let's find your site" } ) ).toBeVisible();
			expect(
				screen.queryByText( 'Enter your current site address below to get started.' )
			).not.toBeInTheDocument();
			expect( screen.getByRole( 'button', { name: 'Check my site' } ) ).toBeVisible();
			expect( screen.getByText( 'WordPress powers 43% of the web' ) ).toBeVisible();
		} );

		it( 'keeps a single column without the panel on smaller screens', () => {
			renderV2();

			expect( screen.getByRole( 'button', { name: 'Check my site' } ) ).toBeVisible();
			expect( screen.queryByText( 'WordPress powers 43% of the web' ) ).not.toBeInTheDocument();
		} );

		it( 'opens the platform list from "See other ways to move"', async () => {
			const submit = vi.fn();
			renderV2( { navigation: { submit } } );

			await user.click( screen.getByRole( 'button', { name: 'See other ways to move' } ) );

			expect( submit ).toHaveBeenCalledWith( { action: 'skip_platform_identification' } );
		} );

		it( 'keeps the original design without it, even on large screens', () => {
			vi.mocked( useViewportMatch ).mockReturnValue( true );
			render();

			expect(
				screen.getByText( 'Enter your current site address below to get started.' )
			).toBeVisible();
			expect( screen.getByRole( 'button', { name: 'Continue' } ) ).toBeVisible();
			expect(
				screen.getByRole( 'button', { name: 'pick your current platform from a list' } )
			).toBeVisible();
			expect( screen.queryByText( 'WordPress powers 43% of the web' ) ).not.toBeInTheDocument();
		} );
	} );

	it( 'allows retrying failed submissions and restores the form on cached Back', async () => {
		vi.mocked( useSiteSlug ).mockReturnValue( MOCK_WORDPRESS_SITE_SLUG );

		const submit = vi.fn().mockImplementationOnce( () => {
			throw new Error( 'Navigation failed' );
		} );
		const { rerender } = render( { navigation: { submit } } );

		mockApi()
			.get( '/wpcom/v2/imports/analyze-url' )
			.query( { site_url: 'https://example.com' } )
			.reply( 200, API_RESPONSE_WORDPRESS_PLATFORM );
		mockApi()
			.get( '/wpcom/v2/site-profiler/hosting-provider/example.com' )
			.reply( 200, { hosting_provider: { slug: 'automattic' } } )
			.get( '/wpcom/v2/site-profiler/hosting-provider/example.com' )
			.reply( 200, { hosting_provider: { slug: 'wpengine' } } );

		await user.type( getInput(), 'https://example.com' );

		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );

		await waitFor( () => {
			expect( submit ).toHaveBeenCalledWith(
				expect.objectContaining( {
					platform: 'wordpress',
					from: API_RESPONSE_WORDPRESS_PLATFORM.url,
				} )
			);
		} );
		expect( submit ).toHaveBeenCalledTimes( 1 );

		rerender(
			<MemoryRouter>
				<SiteMigrationIdentify { ...mockStepProps( { navigation: { submit } } ) } />
			</MemoryRouter>
		);
		expect( submit ).toHaveBeenCalledTimes( 1 );

		await user.clear( getInput() );
		await user.type( getInput(), 'https://example.com' );
		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );
		await waitFor( () => expect( submit ).toHaveBeenCalledTimes( 2 ) );
		expect( screen.getByRole( 'status' ) ).toHaveTextContent( 'Checking your site' );

		act( () => window.dispatchEvent( new PageTransitionEvent( 'pageshow', { persisted: true } ) ) );
		expect( getInput() ).toBeVisible();
		expect( submit ).toHaveBeenCalledTimes( 2 );
		expect( submit ).toHaveBeenLastCalledWith( expect.objectContaining( { host: 'wpengine' } ) );
	} );

	it( 'continues the flow when the platform is unknown', async () => {
		const submit = vi.fn();
		render( { navigation: { submit } } );

		mockApi()
			.get( '/wpcom/v2/imports/analyze-url' )
			.query( { site_url: 'https://example.com' } )
			.reply( 200, API_RESPONSE_WITH_OTHER_PLATFORM );

		await user.type( getInput(), 'https://example.com' );

		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );

		await waitFor( () =>
			expect( submit ).toHaveBeenCalledWith( expect.objectContaining( { platform: 'unknown' } ) )
		);
	} );

	it( 'calls submit with the "skip" action when the user clicks on "choose a content platform"', async () => {
		const submit = vi.fn();
		render( { navigation: { submit } } );

		await user.click(
			screen.getByRole( 'button', { name: /pick your current platform from a list/ } )
		);

		await waitFor( () =>
			expect( submit ).toHaveBeenCalledWith(
				expect.objectContaining( { action: 'skip_platform_identification' } )
			)
		);
	} );

	it( 'sets the input value to the site url when the "from" param is set', () => {
		const submit = vi.fn();
		render(
			{ navigation: { submit } },
			{ initialEntry: '/some-path?from=existent-site.com&start=true&platform=wordpress' }
		);

		expect( screen.getByRole( 'textbox' ) ).toHaveValue( 'existent-site.com' );
		expect( submit ).not.toHaveBeenCalled();
	} );

	it.each( [ 'example.com', 'https://example.com/blog/?tag=test#section' ] )(
		'restores %s after a redirect',
		async ( enteredUrl ) => {
			const submit = vi.fn();
			const resolvedUrl = 'https://redirected.example.com';
			const { unmount } = render( { navigation: { submit } } );

			mockApi()
				.get( '/wpcom/v2/imports/analyze-url' )
				.query( { site_url: enteredUrl } )
				.reply( 200, { ...API_RESPONSE_WORDPRESS_PLATFORM, url: resolvedUrl } );
			mockApi()
				.get( '/wpcom/v2/site-profiler/hosting-provider/redirected.example.com' )
				.reply( 200, { hosting_provider: { slug: 'unknown' } } );

			await user.type( getInput(), enteredUrl );
			await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );
			await waitFor( () =>
				expect( submit ).toHaveBeenCalledWith(
					expect.objectContaining( { from: resolvedUrl, platform: 'wordpress', host: 'unknown' } )
				)
			);

			unmount();
			render( {}, { initialEntry: `/some-path?from=${ encodeURIComponent( resolvedUrl ) }` } );

			expect( getInput() ).toHaveValue( enteredUrl );
		}
	);

	it( 'remembers an edited address when returning to the identification step', async () => {
		const submit = vi.fn();
		mockFlowState.set( 'migrationSourceUrl', 'https://previous.example.com' );
		const { unmount } = render(
			{ navigation: { submit } },
			{ initialEntry: '/some-path?from=https://previous-target.example.com' }
		);

		mockApi()
			.get( '/wpcom/v2/imports/analyze-url' )
			.query( { site_url: 'https://example.com' } )
			.reply( 200, API_RESPONSE_WORDPRESS_PLATFORM );
		mockApi()
			.get( '/wpcom/v2/site-profiler/hosting-provider/example.com' )
			.reply( 200, { hosting_provider: { slug: 'unknown' } } );

		await user.clear( getInput() );
		await user.type( getInput(), 'https://example.com' );
		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );
		await waitFor( () => expect( submit ).toHaveBeenCalled() );

		unmount();
		render( {}, { initialEntry: '/some-path?from=https://previous-target.example.com' } );

		expect( getInput() ).toHaveValue( 'https://example.com' );
	} );

	it( 'sends again the same value set on the url', async () => {
		const submit = vi.fn();
		render(
			{ navigation: { submit } },
			{ initialEntry: '/some-path?from=https://existent-site.com' }
		);

		mockApi()
			.get( '/wpcom/v2/imports/analyze-url' )
			.query( { site_url: 'https://existent-site.com' } )
			.reply( 200, API_RESPONSE_WITH_OTHER_PLATFORM );

		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );
		await waitFor( () =>
			expect( submit ).toHaveBeenCalledWith( expect.objectContaining( { platform: 'unknown' } ) )
		);
	} );

	it( 'shows the source placeholder without a hosting pitch', () => {
		const submit = vi.fn();
		render( { navigation: { submit } } );

		expect( getInput() ).toHaveAttribute( 'placeholder', 'your-existing-site.com' );
		expect( screen.queryByText( /Why should you host with us/ ) ).not.toBeInTheDocument();
		expect( screen.queryByText( /Blazing fast speeds/ ) ).not.toBeInTheDocument();
	} );

	it( 'links the logo to the homepage as its way out, without a Back button', () => {
		render(
			{
				navigation: {
					goBack: vi.fn(),
					submit: vi.fn(),
				},
			},
			{ initialEntry: '/some-path?ref=goals' }
		);

		expect( screen.getByRole( 'link', { name: 'WordPress.com home' } ) ).toHaveAttribute(
			'href',
			'https://wordpress.com/'
		);
		expect( screen.queryByRole( 'button', { name: /Back/ } ) ).not.toBeInTheDocument();
		expect( screen.queryByRole( 'button', { name: 'Change address' } ) ).not.toBeInTheDocument();
	} );

	describe( 'checking the source', () => {
		const mockAnalysis = ( body: object, status = 200, url = 'https://example.com' ) =>
			mockApi()
				.get( '/wpcom/v2/imports/analyze-url' )
				.query( { site_url: url } )
				.reply( status, body );
		const mockHost = ( status = 200 ) =>
			mockApi()
				.get( '/wpcom/v2/site-profiler/hosting-provider/example.com' )
				.reply( status, { hosting_provider: { slug: 'bluehost' } } );
		const checkSite = async ( url = 'https://example.com' ) => {
			await user.type( getInput(), url );
			await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );
		};

		it( 'rejects known destination addresses and lets the user correct the source', async () => {
			const submit = vi.fn();
			renderStep(
				<SiteMigrationIdentify
					{ ...mockStepProps( { navigation: { submit } } ) }
					destinationSiteUrls={ [
						'destination.wordpress.com',
						'https://custom.example.com',
						'https://default.wpcomstaging.com',
					] }
				/>,
				{ initialEntry: '/some-path?manualPlatform=wordpress' }
			);
			const analysis = mockApi()
				.get( '/wpcom/v2/imports/analyze-url' )
				.query( true )
				.reply( 200, API_RESPONSE_WORDPRESS_PLATFORM );
			mockHost();
			for ( const url of [
				'http://WWW.DESTINATION.WORDPRESS.COM/a-page?example=1',
				'custom.example.com/',
				'https://default.wpcomstaging.com/',
			] ) {
				await user.clear( getInput() );
				await checkSite( url );
				expect( screen.getByRole( 'alert' ) ).toHaveTextContent(
					'This is your destination site. Enter the address of the site you want to migrate from.'
				);
				expect( getInput() ).not.toHaveAttribute( 'readonly' );
				await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );
			}
			await act( async () => {
				vi.advanceTimersByTime( 2000 );
				await realTick();
			} );
			expect( analysis.isDone() ).toBe( false );
			expect( submit ).not.toHaveBeenCalled();
			await user.clear( getInput() );
			expect( screen.queryByRole( 'alert' ) ).not.toBeInTheDocument();
			await checkSite();
			await waitFor( () =>
				expect( submit ).toHaveBeenCalledWith(
					expect.objectContaining( { action: 'continue', from: 'https://example.com' } )
				)
			);
		} );

		it( 'blocks the destination when checking on arrival or opening the platform list', async () => {
			const submit = vi.fn();
			renderStep(
				<SiteMigrationIdentify
					{ ...mockStepProps( { navigation: { submit } } ) }
					checkOnArrival
					destinationSiteUrls={ [ 'example.com' ] }
				/>,
				{ initialEntry: '/some-path?from=https://example.com&start=true' }
			);
			expect( screen.getByRole( 'alert' ) ).toBeVisible();
			await user.click( screen.getByRole( 'button', { name: /pick your current platform/ } ) );
			expect( submit ).not.toHaveBeenCalled();
		} );

		it( 'changes the address during a check without leaving the step', async () => {
			const goBack = vi.fn();
			const submit = vi.fn();
			render( { navigation: { goBack, submit } } );
			const analysis = mockApi()
				.get( '/wpcom/v2/imports/analyze-url' )
				.query( { site_url: 'https://example.com' } )
				.reply( 200, () => new Promise( () => {} ) );
			await checkSite();
			await waitFor( () => expect( analysis.isDone() ).toBe( true ) );

			await user.click( screen.getByRole( 'button', { name: 'Change address' } ) );

			expect( getInput() ).not.toHaveAttribute( 'readonly' );
			expect( getInput() ).toHaveValue( 'https://example.com' );
			expect( getInput() ).toHaveFocus();
			expect( goBack ).not.toHaveBeenCalled();
			expect( submit ).not.toHaveBeenCalled();
		} );

		it( 'keeps the platform list available on the simplified address screen', async () => {
			const submit = vi.fn();
			render( { navigation: { submit } } );
			expect( screen.getByRole( 'button', { name: 'Continue' } ) ).toBeVisible();
			expect( screen.queryByText( /Why should you host with us/ ) ).not.toBeInTheDocument();
			expect(
				screen.queryByRole( 'button', { name: /Only have a backup file/ } )
			).not.toBeInTheDocument();
			await user.click( screen.getByRole( 'button', { name: /pick your current platform/ } ) );
			expect( submit ).toHaveBeenCalledWith( { action: 'skip_platform_identification' } );
		} );

		it.each( [ '', 'https://example.com' ] )(
			'leaves the address "%s" editable without analyzing until Continue',
			async ( from ) => {
				const submit = vi.fn();
				const analysis = mockAnalysis( API_RESPONSE_WORDPRESS_PLATFORM );
				const host = mockHost();
				render(
					{ navigation: { submit } },
					{
						initialEntry: `/some-path?from=${ encodeURIComponent( from ) }&start=&platform=unknown`,
					}
				);
				await act( async () => {
					vi.advanceTimersByTime( 3000 );
					await realTick();
				} );
				expect( getInput() ).toHaveValue( from );
				expect( getInput() ).not.toHaveAttribute( 'readonly' );
				expect( analysis.isDone() ).toBe( false );
				expect( host.isDone() ).toBe( false );
				expect( submit ).not.toHaveBeenCalled();
				await user.clear( getInput() );
				await checkSite();
				await waitFor( () =>
					expect( submit ).toHaveBeenCalledWith(
						expect.objectContaining( { action: 'continue', platform: 'wordpress' } )
					)
				);
			}
		);

		it.each( [
			[ '', false ],
			[ 'https://manual.example.com', true ],
		] as const )(
			'checks hosting without overriding manual WordPress selection (prefill: "%s", WordPress.com: %s)',
			async ( from, isWpcom ) => {
				const submit = vi.fn();
				const analysis = mockAnalysis(
					{
						...API_RESPONSE_WORDPRESS_PLATFORM,
						url: 'https://manual.example.com',
						platform: 'squarespace',
						static_site_importable: true,
						platform_data: { is_wpcom: isWpcom },
					},
					200,
					from || 'manual.example.com'
				);
				mockApi()
					.get( '/wpcom/v2/site-profiler/hosting-provider/manual.example.com' )
					.reply( 200, { hosting_provider: { slug: 'bluehost' } } );
				render(
					{ navigation: { submit } },
					{
						initialEntry: `/some-path?from=${ encodeURIComponent( from ) }&manualPlatform=wordpress`,
					}
				);

				expect(
					screen.getByRole( 'heading', { name: "Let's find your WordPress site" } )
				).toBeVisible();
				expect(
					screen.getByRole( 'button', { name: 'select another platform from the list' } )
				).toBeVisible();
				expect( getInput() ).toHaveValue( from );
				expect( submit ).not.toHaveBeenCalled();
				if ( ! from ) {
					await user.type( getInput(), 'manual.example.com' );
				}
				await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );

				await waitFor( () =>
					expect( submit ).toHaveBeenCalledWith( {
						action: 'continue',
						platform: 'wordpress',
						from: 'https://manual.example.com',
						host: 'bluehost',
						...( isWpcom ? { isWpcom: true } : {} ),
					} )
				);
				expect( analysis.isDone() ).toBe( true );
			}
		);

		it.each( [
			[ 200, { ...API_RESPONSE_WORDPRESS_PLATFORM, site_health: 'unreachable' } ],
			[ 500, { code: 'http_request_failed', data: { site_health: 'unreachable' } } ],
		] )(
			'preserves manual WordPress selection when checking fails (%s)',
			async ( status, response ) => {
				const submit = vi.fn();
				render(
					{ navigation: { submit } },
					{ initialEntry: '/some-path?manualPlatform=wordpress' }
				);
				mockAnalysis( response, status );
				if ( status === 200 ) {
					mockHost();
				}
				await checkSite();
				await waitFor( () =>
					expect( submit ).toHaveBeenCalledWith(
						expect.objectContaining( {
							action: 'continue',
							platform: 'wordpress',
							from: 'https://example.com',
						} )
					)
				);
			}
		);

		it( 'lets users change their selected platform while keeping the address', async () => {
			const submit = vi.fn();
			render(
				{ navigation: { submit } },
				{ initialEntry: '/some-path?from=https://example.com&manualPlatform=wordpress' }
			);

			await user.click(
				screen.getByRole( 'button', { name: 'select another platform from the list' } )
			);

			expect( submit ).toHaveBeenCalledWith( {
				action: 'skip_platform_identification',
				from: 'https://example.com',
			} );
		} );

		it( 'preserves the current address when opening the platform list before checking', async () => {
			const submit = vi.fn();
			render(
				{ navigation: { submit } },
				{ initialEntry: '/some-path?from=https://old.example.com' }
			);
			const platformLink = screen.getByRole( 'button', { name: /pick your current platform/ } );
			await user.click( platformLink );
			expect( submit ).toHaveBeenLastCalledWith( {
				action: 'skip_platform_identification',
				from: 'https://old.example.com',
			} );
			await user.clear( getInput() );
			await user.type( getInput(), 'new.example.com' );
			await user.click( platformLink );
			expect( submit ).toHaveBeenLastCalledWith( {
				action: 'skip_platform_identification',
				from: 'https://new.example.com',
			} );
		} );

		it( 'keeps an unchecked edit after choosing WordPress from the platform list', async () => {
			const submit = vi.fn();
			mockFlowState.set( 'migrationSourceUrl', 'first.example.com' );
			const { unmount } = render(
				{ navigation: { submit } },
				{ initialEntry: '/some-path?from=https://first.example.com' }
			);
			expect( getInput() ).toHaveValue( 'first.example.com' );

			await user.clear( getInput() );
			await user.type( getInput(), 'second.example.com' );
			await user.click( screen.getByRole( 'button', { name: /pick your current platform/ } ) );
			expect( submit ).toHaveBeenLastCalledWith( {
				action: 'skip_platform_identification',
				from: 'https://second.example.com',
			} );
			unmount();

			// Selecting WordPress in the list returns here with the edited address in `from`.
			render(
				{ navigation: { submit } },
				{ initialEntry: '/some-path?from=https://second.example.com&manualPlatform=wordpress' }
			);
			expect( getInput() ).toHaveValue( 'second.example.com' );
		} );

		it( 'stays empty after clearing the field and choosing WordPress from the platform list', async () => {
			const submit = vi.fn();
			mockFlowState.set( 'migrationSourceUrl', 'first.example.com' );
			const { unmount } = render(
				{ navigation: { submit } },
				{ initialEntry: '/some-path?from=https://first.example.com' }
			);
			expect( getInput() ).toHaveValue( 'first.example.com' );

			await user.clear( getInput() );
			await user.click( screen.getByRole( 'button', { name: /pick your current platform/ } ) );
			expect( submit ).toHaveBeenLastCalledWith( { action: 'skip_platform_identification' } );
			unmount();

			// Selecting WordPress in the list returns here without an address in `from`.
			render( { navigation: { submit } }, { initialEntry: '/some-path?manualPlatform=wordpress' } );
			expect( getInput() ).toHaveValue( '' );
		} );

		it( 'edits the supplied address and waits for platform and hosting checks before continuing', async () => {
			const submit = vi.fn();
			render(
				{ navigation: { submit } },
				{ initialEntry: '/some-path?from=https://old.example.com' }
			);
			expect( getInput() ).toHaveValue( 'https://old.example.com' );
			let completePlatform: ( () => void ) | undefined;
			let completeHost: ( () => void ) | undefined;
			mockApi()
				.get( '/wpcom/v2/imports/analyze-url' )
				.query( { site_url: 'example.com' } )
				.reply(
					200,
					() =>
						new Promise( ( resolve ) => {
							completePlatform = () => resolve( API_RESPONSE_WORDPRESS_PLATFORM );
						} )
				);
			mockApi()
				.get( '/wpcom/v2/site-profiler/hosting-provider/example.com' )
				.reply(
					200,
					() =>
						new Promise( ( resolve ) => {
							completeHost = () => resolve( { hosting_provider: { slug: 'bluehost' } } );
						} )
				);
			await user.clear( getInput() );
			await user.type( getInput(), 'example.com{Enter}' );

			expect( screen.getByRole( 'heading', { name: "Let's find your site" } ) ).toBeVisible();
			expect( screen.queryByRole( 'progressbar' ) ).not.toBeInTheDocument();
			expect( screen.getByRole( 'status' ) ).toHaveTextContent( 'Checking your site' );
			expect( getInput() ).toBeVisible();
			expect( getInput() ).toHaveFocus();
			expect( getInput() ).toHaveAttribute( 'readonly' );
			const continueButton = screen.getByRole( 'button', { name: 'Continue' } );
			expect( continueButton ).toHaveClass( 'is-busy' );
			expect( continueButton ).toHaveAttribute( 'aria-disabled', 'true' );
			expect( continueButton ).toBeEnabled();
			await user.type( getInput(), 'another-site.com{Enter}' );
			expect( getInput() ).toHaveValue( 'example.com' );
			await user.click( continueButton );
			await user.click( screen.getByRole( 'button', { name: /pick your current platform/ } ) );
			expect( submit ).not.toHaveBeenCalled();
			await waitFor( () => expect( completePlatform ).toEqual( expect.any( Function ) ) );
			await act( async () => completePlatform?.() );
			await waitFor( () => expect( completeHost ).toEqual( expect.any( Function ) ) );
			expect( continueButton ).toHaveClass( 'is-busy' );
			expect( getInput() ).toHaveAttribute( 'readonly' );
			expect( submit ).not.toHaveBeenCalled();
			await act( async () => completeHost?.() );
			await waitFor( () =>
				expect( submit ).toHaveBeenCalledWith( {
					action: 'continue',
					from: 'https://example.com',
					platform: 'wordpress',
					host: 'bluehost',
				} )
			);
			expect( submit ).toHaveBeenCalledTimes( 1 );
		} );

		it( 'checks a handed-over address right away', async () => {
			const submit = vi.fn();
			mockAnalysis( API_RESPONSE_WORDPRESS_PLATFORM );
			mockHost();
			renderStep(
				<SiteMigrationIdentify { ...mockStepProps( { navigation: { submit } } ) } checkOnArrival />,
				{ initialEntry: '/some-path?from=https://example.com&start=true&platform=wordpress' }
			);

			expect( getInput() ).toBeVisible();
			expect( getInput() ).toHaveValue( 'https://example.com' );
			expect( getInput() ).toHaveAttribute( 'readonly' );
			expect( screen.getByRole( 'button', { name: 'Continue' } ) ).toHaveClass( 'is-busy' );
			await waitFor( () =>
				expect( submit ).toHaveBeenCalledWith( {
					action: 'continue',
					from: 'https://example.com',
					platform: 'wordpress',
					host: 'bluehost',
				} )
			);
		} );

		it( 'leaves a handed-over address in the form unless the flow asks for a check', () => {
			const submit = vi.fn();
			render(
				{ navigation: { submit } },
				{ initialEntry: '/some-path?from=https://example.com&start=true&platform=wordpress' }
			);

			expect( screen.getByRole( 'heading', { name: "Let's find your site" } ) ).toBeVisible();
			expect( getInput() ).toHaveValue( 'https://example.com' );
			expect( submit ).not.toHaveBeenCalled();
		} );

		it( 'keeps a quick check on screen for a moment before its outcome', async () => {
			const submit = vi.fn();
			const url = 'https://quick.example.com';
			const analysis = mockApi()
				.get( '/wpcom/v2/imports/analyze-url' )
				.query( { site_url: url } )
				.reply( 200, { ...API_RESPONSE_WORDPRESS_PLATFORM, url } );
			const host = mockApi()
				.get( '/wpcom/v2/site-profiler/hosting-provider/quick.example.com' )
				.reply( 200, { hosting_provider: { slug: 'bluehost' } } );
			render( { navigation: { submit } } );

			await checkSite( url );
			// Let both answers arrive without moving the clock, however long the machine takes.
			while ( ! ( analysis.isDone() && host.isDone() ) ) {
				await act( async () => {
					vi.advanceTimersByTime( 0 );
					await realTick();
				} );
			}
			// Then move the clock up to just short of the hold in small steps, with real ticks for the answers to land.
			for ( let elapsed = 0; elapsed < 1400; elapsed += 50 ) {
				await act( async () => {
					vi.advanceTimersByTime( 50 );
					for ( let tick = 0; tick < 10; tick++ ) {
						await realTick();
					}
				} );
			}

			expect( screen.getByRole( 'button', { name: 'Continue' } ) ).toHaveClass( 'is-busy' );
			expect( submit ).not.toHaveBeenCalled();

			await act( async () => vi.advanceTimersByTime( 100 ) );
			await waitFor( () =>
				expect( submit ).toHaveBeenCalledWith( expect.objectContaining( { from: url } ) )
			);
		} );

		it( 'shows the form for an invalid landing page address', () => {
			const submit = vi.fn();
			renderStep(
				<SiteMigrationIdentify { ...mockStepProps( { navigation: { submit } } ) } checkOnArrival />,
				{ initialEntry: '/some-path?from=not%20a%20url&start=true' }
			);

			expect( screen.getByRole( 'heading', { name: "Let's find your site" } ) ).toBeVisible();
			expect( getInput() ).toHaveValue( 'not a url' );
			expect( submit ).not.toHaveBeenCalled();
		} );

		it( 'asks for the site address instead of checking a WordPress.com page', async () => {
			const submit = vi.fn();
			const analysis = mockAnalysis( { platform: 'unknown' }, 200, 'wordpress.com/log-in' );
			render( { navigation: { submit } } );

			await checkSite( 'wordpress.com/log-in' );

			expect( screen.getByText( /WordPress\.com page, not your site/ ) ).toBeVisible();
			expect( getInput() ).not.toHaveAttribute( 'readonly' );
			expect( screen.getByRole( 'button', { name: 'Continue' } ) ).not.toHaveClass( 'is-busy' );
			await act( async () => {
				vi.advanceTimersByTime( 2000 );
				await realTick();
			} );
			expect( submit ).not.toHaveBeenCalled();
			expect( analysis.isDone() ).toBe( false );
		} );

		it( 'explains a handed-over WordPress.com page without checking it', async () => {
			const submit = vi.fn();
			const analysis = mockAnalysis(
				{ platform: 'unknown' },
				200,
				'https://wordpress.com/home/example.com'
			);
			renderStep(
				<SiteMigrationIdentify { ...mockStepProps( { navigation: { submit } } ) } checkOnArrival />,
				{
					initialEntry: `/some-path?from=${ encodeURIComponent(
						'https://wordpress.com/home/example.com'
					) }&start=true`,
				}
			);

			expect( screen.getByRole( 'heading', { name: "Let's find your site" } ) ).toBeVisible();
			expect( getInput() ).toHaveValue( 'https://wordpress.com/home/example.com' );
			expect( getInput() ).not.toHaveAttribute( 'readonly' );
			expect( screen.getByRole( 'button', { name: 'Continue' } ) ).not.toHaveClass( 'is-busy' );
			expect( screen.getByText( /WordPress\.com page, not your site/ ) ).toBeVisible();
			await act( async () => {
				vi.advanceTimersByTime( 2000 );
				await realTick();
			} );
			expect( submit ).not.toHaveBeenCalled();
			expect( analysis.isDone() ).toBe( false );
		} );

		it( 'does not continue a hand-picked WordPress source that is a WordPress.com page', async () => {
			const submit = vi.fn();
			render(
				{ navigation: { submit } },
				{ initialEntry: '/some-path?from=wordpress.com%2Flog-in&manualPlatform=wordpress' }
			);

			await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );

			expect( screen.getByText( /WordPress\.com page, not your site/ ) ).toBeVisible();
			expect( submit ).not.toHaveBeenCalled();
		} );

		it( 'explains generic analysis failures and allows retrying the same address', async () => {
			const submit = vi.fn();
			render( { navigation: { submit } }, { initialEntry: '/some-path?hide_importer_link=true' } );
			mockAnalysis( {}, 500 );
			await checkSite();
			expect( await screen.findByRole( 'alert' ) ).toHaveTextContent(
				'We couldn’t check your site. Try again.'
			);
			expect( screen.getByRole( 'button', { name: /pick your current platform/ } ) ).toBeVisible();
			expect( getInput() ).toBeVisible();
			expect( getInput() ).toHaveValue( 'https://example.com' );
			expect( getInput() ).not.toHaveAttribute( 'readonly' );
			expect( screen.getByRole( 'button', { name: 'Continue' } ) ).toHaveAttribute(
				'aria-disabled',
				'false'
			);
			expect( screen.getByRole( 'status' ) ).toBeEmptyDOMElement();
			expect( submit ).not.toHaveBeenCalled();

			mockAnalysis( API_RESPONSE_WORDPRESS_PLATFORM );
			mockHost();
			await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );
			await waitFor( () =>
				expect( submit ).toHaveBeenCalledWith(
					expect.objectContaining( { from: 'https://example.com', host: 'bluehost' } )
				)
			);
			expect( screen.queryByRole( 'alert' ) ).not.toBeInTheDocument();
		} );

		it.each( [
			{ status: 200, body: { ...API_RESPONSE_WORDPRESS_PLATFORM, site_health: 'unreachable' } },
			{ status: 200, body: { ...API_RESPONSE_WORDPRESS_PLATFORM, site_health: 'blocked' } },
			{ status: 200, body: { ...API_RESPONSE_WITH_OTHER_PLATFORM, site_health: 'blocked' } },
			{ status: 200, body: { ...API_RESPONSE_WITH_OTHER_PLATFORM, site_health: 'not_found' } },
			{ status: 500, body: { code: 'http_request_failed' } },
			{ status: 400, body: { code: 'rest_invalid_param' } },
		] )( 'shows the unreachable outcome for %j', async ( { status, body } ) => {
			const submit = vi.fn();
			render( { navigation: { submit } } );
			mockAnalysis( body, status );
			await checkSite();
			expect(
				await screen.findByRole( 'heading', { name: 'We couldn’t reach your site' } )
			).toBeVisible();
			expect( screen.getByText( 'Couldn’t connect', { selector: 'span' } ) ).toBeVisible();
			expect( screen.getByRole( 'button', { name: 'Try again' } ) ).toBeEnabled();
			expect( screen.getByRole( 'button', { name: /pick your current platform/ } ) ).toBeEnabled();
			expect( getInput() ).not.toBeVisible();
			expect( submit ).not.toHaveBeenCalled();
		} );

		it( 'continues a WordPress source whose homepage is a 404', async () => {
			const submit = vi.fn();
			render( { navigation: { submit } } );
			mockAnalysis( { ...API_RESPONSE_WORDPRESS_PLATFORM, site_health: 'not_found' } );
			mockHost();
			await checkSite();
			await waitFor( () =>
				expect( submit ).toHaveBeenCalledWith(
					expect.objectContaining( { from: 'https://example.com', platform: 'wordpress' } )
				)
			);
		} );

		it( 'continues HTTP WordPress sources, since the migration can reach them without TLS', async () => {
			const submit = vi.fn();
			render( { navigation: { submit } } );
			mockAnalysis(
				{ ...API_RESPONSE_WORDPRESS_PLATFORM, url: 'http://example.com/', site_health: 'ok' },
				200,
				'http://example.com'
			);
			mockHost();
			await checkSite( 'http://example.com' );
			await waitFor( () =>
				expect( submit ).toHaveBeenCalledWith( {
					action: 'continue',
					from: 'http://example.com/',
					platform: 'wordpress',
					host: 'bluehost',
				} )
			);
		} );

		it( 'retains the failed address when opening the platform list', async () => {
			const submit = vi.fn();
			render( { navigation: { submit } } );
			mockAnalysis( { code: 'http_request_failed' }, 500, 'example.com' );
			await checkSite( 'example.com' );
			await screen.findByRole( 'heading', { name: 'We couldn’t reach your site' } );
			expect( submit ).not.toHaveBeenCalled();
			await user.click( screen.getByRole( 'button', { name: /pick your current platform/ } ) );
			expect( submit ).toHaveBeenCalledTimes( 1 );
			expect( submit ).toHaveBeenCalledWith( {
				action: 'skip_platform_identification',
				from: 'https://example.com',
			} );
		} );

		it( 'does not complete or reopen an outcome when Change address cancels a retry', async () => {
			const submit = vi.fn();
			render( { navigation: { submit } } );
			mockAnalysis( { code: 'http_request_failed' }, 500 );
			await checkSite();
			await screen.findByRole( 'heading', { name: 'We couldn’t reach your site' } );
			let completeRetry: ( () => void ) | undefined;
			mockApi()
				.get( '/wpcom/v2/imports/analyze-url' )
				.query( { site_url: 'https://example.com' } )
				.reply(
					200,
					() =>
						new Promise( ( resolve ) => {
							completeRetry = () => resolve( API_RESPONSE_WORDPRESS_PLATFORM );
						} )
				);
			await user.click( screen.getByRole( 'button', { name: 'Try again' } ) );
			expect( screen.getByRole( 'button', { name: 'Continue' } ) ).toHaveClass( 'is-busy' );
			await waitFor( () => expect( completeRetry ).toEqual( expect.any( Function ) ) );
			await user.click( screen.getByRole( 'button', { name: 'Change address' } ) );
			await act( async () => completeRetry?.() );
			expect( getInput() ).toBeVisible();
			expect( getInput() ).toHaveValue( 'https://example.com' );
			expect( getInput() ).not.toHaveAttribute( 'readonly' );
			expect( getInput() ).toHaveFocus();
			expect( submit ).not.toHaveBeenCalled();
		} );

		it( 'continues without the hosting provider when its lookup takes too long', async () => {
			const submit = vi.fn();
			render( { navigation: { submit } } );
			mockAnalysis( { ...API_RESPONSE_WORDPRESS_PLATFORM, site_health: 'ok' } );
			// Never answers.
			const host = mockApi()
				.get( '/wpcom/v2/site-profiler/hosting-provider/example.com' )
				.reply( 200, () => new Promise( () => {} ) );
			await checkSite();
			await waitFor( () => expect( host.isDone() ).toBe( true ) );
			expect( submit ).not.toHaveBeenCalled();

			await act( async () => vi.advanceTimersByTime( 5000 ) );
			await waitFor( () =>
				expect( submit ).toHaveBeenCalledWith(
					expect.objectContaining( { from: 'https://example.com', host: undefined } )
				)
			);
		} );

		it( 'continues a healthy source when only the hosting check fails', async () => {
			const submit = vi.fn();
			render( { navigation: { submit } } );
			mockAnalysis( { ...API_RESPONSE_WORDPRESS_PLATFORM, site_health: 'ok' } );
			mockHost( 500 );
			await checkSite();
			await waitFor( () =>
				expect( submit ).toHaveBeenCalledWith(
					expect.objectContaining( { from: 'https://example.com', host: undefined } )
				)
			);
			expect(
				screen.queryByRole( 'heading', { name: 'We couldn’t reach your site' } )
			).not.toBeInTheDocument();
		} );

		it( 'passes the WordPress.com detection result to avoid offering a full-site copy', async () => {
			const submit = vi.fn();
			render( { navigation: { submit } } );
			mockAnalysis( {
				...API_RESPONSE_WORDPRESS_PLATFORM,
				platform_data: { is_wpcom: true, is_wpengine: false, is_pressable: false },
			} );
			mockApi()
				.get( '/wpcom/v2/site-profiler/hosting-provider/example.com' )
				.reply( 200, { hosting_provider: { slug: 'automattic' } } );
			await checkSite();
			await waitFor( () =>
				expect( submit ).toHaveBeenCalledWith( expect.objectContaining( { isWpcom: true } ) )
			);
		} );
	} );

	it( 'keeps HTTP continuation for a blocked non-WordPress source', async () => {
		const platform = 'squarespace';
		const submit = vi.fn();
		render( { navigation: { submit } } );
		mockApi()
			.get( '/wpcom/v2/imports/analyze-url' )
			.query( { site_url: 'http://example.com' } )
			.reply( 200, {
				...API_RESPONSE_WORDPRESS_PLATFORM,
				url: 'http://example.com/',
				platform,
				site_health: 'blocked',
			} );
		mockApi()
			.get( '/wpcom/v2/site-profiler/hosting-provider/example.com' )
			.reply( 200, { hosting_provider: { slug: 'bluehost' } } );
		await user.type( getInput(), 'http://example.com' );
		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );
		await waitFor( () =>
			expect( submit ).toHaveBeenCalledWith(
				expect.objectContaining( { from: 'http://example.com/', platform } )
			)
		);
	} );

	it( 'hides the back button and link by default', async () => {
		render(
			{
				navigation: {
					goBack: undefined,
					submit: vi.fn(),
				},
			},
			{ initialEntry: '/some-path' }
		);

		expect( screen.queryByRole( 'button', { name: /Back/ } ) ).not.toBeInTheDocument();
		expect( screen.queryByRole( 'link', { name: /Back/ } ) ).not.toBeInTheDocument();
	} );
} );
