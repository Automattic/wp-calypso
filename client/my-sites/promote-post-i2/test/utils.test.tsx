/**
 * @vitest-environment jsdom
 */
import config from '@automattic/calypso-config';
import { SiteDetails } from '@automattic/data-stores';
import { type Mock, vi } from 'vitest';
import {
	campaignStatus,
	canPromoteAgainCampaign,
	getShortDateString,
	getWidgetParams,
	isRunningInWpAdmin,
} from '../utils';

describe( 'canPromoteAgainCampaign', () => {
	test.each( [
		[ campaignStatus.SCHEDULED, false ],
		[ campaignStatus.CREATED, true ],
		[ campaignStatus.REJECTED, false ],
		[ campaignStatus.APPROVED, false ],
		[ campaignStatus.ACTIVE, true ],
		[ campaignStatus.CANCELED, true ],
		[ campaignStatus.FINISHED, true ],
		[ campaignStatus.PROCESSING, true ],
		[ campaignStatus.SUSPENDED, false ],
		[ '', false ],
		[ 'unknown', false ],
	] )( 'returns %s eligibility as %s', ( status, expected ) => {
		expect( canPromoteAgainCampaign( status ) ).toBe( expected );
	} );
} );

describe( 'Promote Post Utils', () => {
	const timestamp = 1687521600000; // 2023-06-23 12:00:00 GMT+0000

	beforeAll( () => {
		vi.useFakeTimers().setSystemTime( timestamp );
	} );

	test.each( [
		[ '2023-06-23T11:57:00+00:00', '3 minutes ago' ],
		[ '2023-06-23T06:00:00+00:00', '6 hours ago' ],
		[ '2023-06-22T12:00:00+00:00', 'a day ago' ],
		[ '2023-06-20T12:00:00+00:00', '3 days ago' ],
		[ '2023-05-17T12:00:00+00:00', 'May 17' ],
		[ '2021-01-10T12:00:00+00:00', 'Jan 10, 2021' ],
	] )( '[%s] returns correct short formatted date: %s', async ( date, expected ) => {
		expect( getShortDateString( date ) ).toBe( expected );
	} );

	test( "formats date that doesn't have timezones", () => {
		expect( getShortDateString( '2023-06-23 11:55' ) ).toBe( '5 minutes ago' );
	} );
} );

vi.mock( '@automattic/calypso-config' );

describe( 'getWidgetParams', () => {
	test.each( [
		[ 'post-12_campaign-456', '12', '456' ],
		[ 'post-12', '12', '' ],
		[ 'post-12_campaign-456-typo', '12', '' ],
		[ 'post-x/y_campaign-456', '', '456' ],
	] )( '%s gives post "%s" and campaign "%s"', ( keyValue, postId, campaignId ) => {
		expect( getWidgetParams( keyValue ) ).toEqual( {
			selectedPostId: postId,
			selectedCampaignId: campaignId,
		} );
	} );
} );

describe( 'isRunningInWpAdmin', () => {
	it( 'should return true if running in a Jetpack site', () => {
		( config.isEnabled as Mock ).mockReturnValue( true );
		// using unknown to avoid having to mock the entire SiteDetails object
		const site = { options: { is_wpcom_simple: false } } as unknown as SiteDetails;
		expect( isRunningInWpAdmin( site ) ).toBe( true );
	} );

	it( 'should return true if running in a classic simple site', () => {
		( config.isEnabled as Mock ).mockReturnValue( false );
		// using unknown to avoid having to mock the entire SiteDetails object
		const site = { options: { is_wpcom_simple: true } } as unknown as SiteDetails;
		expect( isRunningInWpAdmin( site ) ).toBe( true );
	} );

	it( 'should return false if not running in Jetpack and not a classic simple site', () => {
		( config.isEnabled as Mock ).mockReturnValue( false );
		// using unknown to avoid having to mock the entire SiteDetails object
		const site = { options: { is_wpcom_simple: false } } as unknown as SiteDetails;
		expect( isRunningInWpAdmin( site ) ).toBe( false );
	} );

	it( 'should handle empty site gracefully', () => {
		// using unknown to avoid having to mock the entire SiteDetails object
		( config.isEnabled as Mock ).mockReturnValue( false ) as unknown as SiteDetails;
		expect( isRunningInWpAdmin( null ) ).toBe( false );
	} );
} );
