/**
 * @vitest-environment jsdom
 */

import { browserLocation } from '@automattic/calypso-url';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { useState } from 'react';
import { vi } from 'vitest';
import { SiteLaunchButton } from '..';
import Snackbars from '../../../../../app/snackbars';
import { render } from '../../../../../test-utils';
import { subscribeToLaunchCelebrations } from '../../../celebration-request';
import type { DomainSummary, Site } from '@automattic/api-core';
import type { ReactNode } from 'react';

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
		const celebrate = vi.fn();
		const unsubscribe = subscribeToLaunchCelebrations( 1, celebrate );

		try {
			render( <SiteLaunchButton site={ createMockSite() } tracksContext="test" /> );

			const launchButton = await screen.findByRole( 'button', { name: 'Launch your site' } );
			await user.click( launchButton );

			await waitFor( () => expect( launchScope.isDone() ).toBe( true ) );
			await waitFor( () => expect( launchButton ).not.toHaveClass( 'is-busy' ) );
			expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();
			expect( assign ).not.toHaveBeenCalled();
			expect( celebrate ).toHaveBeenCalledTimes( 1 );
		} finally {
			unsubscribe();
			assign.mockRestore();
		}
	} );

	describe( 'while a launch in place is running', () => {
		const launchedMessage = 'Your site has been launched; now you can share it with the world!';

		function SwitchOnNavigate( { before, after }: { before: ReactNode; after: ReactNode } ) {
			const [ hasNavigated, setHasNavigated ] = useState( false );
			return (
				<>
					{ hasNavigated ? after : before }
					<button onClick={ () => setHasNavigated( true ) }>Navigate</button>
					<Snackbars />
				</>
			);
		}

		// Holds the launch request until the test calls `finish()`.
		const mockPendingLaunchApi = () => {
			let finish = () => {};
			const finished = new Promise< void >( ( resolve ) => {
				finish = resolve;
			} );
			const requests = vi.fn();
			nock( 'https://public-api.wordpress.com' )
				.persist()
				.post( /\/sites\/1\/launch$/ )
				.reply( 200, async () => {
					requests();
					await finished;
					return {};
				} );
			return { finish, requests };
		};

		beforeEach( () => {
			mockDomainsApi( [
				createMockDomain( 'kaonashi.com' ),
				{ ...createMockDomain( 'other.com' ), blog_id: 2 },
			] );
		} );

		test( 'still celebrates, without a snackbar, if the button unmounts first', async () => {
			const user = userEvent.setup();
			const { finish, requests } = mockPendingLaunchApi();
			const celebrate = vi.fn();
			const unsubscribe = subscribeToLaunchCelebrations( 1, celebrate );

			try {
				render(
					<SwitchOnNavigate
						before={ <SiteLaunchButton site={ createMockSite() } tracksContext="test" /> }
						after={ null }
					/>
				);
				await user.click( await screen.findByRole( 'button', { name: 'Launch your site' } ) );
				await waitFor( () => expect( requests ).toHaveBeenCalled() );

				await user.click( screen.getByRole( 'button', { name: 'Navigate' } ) );
				expect( screen.queryByRole( 'button', { name: 'Launching…' } ) ).not.toBeInTheDocument();
				finish();

				await waitFor( () => expect( celebrate ).toHaveBeenCalledTimes( 1 ) );
				await new Promise( ( resolve ) => setTimeout( resolve, 50 ) );
				expect( screen.queryByTestId( 'snackbar' ) ).not.toBeInTheDocument();
			} finally {
				unsubscribe();
			}
		} );

		test( 'confirms with a snackbar when no celebration modal is on the page', async () => {
			const user = userEvent.setup();
			const { finish } = mockPendingLaunchApi();

			render(
				<>
					<SiteLaunchButton site={ createMockSite() } tracksContext="test" />
					<Snackbars />
				</>
			);
			await user.click( await screen.findByRole( 'button', { name: 'Launch your site' } ) );
			finish();

			expect( await screen.findByTestId( 'snackbar' ) ).toHaveTextContent( launchedMessage );
		} );

		test( 'disables every button for the site, but not for other sites', async () => {
			const user = userEvent.setup();
			const { finish, requests } = mockPendingLaunchApi();

			render(
				<>
					<SiteLaunchButton site={ createMockSite() } tracksContext="first" />
					<SiteLaunchButton site={ createMockSite() } tracksContext="second" />
					<SiteLaunchButton site={ createMockSite( { ID: 2 } ) } tracksContext="other" />
				</>
			);
			await waitFor( () =>
				expect( screen.getAllByRole( 'button', { name: 'Launch your site' } ) ).toHaveLength( 3 )
			);
			await user.click( screen.getAllByRole( 'button', { name: 'Launch your site' } )[ 0 ] );

			await waitFor( () =>
				expect( screen.getAllByRole( 'button', { name: 'Launching…' } ) ).toHaveLength( 2 )
			);
			await user.click( screen.getAllByRole( 'button', { name: 'Launching…' } )[ 1 ] );
			expect( screen.getByRole( 'button', { name: 'Launch your site' } ) ).toBeEnabled();

			finish();
			await waitFor( () =>
				expect( screen.queryByRole( 'button', { name: 'Launching…' } ) ).not.toBeInTheDocument()
			);
			expect( requests ).toHaveBeenCalledTimes( 1 );
		} );

		test( 'does not carry the launch over when the button switches to another site', async () => {
			const user = userEvent.setup();
			const { finish, requests } = mockPendingLaunchApi();
			const celebrate = vi.fn();
			const celebrateOther = vi.fn();
			const unsubscribe = subscribeToLaunchCelebrations( 1, celebrate );
			const unsubscribeOther = subscribeToLaunchCelebrations( 2, celebrateOther );

			try {
				render(
					<SwitchOnNavigate
						before={ <SiteLaunchButton site={ createMockSite() } tracksContext="test" /> }
						after={ <SiteLaunchButton site={ createMockSite( { ID: 2 } ) } tracksContext="test" /> }
					/>
				);
				await user.click( await screen.findByRole( 'button', { name: 'Launch your site' } ) );
				await waitFor( () => expect( requests ).toHaveBeenCalled() );

				await user.click( screen.getByRole( 'button', { name: 'Navigate' } ) );
				expect( await screen.findByRole( 'button', { name: 'Launch your site' } ) ).toBeEnabled();

				finish();
				await waitFor( () => expect( celebrate ).toHaveBeenCalledTimes( 1 ) );
				expect( celebrateOther ).not.toHaveBeenCalled();
			} finally {
				unsubscribe();
				unsubscribeOther();
			}
		} );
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
