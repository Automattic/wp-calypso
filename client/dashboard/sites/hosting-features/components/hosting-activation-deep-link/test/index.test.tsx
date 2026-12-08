/**
 * @vitest-environment jsdom
 */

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
		wpcom_url: 'https://wordpress.com',
	};
	return import( '../../../../../../../packages/calypso-config/src' );
} );

const businessSite = {
	ID: 1,
	slug: 'example.wordpress.com',
	is_wpcom_atomic: false,
	plan: { features: { active: [ 'atomic', 'sftp' ] } },
} as Site;

const originalUrl = window.location.href;

afterEach( () => {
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

	test( 'does not open the modal for a site whose hosting features are already active', async () => {
		window.history.replaceState( null, '', '/?activate-hosting=true' );

		render( <HostingActivationDeepLink site={ { ...businessSite, is_wpcom_atomic: true } } /> );

		await waitFor( () => expect( window.location.search ).toBe( '' ) );
		expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();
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
		const originalLocation = window.location;
		Object.defineProperty( window, 'location', {
			writable: true,
			value: new URL( originalLocation.href ),
		} );

		try {
			await user.click(
				within( dialog ).getByRole( 'button', { name: 'Activate hosting features' } )
			);
			await user.click( within( dialog ).getByRole( 'button', { name: 'Close' } ) );
			await waitFor( () => expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument() );

			await waitFor( () =>
				expect( window.location.href ).toContain( '/setup/transferring-hosted-site' )
			);
		} finally {
			Object.defineProperty( window, 'location', { writable: true, value: originalLocation } );
		}
	} );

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
