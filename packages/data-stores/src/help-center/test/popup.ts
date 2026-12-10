/**
 * @vitest-environment jsdom
 */

import { dispatch, select } from '@wordpress/data';
import { vi } from 'vitest';
import { register } from '../index';

const mockWpcomRequest = vi.fn( () => Promise.resolve( {} ) );

vi.mock( '../../wpcom-request', () => ( {
	__esModule: true,
	default: ( params: unknown ) => mockWpcomRequest( params ),
	canAccessWpcomApis: () => true,
} ) );

const storeKey = register();

const storeSelect = select( storeKey ) as unknown as {
	isHelpCenterShown: () => boolean | undefined;
};
const storeDispatch = dispatch( storeKey ) as unknown as {
	setShowHelpCenter: ( show: boolean ) => Promise< unknown >;
	setShowSupportDoc: ( link: string ) => Promise< unknown >;
};

const POPUP_URL = 'https://wordpress.com/help?popup&siteId=1';

/**
 * A window as `window.open` returns it: blank when new, unreadable once it shows another origin.
 */
function fakeWindow( { isOpen }: { isOpen: boolean } ) {
	const location = {
		assigned: undefined as string | undefined,
		get href(): string {
			if ( isOpen ) {
				throw new DOMException( 'Blocked a frame from accessing a cross-origin frame.' );
			}
			return 'about:blank';
		},
		set href( url: string ) {
			this.assigned = url;
		},
	};

	return { location, focus: vi.fn() };
}

describe( 'opening the Help Center in its own window', () => {
	const open = vi.fn();

	beforeEach( () => {
		open.mockReset();
		mockWpcomRequest.mockClear();
		vi.stubGlobal( 'open', open );
		window.helpCenterPopup = { url: POPUP_URL, features: 'popup=yes', name: 'help' };
	} );

	afterEach( () => {
		delete window.helpCenterPopup;
		vi.unstubAllGlobals();
	} );

	it( 'opens the window instead of the panel, and saves no open state', async () => {
		const popup = fakeWindow( { isOpen: false } );
		open.mockReturnValue( popup );

		await storeDispatch.setShowHelpCenter( true );

		expect( open ).toHaveBeenCalledWith(
			'',
			'help',
			expect.stringMatching( /^popup=yes,left=\d+,top=\d+$/ )
		);
		expect( popup.location.assigned ).toBe( POPUP_URL );
		expect( popup.focus ).toHaveBeenCalled();
		expect( storeSelect.isHelpCenterShown() ).toBeFalsy();
		expect( mockWpcomRequest ).not.toHaveBeenCalled();
	} );

	it( 'focuses the window that is already open without reloading it', async () => {
		const popup = fakeWindow( { isOpen: true } );
		open.mockReturnValue( popup );

		await storeDispatch.setShowHelpCenter( true );

		expect( popup.location.assigned ).toBeUndefined();
		expect( popup.focus ).toHaveBeenCalled();
	} );

	it( 'shows the support doc in the window, even when it is already open', async () => {
		const popup = fakeWindow( { isOpen: true } );
		open.mockReturnValue( popup );

		await storeDispatch.setShowSupportDoc( 'https://wordpress.com/support/domains/' );

		expect( new URL( popup.location.assigned as string ).searchParams.get( 'link' ) ).toBe(
			'https://wordpress.com/support/domains/'
		);
		expect( storeSelect.isHelpCenterShown() ).toBeFalsy();
	} );

	it( 'leaves the panel closed when the browser blocks the window', async () => {
		open.mockReturnValue( null );

		await storeDispatch.setShowHelpCenter( true );

		expect( storeSelect.isHelpCenterShown() ).toBeFalsy();
	} );

	it( 'opens the panel in place when the host page asked for no window', async () => {
		delete window.helpCenterPopup;

		await storeDispatch.setShowHelpCenter( true );

		expect( open ).not.toHaveBeenCalled();
		expect( storeSelect.isHelpCenterShown() ).toBe( true );
	} );
} );
