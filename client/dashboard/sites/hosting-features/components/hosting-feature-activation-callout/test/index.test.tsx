/**
 * @vitest-environment jsdom
 * @vitest-environment-options { "url": "https://container-test.calypso.live" }
 */

import { HostingFeatures, type Site } from '@automattic/api-core';
import { browserLocation } from '@automattic/calypso-url';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { useState } from 'react';
import { vi, type MockInstance } from 'vitest';
import ActivationCallout from '..';
import { render } from '../../../../../test-utils';

vi.mock( '@automattic/calypso-config', () => {
	globalThis.window.configData = {
		env_id: 'dashboard-horizon',
		wpcom_url: 'https://wordpress.com',
		calypso_live_image: '',
		calypso_live_envs: [],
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

describe( 'when the site has nothing to confirm', () => {
	const activationCallout = ( siteId: number ) => (
		<ActivationCallout
			site={ { ID: siteId } as Site }
			feature={ HostingFeatures.LOGS }
			tracksFeatureId="logs"
		/>
	);

	const mockEligibleSite = ( siteId: number ) =>
		nock( 'https://public-api.wordpress.com' )
			.get( `/rest/v1/sites/${ siteId }/automated-transfers/eligibility` )
			.reply( 200, {
				is_eligible: true,
				errors: [],
				warnings: { plugins: [], widgets: [], subdomain: [], legacy: [] },
			} );

	const getGeoAffinity = ( assign: MockInstance< typeof browserLocation.assign > ) =>
		new URL( String( assign.mock.calls[ 0 ][ 0 ] ) ).searchParams.get(
			'initiate_transfer_geo_affinity'
		);

	let assign: MockInstance< typeof browserLocation.assign >;
	beforeEach( () => {
		assign = vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );
	} );
	afterEach( () => {
		assign.mockRestore();
	} );

	test( 'asks for the data center in the modal before starting the transfer', async () => {
		const user = userEvent.setup();
		mockEligibleSite( 1 );
		const { queryClient } = render( activationCallout( 1 ) );
		await waitFor( () => expect( queryClient.isFetching() ).toBe( 0 ) );

		expect( screen.queryByRole( 'combobox' ) ).not.toBeInTheDocument();
		await user.click( screen.getByRole( 'button', { name: 'Activate' } ) );

		const dialog = await screen.findByRole( 'dialog', { name: 'One more step' } );
		expect( assign ).not.toHaveBeenCalled();
		expect(
			within( dialog ).getByRole( 'heading', { name: 'Choose your data center' } )
		).toBeVisible();

		await user.selectOptions(
			within( dialog ).getByRole( 'combobox', { name: 'Primary data center' } ),
			'ams'
		);
		await user.click(
			within( dialog ).getByRole( 'button', { name: 'Activate hosting features' } )
		);

		expect( getGeoAffinity( assign ) ).toBe( 'ams' );
	} );

	test( 'starts the transfer with no preference by default', async () => {
		const user = userEvent.setup();
		mockEligibleSite( 1 );
		render( activationCallout( 1 ) );

		await user.click( await screen.findByRole( 'button', { name: 'Activate' } ) );
		await user.click( await screen.findByRole( 'button', { name: 'Activate hosting features' } ) );

		expect( getGeoAffinity( assign ) ).toBe( '' );
	} );

	test( 'does not carry the data center over to another site', async () => {
		const user = userEvent.setup();
		mockEligibleSite( 1 );
		mockEligibleSite( 2 );
		let switchSite = () => {};
		const SiteSwitcher = () => {
			const [ siteId, setSiteId ] = useState( 1 );
			switchSite = () => setSiteId( 2 );
			return activationCallout( siteId );
		};
		render( <SiteSwitcher /> );

		await user.click( await screen.findByRole( 'button', { name: 'Activate' } ) );
		await user.selectOptions( await screen.findByRole( 'combobox' ), 'ams' );
		act( () => switchSite() );

		await waitFor( () => expect( nock.isDone() ).toBe( true ) );
		await waitFor( () => expect( screen.getByRole( 'combobox' ) ).toHaveValue( '' ) );
	} );
} );
