/**
 * @vitest-environment jsdom
 */

import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { useState } from 'react';
import SiteLaunchCelebrationModal from '..';
import { render } from '../../../../../test-utils';
import { requestLaunchCelebration } from '../../../celebration-request';
import type { DomainSummary, Site } from '@automattic/api-core';

const createMockSite = ( options: Partial< Site > = {} ): Site =>
	( {
		ID: 1,
		slug: 'test-site.wordpress.com',
		URL: 'https://test-site.wordpress.com',
		launch_status: 'launched' as const,
		plan: {
			is_free: false,
			product_slug: 'business-monthly',
		},
		...options,
	} ) as Site;

const createMockDomain = ( domain: string, hasSubscription = true ): DomainSummary =>
	( {
		domain,
		blog_id: 1,
		subscription_id: hasSubscription ? 123 : null,
	} ) as DomainSummary;

const mockDomainsApi = ( domains: DomainSummary[] = [] ) => {
	nock( 'https://public-api.wordpress.com' )
		.persist()
		.get( '/rest/v1.2/all-domains' )
		.query( true )
		.reply( 200, { domains } );
};

const setupCelebrateLaunchUrl = () => {
	// Set the URL to include the celebrateLaunch param so the modal opens
	const url = new URL( window.location.href );
	url.searchParams.set( 'celebrateLaunch', 'true' );
	window.history.pushState( {}, '', url.toString() );
};

describe( '<SiteLaunchCelebrationModal>', () => {
	beforeEach( () => {
		mockDomainsApi( [] );
	} );

	describe( 'Launch on the page', () => {
		function LaunchOnThisPage( { celebrate }: { celebrate: boolean } ) {
			const [ isLaunched, setIsLaunched ] = useState( false );
			const site = createMockSite( { launch_status: isLaunched ? 'launched' : 'unlaunched' } );

			return (
				<>
					<button
						onClick={ () => {
							if ( celebrate ) {
								requestLaunchCelebration( site.ID );
							}
							setIsLaunched( true );
						} }
					>
						Launch
					</button>
					<SiteLaunchCelebrationModal site={ site } />
				</>
			);
		}

		test( 'opens when a launch on the page asked for it, once the site shows as launched', async () => {
			const user = userEvent.setup();
			render( <LaunchOnThisPage celebrate /> );

			await user.click( await screen.findByRole( 'button', { name: 'Launch' } ) );

			expect( await screen.findByRole( 'dialog' ) ).toBeVisible();
		} );

		test( 'stays closed when the site shows as launched without a request', async () => {
			const user = userEvent.setup();
			render( <LaunchOnThisPage celebrate={ false } /> );

			await user.click( await screen.findByRole( 'button', { name: 'Launch' } ) );
			await new Promise( ( resolve ) => setTimeout( resolve, 100 ) );

			expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();
		} );
	} );

	describe( 'Modal Display', () => {
		test( 'shows the copy-link and view-site actions when launched and celebrateLaunch is present', async () => {
			setupCelebrateLaunchUrl();
			const mockSite = createMockSite();
			render( <SiteLaunchCelebrationModal site={ mockSite } /> );

			expect( await screen.findByRole( 'dialog' ) ).toBeVisible();
			expect( screen.getByRole( 'button', { name: 'Copy link' } ) ).toBeVisible();
			expect( screen.getByRole( 'link', { name: /^View site/ } ) ).toBeVisible();
		} );

		test( 'does not render modal when celebrateLaunch param is missing', () => {
			const mockSite = createMockSite();
			render( <SiteLaunchCelebrationModal site={ mockSite } /> );

			// Modal should not be rendered
			expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();
		} );

		test( 'does not render modal when site launch_status is not launched', () => {
			setupCelebrateLaunchUrl();
			const mockSite = createMockSite( { launch_status: 'unlaunched' as const } );
			render( <SiteLaunchCelebrationModal site={ mockSite } /> );

			// Modal should not be rendered
			expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();
		} );

		test( 'renders modal when launch_status is false (API missing option) and celebrateLaunch is present', async () => {
			setupCelebrateLaunchUrl();
			const mockSite = createMockSite( { launch_status: false } );
			render( <SiteLaunchCelebrationModal site={ mockSite } /> );

			expect( await screen.findByRole( 'dialog' ) ).toBeVisible();
		} );
	} );

	describe( 'Site address', () => {
		test( 'shows, copies, shares and opens the custom domain when it is the primary address', async () => {
			setupCelebrateLaunchUrl();
			const user = userEvent.setup();
			const mockSite = createMockSite( { slug: 'example.com', URL: 'https://example.com' } );

			nock.cleanAll();
			mockDomainsApi( [ createMockDomain( 'example.com' ) ] );
			render( <SiteLaunchCelebrationModal site={ mockSite } /> );

			expect( await screen.findByText( 'example.com' ) ).toBeVisible();
			await user.click( screen.getByRole( 'button', { name: 'Copy link' } ) );

			expect( await navigator.clipboard.readText() ).toBe( 'https://example.com' );
			expect( screen.getByRole( 'link', { name: /^View site/ } ) ).toHaveAttribute(
				'href',
				'https://example.com'
			);
		} );

		test( 'uses the current address everywhere when the custom domain is not primary yet', async () => {
			setupCelebrateLaunchUrl();
			const user = userEvent.setup();
			const mockSite = createMockSite();

			nock.cleanAll();
			mockDomainsApi( [ createMockDomain( 'example.com' ) ] );
			render( <SiteLaunchCelebrationModal site={ mockSite } /> );

			expect( await screen.findByText( 'test-site.wordpress.com' ) ).toBeVisible();
			expect( screen.queryByText( 'example.com' ) ).not.toBeInTheDocument();
			await user.click( screen.getByRole( 'button', { name: 'Copy link' } ) );

			expect( await navigator.clipboard.readText() ).toBe( mockSite.URL );
			expect( screen.getByRole( 'link', { name: /^View site/ } ) ).toHaveAttribute(
				'href',
				mockSite.URL
			);
			expect(
				screen.getByRole( 'link', { name: 'Share on Facebook' } ).getAttribute( 'href' )
			).toContain( encodeURIComponent( mockSite.URL ) );
		} );

		test( 'ignores domains without a subscription when deciding on the domain link', async () => {
			setupCelebrateLaunchUrl();

			nock.cleanAll();
			mockDomainsApi( [ createMockDomain( 'unsubscribed.com', false ) ] );
			render( <SiteLaunchCelebrationModal site={ createMockSite() } /> );

			expect( await screen.findByRole( 'link', { name: 'Get your domain' } ) ).toBeVisible();
		} );
	} );

	describe( 'Query Parameter Removal', () => {
		test( 'removes celebrateLaunch query param when modal closes', async () => {
			setupCelebrateLaunchUrl();
			const user = userEvent.setup();
			const mockSite = createMockSite();
			render( <SiteLaunchCelebrationModal site={ mockSite } /> );

			// Wait for modal to render
			await screen.findByRole( 'dialog' );

			// Close the modal
			await user.click( screen.getByRole( 'button', { name: 'Close' } ) );

			// After component mounts and modal opens, the URL should not contain celebrateLaunch param
			await waitFor( () => {
				expect( window.location.href ).not.toContain( 'celebrateLaunch' );
			} );
		} );

		test( 'keeps the history state when modal closes after a launch on the page', async () => {
			const user = userEvent.setup();
			const mockSite = createMockSite();
			render( <SiteLaunchCelebrationModal site={ mockSite } /> );
			window.history.replaceState( { key: 'router-key' }, '' );

			act( () => requestLaunchCelebration( mockSite.ID ) );
			await screen.findByRole( 'dialog' );
			await user.click( screen.getByRole( 'button', { name: 'Close' } ) );

			await waitFor( () => expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument() );
			expect( window.history.state ).toEqual( { key: 'router-key' } );
		} );
	} );

	describe( 'Copy Button Behavior', () => {
		test( 'copies the full site URL to the clipboard', async () => {
			setupCelebrateLaunchUrl();
			const user = userEvent.setup();
			const mockSite = createMockSite();

			render( <SiteLaunchCelebrationModal site={ mockSite } /> );

			await user.click( await screen.findByRole( 'button', { name: 'Copy link' } ) );

			expect( await navigator.clipboard.readText() ).toBe( mockSite.URL );
		} );
	} );

	describe( 'View Site Navigation', () => {
		test( 'view site link uses site URL and opens in new tab', async () => {
			setupCelebrateLaunchUrl();
			const mockSite = createMockSite( { URL: 'https://mysite.wordpress.com' } );
			render( <SiteLaunchCelebrationModal site={ mockSite } /> );

			// Wait for modal to render
			await screen.findByRole( 'dialog' );

			const viewLink = screen.getByRole( 'link', { name: /^View site/ } );
			expect( viewLink ).toHaveAttribute( 'href', 'https://mysite.wordpress.com' );
			expect( viewLink ).toHaveAttribute( 'target', '_blank' );
		} );
	} );

	describe( 'Share links', () => {
		test( 'share the site URL in a new tab', async () => {
			setupCelebrateLaunchUrl();
			const mockSite = createMockSite( { URL: 'https://mysite.wordpress.com', name: 'My Site' } );
			render( <SiteLaunchCelebrationModal site={ mockSite } /> );

			const shareOnX = await screen.findByRole( 'link', { name: 'Share on X' } );
			expect( shareOnX ).toHaveAttribute(
				'href',
				'https://x.com/intent/post?url=https%3A%2F%2Fmysite.wordpress.com&text=My%20Site'
			);
			expect( shareOnX ).toHaveAttribute( 'target', '_blank' );
		} );
	} );

	describe( 'Upsell Display Logic', () => {
		test( 'shows upsell when no custom domain exists and plan is free', async () => {
			setupCelebrateLaunchUrl();
			const mockSite = createMockSite( {
				plan: {
					product_id: 1,
					product_slug: 'free_plan',
					product_name_short: 'Free',
					product_name_en: 'WordPress.com Free',
					expired: false,
					is_free: true,
					features: { active: [] },
				},
			} );
			render( <SiteLaunchCelebrationModal site={ mockSite } /> );

			// Wait for modal to render first
			await screen.findByRole( 'dialog' );

			// Upsell button should appear for free plan without custom domain
			const upsellLink = await screen.findByRole( 'link', { name: 'Get your domain' } );
			const href = upsellLink.getAttribute( 'href' );
			expect( href ).toMatch( /domain/ );
			expect( href ).toContain( mockSite.slug );
		} );

		test( 'does not show upsell when custom domain exists', async () => {
			setupCelebrateLaunchUrl();
			const mockSite = createMockSite( {
				slug: 'example.com',
				URL: 'https://example.com',
				plan: {
					product_id: 1,
					product_slug: 'free_plan',
					product_name_short: 'Free',
					product_name_en: 'WordPress.com Free',
					expired: false,
					is_free: true,
					features: { active: [] },
				},
			} );
			const customDomain = createMockDomain( 'example.com', true );

			nock.cleanAll();
			mockDomainsApi( [ customDomain ] );
			render( <SiteLaunchCelebrationModal site={ mockSite } /> );

			// Wait for the domain to appear, confirming the API response is loaded
			await screen.findByText( 'example.com' );

			// Upsell button should NOT appear when custom domain is present
			expect( screen.queryByRole( 'link', { name: 'Get your domain' } ) ).not.toBeInTheDocument();
		} );

		test( 'offers a domain, but not a free one, for a monthly paid plan without a custom domain', async () => {
			setupCelebrateLaunchUrl();
			const mockSite = createMockSite( {
				plan: { is_free: false, product_slug: 'business-monthly' },
			} as Partial< Site > );
			render( <SiteLaunchCelebrationModal site={ mockSite } /> );

			expect( await screen.findByRole( 'link', { name: 'Get your domain' } ) ).toBeVisible();
		} );

		test( 'offers the free-domain upsell for an annually billed paid plan without a custom domain', async () => {
			setupCelebrateLaunchUrl();
			const mockSite = createMockSite( {
				plan: { is_free: false, product_slug: 'business-bundle' },
			} as Partial< Site > );
			render( <SiteLaunchCelebrationModal site={ mockSite } /> );

			await screen.findByRole( 'dialog' );
			expect( await screen.findByRole( 'link', { name: 'Get a free domain' } ) ).toBeVisible();
		} );

		test( 'tracks an event when the upsell is clicked', async () => {
			setupCelebrateLaunchUrl();
			const user = userEvent.setup();
			const mockSite = createMockSite( {
				plan: { is_free: false, product_slug: 'business-monthly' },
			} as Partial< Site > );
			const { recordTracksEvent } = render( <SiteLaunchCelebrationModal site={ mockSite } /> );

			await user.click( await screen.findByRole( 'link', { name: 'Get your domain' } ) );

			expect( recordTracksEvent ).toHaveBeenCalledWith(
				'calypso_launchpad_celebration_modal_upsell_clicked',
				{ product_slug: 'business-monthly' }
			);
		} );
	} );

	describe( 'Analytics Tracking', () => {
		test( 'tracks celebration modal view when modal opens', async () => {
			setupCelebrateLaunchUrl();
			const mockSite = createMockSite();
			const { recordTracksEvent } = render( <SiteLaunchCelebrationModal site={ mockSite } /> );

			// Wait for modal to render and analytics to fire
			await screen.findByRole( 'dialog' );

			expect( recordTracksEvent ).toHaveBeenCalledWith(
				'calypso_launchpad_celebration_modal_view',
				{
					product_slug: 'business-monthly',
				}
			);
		} );

		test( 'still fires modal view event when site has no plan', async () => {
			setupCelebrateLaunchUrl();
			const mockSite = createMockSite( { plan: undefined } );
			const { recordTracksEvent } = render( <SiteLaunchCelebrationModal site={ mockSite } /> );

			// Wait for modal to render and analytics to fire
			await screen.findByRole( 'dialog' );

			expect( recordTracksEvent ).toHaveBeenCalledWith(
				'calypso_launchpad_celebration_modal_view',
				{
					product_slug: undefined,
				}
			);
		} );
	} );
} );
