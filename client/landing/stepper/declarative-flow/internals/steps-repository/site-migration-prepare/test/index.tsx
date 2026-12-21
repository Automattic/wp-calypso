/**
 * @vitest-environment jsdom
 */
import { createStaticSiteImportSession } from '@automattic/api-core';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { markMoveIntent } from 'calypso/landing/stepper/declarative-flow/migration/move-intent';
import { useSiteQuery } from 'calypso/landing/stepper/hooks/use-site';
import { createWowFunnelSite } from 'calypso/landing/stepper/utils/wow-funnel-site';
import { recordSignupComplete } from 'calypso/lib/analytics/signup';
import wpcom from 'calypso/lib/wp';
import {
	clearSignupCompleteFlowName,
	clearSignupDestinationCookie,
	getSignupCompleteFlowName,
} from 'calypso/signup/storageUtils';
import SiteMigrationPrepare from '..';
import { mockStepProps, renderStep } from '../../test/helpers';

vi.mock( '@automattic/api-core', async ( importOriginal ) => ( {
	...( await importOriginal< typeof import( '@automattic/api-core' ) >() ),
	createStaticSiteImportSession: vi.fn(),
} ) );
vi.mock( 'calypso/landing/stepper/hooks/use-site', () => ( { useSiteQuery: vi.fn() } ) );
vi.mock( 'calypso/landing/stepper/utils/wow-funnel-site', () => ( {
	createWowFunnelSite: vi.fn(),
} ) );
vi.mock( 'calypso/lib/wp', () =>
	( ( m ) => ( { ...m, default: m } ) )( { req: { post: vi.fn().mockResolvedValue( {} ) } } )
);
vi.mock( 'calypso/lib/analytics/signup', () => ( {
	recordSignupComplete: vi.fn(),
	SIGNUP_DOMAIN_ORIGIN: { NOT_SET: 'not-set' },
} ) );
vi.mock( 'calypso/signup/storageUtils', () => ( {
	clearSignupCompleteFlowName: vi.fn(),
	clearSignupDestinationCookie: vi.fn(),
	getSignupCompleteFlowName: vi.fn(),
	getSignupIsNewUserAndClear: vi.fn(),
} ) );

const flow = 'site-migration';
const from = 'https://example.com';
const site = { siteId: 456, siteSlug: 'new-site.wordpress.com' };
const continued = { action: 'wp-migration', ...site };
const staticMigration = { action: 'static-migration', ...site, importSessionId: 'abc123' };

const configureRequest = {
	path: `/sites/${ site.siteId }/wordpress-migration/configure`,
	apiNamespace: 'wpcom/v2',
	body: { source_url: from },
};

const configureCalls = () =>
	vi
		.mocked( wpcom.req.post )
		.mock.calls.filter(
			( call: unknown[] ) => ( call[ 0 ] as { path: string } ).path === configureRequest.path
		);

const apiError = ( status: number, code = 'failed' ) =>
	Object.assign( new Error( 'failed' ), { status, statusCode: status, error: code, code } );

describe( 'SiteMigrationPrepare', () => {
	const render = (
		query = `siteId=456&from=${ encodeURIComponent( from ) }&platform=wordpress`
	) => {
		const submit = vi.fn();
		renderStep( <SiteMigrationPrepare { ...mockStepProps( { navigation: { submit } } ) } />, {
			initialEntry: `/site-migration-prepare?${ query }`,
		} );
		return submit;
	};

	beforeEach( () => {
		vi.clearAllMocks();
		window.sessionStorage.clear();
		vi.mocked( wpcom.req.post ).mockResolvedValue( {} );
		vi.mocked( getSignupCompleteFlowName ).mockReturnValue( undefined );
		vi.mocked( useSiteQuery ).mockReturnValue( {
			data: { ID: 456, slug: site.siteSlug, plan: { product_slug: 'personal-bundle' } },
			isError: false,
		} as unknown as ReturnType< typeof useSiteQuery > );
	} );

	it( 'sets up the site checkout created for a new destination, recording the signup', async () => {
		vi.mocked( getSignupCompleteFlowName ).mockReturnValue( flow );
		markMoveIntent( { flow, from, destination: 'new' } );
		const submit = render();
		await waitFor( () => expect( submit ).toHaveBeenCalledWith( continued ) );
		expect( wpcom.req.post ).toHaveBeenCalledWith( configureRequest );
		expect( clearSignupCompleteFlowName ).toHaveBeenCalled();
		expect( clearSignupDestinationCookie ).toHaveBeenCalled();
		expect( recordSignupComplete ).toHaveBeenCalledWith(
			expect.objectContaining( {
				flow,
				siteId: 456,
				hasCartItems: true,
				planProductSlug: 'personal-bundle',
			} ),
			true
		);
		expect( wpcom.req.post ).toHaveBeenCalledWith(
			{ path: '/sites/456/site-intent', apiNamespace: 'wpcom/v2' },
			{},
			{ site_intent: 'site-migration' }
		);
		expect( submit ).toHaveBeenCalledTimes( 1 );
	} );

	it.each( [ undefined, flow ] )(
		'sets up an existing destination this tab committed to, without recording a signup (checkout: %s)',
		async ( checkoutFlow ) => {
			vi.mocked( getSignupCompleteFlowName ).mockReturnValue( checkoutFlow );
			markMoveIntent( { flow, from, destination: site.siteId } );
			const submit = render();
			await waitFor( () => expect( submit ).toHaveBeenCalledWith( continued ) );
			expect( wpcom.req.post ).toHaveBeenCalledWith( configureRequest );
			expect( wpcom.req.post ).toHaveBeenCalledTimes( 1 );
			expect( recordSignupComplete ).not.toHaveBeenCalled();
			// Checkout's markers route later purchases, so its return clears them.
			expect( clearSignupDestinationCookie ).toHaveBeenCalledTimes( checkoutFlow ? 1 : 0 );
		}
	);

	it.each( [
		[ 'no intent', () => {} ],
		[
			'an intent for another destination',
			() => markMoveIntent( { flow, from, destination: 789 } ),
		],
		[
			'a new site without a return from checkout',
			() => markMoveIntent( { flow, from, destination: 'new' } ),
		],
		[
			'a preview, for a URL naming a site',
			() => markMoveIntent( { flow, from, destination: 'preview' } ),
		],
	] )( 'asks to confirm the move again with %s', ( _, setUp ) => {
		setUp();
		const submit = render();
		expect( submit ).toHaveBeenCalledWith( { action: 'confirm', ...site } );
		expect( wpcom.req.post ).not.toHaveBeenCalled();
		expect( recordSignupComplete ).not.toHaveBeenCalled();
	} );

	describe( 'skipping plans for a preview', () => {
		const preview = { siteId: 789, siteSlug: 'preview.wordpress.com' };
		const renderPreview = () => {
			markMoveIntent( { flow, from, destination: 'preview' } );
			vi.mocked( useSiteQuery ).mockReturnValue( {
				data: undefined,
				isError: false,
			} as unknown as ReturnType< typeof useSiteQuery > );
			return render( `from=${ encodeURIComponent( from ) }&platform=wordpress` );
		};

		it( 'builds a new preview and sets the migration up on it', async () => {
			vi.mocked( createWowFunnelSite ).mockResolvedValue( preview );
			const submit = renderPreview();
			await waitFor( () =>
				expect( submit ).toHaveBeenCalledWith( {
					action: 'wp-migration',
					siteId: preview.siteId,
					siteSlug: preview.siteSlug,
				} )
			);
			expect( createWowFunnelSite ).toHaveBeenCalledWith( {
				funnelSlug: 'preview',
				funnelArgs: { source: 'migration' },
				aiLaunchpadEnabled: false,
			} );
			expect( wpcom.req.post ).toHaveBeenCalledWith( {
				...configureRequest,
				path: `/sites/${ preview.siteId }/wordpress-migration/configure`,
			} );
			expect( recordSignupComplete ).not.toHaveBeenCalled();
		} );

		it( 'goes back to plans when the preview is refused', async () => {
			vi.mocked( createWowFunnelSite ).mockRejectedValue( new Error( 'limit' ) );
			const submit = renderPreview();
			await waitFor( () =>
				expect( submit ).toHaveBeenCalledWith( { action: 'preview-unavailable' } )
			);
			expect( wpcom.req.post ).not.toHaveBeenCalled();
		} );
	} );

	describe( 'importing a static source', () => {
		const query = `siteId=456&from=${ encodeURIComponent( from ) }&platform=wix`;
		const session = { session_id: 'abc123', site_url: '' };

		beforeEach( () => {
			vi.mocked( createStaticSiteImportSession ).mockResolvedValue( session as never );
		} );

		it( 'starts the import on a site checkout created, launching it once the move lands', async () => {
			vi.mocked( getSignupCompleteFlowName ).mockReturnValue( flow );
			markMoveIntent( { flow, from, destination: 'new' } );
			const submit = render( query );
			await waitFor( () =>
				expect( submit ).toHaveBeenCalledWith( {
					...staticMigration,
					isPreview: false,
					launch: true,
				} )
			);
			expect( createStaticSiteImportSession ).toHaveBeenCalledWith( from );
			expect( recordSignupComplete ).toHaveBeenCalledWith(
				expect.objectContaining( { flow, intent: 'static-site-import' } ),
				true
			);
			expect( configureCalls() ).toHaveLength( 0 );
		} );

		it( 'keeps an import that’s already going to this site', async () => {
			vi.mocked( createStaticSiteImportSession ).mockResolvedValue( {
				...session,
				site_url: `https://${ site.siteSlug }/`,
			} as never );
			markMoveIntent( { flow, from, destination: site.siteId } );
			const submit = render( query );
			await waitFor( () =>
				expect( submit ).toHaveBeenCalledWith( {
					...staticMigration,
					isPreview: false,
					launch: false,
				} )
			);
		} );

		it.each( [
			[ 'already going to another site', 'moving', () => ( { site_url: 'https://other.com/' } ) ],
			[
				'refused',
				'refused',
				() => Promise.reject( apiError( 403, 'static_site_import_source_refused' ) ),
			],
			[
				'WordPress behind it',
				'wordpress',
				() => Promise.reject( apiError( 409, 'static_site_import_source_is_wordpress' ) ),
			],
			[ 'not started', 'unavailable', () => Promise.reject( apiError( 503 ) ) ],
		] )( 'sends an import %s back to the confirmation', async ( _, issue, respond ) => {
			vi.mocked( createStaticSiteImportSession ).mockImplementation(
				async () => ( { ...session, ...( await respond() ) } ) as never
			);
			markMoveIntent( { flow, from, destination: site.siteId } );
			const submit = render( query );
			await waitFor( () =>
				expect( submit ).toHaveBeenCalledWith( { action: 'import-issue', issue, ...site } )
			);
		} );

		it( 'builds no preview for an import already going to another site', async () => {
			vi.mocked( createStaticSiteImportSession ).mockResolvedValue( {
				...session,
				site_url: 'https://other.com/',
			} as never );
			vi.mocked( useSiteQuery ).mockReturnValue( {
				data: undefined,
				isError: false,
			} as unknown as ReturnType< typeof useSiteQuery > );
			markMoveIntent( { flow, from, destination: 'preview' } );
			const submit = render( `from=${ encodeURIComponent( from ) }&platform=wix` );
			await waitFor( () =>
				expect( submit ).toHaveBeenCalledWith( {
					action: 'import-issue',
					issue: 'moving',
					siteId: undefined,
					siteSlug: undefined,
				} )
			);
			expect( createWowFunnelSite ).not.toHaveBeenCalled();
		} );

		it( 'builds a preview that the import is delivered onto', async () => {
			const preview = { siteId: 789, siteSlug: 'preview.wordpress.com' };
			vi.mocked( createWowFunnelSite ).mockResolvedValue( preview );
			vi.mocked( useSiteQuery ).mockReturnValue( {
				data: undefined,
				isError: false,
			} as unknown as ReturnType< typeof useSiteQuery > );
			markMoveIntent( { flow, from, destination: 'preview' } );
			const submit = render( `from=${ encodeURIComponent( from ) }&platform=wix` );
			await waitFor( () =>
				expect( submit ).toHaveBeenCalledWith( {
					...staticMigration,
					...preview,
					isPreview: true,
					launch: false,
				} )
			);
			expect( createWowFunnelSite ).toHaveBeenCalledWith( {
				funnelSlug: 'preview',
				funnelArgs: { import_session_id: 'abc123' },
			} );
		} );
	} );

	it( 'opens the migration page when one is already running or with our team', async () => {
		markMoveIntent( { flow, from, destination: site.siteId } );
		vi.mocked( wpcom.req.post ).mockRejectedValueOnce( apiError( 409 ) );
		const submit = render();
		await waitFor( () => expect( submit ).toHaveBeenCalledWith( continued ) );
		expect( screen.queryByRole( 'button', { name: 'Try again' } ) ).not.toBeInTheDocument();
	} );

	it( 'offers to try again when setting up fails', async () => {
		markMoveIntent( { flow, from, destination: site.siteId } );
		vi.mocked( wpcom.req.post ).mockRejectedValueOnce( apiError( 500 ) );
		const submit = render();
		await screen.findByRole( 'button', { name: 'Try again' } );
		expect( submit ).not.toHaveBeenCalled();

		await userEvent.click( screen.getByRole( 'button', { name: 'Try again' } ) );
		await waitFor( () => expect( submit ).toHaveBeenCalledWith( continued ) );
		expect( configureCalls() ).toHaveLength( 2 );
	} );

	it( 'sends a preview’s URL without its intent back to the confirmation', () => {
		vi.mocked( useSiteQuery ).mockReturnValue( {
			data: undefined,
			isError: false,
		} as unknown as ReturnType< typeof useSiteQuery > );
		const submit = render( `from=${ encodeURIComponent( from ) }&preview=1` );
		expect( submit ).toHaveBeenCalledWith( { action: 'confirm' } );
		expect( createWowFunnelSite ).not.toHaveBeenCalled();
	} );

	it( 'reports a return from this flow’s checkout that named no site', () => {
		vi.mocked( getSignupCompleteFlowName ).mockReturnValue( flow );
		markMoveIntent( { flow, from, destination: 'new' } );
		vi.mocked( useSiteQuery ).mockReturnValue( {
			data: undefined,
			isError: false,
		} as unknown as ReturnType< typeof useSiteQuery > );
		const submit = render( `from=${ encodeURIComponent( from ) }&siteId=` );
		expect( submit ).toHaveBeenCalledWith( { action: 'site-unavailable' } );
		expect( wpcom.req.post ).not.toHaveBeenCalled();
	} );

	it.each( [
		[ 'the site can’t be loaded', 'siteId=456', true ],
		[ 'checkout named no site', `from=${ encodeURIComponent( from ) }`, false ],
	] )( 'reports it when %s', ( _, query, isError ) => {
		vi.mocked( useSiteQuery ).mockReturnValue( {
			data: null,
			isError,
		} as unknown as ReturnType< typeof useSiteQuery > );
		const submit = render( query );
		expect( submit ).toHaveBeenCalledWith( { action: 'site-unavailable' } );
	} );
} );
