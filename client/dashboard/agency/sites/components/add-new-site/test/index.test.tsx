/**
 * @vitest-environment jsdom
 */

import { disable, enable } from '@automattic/calypso-config';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { vi } from 'vitest';
import { render } from '../../../../../test-utils';
import AddNewSite from '../index';
import type { Agency } from '@automattic/api-core';

const BASE = 'https://public-api.wordpress.com';
const AGENCY_ID = 123;

interface Options {
	agency?: Partial< Agency >;
	pendingSiteCount?: number;
	/** Overrides `pendingSiteCount` when the payload shape itself is the subject. */
	pendingSites?: unknown[];
	availableDevLicenses?: number;
}

function mockAgencyEndpoints( {
	agency = {},
	pendingSiteCount = 0,
	pendingSites = Array.from( { length: pendingSiteCount }, ( _, index ) => ( {
		id: index + 1,
		features: { wpcom_atomic: { state: 'pending', license_key: `key-${ index }` } },
	} ) ),
	availableDevLicenses = 5,
}: Options = {} ) {
	nock( BASE )
		.get( '/wpcom/v2/agency' )
		.query( true )
		.reply( 200, [ { id: AGENCY_ID, approval_status: 'approved', ...agency } ] );

	nock( BASE ).get( `/wpcom/v2/agency/${ AGENCY_ID }/sites/pending` ).reply( 200, pendingSites );

	nock( BASE )
		.get( '/wpcom/v2/jetpack-licensing/dev-licenses' )
		.query( true )
		.reply( 200, { licenses: [], available: availableDevLicenses, limit: 10 } );

	const onSelectAction = vi.fn();
	render( <AddNewSite onSelectAction={ onSelectAction } /> );

	return { onSelectAction, availableDevLicenses };
}

/**
 * Renders the menu and waits for both counts to arrive. Every gate in the menu
 * reads from the agency, so asserting before the queries settle would test the
 * empty first paint instead.
 */
async function renderMenu( options: Options = {} ) {
	const { onSelectAction, availableDevLicenses } = mockAgencyEndpoints( options );

	await screen.findByText( `${ availableDevLicenses } of 10 free licenses available` );

	return { onSelectAction };
}

const devSiteButton = () => screen.getByRole( 'button', { name: 'Create a site now' } );

const OWNER = { user: { capabilities: [], role: 'a4a_administrator' as const } };
const importButton = () => screen.queryByRole( 'button', { name: /From another platform/ } );

describe( 'agency AddNewSite', () => {
	beforeEach( () => {
		enable( 'a4a/static-site-import' );
	} );

	test( 'renders every way to add a site', async () => {
		await renderMenu();

		expect( screen.getByRole( 'button', { name: /Via WordPress.com connection/ } ) ).toBeVisible();
		expect( screen.getByRole( 'button', { name: /Via the Automattic plugin/ } ) ).toBeVisible();
		expect( screen.getByRole( 'button', { name: /Via the Jetpack plugin/ } ) ).toBeVisible();
		expect( screen.getByRole( 'link', { name: /Pressable/ } ) ).toBeVisible();
		expect( screen.getByRole( 'link', { name: /on WordPress.com/ } ) ).toBeVisible();
		expect( screen.getByText( 'Start building for free' ) ).toBeVisible();
	} );

	test( 'offers the agency owner moving a site from another platform', async () => {
		const { onSelectAction } = await renderMenu( { agency: OWNER } );

		await userEvent.click( screen.getByRole( 'button', { name: /From another platform/ } ) );

		expect( onSelectAction ).toHaveBeenCalledWith( 'import-from-platform' );
	} );

	test( 'hides moving a site from another platform from team members', async () => {
		await renderMenu( { agency: { user: { capabilities: [], role: 'a4a_manager' } } } );

		expect( importButton() ).not.toBeInTheDocument();
	} );

	// The same flag hides the classic Migrations entry, so both go dark together.
	test( 'hides moving a site from another platform while the feature is off', async () => {
		disable( 'a4a/static-site-import' );

		await renderMenu( { agency: OWNER } );

		expect( importButton() ).not.toBeInTheDocument();
	} );

	test( 'blocks moving a site from another platform once the licenses run out', async () => {
		await renderMenu( { agency: OWNER, availableDevLicenses: 0 } );

		expect( importButton() ).toHaveAttribute( 'aria-disabled', 'true' );
	} );

	test( 'opens the approval gate instead of the import while the agency is in review', async () => {
		const { onSelectAction } = await renderMenu( {
			agency: { ...OWNER, approval_status: 'pending' },
		} );

		await userEvent.click( screen.getByRole( 'button', { name: /From another platform/ } ) );

		expect(
			await screen.findByRole( 'dialog', {
				name: 'Development sites unlock once you’re approved',
			} )
		).toBeVisible();
		expect( onSelectAction ).not.toHaveBeenCalled();
	} );

	test( 'reports the action chosen for the entries that open a modal', async () => {
		const { onSelectAction } = await renderMenu();

		await userEvent.click( screen.getByRole( 'button', { name: /Via the Jetpack plugin/ } ) );

		expect( onSelectAction ).toHaveBeenCalledWith( 'jetpack-connection' );
	} );

	test( 'sends the WordPress.com entry to the waiting licenses once sites are waiting', async () => {
		await renderMenu( { pendingSiteCount: 2 } );

		expect( screen.getByText( '2 sites available' ) ).toBeVisible();

		const href = screen.getByRole( 'link', { name: /on WordPress.com/ } ).getAttribute( 'href' );
		expect( href ).toContain( '/purchases' );
		expect( href ).toContain( 'status=unassigned' );
		expect( href ).toContain( 'search=WordPress.com' );
	} );

	test( 'sends the WordPress.com entry to the marketplace when nothing is waiting', async () => {
		await renderMenu();

		expect( screen.queryByText( /sites? available/ ) ).not.toBeInTheDocument();
		expect( screen.getByRole( 'link', { name: /on WordPress.com/ } ) ).toHaveAttribute(
			'href',
			expect.stringContaining( '/hosting/wpcom' )
		);
	} );

	test( 'sends an agency that bought Pressable directly to Pressable', async () => {
		await renderMenu( {
			agency: { third_party: { pressable: { pressable_id: 1, a4a_id: null } } },
		} );

		const pressable = screen.getByRole( 'link', { name: /Pressable/ } );
		expect( pressable ).toHaveAttribute( 'href', 'https://my.pressable.com/agency/auth' );
		expect( pressable ).toHaveAttribute( 'target', '_blank' );
	} );

	test( 'sends an agency that bought Pressable through the marketplace back to it', async () => {
		await renderMenu( {
			agency: { third_party: { pressable: { pressable_id: 1, a4a_id: 'a4a-1' } } },
		} );

		const pressable = screen.getByRole( 'link', { name: /Pressable/ } );
		expect( pressable ).toHaveAttribute( 'href', expect.stringContaining( '/hosting/pressable' ) );
		expect( pressable ).not.toHaveAttribute( 'target' );
	} );

	test( 'offers a free development site while licenses remain', async () => {
		const { onSelectAction } = await renderMenu( { availableDevLicenses: 3 } );

		await userEvent.click( devSiteButton() );

		expect( onSelectAction ).toHaveBeenCalledWith( 'dev-site-configurations' );
	} );

	test( 'blocks the free development site once the licenses run out', async () => {
		await renderMenu( { availableDevLicenses: 0 } );

		expect( devSiteButton() ).toHaveAttribute( 'aria-disabled', 'true' );
	} );

	test( 'opens the approval gate instead of the setup while the agency is in review', async () => {
		const { onSelectAction } = await renderMenu( { agency: { approval_status: 'pending' } } );

		await userEvent.click( devSiteButton() );

		expect(
			await screen.findByRole( 'dialog', {
				name: 'Development sites unlock once you’re approved',
			} )
		).toBeVisible();
		expect( onSelectAction ).not.toHaveBeenCalled();
	} );

	test( 'offers support in the approval gate when the agency was not approved', async () => {
		await renderMenu( { agency: { approval_status: 'rejected' } } );

		await userEvent.click( devSiteButton() );

		expect(
			await screen.findByRole( 'dialog', { name: 'We haven’t approved your agency' } )
		).toBeVisible();
		expect( screen.getByRole( 'button', { name: 'Contact support' } ) ).toBeVisible();
	} );

	test( 'treats an agency with an empty approval status as approved', async () => {
		await renderMenu( { agency: { approval_status: '' } } );

		expect( devSiteButton() ).not.toHaveAttribute( 'aria-disabled', 'true' );
	} );

	// Classic's `hasApprovedAgencyStatus` accepts only 'approved' or an empty
	// string, so a missing status is not an approval.
	test( 'gates the free development site when the agency has no approval status', async () => {
		const { onSelectAction } = await renderMenu( { agency: { approval_status: undefined } } );

		await userEvent.click( devSiteButton() );

		expect( await screen.findByRole( 'dialog' ) ).toBeVisible();
		expect( onSelectAction ).not.toHaveBeenCalled();
	} );

	test( 'ignores a pending site the backend has not licensed yet', async () => {
		await renderMenu( { pendingSites: [ { id: 1, features: {} } ] } );

		expect( screen.queryByText( /sites? available/ ) ).not.toBeInTheDocument();
	} );

	// Nothing has resolved on the first paint, so this asserts the pre-settle state.
	test( 'holds the free development site back until the count arrives', () => {
		mockAgencyEndpoints();

		expect( screen.queryByText( /free licenses available/ ) ).not.toBeInTheDocument();
		expect( devSiteButton() ).toHaveAttribute( 'aria-disabled', 'true' );
	} );
} );
