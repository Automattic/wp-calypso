/**
 * @vitest-environment jsdom
 */

import { DomainSubtype, DotcomPlans } from '@automattic/api-core';
import { screen, waitFor } from '@testing-library/react';
import nock from 'nock';
import { vi } from 'vitest';
import { useExperiment } from 'calypso/lib/explat';
import SiteOverview from '..';
import { APP_CONTEXT_DEFAULT_CONFIG } from '../../../../../app/context';
import { render } from '../../../../../test-utils';
import type { AppConfig } from '../../../../../app/context';
import type { Site, User } from '@automattic/api-core';

vi.mock( 'calypso/lib/explat', () => ( {
	useExperiment: vi.fn(),
} ) );

const mockUseExperiment = vi.mocked( useExperiment );

function assignVariation( variationName: string ) {
	mockUseExperiment.mockImplementation( ( experimentName ) => [
		false,
		experimentName === 'calypso_site_overview_free_upsells_202701_v1'
			? { experimentName, variationName, retrievedTimestamp: Date.now(), ttl: 60 }
			: null,
	] );
}

const site = {
	ID: 1,
	name: 'Test Site',
	slug: 'test-site.wordpress.com',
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

describe( '<SiteOverview>', () => {
	beforeEach( () => {
		mockUseExperiment.mockReset();
		mockUseExperiment.mockReturnValue( [ false, null ] );

		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( '/rest/v1.1/me/preferences' )
			.query( true )
			.reply( 200, { calypso_preferences: {} } );

		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.2/all-domains' )
			.query( true )
			.reply( 200, { domains: [] } );

		nock( 'https://public-api.wordpress.com' )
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
	} );

	describe( 'header', () => {
		test( 'shows a link to the site’s WP Admin', async () => {
			mockSite( site );

			render( <SiteOverview siteSlug={ site.slug } /> );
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
			mockSite( {
				...site,
				jetpack: true,
				jetpack_modules: [ 'sso' ],
				options: { ...site.options, jetpack_sso_require_two_step: true },
			} as Site );

			render( <SiteOverview siteSlug={ site.slug } />, {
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
			nock( 'https://public-api.wordpress.com' )
				.persist()
				.get( `/rest/v1.1/sites/${ site.ID }/media-storage` )
				.query( true )
				.reply( 200, { max_storage_bytes: 1000, storage_used_bytes: 2000 } );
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
			const { unmount } = render( <SiteOverview siteSlug={ site.slug } /> );
			expect( await screen.findByText( 'Your site is out of storage' ) ).toBeVisible();
			expect( screen.queryByText( 'Your site is ready' ) ).not.toBeInTheDocument();
			unmount();

			mockSite( migratedSite );
			render( <SiteOverview siteSlug={ site.slug } search={ { migration: 'completed' } } /> );
			expect( await screen.findByText( 'Your site is out of storage' ) ).toBeVisible();
			expect( screen.getByText( 'Your site is ready' ) ).toBeVisible();
		} );
	} );

	describe( 'cards', () => {
		test( 'shows cards for a site with a free plan', async () => {
			mockSite( {
				...site,
				plan: {
					product_name_short: 'Free',
					is_free: true,
				},
			} as unknown as Site );

			render( <SiteOverview siteSlug={ site.slug } /> );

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

			render( <SiteOverview siteSlug={ site.slug } /> );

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

			render( <SiteOverview siteSlug={ site.slug } /> );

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

			render( <SiteOverview siteSlug={ site.slug } /> );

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

			render( <SiteOverview siteSlug={ site.slug } /> );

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

			render( <SiteOverview siteSlug={ site.slug } /> );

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

			render( <SiteOverview siteSlug={ site.slug } /> );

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

			render( <SiteOverview siteSlug={ site.slug } /> );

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

			render( <SiteOverview siteSlug={ site.slug } /> );

			await screen.findByRole( 'heading', { name: 'Test Site' } );

			expect( await getCard( 'Last backup' ) ).toHaveTextContent( 'Connection issue' );
			expect( await getCard( 'Last scan' ) ).toHaveTextContent( 'Connection issue' );
			expect( await getCard( 'Performance' ) ).toHaveTextContent( 'Connection issue' );
			expect( await getCard( 'Visibility' ) ).toHaveTextContent( 'Connection issue' );
			expect( await getCard( 'Plan' ) ).toBeVisible();
		} );
	} );

	describe( 'free-site upsells experiment', () => {
		const freeSite = {
			...site,
			plan: {
				product_slug: DotcomPlans.FREE_PLAN,
				product_name_short: 'Free',
				is_free: true,
			},
		} as unknown as Site;

		// Replaces the suite's one-off plans reply, which has no Personal plan to price.
		function mockExperimentApis( {
			domains = [],
			hasPersonal = true,
		}: { domains?: object[]; hasPersonal?: boolean } = {} ) {
			nock.cleanAll();
			nock( 'https://public-api.wordpress.com' )
				.persist()
				.get( '/rest/v1.1/me/preferences' )
				.query( true )
				.reply( 200, { calypso_preferences: {} } );
			nock( 'https://public-api.wordpress.com' )
				.get( '/rest/v1.2/all-domains' )
				.query( true )
				.reply( 200, { domains } );
			nock( 'https://public-api.wordpress.com' )
				.persist()
				.get( `/rest/v1.4/sites/${ site.ID }/plans` )
				.query( true )
				.reply( 200, {
					plans: {
						1: {
							product_slug: DotcomPlans.FREE_PLAN,
							current_plan: true,
							original_price: { amount: 0 },
							cost_overrides: [],
						},
						...( hasPersonal && {
							1009: {
								product_slug: DotcomPlans.PERSONAL,
								raw_price_integer: 4800,
								currency_code: 'USD',
								original_price: { amount: 48 },
								cost_overrides: [],
							},
						} ),
					},
				} );
		}

		beforeEach( () => {
			mockExperimentApis();
		} );

		test( 'shows today’s cards in control', async () => {
			assignVariation( 'control' );
			mockSite( freeSite );

			render( <SiteOverview siteSlug={ site.slug } /> );

			expect( await getCard( 'The perfect domain awaits' ) ).toBeVisible();
			expect( screen.getByRole( 'link', { name: /WP Admin/ } ) ).toHaveClass( 'is-primary' );
			expect( screen.queryByRole( 'link', { name: 'Upgrade' } ) ).not.toBeInTheDocument();
			expect( screen.queryByText( 'Personal adds' ) ).not.toBeInTheDocument();
		} );

		test( 'shows no cards or header buttons while the assignment loads', async () => {
			mockUseExperiment.mockReturnValue( [ true, null ] );
			mockSite( freeSite );

			render( <SiteOverview siteSlug={ site.slug } /> );
			await screen.findByRole( 'heading', { name: 'Test Site' } );

			expect( screen.queryAllByRole( 'article' ) ).toHaveLength( 0 );
			expect( screen.queryByRole( 'link', { name: /WP Admin/ } ) ).not.toBeInTheDocument();
		} );

		test( 'shows the Domain card next to the Plan card in domain_card', async () => {
			assignVariation( 'domain_card' );
			mockSite( freeSite );

			render( <SiteOverview siteSlug={ site.slug } /> );

			const domainCard = await getCard( 'Claim your free domain' );
			expect( domainCard ).toHaveTextContent( 'Free for one year with an annual plan.' );
			expect( await getCard( 'Back up your site' ) ).toBeVisible();
			expect( await getCard( 'Scan for security threats' ) ).toBeVisible();
			expect( screen.queryByText( 'The perfect domain awaits' ) ).not.toBeInTheDocument();
		} );

		test( 'shows the site’s own domain in domain_card when it already has one', async () => {
			assignVariation( 'domain_card' );
			mockExperimentApis( {
				domains: [
					{
						domain: 'example.com',
						blog_id: site.ID,
						subtype: { id: DomainSubtype.DOMAIN_REGISTRATION, label: 'Domain Registration' },
					},
				],
			} );
			mockSite( freeSite );

			render( <SiteOverview siteSlug={ site.slug } /> );

			const domainCard = await getCard( 'example.com' );
			expect( domainCard ).toHaveTextContent( 'Manage your domains.' );
			expect( screen.queryByText( 'Claim your free domain' ) ).not.toBeInTheDocument();
		} );

		test( 'shows three activity entries in domain_card', async () => {
			assignVariation( 'domain_card' );
			mockSite( freeSite );
			nock( 'https://public-api.wordpress.com' )
				.get( `/wpcom/v2/sites/${ site.ID }/activity` )
				.query( true )
				.reply( 200, {
					totalItems: 5,
					current: {
						orderedItems: [ 1, 2, 3, 4, 5 ].map( ( n ) => ( {
							activity_id: `activity-${ n }`,
							summary: 'Post published',
							content: { text: `Entry ${ n }` },
							published: '2026-12-01T10:00:00+00:00',
							actor: { name: 'Test User' },
							gridicon: 'posts',
						} ) ),
					},
				} );

			render( <SiteOverview siteSlug={ site.slug } /> );

			expect( await screen.findByText( 'Entry 3' ) ).toBeVisible();
			expect( screen.queryByText( 'Entry 4' ) ).not.toBeInTheDocument();
		} );

		test( 'sells Personal in the Plan card in plan_card', async () => {
			assignVariation( 'plan_card' );
			mockSite( freeSite );

			render( <SiteOverview siteSlug={ site.slug } /> );

			const planCard = await getCard( 'Personal adds' );
			expect( planCard ).toHaveTextContent( 'Free forever' );
			expect( planCard ).toHaveTextContent( 'No ads on your site' );
			expect( await screen.findByText( '$4/mo, billed yearly' ) ).toBeVisible();
			expect( screen.getByRole( 'link', { name: 'Get Personal' } ) ).toHaveAttribute(
				'href',
				expect.stringContaining( `/checkout/${ site.slug }/${ DotcomPlans.PERSONAL }` )
			);
		} );

		test( 'leaves out the price in plan_card when Personal can’t be priced', async () => {
			assignVariation( 'plan_card' );
			mockExperimentApis( { hasPersonal: false } );
			mockSite( freeSite );

			render( <SiteOverview siteSlug={ site.slug } /> );

			const planCard = await getCard( 'Personal adds' );
			await waitFor( () =>
				expect( planCard.querySelector( '.site-overview-upsells__price' ) ).toHaveTextContent(
					/^$/
				)
			);
			expect( screen.queryByText( /billed yearly/ ) ).not.toBeInTheDocument();
			expect( screen.getByRole( 'link', { name: 'Get Personal' } ) ).toBeVisible();
		} );

		test.each( [
			[ 'domain_card', 'site-overview-domain-card' ],
			[ 'plan_card', 'site-overview-plan-card-personal' ],
			[ 'upgrade_button', 'site-overview-header-upgrade' ],
		] )( 'records the variation on the %s upsell impression', async ( variation, upsellId ) => {
			assignVariation( variation );
			mockSite( freeSite );

			const { recordTracksEvent } = render( <SiteOverview siteSlug={ site.slug } /> );

			await waitFor( () =>
				expect( recordTracksEvent ).toHaveBeenCalledWith(
					'calypso_dashboard_upsell_impression',
					expect.objectContaining( { upsell_id: upsellId, variation } )
				)
			);
		} );

		test( 'makes Upgrade the main button in upgrade_button', async () => {
			assignVariation( 'upgrade_button' );
			mockSite( freeSite );

			render( <SiteOverview siteSlug={ site.slug } /> );

			const upgrade = await screen.findByRole( 'link', { name: 'Upgrade' } );
			expect( upgrade ).toHaveClass( 'is-primary' );
			expect( upgrade ).toHaveAttribute(
				'href',
				expect.stringContaining( 'ref=site-overview-header-upgrade' )
			);
			expect( screen.getByRole( 'link', { name: /WP Admin/ } ) ).toHaveClass( 'is-secondary' );
		} );
	} );
} );
