/**
 * @vitest-environment jsdom
 * @vitest-environment-options { "url": "https://container-test.calypso.live" }
 */

import { HostingFeatures, type Site } from '@automattic/api-core';
import { browserLocation } from '@automattic/calypso-url';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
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
	const renderEligibleSite = () => {
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1/sites/1/automated-transfers/eligibility' )
			.reply( 200, {
				is_eligible: true,
				errors: [],
				warnings: { plugins: [], widgets: [], subdomain: [], legacy: [] },
			} );
		return render(
			<ActivationCallout
				site={ { ID: 1 } as Site }
				feature={ HostingFeatures.LOGS }
				tracksFeatureId="logs"
			/>
		);
	};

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

	test( 'starts the transfer in the data center the customer picks', async () => {
		const user = userEvent.setup();
		const { recordTracksEvent } = renderEligibleSite();

		await user.selectOptions(
			await screen.findByRole( 'combobox', { name: 'Pick your primary data center' } ),
			'ams'
		);
		await user.click( screen.getByRole( 'button', { name: 'Activate' } ) );

		expect( getGeoAffinity( assign ) ).toBe( 'ams' );
		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_dashboard_hosting_feature_activation_callout_data_center_form_change',
			{ value: 'ams' }
		);
	} );

	test( 'starts the transfer with no preference in one click', async () => {
		const user = userEvent.setup();
		renderEligibleSite();

		await screen.findByRole( 'combobox', { name: 'Pick your primary data center' } );
		await user.click( screen.getByRole( 'button', { name: 'Activate' } ) );

		expect( getGeoAffinity( assign ) ).toBe( '' );
		expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();
	} );
} );
