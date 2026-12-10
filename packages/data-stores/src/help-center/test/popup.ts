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

describe( 'opening the Help Center in its own window', () => {
	const open = vi.fn();

	beforeEach( () => {
		open.mockClear();
		mockWpcomRequest.mockClear();
		vi.stubGlobal( 'open', open );
		window.helpCenterPopup = {
			url: 'https://wordpress.com/help?popup&siteId=1',
			features: 'popup=yes',
		};
	} );

	afterEach( () => {
		delete window.helpCenterPopup;
		vi.unstubAllGlobals();
	} );

	it( 'opens the window instead of the panel, and saves no open state', async () => {
		await storeDispatch.setShowHelpCenter( true );

		expect( open ).toHaveBeenCalledWith(
			'https://wordpress.com/help?popup&siteId=1',
			'_blank',
			expect.stringMatching( /^popup=yes,left=\d+,top=\d+$/ )
		);
		expect( storeSelect.isHelpCenterShown() ).toBeFalsy();
		expect( mockWpcomRequest ).not.toHaveBeenCalled();
	} );

	it( 'hands the support doc to the window', async () => {
		await storeDispatch.setShowSupportDoc( 'https://wordpress.com/support/domains/' );

		const [ url ] = open.mock.calls[ 0 ];
		expect( new URL( url ).searchParams.get( 'link' ) ).toBe(
			'https://wordpress.com/support/domains/'
		);
		expect( storeSelect.isHelpCenterShown() ).toBeFalsy();
	} );

	it( 'opens the panel in place when the host page asked for no window', async () => {
		delete window.helpCenterPopup;

		await storeDispatch.setShowHelpCenter( true );

		expect( open ).not.toHaveBeenCalled();
		expect( storeSelect.isHelpCenterShown() ).toBe( true );
	} );
} );
