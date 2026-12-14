/** @vitest-environment jsdom */
import { render, screen } from '@testing-library/react';
import { vi } from 'vitest';
import { GlobalFooter } from '../global-footer';

const flags = new Set< string >();
let isDarkEnding = false;

vi.mock( '@automattic/calypso-config', () =>
	( ( m ) => ( { ...m, default: m } ) )( { isEnabled: ( flag: string ) => flags.has( flag ) } )
);
vi.mock( 'calypso/state', () => ( { useSelector: () => isDarkEnding } ) );
vi.mock( 'calypso/lib/analytics/utils', () => ( {
	refreshCountryCodeCookieGdpr: () => Promise.resolve(),
	useDoNotSell: () => ( { shouldSeeDoNotSell: false } ),
} ) );
vi.mock( '@automattic/wpcom-template-parts', () => ( {
	UniversalNavbarFooter: ( { colorway }: { colorway: string } ) => <footer>{ colorway }</footer>,
} ) );

describe( 'GlobalFooter', () => {
	it.each( [
		[ 'white by default', [], false, 'white' ],
		[ 'dark with footer/dark', [ 'footer/dark' ], false, 'dark' ],
		[ 'dark on pages that end dark', [], true, 'dark' ],
		[ 'white with footer/light on a dark-ending page', [ 'footer/light' ], true, 'white' ],
		[
			'white when footer/light and footer/dark are both on',
			[ 'footer/light', 'footer/dark' ],
			false,
			'white',
		],
	] )( 'renders %s', ( _, enabled, darkEnding, expected ) => {
		flags.clear();
		enabled.forEach( ( flag ) => flags.add( flag ) );
		isDarkEnding = darkEnding;

		render( <GlobalFooter /> );
		expect( screen.getByRole( 'contentinfo' ) ).toHaveTextContent( expected );
	} );
} );
