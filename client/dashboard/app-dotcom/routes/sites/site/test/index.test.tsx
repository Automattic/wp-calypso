/**
 * @vitest-environment jsdom
 */

import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { vi } from 'vitest';
import SiteOverviewScreen from '..';
import { APP_CONTEXT_DEFAULT_CONFIG } from '../../../../../app/context';
import { render } from '../../../../../test-utils';
import { mockMediaStorage, mockSiteOverview } from '../../../../../test-utils/render-route';
import type { AppConfig } from '../../../../../app/context';
import type { Site, User } from '@automattic/api-core';

const site = {
	ID: 1,
	name: 'Test Site',
	slug: 'test-site.wordpress.com',
	URL: 'https://test-site.wordpress.com',
	site_migration: {},
	plan: {
		product_name_short: 'Business',
		features: {
			active: [ 'atomic', 'backups-self-serve', 'scan-self-serve', 'performance' ],
		},
	},
	options: {
		admin_url: 'https://test-site.wordpress.com/wp-admin/',
		created_at: '2026-01-01T00:00:00+00:00',
	},
} as unknown as Site;

function mockSite( mockedSite: Site ) {
	nock( 'https://public-api.wordpress.com' )
		.persist()
		.get( `/rest/v1.1/sites/${ mockedSite.slug }` )
		.query( true )
		.reply( 200, mockedSite );
}

async function getCard( text: string ) {
	return waitFor( () => {
		const card = screen
			.getAllByRole( 'article' )
			.find( ( el ) => el.textContent?.includes( text ) );
		if ( ! card ) {
			throw new Error( `Card with text "${ text }" was not rendered` );
		}
		return card;
	} );
}

async function waitForPlanName( planName: string ) {
	await screen.findByText( planName );
}

describe( '<SiteOverviewScreen>', () => {
	beforeEach( () => {
		window.history.replaceState( {}, '', '/' );

		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( '/rest/v1.1/me/preferences' )
			.query( true )
			.reply( 200, { calypso_preferences: {} } );

		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( '/rest/v1.2/all-domains' )
			.query( true )
			.reply( 200, { domains: [] } );

		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( `/rest/v1.4/sites/${ site.ID }/plans` )
			.query( true )
			.reply( 200, {
				plans: {
					1: {
						current_plan: true,
						original_price: { amount: 0 },
						cost_overrides: [],
					},
				},
			} );

		const api = nock( 'https://public-api.wordpress.com' ).persist();
		api.get( '/rest/v1.1/products/' ).query( true ).reply( 200, {} );
		api.get( '/rest/v1.2/upgrades' ).query( { site: site.ID } ).reply( 200, [] );
		api.get( `/wp/v2/sites/${ site.ID }/themes` ).query( true ).reply( 200, [] );
		api
			.get( `/wpcom/v2/sites/${ site.ID }/launchpad` )
			.query( true )
			.reply( 200, { checklist: [] } );
		api.get( `/wpcom/v2/sites/${ site.ID }/preview-links` ).query( true ).reply( 200, [] );
		api
			.get( `/wpcom/v2/sites/${ site.ID }/scan` )
			.query( true )
			.reply( 200, { state: 'idle', threats: [] } );
		api.get( `/wpcom/v2/sites/${ site.ID }/site-profiler/pages` ).query( true ).reply( 200, [] );
		api
			.get( `/wpcom/v2/sites/${ site.ID }/staging-site/sync-state` )
			.query( true )
			.reply( 200, {} );
	} );

	describe( 'header', () => {
		beforeEach( () => {
			mockSiteOverview( site );
		} );

		test( 'shows a link to the site’s WP Admin', async () => {
			mockSite( site );

			render( <SiteOverviewScreen siteSlug={ site.slug } /> );
			await screen.findByRole( 'heading', { name: 'Test Site' } );

			const wpAdminLink = screen.getByRole( 'link', { name: /WP Admin/ } );
			expect( wpAdminLink ).toBeVisible();
			expect( wpAdminLink ).toHaveAttribute( 'href', 'https://test-site.wordpress.com/wp-admin/' );
		} );
	} );

	describe( 'notices', () => {
		test( 'shows the two-step-required notice when the site requires it and the user has no two-step', async () => {
			const configWithMeSupport: AppConfig = {
				...APP_CONTEXT_DEFAULT_CONFIG,
				supports: {
					...APP_CONTEXT_DEFAULT_CONFIG.supports,
					me: { billing: { monetizeSubscriptions: true }, security: { sshKey: true }, apps: true },
				},
			};
			mockSiteOverview( site );
			mockSite( {
				...site,
				jetpack: true,
				jetpack_modules: [ 'sso' ],
				options: { ...site.options, jetpack_sso_require_two_step: true },
			} as Site );

			render( <SiteOverviewScreen siteSlug={ site.slug } />, {
				config: configWithMeSupport,
				user: { two_step_enabled: false } as User,
			} );
			await screen.findByRole( 'heading', { name: 'Test Site' } );

			expect(
				await screen.findByText( 'Set up two-step authentication to access WP Admin' )
			).toBeVisible();
			expect( screen.getByText( /Test Site requires two-step authentication/ ) ).toBeVisible();
		} );

		test( 'shows the migration-completed notice alongside the arbiter’s notice when arriving from a finished migration', async () => {
			mockMediaStorage( site, { storage_used_bytes: 2000 } );
			mockSiteOverview( site );
			const migratedSite = {
				...site,
				site_migration: {
					type: 'wordpress',
					status_v2: 'completed',
					source_domain: 'example.com',
					completed_at: Math.floor( Date.now() / 1000 ) - 60,
				},
			} as unknown as Site;

			mockSite( migratedSite );
			const { unmount } = render( <SiteOverviewScreen siteSlug={ site.slug } /> );
			expect( await screen.findByText( 'Your site is out of storage' ) ).toBeVisible();
			expect( screen.queryByText( 'Your site is ready' ) ).not.toBeInTheDocument();
			unmount();

			mockSite( migratedSite );
			render( <SiteOverviewScreen siteSlug={ site.slug } search={ { migration: 'completed' } } /> );
			expect( await screen.findByText( 'Your site is out of storage' ) ).toBeVisible();
			expect( screen.getByText( 'Your site is ready' ) ).toBeVisible();
		} );
	} );

	describe( 'cards', () => {
		beforeEach( () => {
			mockSiteOverview( site );
		} );

		test( 'shows cards for a site with a free plan', async () => {
			mockSite( {
				...site,
				plan: {
					product_name_short: 'Free',
					is_free: true,
				},
			} as unknown as Site );

			render( <SiteOverviewScreen siteSlug={ site.slug } /> );

			await screen.findByRole( 'heading', { name: 'Test Site' } );
			await waitForPlanName( 'Free' );

			expect( await getCard( 'Visibility' ) ).toBeVisible();
			expect( await getCard( 'Back up your site' ) ).toHaveTextContent( 'Upgrade to unlock' );
			expect( await getCard( 'Migrate' ) ).toBeVisible();
			expect( await getCard( 'Scan for security threats' ) ).toHaveTextContent(
				'Upgrade to unlock'
			);
			expect( await getCard( 'Plan' ) ).toBeVisible();
			expect( await getCard( 'Latest activity' ) ).toBeVisible();
			expect( await getCard( 'The perfect domain awaits' ) ).toBeVisible();
		} );

		test( 'shows cards for a site with a paid plan on Atomic', async () => {
			mockSite( { ...site, is_wpcom_atomic: true } as Site );

			render( <SiteOverviewScreen siteSlug={ site.slug } /> );

			await screen.findByRole( 'heading', { name: 'Test Site' } );
			await waitForPlanName( 'Business' );

			expect( await getCard( 'Visibility' ) ).toBeVisible();
			expect( await getCard( 'Last backup' ) ).toBeVisible();
			expect( await getCard( 'Performance' ) ).toBeVisible();
			expect( await getCard( 'Last scan' ) ).toBeVisible();
			expect( await getCard( 'Plan' ) ).toBeVisible();
			expect( await getCard( 'Latest activity' ) ).toBeVisible();
			expect( await getCard( 'The perfect domain awaits' ) ).toBeVisible();
		} );

		test( 'shows cards for a site with a paid plan pending Atomic activation', async () => {
			mockSite( site );

			render( <SiteOverviewScreen siteSlug={ site.slug } /> );

			await screen.findByRole( 'heading', { name: 'Test Site' } );
			await waitForPlanName( 'Business' );

			expect( await getCard( 'Visibility' ) ).toBeVisible();
			expect( await getCard( 'Back up your site' ) ).toHaveTextContent( 'Activate to unlock' );
			expect( await getCard( 'Test site performance' ) ).toHaveTextContent( 'Activate to unlock' );
			expect( await getCard( 'Scan for security threats' ) ).toHaveTextContent(
				'Activate to unlock'
			);
			expect( await getCard( 'Plan' ) ).toBeVisible();
			expect( await getCard( 'Latest activity' ) ).toBeVisible();
			expect( await getCard( 'The perfect domain awaits' ) ).toBeVisible();
		} );

		test( 'shows cards for an unlaunched site', async () => {
			mockSite( { ...site, launch_status: 'unlaunched' } as Site );

			render( <SiteOverviewScreen siteSlug={ site.slug } /> );

			await screen.findByRole( 'heading', { name: 'Test Site' } );
			await waitForPlanName( 'Business' );

			expect( await getCard( 'Finish setting up your site' ) ).toBeVisible();
			expect( await getCard( 'We’ll bring your vision to life' ) ).toBeVisible();
			expect( await getCard( 'The perfect domain awaits' ) ).toBeVisible();
		} );

		test( 'shows cards for an unlaunched no-guidance site', async () => {
			mockSite( {
				...site,
				launch_status: 'unlaunched',
				capabilities: { manage_options: true },
				options: { ...site.options, wpcom_ai_launchpad_no_guidance: true },
			} as Site );

			render( <SiteOverviewScreen siteSlug={ site.slug } /> );

			await screen.findByRole( 'heading', { name: 'Test Site' } );
			await waitForPlanName( 'Business' );

			expect( await getCard( 'Ready to go public?' ) ).toBeVisible();
		} );

		test( 'shows cards for a self-hosted free Jetpack connected site', async () => {
			mockSite( {
				...site,
				jetpack: true,
				jetpack_connection: true,
				plan: {
					product_name_short: 'Jetpack Free',
					features: { active: [] },
				},
			} as unknown as Site );

			render( <SiteOverviewScreen siteSlug={ site.slug } /> );

			await screen.findByRole( 'heading', { name: 'Test Site' } );

			expect( await getCard( 'Visibility' ) ).toBeVisible();
			expect( await getCard( 'Back up your site' ) ).toHaveTextContent( 'Upgrade to unlock' );
			expect( await getCard( 'Subscribers' ) ).toBeVisible();
			expect( await getCard( 'Scan for security threats' ) ).toHaveTextContent(
				'Upgrade to unlock'
			);
			expect( await getCard( 'Subscriptions' ) ).toBeVisible();
			expect( await getCard( 'Latest activity' ) ).toBeVisible();
		} );

		test( 'shows cards for an A4A dev site', async () => {
			mockSite( { ...site, is_wpcom_atomic: true, is_a4a_dev_site: true } as Site );

			render( <SiteOverviewScreen siteSlug={ site.slug } /> );

			await screen.findByRole( 'heading', { name: 'Test Site' } );
			await waitForPlanName( 'Business' );

			expect( await getCard( 'Visibility' ) ).toBeVisible();
			expect( await getCard( 'Last backup' ) ).toBeVisible();
			expect( await getCard( 'Share' ) ).toBeVisible();
			expect( await getCard( 'Last scan' ) ).toBeVisible();
			expect( await getCard( 'Development license' ) ).toBeVisible();
			expect( await getCard( 'Latest activity' ) ).toBeVisible();
		} );

		test( 'shows cards for an unlaunched A4A dev site', async () => {
			mockSite( { ...site, launch_status: 'unlaunched', is_a4a_dev_site: true } as Site );

			render( <SiteOverviewScreen siteSlug={ site.slug } /> );

			await screen.findByRole( 'heading', { name: 'Test Site' } );
			await waitForPlanName( 'Business' );

			expect( await getCard( 'Visibility' ) ).toHaveTextContent( 'Finish setting up your site.' );
			expect( await getCard( 'Back up your site' ) ).toHaveTextContent( 'Activate to unlock' );
			expect( await getCard( 'Share' ) ).toBeVisible();
			expect( await getCard( 'Scan for security threats' ) ).toHaveTextContent(
				'Activate to unlock'
			);
			expect( await getCard( 'Development license' ) ).toBeVisible();
			expect( await getCard( 'Latest activity' ) ).toBeVisible();
		} );

		test( 'shows cards for an inaccessible Jetpack site', async () => {
			nock( 'https://public-api.wordpress.com' ).post( '/rest/v1.1/logstash' ).reply( 200 );
			mockSite( {
				...site,
				__inaccessible_jetpack_error: new Error( 'Connection failed' ),
			} as Site );

			render( <SiteOverviewScreen siteSlug={ site.slug } /> );

			await screen.findByRole( 'heading', { name: 'Test Site' } );

			expect( await getCard( 'Last backup' ) ).toHaveTextContent( 'Connection issue' );
			expect( await getCard( 'Last scan' ) ).toHaveTextContent( 'Connection issue' );
			expect( await getCard( 'Performance' ) ).toHaveTextContent( 'Connection issue' );
			expect( await getCard( 'Visibility' ) ).toHaveTextContent( 'Connection issue' );
			expect( await getCard( 'Plan' ) ).toBeVisible();
		} );
	} );

	describe( 'static site import', () => {
		const search = {
			importSessionId: 'abc123',
			from: 'busybearscleaning.com',
			platform: 'wix',
		};

		const session = ( state: string, extra = {} ) => ( {
			session_id: 'abc123',
			status: 'new',
			state,
			source_digest: 'digest',
			preview_summary: { pages: 12 },
			site_url: '',
			connectable_domain: 'busybearscleaning.com',
			...extra,
		} );

		const mockNoPreviewSites = () =>
			nock( 'https://public-api.wordpress.com' )
				.get( '/wpcom/v2/wow-funnel/pending' )
				.query( true )
				.reply( 200, { pending: false } );

		beforeEach( () => {
			mockSite( site );
			window.history.replaceState( {}, '', `/?${ new URLSearchParams( search ) }` );
		} );

		test( 'names this site as the destination while the site is still being read', async () => {
			nock( 'https://public-api.wordpress.com' )
				.get( '/wpcom/v2/static-site-import-session/abc123' )
				.query( true )
				.reply( 200, session( 'capturing' ) );
			const approve = nock( 'https://public-api.wordpress.com' )
				.post(
					'/wpcom/v2/static-site-import-session/abc123/approve',
					( body ) => body.destination_blog_id === site.ID && body.launch === false
				)
				.reply( 200, session( 'queued' ) );
			nock( 'https://public-api.wordpress.com' )
				.get( '/wpcom/v2/static-site-import-session/abc123' )
				.query( true )
				.reply( 200, session( 'queued' ) );

			mockSiteOverview( site );
			render( <SiteOverviewScreen siteSlug={ site.slug } search={ search } /> );

			expect( await screen.findByRole( 'heading', { name: 'Copying your site' } ) ).toBeVisible();
			await waitFor( () => expect( approve.isDone() ).toBe( true ) );
		} );

		test( 'does not approve again once delivery is bound to this site', async () => {
			const sessionRequest = nock( 'https://public-api.wordpress.com' )
				.get( '/wpcom/v2/static-site-import-session/abc123' )
				.query( true )
				.reply( 200, session( 'queued', { site_url: site.URL } ) );
			const approve = nock( 'https://public-api.wordpress.com' )
				.post( '/wpcom/v2/static-site-import-session/abc123/approve' )
				.reply( 200, session( 'queued' ) );

			mockSiteOverview( site );
			render( <SiteOverviewScreen siteSlug={ site.slug } search={ search } /> );

			await waitFor( () => expect( sessionRequest.isDone() ).toBe( true ) );
			expect( screen.getByRole( 'heading', { name: 'Copying your site' } ) ).toBeVisible();
			expect( approve.isDone() ).toBe( false );
		} );

		test( 'keeps moving while another approval holds the delivery', async () => {
			nock( 'https://public-api.wordpress.com' )
				.get( '/wpcom/v2/static-site-import-session/abc123' )
				.times( 2 )
				.query( true )
				.reply( 200, session( 'building' ) );
			const approve = nock( 'https://public-api.wordpress.com' )
				.post( '/wpcom/v2/static-site-import-session/abc123/approve' )
				.reply( 409, {
					code: 'static_site_import_session_approval_in_progress',
					message: 'Another approval is in progress.',
				} );

			mockSiteOverview( site );
			render( <SiteOverviewScreen siteSlug={ site.slug } search={ search } /> );

			await waitFor( () => expect( approve.isDone() ).toBe( true ) );
			expect( screen.getByRole( 'heading', { name: 'Copying your site' } ) ).toBeVisible();
		} );

		test( 'offers to connect the kept domain and preview the site once it is ready', async () => {
			mockNoPreviewSites();
			nock( 'https://public-api.wordpress.com' )
				.get( '/wpcom/v2/static-site-import-session/abc123' )
				.query( true )
				.reply( 200, session( 'finished', { site_url: site.URL } ) );

			mockSiteOverview( site );
			render( <SiteOverviewScreen siteSlug={ site.slug } search={ search } /> );

			expect( await screen.findByText( 'Your site is ready' ) ).toBeVisible();
			expect(
				screen.getByText(
					'busybearscleaning.com is copied and live on WordPress.com. Its visitors see your old site until you connect your domain.'
				)
			).toBeVisible();

			const connect = screen.getByRole( 'link', { name: 'Connect busybearscleaning.com' } );
			expect( connect ).toHaveAttribute(
				'href',
				expect.stringContaining( 'initialQuery=busybearscleaning.com' )
			);

			const preview = screen.getByRole( 'link', { name: /View site/ } );
			expect( preview ).toHaveAttribute( 'href', site.URL );
			expect( preview ).toHaveAttribute( 'target', '_blank' );
		} );

		describe( 'Tracks', () => {
			beforeEach( () => {
				mockNoPreviewSites();
			} );

			const finished = () =>
				nock( 'https://public-api.wordpress.com' )
					.get( '/wpcom/v2/static-site-import-session/abc123' )
					.query( true )
					.reply( 200, session( 'finished', { site_url: site.URL } ) );
			const props = { site_id: site.ID, source_platform: 'wix' };

			test( 'records the ready notice being shown once', async () => {
				finished();
				mockSiteOverview( site );
				const { recordTracksEvent } = render(
					<SiteOverviewScreen siteSlug={ site.slug } search={ search } />
				);

				await screen.findByText( 'Your site is ready' );
				const impressions = vi
					.mocked( recordTracksEvent )
					.mock.calls.filter(
						( [ name ] ) => name === 'calypso_dashboard_static_site_import_ready_notice_impression'
					);
				expect( impressions ).toEqual( [
					[ 'calypso_dashboard_static_site_import_ready_notice_impression', props ],
				] );
			} );

			test( 'records which button in the ready notice was clicked', async () => {
				finished();
				mockSiteOverview( site );
				const { recordTracksEvent } = render(
					<SiteOverviewScreen siteSlug={ site.slug } search={ search } />
				);

				const connect = await screen.findByRole( 'link', {
					name: 'Connect busybearscleaning.com',
				} );
				await userEvent.click( connect );
				expect( recordTracksEvent ).toHaveBeenCalledWith(
					'calypso_dashboard_static_site_import_ready_notice_click',
					{ ...props, action: 'connect_domain' }
				);

				await userEvent.click( screen.getByRole( 'link', { name: /View site/ } ) );
				expect( recordTracksEvent ).toHaveBeenCalledWith(
					'calypso_dashboard_static_site_import_ready_notice_click',
					{ ...props, action: 'preview_site' }
				);
			} );

			test( 'records the ready notice being closed', async () => {
				finished();
				mockSiteOverview( site );
				const { recordTracksEvent } = render(
					<SiteOverviewScreen siteSlug={ site.slug } search={ search } />
				);

				await screen.findByText( 'Your site is ready' );
				await userEvent.click( screen.getByRole( 'button', { name: 'Dismiss' } ) );
				expect( recordTracksEvent ).toHaveBeenCalledWith(
					'calypso_dashboard_static_site_import_ready_notice_dismiss',
					props
				);
			} );
		} );

		test( 'shows the failed move in place of the overview when the move failed', async () => {
			nock( 'https://public-api.wordpress.com' )
				.get( '/wpcom/v2/static-site-import-session/abc123' )
				.query( true )
				.reply( 200, session( 'failed' ) );

			mockSiteOverview( site );
			render( <SiteOverviewScreen siteSlug={ site.slug } search={ search } /> );

			expect( await screen.findByText( 'Your move stopped' ) ).toBeVisible();
			expect( screen.getByRole( 'button', { name: 'Let our team move it' } ) ).toBeVisible();
		} );

		describe( 'preview site', () => {
			const shareUrl = 'https://busybears.wpcomstaging.com/?share=code';

			test( 'offers to keep a finished preview in place of the ready notice and the upgrade cards', async () => {
				const previewSite = {
					...site,
					slug: 'preview-site.wordpress.com',
					is_wpcom_atomic: true,
					plan: { ...site.plan, is_free: true },
				} as Site;
				nock( 'https://public-api.wordpress.com' )
					.get( '/wpcom/v2/static-site-import-session/abc123' )
					.query( true )
					.reply( 200, session( 'finished', { site_url: site.URL } ) );
				nock( 'https://public-api.wordpress.com' )
					.persist()
					.get( '/wpcom/v2/wow-funnel/pending' )
					.query( true )
					.reply( 200, {
						pending: false,
						preview_sites: [
							{
								blog_id: site.ID,
								site_slug: previewSite.slug,
								share_url: shareUrl,
								expires_at: Date.UTC( 2027, 0, 13, 12 ) / 1000,
							},
						],
					} );

				nock( 'https://public-api.wordpress.com' )
					.persist()
					.get( '/wpcom/v2/me/mcp-connections' )
					.query( true )
					.reply( 200, { connections: [], access_level: null, other_connections: 0 } );

				mockSite( previewSite );
				mockSiteOverview( previewSite );
				render( <SiteOverviewScreen siteSlug={ previewSite.slug } search={ search } /> );

				await waitFor( () => {
					expect(
						screen.getByRole( 'heading', { name: 'Your site is ready to launch' } )
					).toBeVisible();
					expect( screen.getByText( /keep it until January 13, 2027/ ) ).toBeVisible();
					expect( screen.getByRole( 'link', { name: /View site/ } ) ).toHaveAttribute(
						'href',
						shareUrl
					);
					expect( screen.getByRole( 'link', { name: 'Launch site' } ) ).toHaveAttribute(
						'href',
						expect.stringMatching(
							new RegExp( `/setup/launch-site\\?siteSlug=${ previewSite.slug }.*hide_free_plan=1` )
						)
					);
					expect( screen.getByText( 'Work on it with AI' ) ).toBeVisible();
				} );
				expect( screen.queryByText( 'Your preview is ready' ) ).not.toBeInTheDocument();
				expect( screen.queryByText( 'Latest activity' ) ).not.toBeInTheDocument();
			} );
		} );

		test( 'shows a neutral notice, not a failed move, when the move can’t be read', async () => {
			// Another account's move, or a wrong or expired link.
			nock( 'https://public-api.wordpress.com' )
				.get( '/wpcom/v2/static-site-import-session/abc123' )
				.query( true )
				.reply( 404, { code: 'static_site_import_session_not_found', message: 'Not found' } );

			mockSiteOverview( site );
			render( <SiteOverviewScreen siteSlug={ site.slug } search={ search } /> );

			expect( await screen.findByText( 'We can’t show this move' ) ).toBeVisible();
			expect(
				screen.queryByRole( 'heading', { name: 'Your move stopped' } )
			).not.toBeInTheDocument();
			expect( screen.queryByRole( 'link', { name: 'Get a refund' } ) ).not.toBeInTheDocument();
		} );

		test( 'offers to try again, not a refund, when naming the destination fails', async () => {
			nock( 'https://public-api.wordpress.com' )
				.get( '/wpcom/v2/static-site-import-session/abc123' )
				.query( true )
				.times( 2 )
				.reply( 200, session( 'queued' ) );
			nock( 'https://public-api.wordpress.com' )
				.post( '/wpcom/v2/static-site-import-session/abc123/approve' )
				.reply( 500, { code: 'internal_error', message: 'Something went wrong' } );

			mockSiteOverview( site );
			render( <SiteOverviewScreen siteSlug={ site.slug } search={ search } /> );

			expect( await screen.findByText( 'Your move hasn’t started yet' ) ).toBeVisible();
			expect( screen.getByRole( 'button', { name: 'Try again' } ) ).toBeVisible();
			expect( screen.getByRole( 'button', { name: 'Contact us' } ) ).toBeVisible();
			expect(
				screen.queryByRole( 'button', { name: 'Let our team move it' } )
			).not.toBeInTheDocument();
			expect(
				screen.queryByRole( 'heading', { name: 'Your move stopped' } )
			).not.toBeInTheDocument();
			nock.cleanAll();
		} );

		test( 'asks again to name the destination when trying again, even if the session has not changed', async () => {
			const user = userEvent.setup();
			nock( 'https://public-api.wordpress.com' )
				.get( '/wpcom/v2/static-site-import-session/abc123' )
				.query( true )
				.times( 3 )
				.reply( 200, session( 'preview_ready' ) );
			nock( 'https://public-api.wordpress.com' )
				.post( '/wpcom/v2/static-site-import-session/abc123/approve' )
				.reply( 500, { code: 'internal_error', message: 'Something went wrong' } );
			const secondApprove = nock( 'https://public-api.wordpress.com' )
				.post( '/wpcom/v2/static-site-import-session/abc123/approve' )
				.reply( 200, session( 'queued' ) );

			mockSiteOverview( site );
			render( <SiteOverviewScreen siteSlug={ site.slug } search={ search } /> );

			await user.click( await screen.findByRole( 'button', { name: 'Try again' } ) );

			await waitFor( () => expect( secondApprove.isDone() ).toBe( true ) );
			nock.cleanAll();
		} );

		test( 'trusts the move over a stale approval error once it finishes', async () => {
			mockNoPreviewSites();
			nock( 'https://public-api.wordpress.com' )
				.get( '/wpcom/v2/static-site-import-session/abc123' )
				.query( true )
				.reply( 200, session( 'queued' ) );
			nock( 'https://public-api.wordpress.com' )
				.post( '/wpcom/v2/static-site-import-session/abc123/approve' )
				.reply( 500, { code: 'internal_error', message: 'Something went wrong' } );
			nock( 'https://public-api.wordpress.com' )
				.get( '/wpcom/v2/static-site-import-session/abc123' )
				.query( true )
				.reply( 200, session( 'finished', { site_url: site.URL } ) );

			mockSiteOverview( site );
			render( <SiteOverviewScreen siteSlug={ site.slug } search={ search } /> );

			expect( await screen.findByText( 'Your site is ready' ) ).toBeVisible();
			expect( screen.queryByText( 'Your move hasn’t started yet' ) ).not.toBeInTheDocument();
		} );

		test( 'stops at a refused site instead of offering to read it again', async () => {
			nock( 'https://public-api.wordpress.com' )
				.get( '/wpcom/v2/static-site-import-session/abc123' )
				.query( true )
				.reply(
					200,
					session( 'failed', { receipt: { success: false, code: 'static_site_capture_blocked' } } )
				);

			mockSiteOverview( site );
			render( <SiteOverviewScreen siteSlug={ site.slug } search={ search } /> );

			expect( await screen.findByText( 'We can’t import this site' ) ).toBeVisible();
		} );
	} );
} );
