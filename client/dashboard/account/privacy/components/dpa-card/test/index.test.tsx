/**
 * @vitest-environment jsdom
 */

import { render as renderPlain, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { dispatch } from '@wordpress/data';
import { Icon, envelope } from '@wordpress/icons';
import { store as noticesStore } from '@wordpress/notices';
import nock from 'nock';
import DpaCard from '..';
import Snackbars from '../../../../../app/snackbars';
import { render } from '../../../../../test-utils';

function renderCard() {
	render(
		<>
			<DpaCard />
			<Snackbars />
		</>
	);
}

describe( '<DpaCard>', () => {
	beforeEach( () => {
		dispatch( noticesStore ).removeAllNotices( 'snackbar' );
	} );

	test( 'says the DPA was emailed, with an envelope icon', async () => {
		nock( 'https://public-api.wordpress.com' ).post( '/rest/v1.1/me/request-dpa' ).reply( 200 );
		renderCard();

		await userEvent.click( screen.getByRole( 'button', { name: 'Request a DPA' } ) );

		const snackbar = await screen.findByRole( 'button', { name: 'Dismiss this notice' } );
		expect( snackbar ).toHaveTextContent( 'We’ve sent you our DPA via email.' );
		expect( snackbar.querySelector( '.components-snackbar__icon' )?.innerHTML ).toBe(
			renderPlain( <Icon icon={ envelope } /> ).container.innerHTML
		);
	} );

	test( 'shows the server’s message when the user asks too often', async () => {
		nock( 'https://public-api.wordpress.com' )
			.post( '/rest/v1.1/me/request-dpa' )
			.reply( 429, { error: 'too_many_requests', message: 'Please wait before asking again.' } );
		renderCard();

		await userEvent.click( screen.getByRole( 'button', { name: 'Request a DPA' } ) );

		const snackbar = await screen.findByRole( 'button', { name: 'Dismiss this notice' } );
		expect( snackbar ).toHaveTextContent( 'Please wait before asking again.' );
		expect( snackbar ).toHaveClass( 'is-error' );
	} );
} );
