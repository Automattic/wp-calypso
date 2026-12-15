/**
 * @vitest-environment jsdom
 */
import { screen } from '@testing-library/react';
import { applyMiddleware, combineReducers, createStore } from 'redux';
import { thunk } from 'redux-thunk';
import { vi } from 'vitest';
import ConnectClaude from 'calypso/me/connect-claude';
import uiReducer from 'calypso/state/ui/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';

const DIRECTORY_URL = 'https://example.test/connectors/siwc-sentinel';

vi.mock( '@automattic/calypso-config', async ( importOriginal ) => {
	const actual = await importOriginal< typeof import( '@automattic/calypso-config' ) >();
	const config = Object.assign(
		( key: string ) =>
			key === 'claude_connector_directory_url'
				? 'https://example.test/connectors/siwc-sentinel'
				: actual.default( key ),
		actual.default
	);
	return { ...actual, default: config };
} );

vi.mock( 'calypso/components/data/document-head', () => ( { default: () => null } ) );

const getLink = ( name: string ) => screen.getByRole( 'link', { name } );

function renderWithUiState() {
	const store = createStore( combineReducers( { ui: uiReducer } ), applyMiddleware( thunk ) );
	return { store, ...renderWithProvider( <ConnectClaude />, { store } ) };
}

describe( '<ConnectClaude>', () => {
	test( 'renders the Connect to Claude screen', () => {
		renderWithProvider( <ConnectClaude /> );

		expect( getLink( 'Connect to Claude' ) ).toBeVisible();
		expect( screen.getByText( /lets Claude work with your WordPress\.com sites/ ) ).toBeVisible();
		expect( getLink( 'Skip for now' ) ).toBeVisible();
	} );

	test( 'links Connect to Claude to the configured connector directory', () => {
		renderWithProvider( <ConnectClaude /> );

		const link = getLink( 'Connect to Claude' );
		expect( link ).toHaveAttribute( 'href', DIRECTORY_URL );
		expect( link.getAttribute( 'target' ) ?? '_self' ).toBe( '_self' );
	} );

	test( 'sends Continue to the home page', () => {
		renderWithProvider( <ConnectClaude /> );

		expect( getLink( 'Skip for now' ) ).toHaveAttribute( 'href', '/' );
	} );

	test( 'hides the masterbar while the screen is shown', () => {
		const { store } = renderWithUiState();

		expect( store.getState().ui.masterbarVisibility ).toBe( false );
	} );

	test( 'restores the masterbar after leaving the screen', () => {
		const { store, unmount } = renderWithUiState();

		unmount();

		expect( store.getState().ui.masterbarVisibility ).toBe( true );
	} );

	test( 'renders the title as the brand heading', () => {
		renderWithProvider( <ConnectClaude /> );

		expect(
			screen.getByRole( 'heading', { level: 1, name: 'Use Claude with WordPress.com' } )
		).toHaveClass( 'wp-brand-font' );
	} );

	test( 'shows the signed-in account', () => {
		renderWithProvider( <ConnectClaude />, {
			initialState: {
				currentUser: {
					id: 1,
					user: { ID: 1, display_name: 'Ada Example', email: 'ada@example.com', avatar_URL: '' },
				},
			},
		} );

		expect( screen.getByText( 'Ada Example' ) ).toBeVisible();
		expect( screen.getByText( 'ada@example.com' ) ).toBeVisible();
	} );

	test( 'renders Connect to Claude as the shared primary action', () => {
		renderWithProvider( <ConnectClaude /> );

		const link = getLink( 'Connect to Claude' );
		expect( link ).toHaveClass( 'connect-screen-action-buttons__primary' );
		expect( link ).toHaveAttribute( 'href', DIRECTORY_URL );
	} );

	test( 'renders Continue as the shared tertiary link', () => {
		renderWithProvider( <ConnectClaude /> );

		const link = getLink( 'Skip for now' );
		expect( link ).toHaveClass( 'connect-screen-action-buttons__tertiary' );
		expect( link ).toHaveAttribute( 'href', '/' );
	} );

	test( 'shows a three-item logo lockup without the style that hides the WordPress mark', () => {
		renderWithProvider( <ConnectClaude /> );

		const wordPressLogo = screen.getByTitle( 'WordPress' ).closest( 'svg' );

		expect( wordPressLogo ).not.toHaveClass( 'wordpress-logo' );
		expect( wordPressLogo?.parentElement?.children ).toHaveLength( 3 );
	} );
} );
