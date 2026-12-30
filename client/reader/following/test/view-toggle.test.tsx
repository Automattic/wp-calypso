/**
 * @vitest-environment jsdom
 */
import { disable, enable } from '@automattic/calypso-config';
import { screen } from '@testing-library/react';
import preferences from 'calypso/state/preferences/reducer';
import { renderWithProvider as render } from 'calypso/test-helpers/testing-library';
import { useFollowingView } from '../view-preference';
import ViewToggle from '../view-toggle';

const options = {
	initialState: {
		currentUser: { id: 1 },
		preferences: { remoteValues: { reader_following_view: 'recent' } },
	},
	reducers: { preferences },
};

function Header() {
	const { currentView } = useFollowingView();
	return (
		<>
			<h1>{ currentView }</h1>
			<ViewToggle />
		</>
	);
}

describe( 'ViewToggle', () => {
	afterEach( () => {
		enable( 'reader/views' );
	} );

	it( 'replaces the buttons with the view menu and ignores a saved split view when the new views are on', () => {
		enable( 'reader/views' );
		render( <Header />, options );
		expect( screen.getByRole( 'heading', { name: 'stream' } ) ).toBeVisible();
		expect( screen.getByRole( 'button', { name: 'View options' } ) ).toBeVisible();
		expect( screen.queryByRole( 'button', { name: 'Full post' } ) ).not.toBeInTheDocument();
		expect( screen.queryByRole( 'button', { name: 'Scrolling feed' } ) ).not.toBeInTheDocument();
	} );

	it( 'shows the buttons and keeps a saved split view when the new views are off', () => {
		disable( 'reader/views' );
		render( <Header />, options );
		expect( screen.getByRole( 'heading', { name: 'recent' } ) ).toBeVisible();
		expect( screen.getByRole( 'button', { name: 'Full post' } ) ).toBeVisible();
		expect( screen.getByRole( 'button', { name: 'Scrolling feed' } ) ).toBeVisible();
	} );
} );
