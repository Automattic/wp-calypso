/**
 * @vitest-environment jsdom
 * @vitest-environment-options { "url": "https://container-test.calypso.live" }
 */

import { HostingFeatures, type AtomicTransfer, type Site } from '@automattic/api-core';
import { siteLatestAtomicTransferQuery } from '@automattic/api-queries';
import { browserLocation } from '@automattic/calypso-url';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { useState } from 'react';
import { vi, type MockInstance } from 'vitest';
import ActivationCallout from '..';
import { queryClient, render } from '../../../../../test-utils';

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

	const mockInitiate = ( body: { context: string; geo_affinity?: string } ) =>
		nock( 'https://public-api.wordpress.com' )
			.post( '/rest/v1.1/sites/1/automated-transfers/initiate', body )
			.reply( 200, { transfer_id: 42 } );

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
		const initiate = mockInitiate( { context: 'hosting', geo_affinity: 'ams' } );
		const { queryClient } = render( activationCallout( 1 ) );
		await waitFor( () => expect( queryClient.isFetching() ).toBe( 0 ) );

		expect( screen.queryByRole( 'combobox' ) ).not.toBeInTheDocument();
		await user.click( screen.getByRole( 'button', { name: 'Activate' } ) );

		const dialog = await screen.findByRole( 'dialog', { name: 'One more step' } );
		expect( initiate.isDone() ).toBe( false );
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

		await waitFor( () => expect( assign ).toHaveBeenCalled() );
		expect( initiate.isDone() ).toBe( true );
	} );

	test( 'starts the transfer with no preference by default', async () => {
		const user = userEvent.setup();
		mockEligibleSite( 1 );
		const initiate = mockInitiate( { context: 'hosting' } );
		render( activationCallout( 1 ) );

		await user.click( await screen.findByRole( 'button', { name: 'Activate' } ) );
		await user.click( await screen.findByRole( 'button', { name: 'Activate hosting features' } ) );

		await waitFor( () => expect( assign ).toHaveBeenCalled() );
		expect( initiate.isDone() ).toBe( true );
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

	test( 'opens the wait page of the site it started, also after switching to another site', async () => {
		const user = userEvent.setup();
		mockEligibleSite( 1 );
		mockEligibleSite( 2 );
		const initiatedPaths: string[] = [];
		let answer = () => {};
		const answered = new Promise< void >( ( resolve ) => ( answer = resolve ) );
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.post( /\/automated-transfers\/initiate$/ )
			.reply( 200, async ( request: Request ) => {
				initiatedPaths.push( new URL( request.url ).pathname );
				await answered;
				return { transfer_id: 42 };
			} );
		const latestTransferKey = ( siteId: number ) =>
			siteLatestAtomicTransferQuery( siteId ).queryKey;
		queryClient.setQueryData( latestTransferKey( 1 ), {} as AtomicTransfer );
		queryClient.setQueryData( latestTransferKey( 2 ), {} as AtomicTransfer );
		window.history.replaceState( null, '', '/sites/first/settings/php' );
		let switchSite: ( siteId: number ) => void = () => {};
		const SiteSwitcher = () => {
			const [ siteId, setSiteId ] = useState( 1 );
			switchSite = setSiteId;
			return activationCallout( siteId );
		};
		const findConfirmButton = () =>
			screen.findByRole( 'button', { name: 'Activate hosting features' } );

		try {
			render( <SiteSwitcher /> );
			await user.click( await screen.findByRole( 'button', { name: 'Activate' } ) );
			await user.click( await findConfirmButton() );
			act( () => switchSite( 2 ) );
			expect( await findConfirmButton() ).toBeEnabled();
			act( () => switchSite( 1 ) );
			expect( await findConfirmButton() ).toBeDisabled();
			act( () => {
				window.history.replaceState( null, '', '/sites/second/settings/php' );
				switchSite( 2 );
			} );
			await waitFor( () => expect( initiatedPaths ).toHaveLength( 1 ) );
			answer();

			await waitFor( () => expect( assign ).toHaveBeenCalled() );
			expect( assign ).toHaveBeenCalledTimes( 1 );
			expect( initiatedPaths ).toEqual( [ '/rest/v1.1/sites/1/automated-transfers/initiate' ] );
			const { searchParams } = new URL( String( assign.mock.calls[ 0 ][ 0 ] ) );
			expect( {
				siteId: searchParams.get( 'siteId' ),
				returnPath: new URL( searchParams.get( 'redirect_to' )! ).pathname,
				firstSiteInvalidated: queryClient.getQueryState( latestTransferKey( 1 ) )?.isInvalidated,
				secondSiteInvalidated: queryClient.getQueryState( latestTransferKey( 2 ) )?.isInvalidated,
			} ).toEqual( {
				siteId: '1',
				returnPath: '/sites/first/settings/php',
				firstSiteInvalidated: true,
				secondSiteInvalidated: false,
			} );
		} finally {
			window.history.replaceState( null, '', '/' );
		}
	} );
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
		await userEvent.click(
			await screen.findByRole( 'button', { name: 'Activate hosting features' } )
		);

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
		const initiate = nock( 'https://public-api.wordpress.com' )
			.post( '/rest/v1.1/sites/1/automated-transfers/initiate' )
			.reply( 500, { error: 'server_error', message: 'Something broke' } );
		renderCallout();

		await userEvent.click( await screen.findByRole( 'button', { name: 'Activate' } ) );
		const confirm = await screen.findByRole( 'button', { name: 'Activate hosting features' } );
		await userEvent.click( confirm );

		await waitFor( () => expect( initiate.isDone() ).toBe( true ) );
		await waitFor( () => expect( confirm ).toBeEnabled() );
		expect( browserLocation.assign ).not.toHaveBeenCalled();
	} );
} );
