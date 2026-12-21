/**
 * @vitest-environment jsdom
 */
import '@testing-library/jest-dom';
import { screen } from '@testing-library/react';
import { render } from '../../../../test-utils';
import PartnerManagerCard from '../partner-manager-card';
import type { AgencyPartnerManager } from '@automattic/api-core';

const kyle = { name: 'Kyle Smith' } as AgencyPartnerManager;

function renderCard( props: Partial< Parameters< typeof PartnerManagerCard >[ 0 ] > = {} ) {
	render(
		<PartnerManagerCard
			state="none"
			contactHref="/support"
			onScheduleCall={ () => {} }
			{ ...props }
		/>
	);
}

describe( '<PartnerManagerCard>', () => {
	test( 'names the partner manager, with their initials', () => {
		renderCard( { partnerManager: kyle } );

		expect( screen.getByRole( 'heading', { name: 'Kyle, your partner manager' } ) ).toBeVisible();
		expect( screen.getByText( 'KS' ) ).toBeVisible();
		expect( screen.getByRole( 'link', { name: 'Message Kyle' } ) ).toBeVisible();
	} );

	test( 'falls back to the partner team when no one is named', () => {
		renderCard();

		expect( screen.getByRole( 'heading', { name: 'Your partner team' } ) ).toBeVisible();
		expect( screen.getByRole( 'link', { name: 'Message us' } ) ).toBeVisible();
	} );

	test.each( [
		[ 'none', 'Book a check-in' ],
		[ 'booked', 'Reschedule' ],
		[ 'done', 'Book your next check-in' ],
	] as const )( 'in the %s state, offers %s', ( state, action ) => {
		renderCard( { partnerManager: kyle, state } );

		expect( screen.getByRole( 'button', { name: action } ) ).toBeVisible();
	} );

	test( 'keeps the 15% VIP rate off Pro', () => {
		renderCard();
		expect( screen.getByText( 'Refer enterprise clients to WordPress VIP' ) ).toBeVisible();
	} );

	test( 'gives VIP Pro the 15% VIP rate', () => {
		renderCard( { isVipPro: true } );
		expect( screen.getByText( 'Refer clients to WordPress VIP for 15%' ) ).toBeVisible();
	} );

	test( 'speaks for the team when no one is named on a booked check-in', () => {
		renderCard( { state: 'booked' } );
		expect( screen.getByText( /^We’ll bring your numbers/ ) ).toBeVisible();
	} );
} );
