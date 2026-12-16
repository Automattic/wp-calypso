/**
 * @vitest-environment jsdom
 */
import { browserLocation } from '@automattic/calypso-url';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, vi } from 'vitest';
import { navigate } from 'calypso/lib/navigate';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import { createSiteWithTheme } from '../create-site-with-theme';
import ThemeSiteSelectorModal from '../index';

vi.mock( 'calypso/lib/navigate', () => ( { navigate: vi.fn() } ) );
vi.mock( 'calypso/components/site-selector', () => ( {
	// Its own add-site action, as SiteSelector renders it from these props.
	default: ( { showAddNewSite, addNewSiteLabel, onAddNewSite } ) => (
		<div data-testid="site-selector">
			{ showAddNewSite && (
				<button type="button" onClick={ onAddNewSite }>
					{ addNewSiteLabel }
				</button>
			) }
		</div>
	),
} ) );
vi.mock( '../create-site-with-theme', async ( importOriginal ) => ( {
	...( await importOriginal() ),
	createSiteWithTheme: vi.fn(),
} ) );

const initialState = { sites: { items: {} }, ui: {} };

describe( 'ThemeSiteSelectorModal', () => {
	let assign;

	beforeEach( () => {
		vi.mocked( navigate ).mockReset();
		assign = vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );
	} );

	afterEach( () => {
		assign.mockRestore();
		vi.mocked( createSiteWithTheme ).mockReset();
	} );

	it( 'offers no new site without a theme for it', () => {
		renderWithProvider( <ThemeSiteSelectorModal isOpen onClose={ vi.fn() } />, {
			initialState,
		} );

		expect( screen.getByTestId( 'site-selector' ) ).toBeVisible();
		expect(
			screen.queryByRole( 'button', { name: 'Create a new site with this theme' } )
		).not.toBeInTheDocument();
	} );

	it( "offers a new site as the site list's add-site action, and opens it in the Site Editor once ready", async () => {
		vi.mocked( createSiteWithTheme ).mockResolvedValue( {
			siteId: 42,
			siteSlug: 'new.wordpress.com',
		} );
		const onTrack = vi.fn();
		renderWithProvider(
			<ThemeSiteSelectorModal
				isOpen
				onClose={ vi.fn() }
				newSiteTheme="pub/assembler"
				onTrack={ onTrack }
			/>,
			{ initialState }
		);

		const button = screen.getByRole( 'button', { name: 'Create a new site with this theme' } );
		expect( screen.getByTestId( 'site-selector' ) ).toContainElement( button );

		await userEvent.click( button );

		expect( createSiteWithTheme ).toHaveBeenCalledWith( 'pub/assembler', {
			styleVariation: undefined,
		} );
		await waitFor( () =>
			expect( assign ).toHaveBeenCalledWith( '/site-editor/new.wordpress.com' )
		);
		expect( onTrack ).toHaveBeenCalledWith( 'calypso_theme_site_selector_new_site_click', {
			theme: 'pub/assembler',
		} );
		expect( onTrack ).toHaveBeenCalledWith( 'calypso_theme_site_selector_new_site_ready', {
			theme: 'pub/assembler',
			blog_id: 42,
		} );
	} );

	it( 'hides their sites while the new one is made', async () => {
		vi.mocked( createSiteWithTheme ).mockReturnValue( new Promise( () => {} ) );
		renderWithProvider(
			<ThemeSiteSelectorModal isOpen onClose={ vi.fn() } newSiteTheme="pub/assembler" />,
			{ initialState }
		);

		await userEvent.click(
			screen.getByRole( 'button', { name: 'Create a new site with this theme' } )
		);

		expect( screen.getByRole( 'heading', { name: 'Creating your site' } ) ).toBeVisible();
		expect( screen.getByRole( 'status' ) ).toHaveTextContent(
			"We're setting up a new site with this theme."
		);
		expect( screen.queryByTestId( 'site-selector' ) ).not.toBeInTheDocument();
		expect(
			screen.queryByRole( 'button', { name: 'Create a new site with this theme' } )
		).not.toBeInTheDocument();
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
		renderWithProvider(
			<ThemeSiteSelectorModal
				isOpen
				onClose={ onClose }
				newSiteTheme="pub/assembler"
				onTrack={ onTrack }
			/>,
			{ initialState }
		);

		await userEvent.click(
			screen.getByRole( 'button', { name: 'Create a new site with this theme' } )
		);
		await userEvent.click( screen.getByRole( 'button', { name: 'Close' } ) );
		expect( onClose ).toHaveBeenCalled();
		expect( onTrack ).toHaveBeenCalledWith( 'calypso_theme_site_selector_new_site_abandoned', {
			theme: 'pub/assembler',
		} );

		finish( { siteId: 42, siteSlug: 'new.wordpress.com' } );
		await new Promise( ( resolve ) => setTimeout( resolve, 0 ) );
		expect( assign ).not.toHaveBeenCalled();
	} );

	it( "makes the new site with the sheet's style variation", async () => {
		vi.mocked( createSiteWithTheme ).mockReturnValue( new Promise( () => {} ) );
		renderWithProvider(
			<ThemeSiteSelectorModal
				isOpen
				onClose={ vi.fn() }
				newSiteTheme="pub/assembler"
				newSiteStyleVariation="dawn"
			/>,
			{ initialState }
		);

		await userEvent.click(
			screen.getByRole( 'button', { name: 'Create a new site with this theme' } )
		);
		expect( createSiteWithTheme ).toHaveBeenCalledWith( 'pub/assembler', {
			styleVariation: 'dawn',
		} );
	} );

	it( 'goes nowhere when the sheet closes the picker before the site is ready', async () => {
		let finish;
		vi.mocked( createSiteWithTheme ).mockReturnValue(
			new Promise( ( resolve ) => {
				finish = resolve;
			} )
		);
		const { rerender } = renderWithProvider(
			<ThemeSiteSelectorModal isOpen onClose={ vi.fn() } newSiteTheme="pub/assembler" />,
			{ initialState }
		);

		await userEvent.click(
			screen.getByRole( 'button', { name: 'Create a new site with this theme' } )
		);
		rerender(
			<ThemeSiteSelectorModal isOpen={ false } onClose={ vi.fn() } newSiteTheme="pub/assembler" />
		);
		finish( { siteId: 42, siteSlug: 'new.wordpress.com' } );
		await new Promise( ( resolve ) => setTimeout( resolve, 0 ) );
		expect( assign ).not.toHaveBeenCalled();

		rerender( <ThemeSiteSelectorModal isOpen onClose={ vi.fn() } newSiteTheme="pub/assembler" /> );
		expect(
			screen.getByRole( 'button', { name: 'Create a new site with this theme' } )
		).toBeEnabled();
	} );

	it( 'goes nowhere when the page has moved on before the site is ready', async () => {
		let finish;
		vi.mocked( createSiteWithTheme ).mockReturnValue(
			new Promise( ( resolve ) => {
				finish = resolve;
			} )
		);
		const { unmount } = renderWithProvider(
			<ThemeSiteSelectorModal isOpen onClose={ vi.fn() } newSiteTheme="pub/assembler" />,
			{ initialState }
		);

		await userEvent.click(
			screen.getByRole( 'button', { name: 'Create a new site with this theme' } )
		);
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
		const { rerender } = renderWithProvider(
			<ThemeSiteSelectorModal isOpen onClose={ vi.fn() } newSiteTheme="pub/assembler" />,
			{ initialState }
		);

		await userEvent.click(
			screen.getByRole( 'button', { name: 'Create a new site with this theme' } )
		);
		rerender( <ThemeSiteSelectorModal isOpen onClose={ vi.fn() } newSiteTheme="pub/issue" /> );

		expect(
			screen.getByRole( 'button', { name: 'Create a new site with this theme' } )
		).toBeEnabled();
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
		renderWithProvider(
			<ThemeSiteSelectorModal
				isOpen
				onClose={ vi.fn() }
				newSiteTheme="pub/assembler"
				onTrack={ onTrack }
			/>,
			{ initialState }
		);

		await userEvent.click(
			screen.getByRole( 'button', { name: 'Create a new site with this theme' } )
		);

		expect( ( await screen.findAllByText( 'You have 10 preview sites.' ) ).length ).toBeGreaterThan(
			0
		);
		expect(
			screen.getByRole( 'button', { name: 'Create a new site with this theme' } )
		).toBeEnabled();
		expect( assign ).not.toHaveBeenCalled();
		expect( onTrack ).toHaveBeenCalledWith( 'calypso_theme_site_selector_new_site_failed', {
			theme: 'pub/assembler',
			code: 'preview_site_limit_reached',
		} );
		expect( screen.getByTestId( 'site-selector' ) ).toBeVisible();

		await userEvent.click(
			screen.getByRole( 'button', { name: 'Create a new site with this theme' } )
		);

		await waitFor( () =>
			expect( assign ).toHaveBeenCalledWith( '/site-editor/again.wordpress.com' )
		);
		expect( createSiteWithTheme ).toHaveBeenCalledTimes( 2 );
	} );
} );
