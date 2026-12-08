/**
 * @vitest-environment jsdom
 */

import { browserLocation } from '@automattic/calypso-url';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { vi } from 'vitest';
import HostingActivationDeepLink from '..';
import { render } from '../../../../../test-utils';
import type { Site } from '@automattic/api-core';

vi.mock( '@automattic/calypso-config', () => {
	globalThis.window.configData = {
		env_id: 'dashboard-horizon',
		env: 'production',
		port: 3000,
		wpcom_url: 'https://wordpress.com',
		calypso_live_image: '',
		calypso_live_envs: [],
	};
	return import( '../../../../../../../packages/calypso-config/src' );
} );

const businessPlan = {
	product_id: 1008,
	product_slug: 'business-bundle',
	product_name_short: 'Business',
	product_name_en: 'Business',
	expired: false,
	is_free: false,
	features: { active: [ 'atomic', 'sftp' ] },
} satisfies NonNullable< Site[ 'plan' ] >;

const businessSite = {
	ID: 1,
	slug: 'example.wordpress.com',
	is_wpcom_atomic: false,
	plan: businessPlan,
} as Site;

const originalUrl = window.location.href;

beforeEach( () => {
	window.history.replaceState( null, '', originalUrl );
} );

describe( '<HostingActivationDeepLink>', () => {
	test( 'opens the activation modal for a site that can activate hosting, and clears the param', async () => {
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1/sites/1/automated-transfers/eligibility' )
			.reply( 200, { is_eligible: true, errors: [], warnings: {} } );
		window.history.replaceState( null, '', '/?activate-hosting=true' );

		render( <HostingActivationDeepLink site={ businessSite } /> );

		const dialog = await screen.findByRole( 'dialog', { name: 'One more step' } );
		expect(
			within( dialog ).getByRole( 'button', { name: 'Activate hosting features' } )
		).toBeEnabled();
		await waitFor( () => expect( window.location.search ).toBe( '' ) );
	} );

	test.each( [
		[ 'Atomic', { is_wpcom_atomic: true } ],
		[ 'self-hosted', { jetpack: true } ],
	] )( 'does not open a modal for an %s site', async ( _name, siteType ) => {
		window.history.replaceState( null, '', '/?activate-hosting=true' );
		render( <HostingActivationDeepLink site={ { ...businessSite, ...siteType } } /> );
		await waitFor( () => expect( window.location.search ).toBe( '' ) );
		expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();
	} );

	test.each( [
		[ 'free', { features: { active: [] } } ],
		[ 'expired', { expired: true, features: { active: [ 'atomic' ] } } ],
	] )( 'offers an upgrade for a %s plan and consumes the deep link', async ( _name, plan ) => {
		window.history.replaceState( null, '', '/?activate-hosting=true' );
		render(
			<HostingActivationDeepLink site={ { ...businessSite, plan: { ...businessPlan, ...plan } } } />
		);

		const dialog = await screen.findByRole( 'dialog', { name: 'Upgrade your plan' } );
		const upgrade = within( dialog ).getByRole( 'link', { name: 'Upgrade plan' } );
		const destination = new URL( upgrade.getAttribute( 'href' )! );
		expect( destination.pathname ).toBe( '/setup/plan-upgrade' );
		expect( destination.searchParams.get( 'siteSlug' ) ).toBe( 'example.wordpress.com' );
		expect( destination.searchParams.get( 'feature' ) ).toBe( 'sftp' );
		expect( new URL( destination.searchParams.get( 'cancel_to' )! ).pathname ).toBe(
			'/sites/example.wordpress.com'
		);
		expect( new URL( destination.searchParams.get( 'redirect_to' )! ).pathname ).toBe(
			'/sites/example.wordpress.com'
		);
		expect(
			new URL( destination.searchParams.get( 'redirect_to' )! ).searchParams.get(
				'activate-hosting'
			)
		).toBe( 'true' );
		await waitFor( () => expect( window.location.search ).toBe( '' ) );
	} );

	test.each( [
		[
			'/sites/example.wordpress.com/settings?tab=hosting',
			'https://wordpress.com/sites/example.wordpress.com/settings?tab=hosting',
		],
		[
			'https://my.wordpress.com/sites/example.wordpress.com/settings',
			'https://my.wordpress.com/sites/example.wordpress.com/settings',
		],
		[ 'https://example.wordpress.com/wp-admin/', 'https://example.wordpress.com/wp-admin/' ],
		[ 'https://untrusted.example/return', null ],
		[ '//untrusted.example/return', null ],
		[ 'javascript:alert(1)', null ],
	] )(
		'preserves only an allowed upgrade return destination: %s',
		async ( redirectTo, expected ) => {
			window.history.replaceState(
				null,
				'',
				`/?activate-hosting=true&redirect_to=${ encodeURIComponent( redirectTo ) }`
			);
			render(
				<HostingActivationDeepLink
					site={ {
						...businessSite,
						URL: 'https://example.wordpress.com',
						plan: { ...businessPlan, features: { active: [] } },
					} }
				/>
			);
			const dialog = await screen.findByRole( 'dialog', { name: 'Upgrade your plan' } );
			const checkout = new URL(
				within( dialog ).getByRole( 'link', { name: 'Upgrade plan' } ).getAttribute( 'href' )!
			);
			const returnUrl = new URL( checkout.searchParams.get( 'redirect_to' )! );
			expect( returnUrl.searchParams.get( 'redirect_to' ) ).toBe( expected );
			await waitFor( () => expect( window.location.search ).toBe( '' ) );
		}
	);

	test( 'passes the consumed return destination to the transfer flow after confirmation', async () => {
		const user = userEvent.setup();
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1/sites/1/automated-transfers/eligibility' )
			.reply( 200, { is_eligible: true, errors: [], warnings: {} } );
		nock( 'https://public-api.wordpress.com' )
			.post( '/rest/v1.1/sites/1/automated-transfers/initiate' )
			.reply( 200, { transfer_id: 42 } );
		window.history.replaceState(
			null,
			'',
			'/?activate-hosting=true&redirect_to=%2Fsites%2Fexample.wordpress.com%2Fsettings'
		);
		render( <HostingActivationDeepLink site={ businessSite } /> );
		const dialog = await screen.findByRole( 'dialog', { name: 'One more step' } );
		await waitFor( () => expect( window.location.search ).toBe( '' ) );
		const assign = vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );
		try {
			await user.click(
				within( dialog ).getByRole( 'button', { name: 'Activate hosting features' } )
			);
			await waitFor( () => expect( assign ).toHaveBeenCalled() );
			expect( new URL( assign.mock.calls[ 0 ][ 0 ] ).searchParams.get( 'redirect_to' ) ).toBe(
				'https://wordpress.com/sites/example.wordpress.com/settings'
			);
		} finally {
			assign.mockRestore();
		}
	} );

	test( 'still opens the wait page when the modal is closed before the transfer starts', async () => {
		const user = userEvent.setup();
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1/sites/1/automated-transfers/eligibility' )
			.reply( 200, { is_eligible: true, errors: [], warnings: {} } );
		nock( 'https://public-api.wordpress.com' )
			.post( '/rest/v1.1/sites/1/automated-transfers/initiate' )
			.delay( 100 )
			.reply( 200, { transfer_id: 42 } );
		window.history.replaceState( null, '', '/?activate-hosting=true' );
		render( <HostingActivationDeepLink site={ businessSite } /> );

		const dialog = await screen.findByRole( 'dialog', { name: 'One more step' } );
		await waitFor( () => expect( window.location.search ).toBe( '' ) );
		const assign = vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );
		try {
			await user.click(
				within( dialog ).getByRole( 'button', { name: 'Activate hosting features' } )
			);
			await user.click( within( dialog ).getByRole( 'button', { name: 'Close' } ) );
			await waitFor( () => expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument() );

			await waitFor( () => expect( assign ).toHaveBeenCalled() );
			expect( assign.mock.calls[ 0 ][ 0 ] ).toContain( '/setup/transferring-hosted-site' );
		} finally {
			assign.mockRestore();
		}
	} );

	test( 'leaves an unrelated return parameter alone without an activation request', async () => {
		window.history.replaceState( null, '', '/?redirect_to=%2Fsites' );
		const { queryClient } = render( <HostingActivationDeepLink site={ businessSite } /> );
		await waitFor( () => expect( queryClient.isFetching() ).toBe( 0 ) );
		expect( window.location.search ).toBe( '?redirect_to=%2Fsites' );
		expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();
	} );

	test.each( [ 'close button', 'Escape' ] )(
		'reopens the upgrade modal after dismissal with %s',
		async ( dismissal ) => {
			const user = userEvent.setup();
			window.history.replaceState( null, '', '/?activate-hosting=true' );
			const { router } = render(
				<HostingActivationDeepLink
					site={ { ...businessSite, plan: { ...businessPlan, features: { active: [] } } } }
				/>
			);
			const dialog = await screen.findByRole( 'dialog', { name: 'Upgrade your plan' } );
			await waitFor( () => expect( window.location.search ).toBe( '' ) );
			if ( dismissal === 'close button' ) {
				await user.click( within( dialog ).getByRole( 'button', { name: 'Close' } ) );
			} else {
				await user.keyboard( '{Escape}' );
			}
			await waitFor( () => expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument() );
			await act( async () => {
				await router.navigate( { href: '/?activate-hosting=true' } );
			} );
			expect( await screen.findByRole( 'dialog', { name: 'Upgrade your plan' } ) ).toBeVisible();
		}
	);

	test.each( [ 'close button', 'Escape' ] )(
		'reopens on a new deep link after dismissal with %s',
		async ( dismissal ) => {
			const user = userEvent.setup();
			nock( 'https://public-api.wordpress.com' )
				.persist()
				.get( '/rest/v1/sites/1/automated-transfers/eligibility' )
				.reply( 200, { is_eligible: true, errors: [], warnings: {} } );
			window.history.replaceState( null, '', '/?activate-hosting=true' );
			const { router, queryClient } = render( <HostingActivationDeepLink site={ businessSite } /> );

			const dialog = await screen.findByRole( 'dialog', { name: 'One more step' } );
			await waitFor( () => expect( window.location.search ).toBe( '' ) );
			if ( dismissal === 'close button' ) {
				await user.click( within( dialog ).getByRole( 'button', { name: 'Close' } ) );
			} else {
				await user.keyboard( '{Escape}' );
			}
			await waitFor( () => expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument() );

			await act( async () => {
				await router.navigate( { href: '/?activate-hosting=true' } );
			} );

			expect( await screen.findByRole( 'dialog', { name: 'One more step' } ) ).toBeVisible();
			await waitFor( () => expect( window.location.search ).toBe( '' ) );
			await waitFor( () => expect( queryClient.isFetching() ).toBe( 0 ) );
		}
	);
} );
