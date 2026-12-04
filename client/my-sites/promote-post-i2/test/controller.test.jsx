/**
 * @vitest-environment jsdom
 */
import { vi } from 'vitest';
import CampaignItemPage from '../components/campaign-item-page';
import { campaignDetails, promoteWidget, promotedPosts } from '../controller';
import PromotedPostsRedesignI2 from '../main';

describe( 'Blaze controller ID guards', () => {
	const run = ( controller, params ) => {
		const context = { params };
		const next = vi.fn();
		controller( context, next );
		expect( next ).toHaveBeenCalled();
		return context.primary;
	};

	test( 'shows the campaigns list instead of a non-numeric campaign', () => {
		const primary = run( campaignDetails, { campaignId: '..%2Ffoo', site: 'example.com' } );
		expect( primary.type ).toBe( PromotedPostsRedesignI2 );
		expect( primary.props.tab ).toBe( 'campaigns' );
	} );

	test( 'shows a numeric campaign', () => {
		const primary = run( campaignDetails, { campaignId: '123', site: 'example.com' } );
		expect( primary.type ).toBe( CampaignItemPage );
		expect( primary.props.campaignId ).toBe( '123' );
	} );

	test( 'passes only numeric post and campaign IDs to the promote widget', () => {
		const context = {
			params: { item: 'post-12_campaign-..\\foo' },
			store: { getState: () => ( { ui: { selectedSiteId: 1, route: { query: {} } } } ) },
		};
		promoteWidget( context, vi.fn() );
		expect( context.primary.props.postId ).toBe( '12' );
		expect( context.primary.props.campaignId ).toBe( '' );
	} );

	test.each( [
		[ 'x\\..\\foo', undefined ],
		[ '456', '456' ],
	] )( 'passes receipt %s to the payments tab as %s', ( receiptId, expected ) => {
		const primary = run( promotedPosts, { receiptId, site: 'example.com' } );
		expect( primary.props.tab ).toBe( 'payments' );
		expect( primary.props.receiptId ).toBe( expected );
	} );
} );
