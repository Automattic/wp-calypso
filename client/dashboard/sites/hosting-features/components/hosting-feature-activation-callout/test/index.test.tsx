/**
 * @vitest-environment jsdom
 * @vitest-environment-options { "url": "https://container-test.calypso.live" }
 */

import { HostingFeatures, type Site } from '@automattic/api-core';
import { browserLocation } from '@automattic/calypso-url';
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

test( 'opens the upgrade without requesting a transfer when the plan does not include hosting', async () => {
	vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );
	nock( 'https://public-api.wordpress.com' )
		.get( '/rest/v1/sites/1/automated-transfers/eligibility' )
		.reply( 200, {
			is_eligible: false,
			errors: [ { code: 'no_business_plan' } ],
			warnings: {},
		} );
	const initiate = nock( 'https://public-api.wordpress.com' )
		.post( '/rest/v1.1/sites/1/automated-transfers/initiate' )
		.reply( 403, { error: 'no_business_plan', message: 'Plan required' } );
	render(
		<ActivationCallout
			site={ { ID: 1, slug: 'example.wordpress.com' } as Site }
			feature={ HostingFeatures.LOGS }
			tracksFeatureId="logs"
		/>
	);

	await userEvent.click( await screen.findByRole( 'button', { name: 'Activate' } ) );
	await userEvent.click( await screen.findByRole( 'button', { name: 'Upgrade and continue' } ) );

	await waitFor( () => expect( browserLocation.assign ).toHaveBeenCalled() );
	expect( initiate.isDone() ).toBe( false );
	const destination = new URL( vi.mocked( browserLocation.assign ).mock.calls[ 0 ][ 0 ] );
	expect( destination.pathname ).toBe( '/setup/plan-upgrade' );
	expect( destination.searchParams.get( 'siteSlug' ) ).toBe( 'example.wordpress.com' );
	const returnUrl = new URL( destination.searchParams.get( 'redirect_to' )! );
	expect( returnUrl.searchParams.get( 'activate-hosting' ) ).toBe( 'true' );
	vi.restoreAllMocks();
} );

describe( 'activating an eligible site', () => {
	beforeEach( () => {
		vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1/sites/1/automated-transfers/eligibility' )
			.reply( 200, { is_eligible: true, errors: [], warnings: {} } );
	} );

	afterEach( () => {
		vi.restoreAllMocks();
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

		await waitFor( () => expect( browserLocation.assign ).toHaveBeenCalled() );
		expect( initiate.isDone() ).toBe( true );
		const destination = new URL( vi.mocked( browserLocation.assign ).mock.calls[ 0 ][ 0 ] );
		expect( destination.pathname ).toBe( '/setup/transferring-hosted-site' );
		const params = destination.searchParams;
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
		expect( browserLocation.assign ).not.toHaveBeenCalled();
	} );
} );
