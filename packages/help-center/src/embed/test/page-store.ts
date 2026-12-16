/**
 * @vitest-environment jsdom
 */

import { createReduxStore, createRegistry } from '@wordpress/data';
import { vi } from 'vitest';
import {
	PAGE_STORE_NAME,
	registerHelpCenterPageStore,
	type HelpCenterPageData,
} from '../page-store';

const DOC = 'https://wordpress.com/support/domains/';

type Actions = Record< string, ( ...args: unknown[] ) => void >;

/**
 * Stands in for the `wp.data` of a page.
 */
function createPageData(): HelpCenterPageData {
	const { register, select, dispatch } = createRegistry();

	return { createReduxStore, register, select, dispatch };
}

describe( 'the page store of the embedded Help Center', () => {
	const host = { open: vi.fn(), close: vi.fn() };
	const openTab = vi.fn();
	let data: HelpCenterPageData;

	const getActions = () => data.dispatch( PAGE_STORE_NAME ) as Actions;

	beforeEach( () => {
		vi.clearAllMocks();
		host.open.mockReturnValue( true );
		vi.stubGlobal( 'open', openTab );
		data = createPageData();
	} );

	afterEach( () => {
		vi.unstubAllGlobals();
	} );

	it( 'opens and closes the Help Center for the page', () => {
		registerHelpCenterPageStore( data, host );

		getActions().setShowHelpCenter( true, { hasPremiumSupport: true } );
		expect( host.open ).toHaveBeenLastCalledWith();

		getActions().setShowHelpCenter( false );
		expect( host.close ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'opens a support doc, and in a tab when the Help Center cannot show it', () => {
		registerHelpCenterPageStore( data, host );

		getActions().setShowSupportDoc( DOC, 12 );
		expect( host.open ).toHaveBeenLastCalledWith( { link: DOC, postId: 12 } );
		expect( openTab ).not.toHaveBeenCalled();

		getActions().setShowSupportDoc( 'https://jetpack.com/support/' );
		expect( host.open ).toHaveBeenCalledTimes( 1 );
		expect( openTab ).toHaveBeenCalledWith( 'https://jetpack.com/support/', '_blank', 'noopener' );
	} );

	it( 'opens the chat without what the page wrote for it, and takes no route', () => {
		registerHelpCenterPageStore( data, host );

		getActions().setNewMessagingChat( { initialMessage: 'Refund me', siteId: '1' } );
		expect( host.open ).toHaveBeenLastCalledWith( { chat: true } );
		expect( getActions() ).not.toHaveProperty( 'setNavigateToRoute' );
	} );

	it( 'says whether the Help Center is shown, as the host reports it', () => {
		const pageStore = registerHelpCenterPageStore( data, host );
		const isShown = () =>
			( data.select( PAGE_STORE_NAME ) as { isHelpCenterShown(): boolean } ).isHelpCenterShown();

		expect( isShown() ).toBe( false );
		pageStore?.setState( { shown: true } );
		expect( isShown() ).toBe( true );
	} );

	it( 'leaves a store that is already there to answer', () => {
		data.register(
			createReduxStore( PAGE_STORE_NAME, {
				reducer: () => ( {} ),
				actions: { setShowHelpCenter: () => ( { type: 'SHOW' } ) },
			} )
		);

		expect( registerHelpCenterPageStore( data, host ) ).toBeUndefined();
		getActions().setShowHelpCenter( true );
		expect( host.open ).not.toHaveBeenCalled();
	} );

	it( 'does nothing on a page without wp.data', () => {
		expect( registerHelpCenterPageStore( undefined, host ) ).toBeUndefined();
	} );
} );
