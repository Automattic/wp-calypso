/**
 * @vitest-environment jsdom
 */
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, vi } from 'vitest';
import { navigate } from 'calypso/lib/navigate';
import wpcom from 'calypso/lib/wp';
import preferences from 'calypso/state/preferences/reducer';
import ui from 'calypso/state/ui/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import ThemeSiteSelectorModal from '../index';

vi.mock( 'calypso/lib/navigate', () => ( { navigate: vi.fn() } ) );
vi.mock( 'calypso/lib/wp', () => ( { default: { req: { get: vi.fn() } } } ) );

const initialState = { sites: { items: {}, hasAllSitesList: true } };
const renderPicker = ( element, options ) =>
	renderWithProvider( element, { reducers: { preferences, ui }, ...options } );

describe( 'ThemeSiteSelectorModal', () => {
	beforeEach( () => {
		vi.mocked( navigate ).mockReset();
	} );

	afterEach( () => {
		vi.mocked( wpcom.req.get ).mockReset();
	} );

	it( 'waits for the existing request without showing an example site or fetching twice', () => {
		renderPicker( <ThemeSiteSelectorModal isOpen onClose={ vi.fn() } />, {
			initialState: { ...initialState, sites: { items: null, requestingAll: true } },
		} );

		expect( screen.getByRole( 'status' ) ).toHaveTextContent( 'Loading sites…' );
		expect( screen.queryByText( 'example.wordpress.com' ) ).not.toBeInTheDocument();
		expect( wpcom.req.get ).not.toHaveBeenCalled();
	} );

	it( 'lets the user retry a failed site list request', async () => {
		vi.mocked( wpcom.req.get )
			.mockRejectedValueOnce( new Error( 'Offline' ) )
			.mockResolvedValueOnce( { sites: [] } );
		renderPicker( <ThemeSiteSelectorModal isOpen onClose={ vi.fn() } />, {
			initialState: { ...initialState, sites: { items: null } },
		} );

		await userEvent.click( await screen.findByRole( 'button', { name: 'Try again' } ) );

		expect( await screen.findByText( 'No sites found' ) ).toBeVisible();
		expect( wpcom.req.get ).toHaveBeenCalledTimes( 2 );
	} );

	it( 'offers no new site without a theme for it', () => {
		renderPicker( <ThemeSiteSelectorModal isOpen onClose={ vi.fn() } />, {
			initialState,
		} );

		expect( screen.getByRole( 'searchbox' ) ).toBeVisible();
		expect( screen.queryByRole( 'heading', { name: 'Existing sites' } ) ).not.toBeInTheDocument();
		expect(
			screen.queryByRole( 'button', { name: 'About hidden sites' } )
		).not.toBeInTheDocument();
		expect( screen.queryByRole( 'link', { name: 'Create a new site' } ) ).not.toBeInTheDocument();
	} );

	it( 'offers hidden sites help in search and puts the new site action last', async () => {
		renderPicker( <ThemeSiteSelectorModal isOpen onClose={ vi.fn() } newSiteTheme="assembler" />, {
			initialState: {
				...initialState,
				sites: { ...initialState.sites, items: { 42: { ID: 42, visible: false } } },
			},
		} );

		const search = screen.getByRole( 'searchbox' );
		const help = screen.getByRole( 'button', { name: 'About hidden sites' } );
		const results = screen.getByText( 'No sites found' );
		expect( search ).toHaveAccessibleDescription( 'Hidden sites only appear in search results.' );
		expect( search ).toAppearBefore( help );
		expect( help ).toAppearBefore( results );
		expect( results ).toAppearBefore( screen.getByRole( 'link', { name: 'Create a new site' } ) );
		expect( help ).toHaveAttribute( 'aria-expanded', 'false' );
		await userEvent.click( help );
		const dialog = await screen.findByRole( 'dialog', { name: 'About hidden sites' } );
		expect( dialog ).toHaveAccessibleDescription( 'Hidden sites only appear in search results.' );
		await waitFor( () => expect( dialog ).toHaveFocus() );
		const link = await screen.findByRole( 'link', { name: /Manage hidden sites/ } );
		expect( link ).toHaveAttribute(
			'href',
			'https://dashboard.wordpress.com/wp-admin/index.php?page=my-blogs&show=hidden'
		);
		// jsdom has no layout. WordPress skips zero-sized elements when tabbing.
		Object.defineProperty( link, 'offsetWidth', { value: 100 } );
		await userEvent.tab();
		expect( link ).toHaveFocus();
		await userEvent.keyboard( '{Escape}' );
		expect( help ).toHaveAttribute( 'aria-expanded', 'false' );
		await waitFor( () => expect( help ).toHaveFocus() );
		expect( search ).toBeVisible();
	} );

	it( 'omits the tip when the only hidden entry is excluded from search', () => {
		renderPicker( <ThemeSiteSelectorModal isOpen onClose={ vi.fn() } newSiteTheme="assembler" />, {
			initialState: {
				currentUser: { user: { site_count: 1, visible_site_count: 0 } },
				sites: {
					...initialState.sites,
					items: { 42: { ID: 42, visible: false, options: { is_domain_only: true } } },
				},
			},
		} );

		expect( screen.getByRole( 'searchbox' ) ).not.toHaveAccessibleDescription();
		expect(
			screen.queryByRole( 'button', { name: 'About hidden sites' } )
		).not.toBeInTheDocument();
		expect( screen.queryByText( /more hidden site/ ) ).not.toBeInTheDocument();
	} );

	it( "opens the try-theme flow with the theme and the sheet's style variation", async () => {
		const onTrack = vi.fn();
		renderPicker(
			<ThemeSiteSelectorModal
				isOpen
				onClose={ vi.fn() }
				newSiteTheme="assembler"
				newSiteThemeName="Assembler"
				newSiteStyleVariation="dawn"
				onTrack={ onTrack }
			/>,
			{ initialState }
		);

		const link = screen.getByRole( 'link', { name: 'Create a new site' } );
		expect( link ).toHaveAccessibleDescription(
			'Try Assembler without changing your existing sites.'
		);
		expect( link ).toHaveAttribute(
			'href',
			'/setup/try-theme?theme=assembler&style_variation=dawn'
		);

		link.addEventListener( 'click', ( event ) => event.preventDefault() );
		await userEvent.click( link );
		expect( onTrack ).toHaveBeenCalledWith( 'calypso_theme_site_selector_new_site_click', {
			theme: 'assembler',
		} );
	} );
} );
