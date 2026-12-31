/**
 * @vitest-environment jsdom
 */
import { render, screen } from '@testing-library/react';
import SubscriptionPeriodLabel from '../index';

describe( 'SubscriptionPeriodLabel', () => {
	it.each( [
		[
			'One-time for a one-time payment without an endDate',
			{ endDate: null, isComp: false, isFree: false, isOneTime: true },
			'One-time',
		],
		[
			'Auto-renews for a recurring paid subscription without an endDate',
			{ endDate: null, isComp: false, isFree: false, isOneTime: false },
			'Auto-renews',
		],
		[
			"Doesn't expire for a comp subscription without an endDate even when isOneTime is true",
			{ endDate: null, isComp: true, isFree: true, isOneTime: true },
			"Doesn't expire",
		],
		[
			'Renews on date when an endDate is present (e.g. cancelled recurring plan with null renew_interval)',
			{ endDate: '2030-05-15T12:00:00Z', isOneTime: true },
			'Renews on May 15, 2030',
		],
	] )( 'shows %s', ( _label, props, expected ) => {
		render( <SubscriptionPeriodLabel { ...props } /> );

		expect( screen.getByText( expected ) ).toBeVisible();
	} );
} );
