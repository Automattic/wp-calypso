/**
 * @vitest-environment jsdom
 */

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, within } from '@testing-library/react';
import { dispatch } from '@wordpress/data';
import { Icon, error, published } from '@wordpress/icons';
import { store as noticesStore } from '@wordpress/notices';
import Snackbars from '../index';

// Uses the real notices store, which stores `icon: null` on every notice it creates.
function renderSnackbars() {
	render(
		<QueryClientProvider client={ new QueryClient() }>
			<Snackbars />
		</QueryClientProvider>
	);
}

// `speak()` repeats each message in a live region, so look only inside the snackbar list.
function iconOf( message: string ) {
	const list = document.querySelector< HTMLElement >( '.dashboard-snackbars' );
	if ( ! list ) {
		throw new Error( 'The snackbar list is not rendered.' );
	}
	const snackbar = within( list ).getByText( message ).closest( '.components-snackbar' );
	return snackbar?.querySelector( '.components-snackbar__icon' ) ?? null;
}

function markupOf( icon: React.JSX.Element ) {
	return render( <Icon icon={ icon } /> ).container.innerHTML;
}

describe( 'Snackbar icons', () => {
	afterEach( () => {
		act( () => {
			dispatch( noticesStore ).removeAllNotices( 'snackbar' );
		} );
	} );

	test( 'shows the status icon on success and error snackbars', () => {
		renderSnackbars();

		act( () => {
			dispatch( noticesStore ).createSuccessNotice( 'Settings saved.', { type: 'snackbar' } );
			dispatch( noticesStore ).createErrorNotice( 'Saving failed.', { type: 'snackbar' } );
		} );

		expect( iconOf( 'Settings saved.' )?.innerHTML ).toBe( markupOf( published ) );
		expect( iconOf( 'Saving failed.' )?.innerHTML ).toBe( markupOf( error ) );
	} );

	test( 'shows a custom icon instead of the status icon', () => {
		renderSnackbars();

		act( () => {
			dispatch( noticesStore ).createSuccessNotice( 'Email sent.', {
				type: 'snackbar',
				// @wordpress/notices types `icon` as `string | null`, but the snackbar accepts a ReactNode.
				icon: ( <span data-testid="custom-icon" /> ) as unknown as string,
			} );
		} );

		expect( iconOf( 'Email sent.' )?.innerHTML ).toBe( '<span data-testid="custom-icon"></span>' );
	} );

	test( 'shows no icon when the status has none', () => {
		renderSnackbars();

		act( () => {
			dispatch( noticesStore ).createInfoNotice( 'Heads up.', { type: 'snackbar' } );
		} );

		expect( iconOf( 'Heads up.' ) ).toBeNull();
	} );
} );
