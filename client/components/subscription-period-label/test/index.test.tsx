/**
 * @vitest-environment jsdom
 */
import { render, screen } from '@testing-library/react';
import SubscriptionPeriodLabel from '../index';

describe( 'SubscriptionPeriodLabel', () => {
	it( 'shows N/A for a free non-comp subscription', () => {
		render( <SubscriptionPeriodLabel isFree isComp={ false } isOneTime={ false } /> );

		expect( screen.getByText( 'N/A' ) ).toBeVisible();
	} );

	it( 'shows Renews on date when an endDate is present on a paid plan', () => {
		render( <SubscriptionPeriodLabel endDate="2030-05-15T12:00:00Z" isOneTime /> );

		expect( screen.getByText( 'Renews on May 15, 2030' ) ).toBeVisible();
	} );

	it( 'shows Expires on date for a comp subscription with a future endDate', () => {
		render( <SubscriptionPeriodLabel endDate="2099-05-15T12:00:00Z" isComp isFree isOneTime /> );

		expect( screen.getByText( 'Expires on May 15, 2099' ) ).toBeVisible();
	} );

	it( 'shows Expired for a comp subscription with a past endDate', () => {
		render( <SubscriptionPeriodLabel endDate="2020-05-15T12:00:00Z" isComp isOneTime /> );

		expect( screen.getByText( 'Expired' ) ).toBeVisible();
	} );

	it( "shows Doesn't expire for a comp subscription without an endDate even when isOneTime is true", () => {
		render( <SubscriptionPeriodLabel endDate={ null } isComp isFree isOneTime /> );

		expect( screen.getByText( "Doesn't expire" ) ).toBeVisible();
		expect( screen.queryByText( 'One-time' ) ).not.toBeInTheDocument();
	} );

	it( 'shows One-time for a one-time payment without an endDate', () => {
		render(
			<SubscriptionPeriodLabel endDate={ null } isComp={ false } isFree={ false } isOneTime />
		);

		expect( screen.getByText( 'One-time' ) ).toBeVisible();
		expect( screen.queryByText( 'Auto-renews' ) ).not.toBeInTheDocument();
	} );

	it( 'shows Auto-renews for a recurring paid subscription without an endDate', () => {
		render(
			<SubscriptionPeriodLabel
				endDate={ null }
				isComp={ false }
				isFree={ false }
				isOneTime={ false }
			/>
		);

		expect( screen.getByText( 'Auto-renews' ) ).toBeVisible();
		expect( screen.queryByText( 'One-time' ) ).not.toBeInTheDocument();
	} );
} );
