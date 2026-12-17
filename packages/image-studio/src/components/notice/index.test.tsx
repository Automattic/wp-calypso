import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useSelect } from '@wordpress/data';
import { vi } from 'vitest';
import { ImageStudioNotice } from './index';
import type { NoticeType } from '../../store';

function renderNotice( type: NoticeType, url: string ) {
	const notices = [ { id: 'n1', type, content: 'Notice text', actions: [ { label: 'Go', url } ] } ];
	vi.mocked( useSelect ).mockImplementation( ( mapSelect: ( select: never ) => unknown ) =>
		mapSelect( ( () => ( { getNotices: () => notices } ) ) as never )
	);
	render( <ImageStudioNotice /> );
}

describe( 'ImageStudioNotice', () => {
	beforeEach( () => {
		vi.spyOn( window, 'open' ).mockReturnValue( null );
	} );

	afterEach( () => {
		vi.restoreAllMocks();
	} );

	describe.each( [ 'warning', 'error' ] as const )( '%s notices', ( type ) => {
		it.each( [
			'javascript:alert(document.domain)',
			' JavaScript:alert(1)',
			'java\nscript:alert(1)',
			'data:text/html,<script>alert(1)</script>',
			'/wp-admin/',
			'',
		] )( 'hides the action for %j', ( url ) => {
			renderNotice( type, url );

			expect( screen.getAllByText( 'Notice text' ).length ).toBeGreaterThan( 0 );
			expect( screen.queryByRole( 'button', { name: 'Go' } ) ).not.toBeInTheDocument();
		} );

		it.each( [
			'https://wordpress.com/checkout/example.com',
			// A site's admin can live on another host, or have no HTTPS.
			'http://admin.example.com/wp-admin/admin.php?page=jetpack-social',
		] )( 'opens %s in a new tab', async ( url ) => {
			renderNotice( type, url );

			await userEvent.click( screen.getByRole( 'button', { name: 'Go' } ) );

			expect( window.open ).toHaveBeenCalledWith( url, '_blank' );
		} );
	} );
} );
