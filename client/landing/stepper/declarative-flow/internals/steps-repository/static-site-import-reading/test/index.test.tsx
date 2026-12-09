/**
 * @vitest-environment jsdom
 */
import { screen, waitFor } from '@testing-library/react';
import nock from 'nock';
import { MemoryRouter } from 'react-router';
import { vi } from 'vitest';
import { markImportConfirmed } from 'calypso/landing/stepper/declarative-flow/flows/static-site-import-flow/helpers';
import { startWowFunnelSite } from 'calypso/landing/stepper/utils/wow-funnel-site';
import { recordSignupComplete } from 'calypso/lib/analytics/signup';
import {
	getSignupCompleteFlowName,
	setSignupCompleteFlowName,
	setSignupIsNewUser,
} from 'calypso/signup/storageUtils';
import documentHeadReducer from 'calypso/state/document-head/reducer';
import uiReducer from 'calypso/state/ui/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import StaticSiteImportReading from '..';
import { mockStepProps } from '../../test/helpers';

const mockApi = () => nock( 'https://public-api.wordpress.com:443' );
const sessionResponse = { session_id: 'abc123', state: 'capture_queued' };
const continueWithSession = { action: 'continue', importSessionId: 'abc123' };

vi.mock( 'calypso/lib/analytics/signup', async () => ( {
	...( await vi.importActual< typeof import( 'calypso/lib/analytics/signup' ) >(
		'calypso/lib/analytics/signup'
	) ),
	recordSignupComplete: vi.fn(),
} ) );
vi.mock( 'calypso/landing/stepper/utils/wow-funnel-site', () => ( {
	startWowFunnelSite: vi.fn(),
} ) );
vi.mock( 'calypso/landing/stepper/hooks/use-site-data', () => ( {
	useSiteData: () => ( {
		siteSlug: 'destination.example.com',
		site: { plan: { product_slug: 'business-bundle' } },
	} ),
} ) );

const render = (
	query: string,
	{
		afterCheckout = true,
		siteId = '123',
		props = {},
	}: { afterCheckout?: boolean; siteId?: string; props?: Record< string, unknown > } = {}
) => {
	const url = `/setup/static-site-import-reading?${ query }${ siteId ? `&siteId=${ siteId }` : '' }`;
	if ( afterCheckout ) {
		setSignupCompleteFlowName( 'static-site-import' );
	}
	const submit = vi.fn();
	renderWithProvider(
		<MemoryRouter basename="/setup" initialEntries={ [ url ] }>
			<StaticSiteImportReading
				{ ...mockStepProps( { navigation: { submit }, stepName: 'static-site-import-reading' } ) }
				{ ...props }
			/>
		</MemoryRouter>,
		{
			reducers: { documentHead: documentHeadReducer, ui: uiReducer },
			initialState: { currentUser: { id: 7 } },
		}
	);
	return submit;
};

describe( 'StaticSiteImportReading', () => {
	beforeAll( () => nock.disableNetConnect() );

	beforeEach( () => {
		nock.cleanAll();
		vi.clearAllMocks();
		window.localStorage.clear();
		window.sessionStorage.clear();
	} );

	it.each( [
		'from=busybearscleaning.com',
		'from=busybearscleaning.com&newSite=1',
		'from=busybearscleaning.com&importSessionId=abc123',
	] )( 'starts an import this tab confirmed for the destination (%s)', async ( query ) => {
		const createSession = mockApi()
			.post( '/wpcom/v2/static-site-import-session' )
			.query( true )
			.reply( 200, sessionResponse );
		markImportConfirmed( { from: 'busybearscleaning.com', siteId: 123 } );
		const submit = render( query, { afterCheckout: false } );

		await waitFor( () => expect( submit ).toHaveBeenCalledWith( continueWithSession ) );
		expect( createSession.isDone() ).toBe( ! query.includes( 'importSessionId' ) );
		expect( recordSignupComplete ).not.toHaveBeenCalled();
		// A reload has to confirm again.
		expect( window.sessionStorage.getItem( 'static-site-import-confirmed' ) ).toBeNull();
	} );

	it.each( [
		[ 'unconfirmed', () => {} ],
		[
			'confirmed for another destination',
			() => markImportConfirmed( { from: 'busybearscleaning.com', siteId: 7 } ),
		],
	] )(
		'asks for the confirmation before importing into an existing site, %s',
		async ( _, setUp ) => {
			const createSession = mockApi()
				.post( '/wpcom/v2/static-site-import-session' )
				.query( true )
				.reply( 200, sessionResponse );
			setUp();
			const submit = render( 'from=busybearscleaning.com&importSessionId=abc123', {
				afterCheckout: false,
			} );

			await waitFor( () => expect( submit ).toHaveBeenCalledWith( { action: 'confirm' } ) );
			expect( submit ).toHaveBeenCalledTimes( 1 );
			expect( createSession.isDone() ).toBe( false );
		}
	);

	it( 'starts a session for the HTTPS source URL after checkout for an existing site', async () => {
		let postedBody: Record< string, unknown > = {};
		mockApi()
			.post( '/wpcom/v2/static-site-import-session', ( body ) => {
				postedBody = body;
				return true;
			} )
			.query( true )
			.reply( 200, sessionResponse );

		const submit = render( 'from=busybearscleaning.com&platform=wix' );

		await waitFor( () => expect( submit ).toHaveBeenCalledWith( continueWithSession ) );
		expect( postedBody ).toEqual( { source_url: 'https://busybearscleaning.com' } );
		expect( getSignupCompleteFlowName() ).toBeNull();
		expect( recordSignupComplete ).not.toHaveBeenCalled();
	} );

	it( 'keeps an HTTP source URL as HTTP', async () => {
		let postedBody: Record< string, unknown > = {};
		mockApi()
			.post( '/wpcom/v2/static-site-import-session', ( body ) => {
				postedBody = body;
				return true;
			} )
			.query( true )
			.reply( 200, sessionResponse );

		const submit = render( 'from=http://busybearscleaning.com&platform=wix' );

		await waitFor( () => expect( submit ).toHaveBeenCalledWith( continueWithSession ) );
		expect( postedBody ).toEqual( { source_url: 'http://busybearscleaning.com' } );
	} );

	it( 'records the signup and applies the flow’s site settings to a site checkout created', async () => {
		setSignupIsNewUser( 7 );
		const expectedSettings = { blogname: 'My Site', blog_public: 0, wpcom_public_coming_soon: 1 };
		mockApi().post( '/rest/v1.4/sites/123/settings', expectedSettings ).reply( 200, {} );
		mockApi()
			.post( '/wpcom/v2/sites/123/site-intent', { site_intent: 'site-migration' } )
			.reply( 200, {} );
		mockApi()
			.post( '/wpcom/v2/static-site-import-session' )
			.query( true )
			.reply( 200, sessionResponse );

		const submit = render( 'newSite=1&from=busybearscleaning.com' );

		await waitFor( () => expect( submit ).toHaveBeenCalledWith( continueWithSession ) );
		expect( nock.pendingMocks() ).toHaveLength( 0 );
		expect( recordSignupComplete ).toHaveBeenCalledWith(
			expect.objectContaining( {
				flow: 'static-site-import',
				siteId: 123,
				isNewUser: true,
				planProductSlug: 'business-bundle',
			} ),
			true
		);
	} );

	it( 'records the signup only once for a site checkout created', async () => {
		mockApi().post( '/rest/v1.4/sites/123/settings' ).reply( 200, {} );
		mockApi().post( '/wpcom/v2/sites/123/site-intent' ).reply( 200, {} );

		const submit = render( 'newSite=1&importSessionId=abc123' );
		await waitFor( () => expect( submit ).toHaveBeenCalledWith( continueWithSession ) );
		const reloadSubmit = render( 'newSite=1&importSessionId=abc123', { afterCheckout: false } );

		// The checkout return is spent, so a reload asks for the confirmation.
		await waitFor( () => expect( reloadSubmit ).toHaveBeenCalledWith( { action: 'confirm' } ) );
		expect( recordSignupComplete ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'continues the import when applying site settings fails', async () => {
		mockApi().post( '/rest/v1.4/sites/123/settings' ).reply( 500 );
		mockApi().post( '/wpcom/v2/sites/123/site-intent' ).reply( 500 );

		const submit = render( 'newSite=1&from=busybearscleaning.com&importSessionId=abc123' );

		await waitFor( () => expect( submit ).toHaveBeenCalledWith( continueWithSession ) );
		expect( getSignupCompleteFlowName() ).toBeNull();
	} );

	it.each( [
		[ 404, 'static_site_import_disabled', 'unavailable' ],
		[ 409, 'static_site_import_source_is_wordpress', 'migrate' ],
	] )( 'answers a %d %s error with %s', async ( status, code, action ) => {
		mockApi()
			.post( '/wpcom/v2/static-site-import-session' )
			.query( true )
			.reply( status, { code, message: code } );

		const submit = render( 'from=busybearscleaning.com' );

		await waitFor( () => expect( submit ).toHaveBeenCalledWith( { action } ) );
	} );

	it( 'stops at a refused source instead of offering another route', async () => {
		mockApi().post( '/wpcom/v2/static-site-import-session' ).query( true ).reply( 403, {
			code: 'static_site_import_source_refused',
			message: 'This site cannot be imported.',
		} );

		const submit = render( 'from=busybearscleaning.com' );

		expect( await screen.findByText( 'We can’t import this site' ) ).toBeVisible();
		expect( screen.getByRole( 'button', { name: 'Get help' } ) ).toBeVisible();
		expect( screen.getByRole( 'link', { name: 'Go to your site' } ) ).toHaveAttribute(
			'href',
			expect.stringContaining( '/sites/destination.example.com' )
		);
		expect( submit ).not.toHaveBeenCalled();
	} );

	describe( 'after leaving checkout', () => {
		it.each( [
			{
				name: 'builds a preview site for the session and continues to it',
				preview: () =>
					Promise.resolve( {
						funnelSlug: 'preview',
						funnelKey: 'preview',
						blogId: 456,
						siteSlug: 'preview.wpcomstaging.com',
					} ),
				expected: {
					...continueWithSession,
					previewSiteId: 456,
					previewSiteSlug: 'preview.wpcomstaging.com',
					sourceUrl: 'https://busybearscleaning.com',
				},
			},
			{
				name: 'reports a preview the server would not build',
				preview: (): Promise< never > => Promise.reject( new Error( 'Not allowed.' ) ),
				expected: { action: 'preview_failed' },
			},
		] )( '$name', async ( { preview, expected } ) => {
			vi.mocked( startWowFunnelSite ).mockImplementation( preview );
			mockApi()
				.post( '/wpcom/v2/static-site-import-session' )
				.query( true )
				.reply( 200, sessionResponse );

			const submit = render( 'from=busybearscleaning.com&checkoutExit=1', {
				afterCheckout: false,
				siteId: '',
			} );

			await waitFor( () => expect( submit ).toHaveBeenCalledWith( expected ) );
			expect( startWowFunnelSite ).toHaveBeenCalledWith( {
				funnelSlug: 'preview',
				funnelArgs: { import_session_id: 'abc123' },
			} );
		} );
	} );

	it( 'picks up a move it started before instead of starting another', async () => {
		const startedImport = {
			action: 'continue',
			importSessionId: 'abc123',
			previewSiteId: 456,
			previewSiteSlug: 'preview.wpcomstaging.com',
			sourceUrl: 'https://busybearscleaning.com',
		};
		const createSession = mockApi()
			.post( '/wpcom/v2/static-site-import-session' )
			.query( true )
			.reply( 200, sessionResponse );
		const submit = render( 'from=busybearscleaning.com', {
			afterCheckout: false,
			siteId: '',
			props: { buildPreview: true, startedImport },
		} );

		await waitFor( () => expect( submit ).toHaveBeenCalledWith( startedImport ) );
		expect( createSession.isDone() ).toBe( false );
		expect( startWowFunnelSite ).not.toHaveBeenCalled();
	} );
} );
