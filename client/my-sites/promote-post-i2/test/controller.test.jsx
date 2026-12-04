/**
 * @vitest-environment jsdom
 */
import page from '@automattic/calypso-router';
import { vi } from 'vitest';
import { campaignDetails, promotedPosts } from '../controller';

vi.mock( '@automattic/calypso-router', () => ( { default: { redirect: vi.fn() } } ) );

describe( 'Blaze controller ID guards', () => {
	beforeEach( () => vi.clearAllMocks() );

	test.each( [
		[ campaignDetails, { campaignId: '..%2Ffoo', site: 'example.com' }, '/campaigns/example.com' ],
		[ promotedPosts, { receiptId: 'x\\..\\foo', site: 'example.com' }, '/payments/example.com' ],
	] )( 'redirects instead of rendering a non-numeric ID', ( controller, params, target ) => {
		const context = { params };
		const next = vi.fn();
		controller( context, next );
		expect( page.redirect ).toHaveBeenCalledWith(
			expect.stringMatching( new RegExp( `${ target }$` ) )
		);
		expect( context.primary ).toBeUndefined();
		expect( next ).not.toHaveBeenCalled();
	} );

	test.each( [
		[ campaignDetails, { campaignId: '123', site: 'example.com' } ],
		[ promotedPosts, { receiptId: '456', site: 'example.com' } ],
	] )( 'renders a numeric ID', ( controller, params ) => {
		const context = { params };
		const next = vi.fn();
		controller( context, next );
		expect( page.redirect ).not.toHaveBeenCalled();
		expect( context.primary ).toBeDefined();
		expect( next ).toHaveBeenCalled();
	} );
} );
