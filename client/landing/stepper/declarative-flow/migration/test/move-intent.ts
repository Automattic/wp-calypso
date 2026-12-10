/**
 * @vitest-environment jsdom
 */
import { vi } from 'vitest';
import {
	clearSignupCompleteFlowName,
	clearSignupDestinationCookie,
	getSignupCompleteFlowName,
} from 'calypso/signup/storageUtils';
import { consumeMoveIntent, markMoveIntent } from '../move-intent';

vi.mock( 'calypso/signup/storageUtils', () => ( {
	clearSignupCompleteFlowName: vi.fn(),
	clearSignupDestinationCookie: vi.fn(),
	getSignupCompleteFlowName: vi.fn(),
} ) );

const flow = 'site-migration';
const query = ( params: Record< string, string > ) => new URLSearchParams( params );

describe( 'move intent', () => {
	beforeEach( () => {
		vi.clearAllMocks();
		window.sessionStorage.clear();
		vi.mocked( getSignupCompleteFlowName ).mockReturnValue( undefined );
	} );

	it( 'covers the destination it was marked for, once', () => {
		markMoveIntent( { flow, from: 'example.com/', destination: 123 } );
		const url = query( { from: 'https://example.com', siteId: '123' } );
		expect( consumeMoveIntent( flow, url ) ).toEqual( {
			from: 'https://example.com',
			destination: 'existing',
		} );
		expect( consumeMoveIntent( flow, url ) ).toBeNull();
	} );

	it.each( [
		[ 'another destination', { from: 'https://example.com', siteId: '456' } ],
		[ 'another source', { from: 'https://other.example.com', siteId: '123' } ],
		[ 'no source', { siteId: '123' } ],
		[ 'no destination', { from: 'https://example.com' } ],
	] )( 'covers nothing for %s, and is used up anyway', ( _, params ) => {
		markMoveIntent( { flow, from: 'https://example.com', destination: 123 } );
		expect( consumeMoveIntent( flow, query( params ) ) ).toBeNull();
		expect(
			consumeMoveIntent( flow, query( { from: 'https://example.com', siteId: '123' } ) )
		).toBeNull();
	} );

	it( 'covers nothing for another flow', () => {
		markMoveIntent( { flow: 'static-site-import', from: 'https://example.com', destination: 123 } );
		expect(
			consumeMoveIntent( flow, query( { from: 'https://example.com', siteId: '123' } ) )
		).toBeNull();
	} );

	it( 'covers the site checkout created for a new destination, on the return from this flow’s checkout', () => {
		vi.mocked( getSignupCompleteFlowName ).mockReturnValue( flow );
		markMoveIntent( { flow, from: 'https://example.com', destination: 'new' } );
		expect(
			consumeMoveIntent( flow, query( { from: 'https://example.com', siteId: '456' } ) )
		).toEqual( { from: 'https://example.com', destination: 'new' } );
		expect( clearSignupCompleteFlowName ).toHaveBeenCalled();
		expect( clearSignupDestinationCookie ).toHaveBeenCalled();
	} );

	it.each( [ undefined, 'onboarding' ] )(
		'covers no new site without a return from this flow’s checkout (%s)',
		( checkoutFlow ) => {
			vi.mocked( getSignupCompleteFlowName ).mockReturnValue( checkoutFlow );
			markMoveIntent( { flow, from: 'https://example.com', destination: 'new' } );
			expect(
				consumeMoveIntent( flow, query( { from: 'https://example.com', siteId: '456' } ) )
			).toBeNull();
			expect( clearSignupCompleteFlowName ).not.toHaveBeenCalled();
		}
	);

	it( 'matches the source however its URL spells it, and returns the URL’s', () => {
		markMoveIntent( { flow, from: ' example.com/ ', destination: 123 } );
		expect(
			consumeMoveIntent( flow, query( { from: 'https://example.com', siteId: '123' } ) )
		).toEqual( { from: 'https://example.com', destination: 'existing' } );
	} );

	it( 'covers a preview to build, only while the URL names no site', () => {
		markMoveIntent( { flow, from: 'https://example.com', destination: 'preview' } );
		expect( consumeMoveIntent( flow, query( { from: 'https://example.com' } ) ) ).toEqual( {
			from: 'https://example.com',
			destination: 'preview',
		} );
		markMoveIntent( { flow, from: 'https://example.com', destination: 'preview' } );
		expect(
			consumeMoveIntent( flow, query( { from: 'https://example.com', siteId: '123' } ) )
		).toBeNull();
	} );

	it( 'clears this flow’s checkout markers even without an intent', () => {
		vi.mocked( getSignupCompleteFlowName ).mockReturnValue( flow );
		expect(
			consumeMoveIntent( flow, query( { from: 'https://example.com', siteId: '456' } ) )
		).toBeNull();
		expect( clearSignupCompleteFlowName ).toHaveBeenCalled();
		expect( clearSignupDestinationCookie ).toHaveBeenCalled();
	} );
} );
