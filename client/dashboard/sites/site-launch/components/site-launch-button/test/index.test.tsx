/**
 * @vitest-environment jsdom
 */

import { browserLocation } from '@automattic/calypso-url';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { vi } from 'vitest';
import { SiteLaunchButton } from '..';
import { render } from '../../../../../test-utils';
import { consumeLaunchCelebration } from '../../../celebration-request';
import type { DomainSummary, Site } from '@automattic/api-core';

const createMockSite = ( options: Partial< Site > = {} ): Site =>
	( {
		ID: 1,
		slug: 'kaonashi.wordpress.com',
		URL: 'https://kaonashi.wordpress.com',
		name: 'Kaonashi',
		launch_status: 'unlaunched' as const,
		plan: {
			product_slug: 'business-bundle',
			product_name: 'Business plan',
			product_name_short: 'Business',
			is_free: false,
		},
		...options,
	} ) as Site;

const createMockDomain = ( domain: string, hasSubscription = true ): DomainSummary =>
	( {
		domain,
		blog_id: 1,
		subscription_id: hasSubscription ? 123 : null,
	} ) as unknown as DomainSummary;

const mockDomainsApi = ( domains: DomainSummary[] = [] ) => {
	nock( 'https://public-api.wordpress.com' )
		.persist()
		.get( '/rest/v1.2/all-domains' )
		.query( true )
		.reply( 200, { domains } );
};

const mockLaunchApi = () =>
	nock( 'https://public-api.wordpress.com' )
		.post( /\/sites\/1\/launch$/ )
		.reply( 200, {} );

describe( '<SiteLaunchButton>', () => {
	test( 'launches a paid site with a custom domain in place, without a modal', async () => {
		const user = userEvent.setup();
		mockDomainsApi( [
			createMockDomain( 'kaonashi.wordpress.com', false ),
			createMockDomain( 'kaonashi.com' ),
		] );
		const launchScope = mockLaunchApi();
		const assign = vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );

		try {
			render( <SiteLaunchButton site={ createMockSite() } tracksContext="test" /> );

			const launchButton = await screen.findByRole( 'button', { name: 'Launch your site' } );
			await user.click( launchButton );

			await waitFor( () => expect( launchScope.isDone() ).toBe( true ) );
			await waitFor( () => expect( launchButton ).not.toHaveClass( 'is-busy' ) );
			expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();
			expect( assign ).not.toHaveBeenCalled();
			expect( consumeLaunchCelebration( 1 ) ).toBe( true );
		} finally {
			assign.mockRestore();
		}
	} );

	test( 'does not open the modal for a paid site without a custom domain', async () => {
		mockDomainsApi( [ createMockDomain( 'kaonashi.wordpress.com', false ) ] );

		render( <SiteLaunchButton site={ createMockSite() } tracksContext="test" /> );

		const launchLink = await screen.findByRole( 'link', { name: 'Launch your site' } );
		expect( launchLink ).toHaveAttribute( 'href', expect.stringContaining( '/setup/launch-site' ) );
		expect( launchLink ).not.toHaveAttribute(
			'href',
			expect.stringContaining( 'hide_initial_query' )
		);
		expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();
	} );

	test( 'does not open the modal and launches immediately for a hosting-trial site', async () => {
		const user = userEvent.setup();
		mockDomainsApi( [ createMockDomain( 'kaonashi.wordpress.com', false ) ] );
		const launchScope = mockLaunchApi();

		render(
			<SiteLaunchButton
				site={ createMockSite( {
					plan: {
						product_slug: 'wp_bundle_hosting_trial_monthly',
						product_name: 'Hosting Trial',
						is_free: false,
					},
				} as Partial< Site > ) }
				tracksContext="test"
			/>
		);

		await user.click( await screen.findByRole( 'button', { name: 'Launch your site' } ) );

		await waitFor( () => expect( launchScope.isDone() ).toBe( true ) );
		expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();
	} );

	test( 'launches a hosting-trial site immediately even when it has a custom domain', async () => {
		const user = userEvent.setup();
		mockDomainsApi( [
			createMockDomain( 'kaonashi.wordpress.com', false ),
			createMockDomain( 'kaonashi.com' ),
		] );
		const launchScope = mockLaunchApi();

		render(
			<SiteLaunchButton
				site={ createMockSite( {
					plan: {
						product_slug: 'wp_bundle_hosting_trial_monthly',
						product_name: 'Hosting Trial',
						is_free: false,
					},
				} as Partial< Site > ) }
				tracksContext="test"
			/>
		);

		await user.click( await screen.findByRole( 'button', { name: 'Launch your site' } ) );

		await waitFor( () => expect( launchScope.isDone() ).toBe( true ) );
		expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();
	} );

	test( 'points Back at the page the launch started from, and post-launch elsewhere', async () => {
		mockDomainsApi( [ createMockDomain( 'kaonashi.wordpress.com', false ) ] );
		window.history.pushState( {}, '', '/sites/kaonashi.wordpress.com/settings/site-visibility' );

		render(
			<SiteLaunchButton
				site={ createMockSite( {
					plan: {
						product_slug: 'free_plan',
						product_name: 'Free',
						is_free: true,
					},
				} as Partial< Site > ) }
				tracksContext="test"
				flowDestination="/sites/kaonashi.wordpress.com"
			/>
		);

		const launchLink = await screen.findByRole( 'link', { name: 'Launch your site' } );
		const query = new URL( launchLink.getAttribute( 'href' ) ?? '', window.location.origin )
			.searchParams;

		expect( query.get( 'back_to' ) ).toContain(
			'/sites/kaonashi.wordpress.com/settings/site-visibility'
		);
		expect( query.get( 'redirect_to' ) ).toContain( '/sites/kaonashi.wordpress.com' );
		expect( query.get( 'redirect_to' ) ).not.toContain( 'site-visibility' );

		window.history.pushState( {}, '', '/' );
	} );

	test( 'an immediate launch stays on the page even when a flow destination is set', async () => {
		const user = userEvent.setup();
		mockDomainsApi( [ createMockDomain( 'kaonashi.wordpress.com', false ) ] );
		const launchScope = mockLaunchApi();

		const assign = vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );
		window.history.replaceState(
			null,
			'',
			'/sites/kaonashi.wordpress.com/settings/site-visibility'
		);
		try {
			render(
				<SiteLaunchButton
					site={ createMockSite( {
						plan: {
							product_slug: 'wp_bundle_hosting_trial_monthly',
							product_name: 'Hosting Trial',
							is_free: false,
						},
					} as Partial< Site > ) }
					tracksContext="test"
					flowDestination="/sites/kaonashi.wordpress.com"
				/>
			);

			const launchButton = await screen.findByRole( 'button', { name: 'Launch your site' } );
			await user.click( launchButton );

			await waitFor( () => expect( launchScope.isDone() ).toBe( true ) );
			await waitFor( () => expect( launchButton ).not.toHaveClass( 'is-busy' ) );
			expect( assign ).not.toHaveBeenCalled();
		} finally {
			assign.mockRestore();
			window.history.replaceState( null, '', '/' );
		}
	} );

	test( 'renders a link to the launch flow for a free site without an immediate launch', async () => {
		mockDomainsApi( [ createMockDomain( 'kaonashi.wordpress.com', false ) ] );

		render(
			<SiteLaunchButton
				site={ createMockSite( {
					plan: {
						product_slug: 'free_plan',
						product_name: 'Free',
						is_free: true,
					},
				} as Partial< Site > ) }
				tracksContext="test"
			/>
		);

		const launchLink = await screen.findByRole( 'link', { name: 'Launch your site' } );
		expect( launchLink ).toHaveAttribute( 'href', expect.stringContaining( '/setup/launch-site' ) );
		expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();
	} );
} );
