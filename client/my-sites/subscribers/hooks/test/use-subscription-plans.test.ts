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
	it( 'marks a plan with null renew_interval and null inactive_renew_interval as one-time', () => {
		const { result } = renderHook( () =>
			useSubscriptionPlans(
				makeSubscriber( [
					makePlan( {
						currency: 'EUR',
						renewal_price: 25,
						renew_interval: null,
						inactive_renew_interval: null,
					} ),
				] )
			)
		);

		expect( result.current ).toEqual( [
			expect.objectContaining( {
				plan: 'one time (€25)',
				is_one_time: true,
				is_free: false,
				is_complimentary: false,
				endDate: null,
			} ),
		] );
	} );

	it( 'marks a plan with one-time renew_interval as one-time', () => {
		const { result } = renderHook( () =>
			useSubscriptionPlans(
				makeSubscriber( [
					makePlan( {
						currency: 'USD',
						renewal_price: 10,
						renew_interval: 'one-time',
						inactive_renew_interval: null,
					} ),
				] )
			)
		);

		expect( result.current ).toEqual( [
			expect.objectContaining( {
				plan: 'one time ($10)',
				is_one_time: true,
			} ),
		] );
	} );

	it( 'falls back to inactive_renew_interval for inactive recurring plans', () => {
		const { result } = renderHook( () =>
			useSubscriptionPlans(
				makeSubscriber( [
					makePlan( {
						currency: 'USD',
						renewal_price: 5,
						renew_interval: null,
						inactive_renew_interval: '1 month',
					} ),
					makePlan( {
						currency: 'USD',
						renewal_price: 50,
						renew_interval: '1 year',
						inactive_renew_interval: null,
					} ),
				] )
			)
		);

		expect( result.current ).toEqual( [
			expect.objectContaining( {
				plan: 'Monthly ($5)',
				is_one_time: false,
			} ),
			expect.objectContaining( {
				plan: 'Yearly ($50)',
				is_one_time: false,
			} ),
		] );
	} );

	it( 'marks the default free subscription as not one-time', () => {
		const { result } = renderHook( () => useSubscriptionPlans( makeSubscriber( [] ) ) );

		expect( result.current ).toEqual( [
			expect.objectContaining( {
				plan: 'Free',
				is_free: true,
				is_one_time: false,
				is_complimentary: false,
			} ),
		] );
	} );
} );
