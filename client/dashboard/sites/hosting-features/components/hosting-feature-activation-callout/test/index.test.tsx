/**
 * @vitest-environment jsdom
 * @vitest-environment-options { "url": "https://container-test.calypso.live" }
 */

import { HostingFeatures, type Site } from '@automattic/api-core';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { vi } from 'vitest';
import ActivationCallout from '..';
import { render } from '../../../../../test-utils';

vi.mock( '@automattic/calypso-config', () => {
	globalThis.window.configData = {
		env_id: 'dashboard-horizon',
		wpcom_url: 'https://wordpress.com',
	};
	globalThis.window.electron = {};
	return import( '../../../../../../../packages/calypso-config/src' );
} );

test( 'shows hosting eligibility in the standalone Desktop Dashboard without Redux', async () => {
	nock( 'https://public-api.wordpress.com' )
		.get( '/rest/v1/sites/1/automated-transfers/eligibility' )
		.reply( 200, { is_eligible: false, errors: [ { code: 'non_admin_user' } ], warnings: {} } );
	render(
		<ActivationCallout
			site={ { ID: 1 } as Site }
			feature={ HostingFeatures.LOGS }
			tracksFeatureId="logs"
		/>
	);

	await userEvent.click( await screen.findByRole( 'button', { name: 'Activate' } ) );

	const dialog = await screen.findByRole( 'dialog', {
		name: 'Hosting features cannot be activated',
	} );
	expect( within( dialog ).getByText( 'Site administrator only' ) ).toBeVisible();
	expect(
		within( dialog ).getByRole( 'button', { name: 'Activate hosting features' } )
	).toBeDisabled();
} );

describe( 'activating an eligible site', () => {
	const originalLocation = window.location;

	beforeEach( () => {
		Object.defineProperty( window, 'location', {
			writable: true,
			value: new URL( 'https://container-test.calypso.live/sites/example.com' ),
		} );
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1/sites/1/automated-transfers/eligibility' )
			.reply( 200, { is_eligible: true, errors: [], warnings: {} } );
	} );

	afterEach( () => {
		Object.defineProperty( window, 'location', { writable: true, value: originalLocation } );
		nock.cleanAll();
	} );

	const renderCallout = () =>
		render(
			<ActivationCallout
				site={ { ID: 1 } as Site }
				feature={ HostingFeatures.LOGS }
				tracksFeatureId="logs"
			/>
		);

	test( 'starts the transfer itself, then opens the wait page without asking it to start one', async () => {
		const initiate = nock( 'https://public-api.wordpress.com' )
			.post( '/rest/v1.1/sites/1/automated-transfers/initiate', { context: 'hosting' } )
			.reply( 200, { transfer_id: 42 } );
		renderCallout();

		await userEvent.click( await screen.findByRole( 'button', { name: 'Activate' } ) );

		await waitFor( () =>
			expect( window.location.href ).toContain( '/setup/transferring-hosted-site' )
		);
		expect( initiate.isDone() ).toBe( true );
		const params = new URL( window.location.href ).searchParams;
		expect( params.get( 'siteId' ) ).toBe( '1' );
		expect( params.has( 'initiate_transfer_context' ) ).toBe( false );
		expect( params.has( 'initiate_transfer_geo_affinity' ) ).toBe( false );
	} );

	test( 'stays on the page when the transfer does not start', async () => {
		nock( 'https://public-api.wordpress.com' )
			.post( '/rest/v1.1/sites/1/automated-transfers/initiate' )
			.reply( 500, { error: 'server_error', message: 'Something broke' } );
		renderCallout();

		await userEvent.click( await screen.findByRole( 'button', { name: 'Activate' } ) );

		await waitFor( () =>
			expect( screen.getByRole( 'button', { name: 'Activate' } ) ).toBeEnabled()
		);
		expect( window.location.href ).toBe( 'https://container-test.calypso.live/sites/example.com' );
	} );
} );
