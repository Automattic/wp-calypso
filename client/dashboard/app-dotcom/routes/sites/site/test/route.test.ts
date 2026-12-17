/**
 * @vitest-environment jsdom
 */

import { wowFunnelPendingQuery } from '@automattic/api-queries';
import { screen, waitFor } from '@testing-library/react';
import nock from 'nock';
import { onTestFinished, vi } from 'vitest';
import {
	defaultUser,
	mockSite,
	mockSiteOverview,
	mockSiteSettings,
	queryClient,
	renderRoute,
	testSite,
} from '../../../../../test-utils/render-route';
import '..';
import '../layout';
import '../error';
import '../critical-error';
import '../migration-overview';
import '../site-building-in-progress';
import '../trial-ended';
import type { Site, User } from '@automattic/api-core';

const freeSite = {
	...testSite,
	plan: {
		product_slug: 'free_plan',
		product_name_short: 'Free',
		is_free: true,
		features: { active: [] },
	},
} as unknown as Site;

function renderWithPermissionError( user: User = defaultUser ) {
	const onCaughtError = vi.fn();
	// The router always warns about a route that threw, except in production.
	const routerWarning = vi.spyOn( console, 'warn' ).mockImplementation( () => {} );
	onTestFinished( () => routerWarning.mockRestore() );

	renderRoute( `/sites/${ testSite.slug }`, { user, onCaughtError } );

	return { onCaughtError, routerWarning };
}

function expectOnlyPermissionError( {
	onCaughtError,
	routerWarning,
}: ReturnType< typeof renderWithPermissionError > ) {
	expect( onCaughtError ).toHaveBeenCalledExactlyOnceWith(
		expect.objectContaining( { name: 'SitePermissionError' } ),
		expect.anything()
	);
	expect( routerWarning ).toHaveBeenCalledExactlyOnceWith(
		expect.stringContaining( 'Error in route match: /sites/$siteSlug' )
	);
}

describe( '/sites/$siteSlug', () => {
	beforeEach( () => {
		mockSiteOverview( freeSite );
		mockSiteSettings( freeSite );
	} );

	test( 'renders', async () => {
		mockSite( freeSite );

		renderRoute( `/sites/${ testSite.slug }` );

		expect( await screen.findByRole( 'heading', { name: 'Test Site' } ) ).toBeVisible();
	} );

	test( 'shows the not found page when the user is not a member of the site', async () => {
		mockSite( { ...freeSite, capabilities: undefined } as unknown as Site );

		renderRoute( `/sites/${ testSite.slug }` );

		expect( await screen.findByRole( 'heading', { name: '404 Not Found' } ) ).toBeVisible();
	} );

	test( 'shows a permission error when the user is a member who can’t manage the site', async () => {
		mockSite( { ...freeSite, capabilities: { manage_options: false } } as unknown as Site );

		const errors = renderWithPermissionError();

		expect( await screen.findByText( 'Administrators only' ) ).toBeVisible();
		expectOnlyPermissionError( errors );
	} );

	test( 'redirects to /critical-error when the site’s Jetpack has a critical error', async () => {
		mockSite( {
			...freeSite,
			__inaccessible_jetpack_error: true,
			options: { jetpack_recovery_mode_status: { recovery_mode_email_last_sent: 100 } },
		} as unknown as Site );

		const { router } = renderRoute( `/sites/${ testSite.slug }` );

		await waitFor( () =>
			expect( router.state.location.pathname ).toBe( `/sites/${ testSite.slug }/critical-error` )
		);
	} );

	test( 'redirects to /trial-ended when the site’s trial has ended', async () => {
		mockSite( { ...freeSite, was_hosting_trial: true } as Site );

		const { router } = renderRoute( `/sites/${ testSite.slug }` );

		await waitFor( () =>
			expect( router.state.location.pathname ).toBe( `/sites/${ testSite.slug }/trial-ended` )
		);
	} );

	test( 'redirects to /site-building-in-progress while the site is being built for the user', async () => {
		mockSite( { ...freeSite, options: { is_difm_lite_in_progress: true } } as unknown as Site );
		nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v2/sites/${ testSite.ID }/do-it-for-me/website-content` )
			.query( true )
			.reply( 200, { is_website_content_submitted: true } );
		nock( 'https://public-api.wordpress.com' )
			.get( `/rest/v1.2/sites/${ testSite.ID }/domains` )
			.query( true )
			.reply( 200, { domains: [] } );

		const { router } = renderRoute( `/sites/${ testSite.slug }` );

		await waitFor( () =>
			expect( router.state.location.pathname ).toBe(
				`/sites/${ testSite.slug }/site-building-in-progress`
			)
		);
	} );

	test( 'redirects to /migration-overview while the site is being migrated', async () => {
		mockSite( {
			...freeSite,
			site_migration: { type: 'wordpress', status_v2: 'pending' },
		} as unknown as Site );
		nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v2/sites/${ testSite.ID }/wordpress-migration/status` )
			.query( true )
			.reply( 200, {} );
		nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v2/sites/${ testSite.ID }/wordpress-migration/configure` )
			.query( true )
			.reply( 200, {} );

		const { router } = renderRoute( `/sites/${ testSite.slug }` );

		await waitFor( () =>
			expect( router.state.location.pathname ).toBe(
				`/sites/${ testSite.slug }/migration-overview`
			)
		);
	} );

	test( 'redirects self-hosted Jetpack sites from other site pages to /sites/$siteSlug', async () => {
		mockSite( { ...freeSite, jetpack_connection: true } as Site );

		const { router } = renderRoute( `/sites/${ testSite.slug }/settings` );

		await waitFor( () =>
			expect( router.state.location.pathname ).toBe( `/sites/${ testSite.slug }` )
		);
	} );

	describe( 'with a static site import session', () => {
		beforeEach( () => {
			mockSite( freeSite );
		} );

		test( 'loads the session before showing the overview', async () => {
			const session = { session_id: 'abc123', state: 'capturing' };
			const sessionRequest = nock( 'https://public-api.wordpress.com' )
				.persist()
				.get( '/wpcom/v2/static-site-import-session/abc123' )
				.query( true )
				.reply( 200, session );
			nock( 'https://public-api.wordpress.com' )
				.post( '/wpcom/v2/static-site-import-session/abc123/approve' )
				.query( true )
				.reply( 200, session );

			renderRoute( `/sites/${ testSite.slug }?importSessionId=abc123` );

			expect( await screen.findByRole( 'heading', { name: 'Test Site' } ) ).toBeVisible();
			expect( sessionRequest.isDone() ).toBe( true );
		} );

		test( 'renders when the import session can’t be read', async () => {
			nock( 'https://public-api.wordpress.com' )
				.persist()
				.get( '/wpcom/v2/static-site-import-session/abc123' )
				.query( true )
				.reply( 403, { code: 'static_site_import_session_forbidden', message: 'Not yours.' } );

			renderRoute( `/sites/${ testSite.slug }?importSessionId=abc123` );

			expect( await screen.findByRole( 'heading', { name: 'Test Site' } ) ).toBeVisible();
		} );
	} );

	describe( 'while the site turns Atomic', () => {
		const ownedSite = {
			...freeSite,
			site_owner: defaultUser.ID,
			is_wpcom_atomic: true,
			capabilities: { manage_options: false },
		} as unknown as Site;

		function mockLatestTransfer() {
			return nock( 'https://public-api.wordpress.com' )
				.get( `/wpcom/v2/sites/${ testSite.ID }/atomic/transfers/latest` )
				.query( true );
		}

		test( 'renders for the site owner while the transfer runs', async () => {
			mockSite( ownedSite );
			mockLatestTransfer().reply( 200, { status: 'active' } );

			renderRoute( `/sites/${ testSite.slug }` );

			expect( await screen.findByRole( 'heading', { name: 'Test Site' } ) ).toBeVisible();
		} );

		test( 'renders for the site owner until their capabilities reach the transferred site', async () => {
			mockSite( ownedSite );
			mockLatestTransfer().reply( 200, { status: 'completed' } );

			renderRoute( `/sites/${ testSite.slug }` );

			expect( await screen.findByRole( 'heading', { name: 'Test Site' } ) ).toBeVisible();
		} );

		test( 'shows a permission error to the site owner when the transfer failed', async () => {
			mockSite( ownedSite );
			mockLatestTransfer().reply( 200, { status: 'error' } );

			const errors = renderWithPermissionError();

			expect( await screen.findByText( 'Administrators only' ) ).toBeVisible();
			expectOnlyPermissionError( errors );
		} );

		test( 'shows a permission error to the site owner when the transfer can’t be read', async () => {
			mockSite( ownedSite );
			mockLatestTransfer().reply( 403, { code: 'unauthorized', message: 'Not allowed.' } );

			const errors = renderWithPermissionError();

			expect( await screen.findByText( 'Administrators only' ) ).toBeVisible();
			expectOnlyPermissionError( errors );
		} );

		test( 'shows a permission error to someone else without asking for the transfer', async () => {
			mockSite( ownedSite );
			const transferRequest = mockLatestTransfer().reply( 200, { status: 'active' } );

			const errors = renderWithPermissionError( { ID: 2 } as User );

			expect( await screen.findByText( 'Administrators only' ) ).toBeVisible();
			expectOnlyPermissionError( errors );

			expect( transferRequest.isDone() ).toBe( false );
		} );
	} );
} );

// Not nested above: its preview lookup has to be mocked before mockSiteOverview() mocks the same request.
describe( '/sites/$siteSlug for a Free Atomic site that may be a preview', () => {
	const migratedSite = {
		...freeSite,
		is_wpcom_atomic: true,
		site_migration: {
			type: 'wordpress',
			status_v2: 'completed',
			source_domain: 'source.example.com',
			completed_at: Math.floor( Date.now() / 1000 ),
		},
	} as unknown as Site;

	function mockPreviewLookup() {
		return nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( '/wpcom/v2/wow-funnel/pending' )
			.query( true );
	}

	function renderOverview( overviewSite: Site ) {
		mockSite( overviewSite );
		mockSiteOverview( overviewSite );
		mockSiteSettings( overviewSite );
		return renderRoute( `/sites/${ overviewSite.slug }` );
	}

	test( 'waits to know whether the site is a preview, so its notice doesn’t pop in', async () => {
		const { promise: lookup, resolve: finishLookup } = Promise.withResolvers< void >();
		const previewLookup = mockPreviewLookup().reply( 200, async () => {
			await lookup;
			return {
				pending: false,
				preview_sites: [
					{ blog_id: testSite.ID, expires_at: Math.floor( Date.now() / 1000 ) + 7 * 24 * 60 * 60 },
				],
			};
		} );
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.1/products/' )
			.query( true )
			.reply( 200, {} );

		renderOverview( migratedSite );

		await waitFor( () => expect( previewLookup.isDone() ).toBe( true ) );
		expect( screen.queryByRole( 'heading', { name: 'Test Site' } ) ).not.toBeInTheDocument();

		finishLookup();

		expect( await screen.findByRole( 'heading', { name: 'Test Site' } ) ).toBeVisible();
		expect( screen.getByText( 'Your site preview is ready, only you can see it.' ) ).toBeVisible();
	} );

	test( 'waits for a fresh answer on a site that was not migrated, so its overview doesn’t swap', async () => {
		const site = { ...freeSite, is_wpcom_atomic: true } as Site;
		queryClient.setQueryData(
			wowFunnelPendingQuery().queryKey,
			{ pending: false, preview_sites: [] },
			{ updatedAt: Date.now() - 10 * 60 * 1000 }
		);
		const { promise: lookup, resolve: finishLookup } = Promise.withResolvers< void >();
		const previewLookup = mockPreviewLookup().reply( 200, async () => {
			await lookup;
			return {
				pending: false,
				preview_sites: [
					{ blog_id: site.ID, expires_at: Math.floor( Date.now() / 1000 ) + 7 * 24 * 60 * 60 },
				],
			};
		} );
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.1/products/' )
			.query( true )
			.reply( 200, {} );

		renderOverview( site );

		await waitFor( () => expect( previewLookup.isDone() ).toBe( true ) );
		expect( screen.queryByRole( 'heading', { name: 'Test Site' } ) ).not.toBeInTheDocument();

		finishLookup();

		expect( await screen.findByRole( 'heading', { name: 'Test Site' } ) ).toBeVisible();
		expect( screen.getByText( 'Your site is ready to launch' ) ).toBeVisible();
	} );

	test( 'renders when the preview lookup fails', async () => {
		mockPreviewLookup().reply( 500, { error: 'oops', message: 'Oops' } );

		renderOverview( migratedSite );

		expect( await screen.findByRole( 'heading', { name: 'Test Site' } ) ).toBeVisible();
	} );
} );
