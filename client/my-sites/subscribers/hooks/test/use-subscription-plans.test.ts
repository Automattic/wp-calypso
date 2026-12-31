/**
 * @vitest-environment jsdom
 */
import { renderHook } from '@testing-library/react';
import { Subscriber, SubscriptionPlan } from '../../types';
import useSubscriptionPlans from '../use-subscription-plans';

const makePlan = ( overrides: Partial< SubscriptionPlan > = {} ): SubscriptionPlan => ( {
	is_comp: false,
	paid_subscription_id: '1',
	status: 'active',
	title: 'Tier',
	currency: 'USD',
	renewal_period: '',
	renewal_price: 10,
	renew_interval: '1 month',
	inactive_renew_interval: null,
	start_date: '2026-01-01',
	end_date: null,
	...overrides,
} );

const makeSubscriber = ( plans?: SubscriptionPlan[] ): Subscriber => ( {
	user_id: 1,
	subscription_status: 'active',
	email_address: 'test@example.com',
	avatar: '',
	display_name: 'Test User',
	plans,
} );

describe( 'useSubscriptionPlans', () => {
	it.each< [ string, SubscriptionPlan[], string, boolean ] >( [
		[
			'null renew_interval and null inactive_renew_interval as one-time',
			[
				makePlan( {
					currency: 'EUR',
					renewal_price: 25,
					renew_interval: null,
					inactive_renew_interval: null,
				} ),
			],
			'one time (€25)',
			true,
		],
		[
			'one-time renew_interval as one-time',
			[
				makePlan( {
					currency: 'USD',
					renewal_price: 10,
					renew_interval: 'one-time',
					inactive_renew_interval: null,
				} ),
			],
			'one time ($10)',
			true,
		],
		[
			'inactive recurring plan via inactive_renew_interval as not one-time',
			[
				makePlan( {
					currency: 'USD',
					renewal_price: 5,
					renew_interval: null,
					inactive_renew_interval: '1 month',
				} ),
			],
			'Monthly ($5)',
			false,
		],
		[
			'active recurring plan as not one-time',
			[
				makePlan( {
					currency: 'USD',
					renewal_price: 50,
					renew_interval: '1 year',
					inactive_renew_interval: null,
				} ),
			],
			'Yearly ($50)',
			false,
		],
		[ 'free subscriber with no plans as not one-time', [], 'Free', false ],
	] )( 'classifies %s', ( _label, plans, expectedPlan, expectedIsOneTime ) => {
		const { result } = renderHook( () => useSubscriptionPlans( makeSubscriber( plans ) ) );

		expect( result.current ).toHaveLength( 1 );
		expect( result.current[ 0 ].plan ).toBe( expectedPlan );
		expect( result.current[ 0 ].is_one_time ).toBe( expectedIsOneTime );
	} );
} );
