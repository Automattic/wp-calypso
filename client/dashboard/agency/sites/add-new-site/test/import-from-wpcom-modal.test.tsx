/**
 * @vitest-environment jsdom
 */

import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { dispatch } from '@wordpress/data';
import { store as noticesStore } from '@wordpress/notices';
import nock from 'nock';
import { vi } from 'vitest';
import Snackbars from '../../../../app/snackbars';
import { render } from '../../../../test-utils';
import ImportFromWPCOMModal from '../import-from-wpcom-modal';

const BASE = 'https://public-api.wordpress.com';
const AGENCY_ID = 123;

function site( overrides: Record< string, unknown > ) {
	return {
		ID: 1,
		name: 'Example',
		URL: 'https://example.com',
		slug: 'example.com',
		is_wpcom_atomic: true,
		jetpack: false,
		is_wpcom_staging_site: false,
		site_migration: { in_progress: false, is_complete: false },
		options: { created_at: '2026-01-15T00:00:00+00:00' },
		...overrides,
	};
}

interface Options {
	sites?: Record< string, unknown >[];
	managedSites?: { blog_id: number }[];
	failManagedSites?: boolean;
	/** Mounts the snackbar region, for the tests that assert on notice text. */
	withSnackbars?: boolean;
}

function mockEndpoints( {
	sites = [ site( {} ) ],
	managedSites = [],
	failManagedSites = false,
	withSnackbars = false,
}: Options = {} ) {
	nock( BASE )
		.get( '/wpcom/v2/agency' )
		.query( true )
		.reply( 200, [ { id: AGENCY_ID, approval_status: 'approved' } ] );

	let sitesRequestQuery: Record< string, string > | undefined;
	nock( BASE )
		.get( '/rest/v1.2/me/sites' )
		.query( ( query ) => {
			sitesRequestQuery = query as Record< string, string >;
			return true;
		} )
		.reply( 200, { sites } );

	if ( failManagedSites ) {
		nock( BASE )
			.get( '/wpcom/v2/jetpack-agency/sites' )
			.query( true )
			.reply( 500, { message: 'Nope' } );
	} else {
		nock( BASE )
			.persist()
			.get( '/wpcom/v2/jetpack-agency/sites' )
			.query( true )
			.reply( 200, { sites: managedSites, total: managedSites.length } );
	}

	const onClose = vi.fn();
	render(
		<>
			<ImportFromWPCOMModal onClose={ onClose } />
			{ withSnackbars && <Snackbars /> }
		</>
	);

	return { onClose, getSitesRequestQuery: () => sitesRequestQuery };
}

const addButton = () => screen.getByRole( 'button', { name: /^Add/ } );

describe( 'ImportFromWPCOMModal', () => {
	beforeEach( () => {
		dispatch( noticesStore ).removeAllNotices( 'snackbar' );
	} );

	test( 'lists the sites the agency can still add', async () => {
		mockEndpoints( {
			sites: [
				site( { ID: 1, name: 'Atomic site' } ),
				site( { ID: 2, name: 'Jetpack site', is_wpcom_atomic: false, jetpack: true } ),
				site( { ID: 3, name: 'A4A site', is_wpcom_atomic: false, is_a4a_client: true } ),
			],
		} );

		expect( await screen.findByText( 'Atomic site' ) ).toBeVisible();
		expect( screen.getByText( 'Jetpack site' ) ).toBeVisible();
		expect( screen.getByText( 'A4A site' ) ).toBeVisible();
	} );

	test( 'names each site’s connection type', async () => {
		mockEndpoints( {
			sites: [
				site( { ID: 1, name: 'Atomic site' } ),
				site( { ID: 2, name: 'Jetpack site', is_wpcom_atomic: false, jetpack: true } ),
				site( { ID: 3, name: 'A4A site', is_wpcom_atomic: false, is_a4a_client: true } ),
			],
		} );

		await screen.findByText( 'Atomic site' );

		expect( screen.getByText( 'WordPress.com' ) ).toBeVisible();
		expect( screen.getByText( 'Jetpack' ) ).toBeVisible();
		expect( screen.getByText( 'Automattic for Agencies' ) ).toBeVisible();
	} );

	test( 'leaves out staging sites and sites the agency already manages', async () => {
		mockEndpoints( {
			sites: [
				site( { ID: 1, name: 'Importable' } ),
				site( { ID: 2, name: 'Staging', is_wpcom_staging_site: true } ),
				site( { ID: 3, name: 'Already managed' } ),
				site( { ID: 4, name: 'Not connected', is_wpcom_atomic: false } ),
			],
			managedSites: [ { blog_id: 3 } ],
		} );

		expect( await screen.findByText( 'Importable' ) ).toBeVisible();
		expect( screen.queryByText( 'Staging' ) ).not.toBeInTheDocument();
		expect( screen.queryByText( 'Already managed' ) ).not.toBeInTheDocument();
		expect( screen.queryByText( 'Not connected' ) ).not.toBeInTheDocument();
	} );

	test( 'blocks the add button until a site is selected', async () => {
		mockEndpoints();

		await screen.findByText( 'Example' );

		expect( addButton() ).toBeDisabled();
	} );

	test( 'imports the selected sites and closes', async () => {
		const { onClose } = mockEndpoints( {
			sites: [ site( { ID: 1, name: 'Example' } ), site( { ID: 2, name: 'Second' } ) ],
		} );
		const imported = nock( BASE )
			.post( `/wpcom/v2/agency/${ AGENCY_ID }/sites`, { blog_id: 1 } )
			.reply( 200, { success: true } );

		await screen.findByText( 'Example' );
		await userEvent.click( screen.getByRole( 'option', { name: /Example/ } ) );
		await userEvent.click( addButton() );

		await waitFor( () => expect( onClose ).toHaveBeenCalled() );
		expect( imported.isDone() ).toBe( true );
	} );

	test( 'imports several sites at once', async () => {
		const { onClose } = mockEndpoints( {
			sites: [ site( { ID: 1, name: 'Alpha' } ), site( { ID: 2, name: 'Beta' } ) ],
		} );
		const first = nock( BASE )
			.post( `/wpcom/v2/agency/${ AGENCY_ID }/sites`, { blog_id: 1 } )
			.reply( 200, { success: true } );
		const second = nock( BASE )
			.post( `/wpcom/v2/agency/${ AGENCY_ID }/sites`, { blog_id: 2 } )
			.reply( 200, { success: true } );

		await screen.findByText( 'Alpha' );
		await userEvent.click( screen.getByRole( 'option', { name: /Alpha/ } ) );
		await userEvent.click( screen.getByRole( 'option', { name: /Beta/ } ) );

		expect( screen.getByRole( 'button', { name: 'Add 2 sites' } ) ).toBeEnabled();
		await userEvent.click( addButton() );

		await waitFor( () => expect( onClose ).toHaveBeenCalled() );
		expect( first.isDone() ).toBe( true );
		expect( second.isDone() ).toBe( true );
	} );

	test( 'reports an error when only some of the sites could be added', async () => {
		const { onClose } = mockEndpoints( {
			sites: [ site( { ID: 1, name: 'Alpha' } ), site( { ID: 2, name: 'Beta' } ) ],
			withSnackbars: true,
		} );
		nock( BASE )
			.post( `/wpcom/v2/agency/${ AGENCY_ID }/sites`, { blog_id: 1 } )
			.reply( 200, { success: true } );
		nock( BASE )
			.post( `/wpcom/v2/agency/${ AGENCY_ID }/sites`, { blog_id: 2 } )
			.reply( 500, { message: 'Nope' } );

		await screen.findByText( 'Alpha' );
		await userEvent.click( screen.getByRole( 'checkbox', { name: 'Select all' } ) );
		await userEvent.click( addButton() );

		const snackbar = await screen.findByRole( 'button', { name: 'Dismiss this notice' } );
		expect( snackbar ).toHaveTextContent(
			'Only 1 of 2 sites could be added. Please try the rest again.'
		);
		expect( snackbar ).toHaveClass( 'is-error' );
		expect( onClose ).toHaveBeenCalled();
	} );

	test( 'selects every site at once', async () => {
		mockEndpoints( {
			sites: [ site( { ID: 1, name: 'Alpha' } ), site( { ID: 2, name: 'Beta' } ) ],
		} );

		await screen.findByText( 'Alpha' );
		await userEvent.click( screen.getByRole( 'checkbox', { name: 'Select all' } ) );

		expect( screen.getByRole( 'button', { name: 'Add 2 sites' } ) ).toBeEnabled();
	} );

	test( 'keeps the modal open when nothing could be imported', async () => {
		const { onClose } = mockEndpoints();
		nock( BASE ).post( `/wpcom/v2/agency/${ AGENCY_ID }/sites` ).reply( 500, { message: 'Nope' } );

		await screen.findByText( 'Example' );
		await userEvent.click( screen.getByRole( 'option', { name: /Example/ } ) );
		await userEvent.click( addButton() );

		await waitFor( () => expect( addButton() ).toBeEnabled() );
		expect( onClose ).not.toHaveBeenCalled();
	} );

	test( 'reports the server’s reason when the import fails', async () => {
		mockEndpoints( { withSnackbars: true } );
		nock( BASE )
			.post( `/wpcom/v2/agency/${ AGENCY_ID }/sites` )
			.reply( 403, { message: 'That site is already managed elsewhere.' } );

		await screen.findByText( 'Example' );
		await userEvent.click( screen.getByRole( 'option', { name: /Example/ } ) );
		await userEvent.click( addButton() );

		// The notice text also lands in the a11y live region, so this matches twice.
		const [ notice ] = await screen.findAllByText( 'That site is already managed elsewhere.' );
		expect( notice ).toBeVisible();
	} );

	test( 'asks for hidden sites too, which classic listed', async () => {
		const { getSitesRequestQuery } = mockEndpoints( {
			sites: [ site( { ID: 1, name: 'Hidden site', visible: false } ) ],
		} );

		expect( await screen.findByText( 'Hidden site' ) ).toBeVisible();
		expect( getSitesRequestQuery()?.site_visibility ).toBe( 'all' );
	} );

	test( 'offers nothing when the agency’s managed sites cannot be loaded', async () => {
		mockEndpoints( { sites: [ site( { ID: 1, name: 'Example' } ) ], failManagedSites: true } );

		expect( await screen.findByText( /load your sites/ ) ).toBeVisible();
		expect( screen.queryByText( 'Example' ) ).not.toBeInTheDocument();
	} );

	test( 'holds the modal open while the import is running', async () => {
		const { onClose } = mockEndpoints();
		let finishImport: () => void = () => {};
		const importStarted = new Promise< void >( ( resolve ) => {
			finishImport = resolve;
		} );
		nock( BASE )
			.post( `/wpcom/v2/agency/${ AGENCY_ID }/sites`, { blog_id: 1 } )
			.reply( 200, () => importStarted.then( () => ( { success: true } ) ) );

		await screen.findByText( 'Example' );
		await userEvent.click( screen.getByRole( 'option', { name: /Example/ } ) );
		await userEvent.click( addButton() );

		expect( screen.getByRole( 'button', { name: 'Cancel' } ) ).toBeDisabled();
		expect( onClose ).not.toHaveBeenCalled();

		finishImport();
		await waitFor( () => expect( onClose ).toHaveBeenCalled() );
	} );

	test( 'says so when there is nothing left to add', async () => {
		mockEndpoints( { sites: [ site( { ID: 1 } ) ], managedSites: [ { blog_id: 1 } ] } );

		expect( await screen.findByText( 'No sites to add' ) ).toBeVisible();
	} );
} );
