/**
 * @vitest-environment jsdom
 */
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { dispatch } from '@wordpress/data';
import { store as noticesStore } from '@wordpress/notices';
import nock from 'nock';
import { useState } from 'react';
import { vi } from 'vitest';
import Snackbars from '../../../../../app/snackbars';
import { render } from '../../../../../test-utils';
import SiteResetModal from '../index';
import type { Site } from '@automattic/api-core';

const API = 'https://public-api.wordpress.com';
const SUCCESS = 'example.wordpress.com has been reset.';

const simpleSite = { ID: 1, slug: 'example.wordpress.com' } as Site;
const atomicSite = { ...simpleSite, is_wpcom_atomic: true } as Site;

function mockContentSummary() {
	nock( API )
		.get( '/wpcom/v2/sites/1/reset-site/content-summary' )
		.reply( 200, { post_count: 1, page_count: 1, media_count: 1, plugin_count: 1 } );
}

function mockStatus( status: string ) {
	nock( API ).get( '/wpcom/v2/sites/1/reset-site/status' ).reply( 200, { status } );
}

async function reset() {
	const user = userEvent.setup();
	await user.type(
		await screen.findByRole( 'textbox', { name: 'Type the site domain to confirm' } ),
		'example.wordpress.com'
	);
	await user.click( screen.getByRole( 'button', { name: 'Reset site' } ) );
}

// The snackbar also announces its text in the a11y live region.
const getSnackbars = ( text: string ) =>
	screen.queryAllByText( text, { ignore: '.a11y-speak-region, script, style' } );

describe( '<SiteResetModal>', () => {
	beforeEach( () => {
		// The notices store outlives each test's render.
		dispatch( noticesStore ).removeAllNotices( 'snackbar' );
		mockContentSummary();
	} );

	test( 'shows a snackbar and closes once a Simple site is reset', async () => {
		mockStatus( 'ready' );
		nock( API ).post( '/wpcom/v2/sites/1/reset-site' ).reply( 200, {} );
		const onClose = vi.fn();
		render(
			<>
				<SiteResetModal site={ simpleSite } onClose={ onClose } />
				<Snackbars />
			</>
		);

		await reset();

		await waitFor( () => expect( getSnackbars( SUCCESS )[ 0 ] ).toBeVisible() );
		expect( onClose ).toHaveBeenCalled();
	} );

	test( 'shows the Simple site snackbar even if the modal is gone before the reset settles', async () => {
		mockStatus( 'ready' );
		let respond: () => void = () => {};
		nock( API )
			.post( '/wpcom/v2/sites/1/reset-site' )
			.reply( () => new Promise( ( resolve ) => ( respond = () => resolve( [ 200, {} ] ) ) ) );
		function DangerZone() {
			const [ isOpen, setIsOpen ] = useState( true );
			return (
				<>
					<button onClick={ () => setIsOpen( false ) }>Leave</button>
					{ isOpen && <SiteResetModal site={ simpleSite } onClose={ () => setIsOpen( false ) } /> }
				</>
			);
		}
		render(
			<>
				<DangerZone />
				<Snackbars />
			</>
		);

		await reset();
		// The modal hides the rest of the page from assistive technology.
		await userEvent.click( screen.getByRole( 'button', { name: 'Leave', hidden: true } ) );
		expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();
		respond();

		await waitFor( () => expect( getSnackbars( SUCCESS )[ 0 ] ).toBeVisible() );
	} );

	test( 'waits for an Atomic site to finish resetting before showing the snackbar', async () => {
		mockStatus( 'ready' );
		const request = nock( API ).post( '/wpcom/v2/sites/1/reset-site' ).reply( 200, {} );
		mockStatus( 'in-progress' );
		const onClose = vi.fn();
		render(
			<>
				<SiteResetModal site={ atomicSite } onClose={ onClose } />
				<Snackbars />
			</>
		);

		await reset();

		expect(
			await screen.findByText( 'We’re resetting your site. We’ll email you once it’s ready.' )
		).toBeVisible();
		expect( request.isDone() ).toBe( true );
		expect( getSnackbars( SUCCESS ) ).toHaveLength( 0 );
		expect( onClose ).not.toHaveBeenCalled();
	} );

	test( 'shows one snackbar when an Atomic site finishes resetting', async () => {
		mockStatus( 'ready' );
		nock( API ).post( '/wpcom/v2/sites/1/reset-site' ).reply( 200, {} );
		mockStatus( 'completed' );
		const onClose = vi.fn();
		render(
			<>
				<SiteResetModal site={ atomicSite } onClose={ onClose } />
				<Snackbars />
			</>
		);

		await reset();

		await waitFor( () => expect( getSnackbars( SUCCESS )[ 0 ] ).toBeVisible() );
		expect( getSnackbars( SUCCESS ) ).toHaveLength( 1 );
		expect( onClose ).toHaveBeenCalled();
	} );
} );
