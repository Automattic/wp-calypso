/**
 * @vitest-environment jsdom
 */

import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { render } from '../../../../test-utils';
import ReferralsScreen from '../index';
import type { ReferralApiResponse } from '@automattic/api-core';

const BASE = 'https://public-api.wordpress.com';
const AGENCY_ID = 123;

const referral: ReferralApiResponse = {
	id: 1,
	client: { id: 7, email: 'client@example.com' },
	products: [],
	status: 'active',
	checkout_url: '',
};

function mockEndpoints( {
	approvalStatus = 'approved',
	referrals = [ referral ],
	isPayable = true,
}: {
	approvalStatus?: string;
	referrals?: ReferralApiResponse[];
	isPayable?: boolean;
} = {} ) {
	nock( BASE )
		.persist()
		.get( '/rest/v1.1/me/preferences' )
		.query( true )
		.reply( 200, { calypso_preferences: {} } )
		.post( '/rest/v1.1/me/preferences' )
		.reply( 200, ( request: Request ) => request.json() );

	nock( BASE )
		.persist()
		.get( '/wpcom/v2/agency' )
		.query( true )
		.reply( 200, [ { id: AGENCY_ID, approval_status: approvalStatus } ] );

	nock( BASE )
		.persist()
		.get( `/wpcom/v2/agency/${ AGENCY_ID }/referrals` )
		.query( true )
		.reply( 200, referrals );

	nock( BASE )
		.persist()
		.get( `/wpcom/v2/agency/${ AGENCY_ID }/referrals/commission-payout` )
		.query( true )
		.reply( 200, { client_data: [] } );

	nock( BASE )
		.persist()
		.get( `/wpcom/v2/agency/${ AGENCY_ID }/tipalti` )
		.query( true )
		.reply( 200, { Status: 'Active', IsPayable: isPayable } );

	nock( BASE ).persist().get( '/wpcom/v2/agency/products' ).query( true ).reply( 200, [] );
}

const newReferralButton = () => screen.queryByRole( 'link', { name: 'New referral' } );

describe( '<ReferralsScreen>', () => {
	test( 'offers a new referral to an approved agency, on Hosting in referral mode', async () => {
		mockEndpoints();
		const { recordTracksEvent } = render( <ReferralsScreen /> );

		const button = await screen.findByRole( 'link', { name: 'New referral' } );
		expect( button ).toHaveAttribute( 'href', '/hosting' );
		await userEvent.click( button );

		expect( sessionStorage.getItem( 'marketplace-type' ) ).toBe( 'referral' );
		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_a4a_referrals_make_a_referral_button_click'
		);
	} );

	test( 'sends an agency with no referrals to Hosting in referral mode', async () => {
		mockEndpoints( { referrals: [] } );
		render( <ReferralsScreen /> );

		expect( await screen.findByRole( 'link', { name: 'Make a referral' } ) ).toHaveAttribute(
			'href',
			'/hosting'
		);
		const getStarted = screen.getByRole( 'link', { name: 'Get started' } );
		expect( getStarted ).toHaveAttribute( 'href', '/hosting' );
		await userEvent.click( getStarted );

		expect( sessionStorage.getItem( 'marketplace-type' ) ).toBe( 'referral' );
	} );

	test( 'hides the new referral button until the agency is approved', async () => {
		mockEndpoints( { approvalStatus: 'pending' } );
		render( <ReferralsScreen /> );

		expect( await screen.findByText( 'Referrals' ) ).toBeVisible();
		await waitFor( () => expect( newReferralButton() ).not.toBeInTheDocument() );
	} );

	test( 'opens the approval gate from Get started and leaves out payout details while in review', async () => {
		sessionStorage.clear();
		mockEndpoints( { referrals: [], approvalStatus: 'pending' } );
		render( <ReferralsScreen /> );

		await userEvent.click( await screen.findByRole( 'button', { name: 'Get started' } ) );

		expect(
			await screen.findByRole( 'dialog', { name: 'Referrals unlock once you’re approved' } )
		).toBeVisible();
		expect( sessionStorage.getItem( 'marketplace-type' ) ).toBeNull();
		expect( screen.queryByRole( 'link', { name: 'Add my details' } ) ).not.toBeInTheDocument();
	} );

	test( 'asks for payout details with referral-specific copy, and keeps it on screen', async () => {
		mockEndpoints( { isPayable: false } );
		render( <ReferralsScreen /> );

		expect( await screen.findByText( /You’ve successfully made a client referral/ ) ).toBeVisible();
		expect( screen.queryByRole( 'button', { name: 'Dismiss' } ) ).not.toBeInTheDocument();
		expect(
			screen.queryByText( 'Complete your details in Tipalti to get paid.' )
		).not.toBeInTheDocument();
	} );

	test( 'shows why a Not Payable agency with no referrals can’t be paid', async () => {
		mockEndpoints( { referrals: [], isPayable: false } );
		render( <ReferralsScreen /> );

		const reasons = await screen.findAllByText( 'Complete your details in Tipalti to get paid.' );
		expect( reasons ).toHaveLength( 2 );
		reasons.forEach( ( reason ) => expect( reason ).toBeVisible() );
		expect( screen.getByRole( 'link', { name: 'Add my details' } ) ).toHaveAttribute(
			'href',
			expect.stringMatching( /^\/payout-settings\?from=/ )
		);
	} );
} );
