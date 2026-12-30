/**
 * @vitest-environment jsdom
 */

import { DotcomPlans } from '@automattic/api-core';
import { siteJetpackMonitorStatusQuery, sitePurchasesQuery } from '@automattic/api-queries';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { vi } from 'vitest';
import { loadExperimentAssignment } from 'calypso/lib/explat';
import SiteOverviewScreen from '..';
import { APP_CONTEXT_DEFAULT_CONFIG } from '../../../../../app/context';
import { render, renderLoaded } from '../../../../../test-utils';
import { mockMediaStorage, mockSiteOverview } from '../../../../../test-utils/render-route';
import type { AppConfig } from '../../../../../app/context';
import type { Site, User } from '@automattic/api-core';

vi.mock( 'calypso/lib/explat', () => ( {
	useExperiment: vi.fn( () => [ false, null ] ),
	loadExperimentAssignment: vi.fn(),
} ) );

const mockLoadExperimentAssignment = vi.mocked( loadExperimentAssignment );

const PLAN_OFFER_EXPERIMENT = 'calypso_site_overview_free_plan_offer_202701_v1';
const UPGRADE_BUTTON_EXPERIMENT = 'calypso_site_overview_free_upgrade_button_202701_v1';

function assignVariations( variations: Record< string, string > ) {
	mockLoadExperimentAssignment.mockImplementation( async ( experimentName ) => ( {
		experimentName,
		variationName: variations[ experimentName ] ?? null,
		retrievedTimestamp: Date.now(),
		ttl: 60,
	} ) );
}

function keepAssignmentLoading( loadingExperiment: string ) {
	mockLoadExperimentAssignment.mockImplementation( ( experimentName ) =>
		experimentName === loadingExperiment
			? new Promise( () => {} )
			: Promise.resolve( {
					experimentName,
					variationName: null,
					retrievedTimestamp: Date.now(),
					ttl: 60,
				} )
	);
}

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

const DEFAULT_PLANS = {
	1: {
		current_plan: true,
		original_price: { amount: 0 },
		cost_overrides: [],
	},
};

function mockOverviewApis( plans: object = DEFAULT_PLANS, purchases: object[] = [] ) {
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
			plans,
		} );

	const api = nock( 'https://public-api.wordpress.com' ).persist();
	api.get( '/rest/v1.1/products/' ).query( true ).reply( 200, {} );
	api.get( '/rest/v1.2/upgrades' ).query( { site: site.ID } ).reply( 200, purchases );
	api.get( `/wp/v2/sites/${ site.ID }/themes` ).query( true ).reply( 200, [] );
	api.get( `/wpcom/v2/sites/${ site.ID }/launchpad` ).query( true ).reply( 200, { checklist: [] } );
	api.get( `/wpcom/v2/sites/${ site.ID }/preview-links` ).query( true ).reply( 200, [] );
	api
		.get( `/wpcom/v2/sites/${ site.ID }/scan` )
		.query( true )
		.reply( 200, { state: 'idle', threats: [] } );
	api.get( `/wpcom/v2/sites/${ site.ID }/site-profiler/pages` ).query( true ).reply( 200, [] );
	api.get( `/wpcom/v2/sites/${ site.ID }/staging-site/sync-state` ).query( true ).reply( 200, {} );
}

describe( '<SiteOverviewScreen>', () => {
	beforeEach( () => {
		window.history.replaceState( {}, '', '/' );
		assignVariations( {} );
		mockOverviewApis();
	} );

	describe( 'header', () => {
		beforeEach( () => {
			mockSiteOverview( site );
		} );

		test( 'shows a link to the site’s WP Admin', async () => {
			mockSite( site );

			await renderLoaded( <SiteOverviewScreen siteSlug={ site.slug } /> );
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
					me: true,
				},
			};
			mockSiteOverview( site );
			mockSite( {
				...site,
				jetpack: true,
				jetpack_modules: [ 'sso' ],
				options: { ...site.options, jetpack_sso_require_two_step: true },
			} as Site );

			await renderLoaded( <SiteOverviewScreen siteSlug={ site.slug } />, {
				config: configWithMeSupport,
				user: { two_step_enabled: false } as User,
			} );
			await screen.findByRole( 'heading', { name: 'Test Site' } );

			expect(
				await screen.findByText( 'Set up two-step authentication to access WP Admin' )
			).toBeVisible();
			expect( screen.getByText( /Test Site requires two-step authentication/ ) ).toBeVisible();
		} );

		describe( 'when Jetpack Monitor watches the site', () => {
			const monitoredSite = {
				...site,
				jetpack: true,
				is_wpcom_atomic: true,
				jetpack_modules: [ 'monitor' ],
				capabilities: { manage_options: true },
			} as Site;
			const downStatus = {
				status: false,
				monitor_url: 'https://test-site.wordpress.com',
				last_status_change: '2026-01-05 10:30:00',
			};
			const downNotice = 'Your site appears to be down for visitors';

			function mockMonitorStatus( statusCode: number, body: object ) {
				const onRequest = vi.fn();
				nock( 'https://public-api.wordpress.com' )
					.persist()
					.get( `/wpcom/v2/sites/${ site.ID }/jetpack-monitor-status` )
					.query( true )
					.reply( () => {
						onRequest();
						return [ statusCode, body ];
					} );
				return onRequest;
			}

			beforeEach( () => {
				mockSiteOverview( site );
			} );

			test( 'shows that the site is down, since when, and how to fix it', async () => {
				mockSite( monitoredSite );
				mockMonitorStatus( 200, downStatus );

				await renderLoaded( <SiteOverviewScreen siteSlug={ site.slug } /> );

				expect( await screen.findByText( downNotice ) ).toBeVisible();
				expect( screen.getByText( /Jetpack Monitor reported .*Jan 5, 2026/ ) ).toBeVisible();
				expect( screen.getByRole( 'link', { name: 'Restore from a backup' } ) ).toHaveAttribute(
					'href',
					`/sites/${ site.slug }/backups`
				);
				expect( screen.getByRole( 'link', { name: 'Connect over SFTP/SSH' } ) ).toHaveAttribute(
					'href',
					`/sites/${ site.slug }/settings/sftp-ssh`
				);
			} );

			test.each( [
				[ 403, { code: 'unauthorized', message: 'Not authorized.' } ],
				[ 500, { code: 'server_error', message: 'Server error.' } ],
			] )(
				'hides the notice when a later request for the status fails with %i',
				async ( statusCode, body ) => {
					mockSite( monitoredSite );
					nock( 'https://public-api.wordpress.com' )
						.get( `/wpcom/v2/sites/${ site.ID }/jetpack-monitor-status` )
						.query( true )
						.reply( 200, downStatus )
						.get( `/wpcom/v2/sites/${ site.ID }/jetpack-monitor-status` )
						.query( true )
						.reply( statusCode, body );
					const { queryClient } = await renderLoaded(
						<SiteOverviewScreen siteSlug={ site.slug } />
					);
					expect( await screen.findByText( downNotice ) ).toBeVisible();

					const { queryKey } = siteJetpackMonitorStatusQuery( site.ID );
					await act( () => queryClient.refetchQueries( { queryKey } ) );

					expect( queryClient.getQueryState( queryKey ) ).toMatchObject( {
						status: 'error',
						data: downStatus,
					} );
					await waitFor( () => expect( screen.queryByText( downNotice ) ).not.toBeInTheDocument() );
				}
			);

			test.each( [
				[ 'the site is up', 200, { ...downStatus, status: true } ],
				[ 'the site was never checked', 200, { ...downStatus, last_status_change: null } ],
				[
					'the last status change is a zero date',
					200,
					{ ...downStatus, last_status_change: '0000-00-00 00:00:00' },
				],
				[ 'Monitor is off', 400, { code: 'monitor_not_active', message: 'Not active.' } ],
				[ 'the request is refused', 403, { code: 'unauthorized', message: 'Not authorized.' } ],
			] )( 'shows no down notice when %s', async ( _, statusCode, body ) => {
				mockSite( monitoredSite );
				const onRequest = mockMonitorStatus( statusCode, body );

				await renderLoaded( <SiteOverviewScreen siteSlug={ site.slug } /> );

				expect( await getCard( 'Visibility' ) ).toBeVisible();
				expect( onRequest ).toHaveBeenCalledTimes( 1 );
				expect( screen.queryByText( downNotice ) ).not.toBeInTheDocument();
			} );

			test( 'shows only the unreachable notice when Jetpack cannot reach the site', async () => {
				nock( 'https://public-api.wordpress.com' ).post( '/rest/v1.1/logstash' ).reply( 200 );
				mockSite( {
					...monitoredSite,
					__inaccessible_jetpack_error: new Error( 'Connection failed' ),
				} as Site );
				const onRequest = mockMonitorStatus( 200, downStatus );

				await renderLoaded( <SiteOverviewScreen siteSlug={ site.slug } /> );

				expect( await screen.findByText( 'Your site isn’t responding' ) ).toBeVisible();
				expect( screen.queryByText( downNotice ) ).not.toBeInTheDocument();
				expect( onRequest ).not.toHaveBeenCalled();
			} );

			test.each( [
				[ 'a Simple site', { jetpack: false, is_wpcom_atomic: false } ],
				[ 'a self-hosted site', { is_wpcom_atomic: false, jetpack_connection: true } ],
				[ 'a user who cannot manage the site', { capabilities: { manage_options: false } } ],
				[ 'a site with the Monitor module off', { jetpack_modules: [] } ],
			] )( 'does not request the status for %s', async ( _, overrides ) => {
				mockSite( { ...monitoredSite, ...overrides } as Site );
				const onRequest = mockMonitorStatus( 200, downStatus );

				await renderLoaded( <SiteOverviewScreen siteSlug={ site.slug } /> );

				expect( await getCard( 'Visibility' ) ).toBeVisible();
				expect( onRequest ).not.toHaveBeenCalled();
				expect( screen.queryByText( downNotice ) ).not.toBeInTheDocument();
			} );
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
			const { unmount } = await renderLoaded( <SiteOverviewScreen siteSlug={ site.slug } /> );
			expect( await screen.findByText( 'Your site is out of storage' ) ).toBeVisible();
			expect( screen.queryByText( 'Your site is ready' ) ).not.toBeInTheDocument();
			unmount();

			mockSite( migratedSite );
			await renderLoaded(
				<SiteOverviewScreen siteSlug={ site.slug } search={ { migration: 'completed' } } />
			);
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

			await renderLoaded( <SiteOverviewScreen siteSlug={ site.slug } /> );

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

			await renderLoaded( <SiteOverviewScreen siteSlug={ site.slug } /> );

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

			await renderLoaded( <SiteOverviewScreen siteSlug={ site.slug } /> );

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

			await renderLoaded( <SiteOverviewScreen siteSlug={ site.slug } /> );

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

			await renderLoaded( <SiteOverviewScreen siteSlug={ site.slug } /> );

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

			await renderLoaded( <SiteOverviewScreen siteSlug={ site.slug } /> );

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

			await renderLoaded( <SiteOverviewScreen siteSlug={ site.slug } /> );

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

			await renderLoaded( <SiteOverviewScreen siteSlug={ site.slug } /> );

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

			await renderLoaded( <SiteOverviewScreen siteSlug={ site.slug } /> );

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
		};

		const session = ( state: string, extra = {} ) => ( {
			session_id: 'abc123',
			status: 'new',
			state,
			source_digest: 'digest',
			preview_summary: { pages: 12 },
			site_url: '',
			...extra,
		} );

		const mockNoPreviewSites = () =>
			nock( 'https://public-api.wordpress.com' )
				.get( '/wpcom/v2/wow-funnel/pending' )
				.query( true )
				.reply( 200, { pending: false } );

		// What `/sites` returns; a test sets it to `completedImport` to have the move finished.
		let currentSite: Site;
		const completedImport = {
			...site,
			site_migration: {
				type: 'static-import',
				status_v2: 'completed',
				source_domain: 'busybearscleaning.com',
				source_domain_connectable: true,
				completed_at: Math.floor( Date.now() / 1000 ) - 60,
			},
		} as unknown as Site;

		beforeEach( () => {
			currentSite = site;
			nock( 'https://public-api.wordpress.com' )
				.persist()
				.get( `/rest/v1.1/sites/${ site.slug }` )
				.query( true )
				.reply( 200, () => currentSite );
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
			await renderLoaded( <SiteOverviewScreen siteSlug={ site.slug } search={ search } /> );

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
			await renderLoaded( <SiteOverviewScreen siteSlug={ site.slug } search={ search } /> );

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
			await renderLoaded( <SiteOverviewScreen siteSlug={ site.slug } search={ search } /> );

			await waitFor( () => expect( approve.isDone() ).toBe( true ) );
			expect( screen.getByRole( 'heading', { name: 'Copying your site' } ) ).toBeVisible();
			expect( screen.queryByText( 'Your move hasn’t started yet' ) ).not.toBeInTheDocument();
			expect( screen.queryByText( 'We can’t import this site' ) ).not.toBeInTheDocument();
			expect( screen.queryByText( 'Your site is ready' ) ).not.toBeInTheDocument();
		} );

		test( 'confirms the finished move with the migration completed notice', async () => {
			mockNoPreviewSites();
			nock( 'https://public-api.wordpress.com' )
				.get( '/wpcom/v2/static-site-import-session/abc123' )
				.query( true )
				.reply( 200, session( 'finished', { site_url: site.URL } ) );
			currentSite = completedImport;

			mockSiteOverview( site );
			await renderLoaded( <SiteOverviewScreen siteSlug={ site.slug } search={ search } /> );

			expect( await screen.findByText( 'Your site is ready' ) ).toBeVisible();
			expect(
				screen.getByText(
					'We’ve copied over busybearscleaning.com. Connect your domain name so visitors find the new site.'
				)
			).toBeVisible();
			expect( screen.getByRole( 'link', { name: 'Connect domain name' } ) ).toHaveAttribute(
				'href',
				expect.stringContaining( 'initialQuery=busybearscleaning.com' )
			);
		} );

		test( 'shows the failed move in place of the overview when the move failed', async () => {
			nock( 'https://public-api.wordpress.com' )
				.get( '/wpcom/v2/static-site-import-session/abc123' )
				.query( true )
				.reply( 200, session( 'failed' ) );

			mockSiteOverview( site );
			await renderLoaded( <SiteOverviewScreen siteSlug={ site.slug } search={ search } /> );

			expect( await screen.findByText( 'Your move stopped' ) ).toBeVisible();
			expect( screen.getByRole( 'button', { name: 'Let our team move it' } ) ).toBeVisible();
			expect( screen.queryByText( 'We can’t import this site' ) ).not.toBeInTheDocument();
		} );

		describe( 'preview site', () => {
			const shareUrl = 'https://busybears.wpcomstaging.com/?share=code';

			test( 'offers to keep a finished preview in place of the upgrade cards', async () => {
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
				await renderLoaded(
					<SiteOverviewScreen siteSlug={ previewSite.slug } search={ search } />
				);

				await waitFor( () => {
					expect(
						screen.getByRole( 'heading', { name: 'Your site is ready to launch' } )
					).toBeVisible();
					expect( screen.getByRole( 'link', { name: /View site/ } ) ).toHaveAttribute(
						'href',
						shareUrl
					);
					expect( screen.getByRole( 'button', { name: 'Share preview' } ) ).toBeVisible();
					expect( screen.getByRole( 'link', { name: 'Pick a plan & launch' } ) ).toHaveAttribute(
						'href',
						expect.stringMatching(
							new RegExp( `/setup/launch-site\\?siteSlug=${ previewSite.slug }.*hide_free_plan=1` )
						)
					);
					expect( screen.getByText( 'Work on it with AI' ) ).toBeVisible();
				} );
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
			await renderLoaded( <SiteOverviewScreen siteSlug={ site.slug } search={ search } /> );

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
			await renderLoaded( <SiteOverviewScreen siteSlug={ site.slug } search={ search } /> );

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
			await renderLoaded( <SiteOverviewScreen siteSlug={ site.slug } search={ search } /> );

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
			currentSite = completedImport;

			mockSiteOverview( site );
			await renderLoaded( <SiteOverviewScreen siteSlug={ site.slug } search={ search } /> );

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
			await renderLoaded( <SiteOverviewScreen siteSlug={ site.slug } search={ search } /> );

			expect( await screen.findByText( 'We can’t import this site' ) ).toBeVisible();
			expect( screen.queryByText( 'Your move stopped' ) ).not.toBeInTheDocument();
		} );
	} );

	describe( 'free-site upsells experiments', () => {
		const freeSite = {
			...site,
			plan: {
				product_slug: DotcomPlans.FREE_PLAN,
				product_name_short: 'Free',
				is_free: true,
			},
		} as unknown as Site;

		const freeAndPersonalPlans = {
			1: {
				product_slug: DotcomPlans.FREE_PLAN,
				current_plan: true,
				original_price: { amount: 0 },
				cost_overrides: [],
			},
			1009: {
				product_slug: DotcomPlans.PERSONAL,
				raw_price_integer: 4800,
				currency_code: 'USD',
				original_price: { amount: 48 },
				cost_overrides: [],
			},
		};

		// The suite's plans reply has no Personal plan to price, and the first reply registered wins.
		function mockFreeSite( {
			plans = freeAndPersonalPlans,
			purchases = [],
			domainSuggestions = [],
			maxStorageBytes = 1024 ** 3,
		}: {
			plans?: object;
			purchases?: object[];
			domainSuggestions?: object[];
			maxStorageBytes?: number;
		} = {} ) {
			nock.cleanAll();
			mockOverviewApis( plans, purchases );
			nock( 'https://public-api.wordpress.com' )
				.persist()
				.get( '/rest/v1.1/domains/suggestions' )
				.query( true )
				.reply( 200, domainSuggestions );
			mockMediaStorage( freeSite, { max_storage_bytes: maxStorageBytes } );
			mockSite( freeSite );
			mockSiteOverview( freeSite );
		}

		test( 'shows today’s Plan card and header in control', async () => {
			assignVariations( {
				[ PLAN_OFFER_EXPERIMENT ]: 'control',
				[ UPGRADE_BUTTON_EXPERIMENT ]: 'control',
			} );
			mockFreeSite();

			await renderLoaded( <SiteOverviewScreen siteSlug={ site.slug } /> );

			expect( await getCard( 'Plan' ) ).toBeVisible();
			expect( screen.getByRole( 'link', { name: /WP Admin/ } ) ).toHaveClass( 'is-primary' );
			expect( screen.queryByRole( 'link', { name: 'Upgrade' } ) ).not.toBeInTheDocument();
			expect( screen.queryByText( 'Personal adds' ) ).not.toBeInTheDocument();
		} );

		test( 'holds back only the Plan card while its assignment loads', async () => {
			keepAssignmentLoading( PLAN_OFFER_EXPERIMENT );
			mockFreeSite();

			render( <SiteOverviewScreen siteSlug={ site.slug } /> );

			expect( await getCard( 'Visibility' ) ).toBeVisible();
			expect( await getCard( 'Plan' ) ).toHaveClass( 'dashboard-overview-card--disabled' );
			expect( screen.getByRole( 'link', { name: /WP Admin/ } ) ).toBeVisible();
			expect( screen.queryByText( 'Personal adds' ) ).not.toBeInTheDocument();
		} );

		test( 'keeps WP Admin as the main button while the upgrade button assignment loads', async () => {
			keepAssignmentLoading( UPGRADE_BUTTON_EXPERIMENT );
			mockFreeSite();

			render( <SiteOverviewScreen siteSlug={ site.slug } /> );

			expect( await screen.findByRole( 'link', { name: /WP Admin/ } ) ).toHaveClass( 'is-primary' );
			expect( screen.queryByRole( 'link', { name: 'Upgrade' } ) ).not.toBeInTheDocument();
		} );

		test( 'sells Personal, with a domain, in the Plan card in plan_offer', async () => {
			assignVariations( { [ PLAN_OFFER_EXPERIMENT ]: 'plan_offer' } );
			mockFreeSite();

			await renderLoaded( <SiteOverviewScreen siteSlug={ site.slug } /> );

			const planCard = await getCard( 'Personal adds' );
			expect( planCard ).toHaveTextContent( 'Free forever' );
			expect( planCard ).toHaveTextContent( 'free for the first year' );
			expect( planCard ).toHaveTextContent( 'No ads on your site' );
			expect( await screen.findByText( '$4/mo, billed yearly' ) ).toBeVisible();
			expect( screen.getByRole( 'link', { name: 'Get Personal' } ) ).toHaveAttribute(
				'href',
				expect.stringContaining( `/checkout/${ site.slug }/${ DotcomPlans.PERSONAL }` )
			);
			expect( screen.getByRole( 'link', { name: /WP Admin/ } ) ).toHaveClass( 'is-primary' );
		} );

		test( 'lists what Personal adds, with a generic domain line when there is no suggestion', async () => {
			assignVariations( { [ PLAN_OFFER_EXPERIMENT ]: 'plan_offer' } );
			mockFreeSite();

			await renderLoaded( <SiteOverviewScreen siteSlug={ site.slug } /> );

			const features = await screen.findByRole( 'list', { name: 'Personal adds' } );
			expect( within( features ).getAllByRole( 'listitem' ) ).toHaveLength( 3 );
			await waitFor( () =>
				expect( features ).toHaveTextContent( 'Your own domain, free for the first year' )
			);
		} );

		test.each( [
			[
				'names a suggested domain and adds it to the cart',
				undefined,
				'test-site.com, free for the first year',
				`${ DotcomPlans.PERSONAL },domain_reg:test-site.com`,
			],
			[
				'neither names a premium domain nor adds it to the cart',
				true,
				'Your own domain, free for the first year',
				DotcomPlans.PERSONAL,
			],
		] )( '%s in plan_offer', async ( _, is_premium, domainLine, products ) => {
			assignVariations( { [ PLAN_OFFER_EXPERIMENT ]: 'plan_offer' } );
			mockFreeSite( {
				domainSuggestions: [
					{ domain_name: 'test-site.com', product_slug: 'domain_reg', is_premium },
				],
			} );

			await renderLoaded( <SiteOverviewScreen siteSlug={ site.slug } /> );

			const features = await screen.findByRole( 'list', { name: 'Personal adds' } );
			await waitFor( () => expect( features ).toHaveTextContent( domainLine ) );
			expect( screen.getByRole( 'link', { name: 'Get Personal' } ) ).toHaveAttribute(
				'href',
				expect.stringContaining( `/checkout/${ site.slug }/${ products }?` )
			);
		} );

		test.each( [
			[ 'links to all purchases when the Free site has one', [ { ID: 7, blog_id: site.ID } ], 1 ],
			[ 'has no purchases link when the Free site has none', [], 0 ],
		] )( '%s in plan_offer', async ( _, purchases, count ) => {
			assignVariations( { [ PLAN_OFFER_EXPERIMENT ]: 'plan_offer' } );
			mockFreeSite( { purchases } );

			const { queryClient } = await renderLoaded( <SiteOverviewScreen siteSlug={ site.slug } /> );

			await getCard( 'Personal adds' );
			await waitFor( () =>
				expect( queryClient.getQueryData( sitePurchasesQuery( site.ID ).queryKey ) ).toHaveLength(
					count
				)
			);
			await waitFor( () =>
				expect( screen.queryAllByText( 'See all purchases' ) ).toHaveLength( count )
			);
		} );

		test.each( [
			[ 'compares Personal’s storage with a smaller limit', 1, [ '6 GB storage, up from 1 GB' ] ],
			[ 'leaves out storage when the site already has more', 11, [] ],
		] )( '%s in plan_offer', async ( _, maxStorageGb, storageLines ) => {
			assignVariations( { [ PLAN_OFFER_EXPERIMENT ]: 'plan_offer' } );
			mockFreeSite( { maxStorageBytes: maxStorageGb * 1024 ** 3 } );

			await renderLoaded( <SiteOverviewScreen siteSlug={ site.slug } /> );

			const features = await screen.findByRole( 'list', { name: 'Personal adds' } );
			await waitFor( () =>
				expect(
					within( features )
						.queryAllByText( /storage/ )
						.map( ( line ) => line.textContent )
				).toEqual( storageLines )
			);
		} );

		test( 'says the price is for the first year when Personal has an introductory offer', async () => {
			assignVariations( { [ PLAN_OFFER_EXPERIMENT ]: 'plan_offer' } );
			mockFreeSite( {
				plans: {
					...freeAndPersonalPlans,
					1009: {
						...freeAndPersonalPlans[ 1009 ],
						introductory_offer_raw_price_integer: 2400,
						introductory_offer_interval_unit: 'year',
						introductory_offer_interval_count: 1,
					},
				},
			} );

			await renderLoaded( <SiteOverviewScreen siteSlug={ site.slug } /> );

			expect( await screen.findByText( '$2/mo for the first year, billed yearly' ) ).toBeVisible();
		} );

		test( 'leaves out the price in plan_offer when Personal can’t be priced', async () => {
			assignVariations( { [ PLAN_OFFER_EXPERIMENT ]: 'plan_offer' } );
			mockFreeSite( { plans: { 1: freeAndPersonalPlans[ 1 ] } } );

			await renderLoaded( <SiteOverviewScreen siteSlug={ site.slug } /> );

			const planCard = await getCard( 'Personal adds' );
			await waitFor( () =>
				expect(
					planCard.querySelector( '.dashboard-text-blur--is-blurred' )
				).not.toBeInTheDocument()
			);
			expect( screen.queryByText( /billed yearly/ ) ).not.toBeInTheDocument();
			expect( screen.getByRole( 'link', { name: 'Get Personal' } ) ).toBeVisible();
		} );

		test( 'adds a secondary Upgrade button before WP Admin in upgrade_button', async () => {
			assignVariations( { [ UPGRADE_BUTTON_EXPERIMENT ]: 'upgrade_button' } );
			mockFreeSite();

			await renderLoaded( <SiteOverviewScreen siteSlug={ site.slug } /> );

			const upgrade = await screen.findByRole( 'link', { name: 'Upgrade' } );
			const wpAdmin = screen.getByRole( 'link', { name: /WP Admin/ } );
			expect( upgrade ).toHaveClass( 'is-secondary' );
			expect( upgrade ).toHaveAttribute(
				'href',
				expect.stringContaining( 'ref=site-overview-header-upgrade' )
			);
			expect( wpAdmin ).toHaveClass( 'is-primary' );
			expect( upgrade.compareDocumentPosition( wpAdmin ) ).toBe( Node.DOCUMENT_POSITION_FOLLOWING );
			expect( screen.queryByText( 'Personal adds' ) ).not.toBeInTheDocument();
		} );

		test( 'shows both changes when the user is in both treatments', async () => {
			assignVariations( {
				[ PLAN_OFFER_EXPERIMENT ]: 'plan_offer',
				[ UPGRADE_BUTTON_EXPERIMENT ]: 'upgrade_button',
			} );
			mockFreeSite();

			await renderLoaded( <SiteOverviewScreen siteSlug={ site.slug } /> );

			expect( await getCard( 'Personal adds' ) ).toBeVisible();
			expect( screen.getByRole( 'link', { name: 'Upgrade' } ) ).toBeVisible();
		} );

		test.each( [
			[ PLAN_OFFER_EXPERIMENT, 'plan_offer', 'site-overview-plan-offer' ],
			[ UPGRADE_BUTTON_EXPERIMENT, 'upgrade_button', 'site-overview-header-upgrade' ],
		] )(
			'records the variation on the %s upsell impression',
			async ( experimentName, variation, upsellId ) => {
				assignVariations( { [ experimentName ]: variation } );
				mockFreeSite();

				const { recordTracksEvent } = await renderLoaded(
					<SiteOverviewScreen siteSlug={ site.slug } />
				);

				await waitFor( () =>
					expect( recordTracksEvent ).toHaveBeenCalledWith(
						'calypso_dashboard_upsell_impression',
						expect.objectContaining( { upsell_id: upsellId, variation } )
					)
				);
			}
		);

		test( 'records the variation when the plan_offer Plan card itself is clicked', async () => {
			assignVariations( { [ PLAN_OFFER_EXPERIMENT ]: 'plan_offer' } );
			mockFreeSite();

			const { recordTracksEvent } = await renderLoaded(
				<SiteOverviewScreen siteSlug={ site.slug } />
			);

			await userEvent.click( await screen.findByRole( 'link', { name: /Plan.*Free forever/ } ) );

			expect( recordTracksEvent ).toHaveBeenCalledWith(
				'calypso_dashboard_overview_card_click',
				expect.objectContaining( { card_id: 'site-overview-plan', variation: 'plan_offer' } )
			);
		} );
	} );
} );
