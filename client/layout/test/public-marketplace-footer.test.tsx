/** @vitest-environment jsdom */
import { render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { createStore } from 'redux';
import { vi } from 'vitest';
import { PREFERENCE_KEY } from 'calypso/lib/color-scheme';
import { PublicMarketplaceFooter } from '../public-marketplace-footer';

vi.mock( '@automattic/calypso-config', () =>
	( ( m ) => ( { ...m, default: m } ) )( { isEnabled: ( flag: string ) => flag !== 'footer/dark' } )
);
vi.mock( '../global-footer', () => ( {
	GlobalFooter: ( { isLoggedIn, colorway }: { isLoggedIn: boolean; colorway?: string } ) => (
		<footer
			aria-label={ isLoggedIn ? 'Member footer' : 'Visitor footer' }
			data-colorway={ colorway }
		/>
	),
} ) );

const publicPage = {
	sectionName: 'themes',
	currentRoute: '/themes',
	isLoggedIn: true,
	hasSidebar: false,
	hasSelectedSite: false,
};

const withColorScheme = ( colorScheme?: string ) =>
	function Wrapper( { children }: { children: React.ReactNode } ) {
		const store = createStore( () => ( {
			preferences: { remoteValues: colorScheme ? { [ PREFERENCE_KEY ]: colorScheme } : {} },
		} ) );
		return <Provider store={ store }>{ children }</Provider>;
	};

describe( 'PublicMarketplaceFooter', () => {
	it.each( [ 'themes', 'theme', 'plugins' ] )(
		'renders public %s for members and visitors',
		( sectionName ) => {
			const { rerender } = render(
				<PublicMarketplaceFooter { ...publicPage } sectionName={ sectionName } />,
				{ wrapper: withColorScheme() }
			);
			expect( screen.getByRole( 'contentinfo', { name: 'Member footer' } ) ).toBeVisible();
			rerender(
				<PublicMarketplaceFooter
					{ ...publicPage }
					sectionName={ sectionName }
					isLoggedIn={ false }
				/>
			);
			expect( screen.getByRole( 'contentinfo', { name: 'Visitor footer' } ) ).toBeVisible();
		}
	);

	it.each( [
		[ 'theme', 'dark', 'dark' ],
		[ 'theme', 'light', 'white' ],
		[ 'plugins', 'dark', 'white' ],
	] )(
		'on public %s with the %s color scheme, uses the %s footer',
		( sectionName, colorScheme, colorway ) => {
			render( <PublicMarketplaceFooter { ...publicPage } sectionName={ sectionName } />, {
				wrapper: withColorScheme( colorScheme ),
			} );
			expect( screen.getByRole( 'contentinfo' ) ).toHaveAttribute( 'data-colorway', colorway );
		}
	);

	it.each( [ 'themes', 'plugins' ] )(
		'omits the footer from %s with a sidebar',
		( sectionName ) => {
			render(
				<PublicMarketplaceFooter { ...publicPage } sectionName={ sectionName } hasSidebar />,
				{ wrapper: withColorScheme() }
			);
			expect( screen.queryByRole( 'contentinfo' ) ).not.toBeInTheDocument();
		}
	);

	it( 'omits the footer for a selected site even while its sidebar loads', () => {
		render( <PublicMarketplaceFooter { ...publicPage } hasSelectedSite />, {
			wrapper: withColorScheme(),
		} );
		expect( screen.queryByRole( 'contentinfo' ) ).not.toBeInTheDocument();
	} );

	it.each( [
		'/plugins/manage',
		'/plugins/scheduled-updates',
		'/plugins/setup',
		'/plugins/upload',
		'/plugins/plans',
		'/plugins/active',
		'/plugins/inactive',
		'/plugins/updates',
		'/themes/upload',
		'/es/plugins/manage',
		'/themes/example.wordpress.com',
		'/themes/1234',
		'/plugins/akismet/example.wordpress.com',
	] )( 'omits the footer from %s without a sidebar', ( currentRoute ) => {
		render( <PublicMarketplaceFooter { ...publicPage } currentRoute={ currentRoute } />, {
			wrapper: withColorScheme(),
		} );
		expect( screen.queryByRole( 'contentinfo' ) ).not.toBeInTheDocument();
	} );

	it( 'leaves Patterns to its existing footer wrapper', () => {
		render( <PublicMarketplaceFooter { ...publicPage } sectionName="patterns" />, {
			wrapper: withColorScheme(),
		} );
		expect( screen.queryByRole( 'contentinfo' ) ).not.toBeInTheDocument();
	} );
} );
