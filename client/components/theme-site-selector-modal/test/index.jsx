/**
 * @vitest-environment jsdom
 */
import { browserLocation } from '@automattic/calypso-url';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, vi } from 'vitest';
import { navigate } from 'calypso/lib/navigate';
import wpcom from 'calypso/lib/wp';
import preferences from 'calypso/state/preferences/reducer';
import ui from 'calypso/state/ui/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import { createSiteWithTheme } from '../create-site-with-theme';
import ThemeSiteSelectorModal from '../index';

vi.mock( 'calypso/lib/navigate', () => ( { navigate: vi.fn() } ) );
vi.mock( 'calypso/lib/wp', () => ( { default: { req: { get: vi.fn() } } } ) );
vi.mock( '../create-site-with-theme', async ( importOriginal ) => ( {
	...( await importOriginal() ),
	createSiteWithTheme: vi.fn(),
} ) );

const initialState = { sites: { items: {}, hasAllSitesList: true } };
const renderPicker = ( element, options ) =>
	renderWithProvider( element, { reducers: { preferences, ui }, ...options } );

describe( 'ThemeSiteSelectorModal', () => {
	let assign;

	beforeEach( () => {
		vi.mocked( navigate ).mockReset();
		assign = vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );
	} );

	afterEach( () => {
		assign.mockRestore();
		vi.mocked( wpcom.req.get ).mockReset();
		vi.mocked( createSiteWithTheme ).mockReset();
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
		expect( screen.queryByRole( 'button', { name: 'Create a new site' } ) ).not.toBeInTheDocument();
	} );

	it( 'offers hidden sites help in search and puts the new site action last', async () => {
		renderPicker(
			<ThemeSiteSelectorModal isOpen onClose={ vi.fn() } newSiteTheme="pub/assembler" />,
			{
				initialState: {
					...initialState,
					sites: { ...initialState.sites, items: { 42: { ID: 42, visible: false } } },
				},
			}
		);

		const search = screen.getByRole( 'searchbox' );
		const help = screen.getByRole( 'button', { name: 'About hidden sites' } );
		const results = screen.getByText( 'No sites found' );
		expect( search ).toHaveAccessibleDescription( 'Hidden sites only appear in search results.' );
		expect( search ).toAppearBefore( help );
		expect( help ).toAppearBefore( results );
		expect( results ).toAppearBefore( screen.getByRole( 'button', { name: 'Create a new site' } ) );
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
		renderPicker(
			<ThemeSiteSelectorModal isOpen onClose={ vi.fn() } newSiteTheme="pub/assembler" />,
			{
				initialState: {
					currentUser: { user: { site_count: 1, visible_site_count: 0 } },
					sites: {
						...initialState.sites,
						items: { 42: { ID: 42, visible: false, options: { is_domain_only: true } } },
					},
				},
			}
		);

		expect( screen.getByRole( 'searchbox' ) ).not.toHaveAccessibleDescription();
		expect(
			screen.queryByRole( 'button', { name: 'About hidden sites' } )
		).not.toBeInTheDocument();
		expect( screen.queryByText( /more hidden site/ ) ).not.toBeInTheDocument();
	} );

	it( 'offers a new site, and opens it in the Site Editor once ready', async () => {
		vi.mocked( createSiteWithTheme ).mockResolvedValue( {
			siteId: 42,
			siteSlug: 'new.wordpress.com',
		} );
		const onTrack = vi.fn();
		renderPicker(
			<ThemeSiteSelectorModal
				isOpen
				onClose={ vi.fn() }
				newSiteTheme="pub/assembler"
				onTrack={ onTrack }
			/>,
			{ initialState }
		);

		const button = screen.getByRole( 'button', { name: 'Create a new site' } );
		expect( button ).toHaveAccessibleDescription(
			'Try this theme without changing your existing sites.'
		);

		await userEvent.click( button );

		expect( createSiteWithTheme ).toHaveBeenCalledWith( 'pub/assembler', {
			styleVariation: undefined,
			onApplyingTheme: expect.any( Function ),
		} );
		await waitFor( () =>
			expect( assign ).toHaveBeenCalledWith( '/site-editor/new.wordpress.com' )
		);
		expect( screen.getByRole( 'status' ) ).toHaveTextContent( 'Opening the editor…' );
		expect( onTrack ).toHaveBeenCalledWith( 'calypso_theme_site_selector_new_site_click', {
			theme: 'pub/assembler',
		} );
		expect( onTrack ).toHaveBeenCalledWith( 'calypso_theme_site_selector_new_site_ready', {
			theme: 'pub/assembler',
			blog_id: 42,
		} );
	} );

	it( 'explains that trying the named theme leaves existing sites unchanged', () => {
		renderPicker(
			<ThemeSiteSelectorModal
				isOpen
				onClose={ vi.fn() }
				newSiteTheme="pub/assembler"
				newSiteThemeName="Assembler"
			/>,
			{ initialState }
		);

		const button = screen.getByRole( 'button', { name: 'Create a new site' } );
		expect( button ).toHaveAccessibleDescription(
			'Try Assembler without changing your existing sites.'
		);
		expect( button ).toBeEnabled();
	} );

	it( 'keeps the picker in place and blocks repeat clicks while the site is created', async () => {
		vi.mocked( createSiteWithTheme ).mockReturnValue( new Promise( () => {} ) );
		renderPicker(
			<ThemeSiteSelectorModal
				isOpen
				onClose={ vi.fn() }
				newSiteTheme="pub/assembler"
				newSiteThemeName="Assembler"
			/>,
			{ initialState }
		);

		const selector = screen.getByRole( 'searchbox' );
		const button = screen.getByRole( 'button', { name: 'Create a new site' } );
		await userEvent.click( button );

		expect( screen.getByRole( 'heading', { name: 'Select a site' } ) ).toBeVisible();
		expect( screen.getByRole( 'status' ) ).toHaveTextContent( 'Creating your site' );
		expect( screen.getByRole( 'status' ) ).toHaveTextContent(
			'We’ll open the editor when it’s ready.'
		);
		expect( selector ).toBeVisible();
		expect( selector.closest( '[inert]' ) ).not.toBeNull();
		expect( button ).toHaveAttribute( 'aria-disabled', 'true' );
		await userEvent.click( button );
		expect( createSiteWithTheme ).toHaveBeenCalledTimes( 1 );

		const { onApplyingTheme } = vi.mocked( createSiteWithTheme ).mock.calls[ 0 ][ 1 ];
		act( () => onApplyingTheme() );
		expect( screen.getByRole( 'status' ) ).toHaveTextContent( 'Applying Assembler…' );
		expect( assign ).not.toHaveBeenCalled();
	} );

	it( 'lets them close it mid-creation, and then goes nowhere', async () => {
		let finish;
		vi.mocked( createSiteWithTheme ).mockReturnValue(
			new Promise( ( resolve ) => {
				finish = resolve;
			} )
		);
		const onClose = vi.fn();
		const onTrack = vi.fn();
		renderPicker(
			<ThemeSiteSelectorModal
				isOpen
				onClose={ onClose }
				newSiteTheme="pub/assembler"
				onTrack={ onTrack }
			/>,
			{ initialState }
		);

		await userEvent.click( screen.getByRole( 'button', { name: 'Create a new site' } ) );
		await userEvent.click( screen.getByRole( 'button', { name: 'Close' } ) );
		expect( onClose ).toHaveBeenCalled();
		const { onApplyingTheme } = vi.mocked( createSiteWithTheme ).mock.calls[ 0 ][ 1 ];
		act( () => onApplyingTheme() );
		expect( screen.getByRole( 'button', { name: 'Create a new site' } ) ).toBeEnabled();
		expect( onTrack ).toHaveBeenCalledWith( 'calypso_theme_site_selector_new_site_abandoned', {
			theme: 'pub/assembler',
		} );

		finish( { siteId: 42, siteSlug: 'new.wordpress.com' } );
		await new Promise( ( resolve ) => setTimeout( resolve, 0 ) );
		expect( assign ).not.toHaveBeenCalled();
	} );

	it( "makes the new site with the sheet's style variation", async () => {
		vi.mocked( createSiteWithTheme ).mockReturnValue( new Promise( () => {} ) );
		renderPicker(
			<ThemeSiteSelectorModal
				isOpen
				onClose={ vi.fn() }
				newSiteTheme="pub/assembler"
				newSiteStyleVariation="dawn"
			/>,
			{ initialState }
		);

		await userEvent.click( screen.getByRole( 'button', { name: 'Create a new site' } ) );
		expect( createSiteWithTheme ).toHaveBeenCalledWith( 'pub/assembler', {
			styleVariation: 'dawn',
			onApplyingTheme: expect.any( Function ),
		} );
	} );

	it( 'goes nowhere when the sheet closes the picker before the site is ready', async () => {
		let finish;
		vi.mocked( createSiteWithTheme ).mockReturnValue(
			new Promise( ( resolve ) => {
				finish = resolve;
			} )
		);
		const { rerender } = renderPicker(
			<ThemeSiteSelectorModal isOpen onClose={ vi.fn() } newSiteTheme="pub/assembler" />,
			{ initialState }
		);

		await userEvent.click( screen.getByRole( 'button', { name: 'Create a new site' } ) );
		rerender(
			<ThemeSiteSelectorModal isOpen={ false } onClose={ vi.fn() } newSiteTheme="pub/assembler" />
		);
		finish( { siteId: 42, siteSlug: 'new.wordpress.com' } );
		await new Promise( ( resolve ) => setTimeout( resolve, 0 ) );
		expect( assign ).not.toHaveBeenCalled();

		rerender( <ThemeSiteSelectorModal isOpen onClose={ vi.fn() } newSiteTheme="pub/assembler" /> );
		expect( screen.getByRole( 'button', { name: 'Create a new site' } ) ).toBeEnabled();
	} );

	it( 'goes nowhere when the page has moved on before the site is ready', async () => {
		let finish;
		vi.mocked( createSiteWithTheme ).mockReturnValue(
			new Promise( ( resolve ) => {
				finish = resolve;
			} )
		);
		const { unmount } = renderPicker(
			<ThemeSiteSelectorModal isOpen onClose={ vi.fn() } newSiteTheme="pub/assembler" />,
			{ initialState }
		);

		await userEvent.click( screen.getByRole( 'button', { name: 'Create a new site' } ) );
		unmount();

		finish( { siteId: 42, siteSlug: 'new.wordpress.com' } );
		await new Promise( ( resolve ) => setTimeout( resolve, 0 ) );
		expect( assign ).not.toHaveBeenCalled();
	} );

	it( "drops a creation when the sheet moves on to another theme's", async () => {
		let finish;
		vi.mocked( createSiteWithTheme ).mockReturnValue(
			new Promise( ( resolve ) => {
				finish = resolve;
			} )
		);
		const { rerender } = renderPicker(
			<ThemeSiteSelectorModal isOpen onClose={ vi.fn() } newSiteTheme="pub/assembler" />,
			{ initialState }
		);

		await userEvent.click( screen.getByRole( 'button', { name: 'Create a new site' } ) );
		rerender( <ThemeSiteSelectorModal isOpen onClose={ vi.fn() } newSiteTheme="pub/issue" /> );

		expect( screen.getByRole( 'button', { name: 'Create a new site' } ) ).toBeEnabled();
		finish( { siteId: 42, siteSlug: 'new.wordpress.com' } );
		await new Promise( ( resolve ) => setTimeout( resolve, 0 ) );
		expect( assign ).not.toHaveBeenCalled();
	} );

	it( 'shows why the site could not be made, and lets them try again', async () => {
		vi.mocked( createSiteWithTheme )
			.mockRejectedValueOnce(
				Object.assign( new Error( 'You have 10 preview sites.' ), {
					error: 'preview_site_limit_reached',
				} )
			)
			.mockResolvedValueOnce( { siteId: 43, siteSlug: 'again.wordpress.com' } );
		const onTrack = vi.fn();
		renderPicker(
			<ThemeSiteSelectorModal
				isOpen
				onClose={ vi.fn() }
				newSiteTheme="pub/assembler"
				onTrack={ onTrack }
			/>,
			{ initialState }
		);

		await userEvent.click( screen.getByRole( 'button', { name: 'Create a new site' } ) );

		expect( ( await screen.findAllByText( 'You have 10 preview sites.' ) ).length ).toBeGreaterThan(
			0
		);
		expect( screen.getByRole( 'button', { name: 'Create a new site' } ) ).toBeEnabled();
		expect( assign ).not.toHaveBeenCalled();
		expect( onTrack ).toHaveBeenCalledWith( 'calypso_theme_site_selector_new_site_failed', {
			theme: 'pub/assembler',
			code: 'preview_site_limit_reached',
		} );
		expect( screen.getByRole( 'searchbox' ).closest( '[inert]' ) ).toBeNull();

		await userEvent.click( screen.getByRole( 'button', { name: 'Create a new site' } ) );

		await waitFor( () =>
			expect( assign ).toHaveBeenCalledWith( '/site-editor/again.wordpress.com' )
		);
		expect( createSiteWithTheme ).toHaveBeenCalledTimes( 2 );
	} );
} );
