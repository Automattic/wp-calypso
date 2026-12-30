import {
	userPreferenceMutation,
	userPreferenceOptimisticMutation,
	userPreferenceQuery,
} from '../account-preferences';
import type { UserPreferences } from '@automattic/api-core';

function getPreferenceMutationStatId( preferenceKey: keyof UserPreferences ) {
	return userPreferenceMutation( preferenceKey ).meta?.statId;
}

function getPreferenceOptimisticMutationStatId( preferenceKey: keyof UserPreferences ) {
	return userPreferenceOptimisticMutation( preferenceKey ).meta?.statId;
}

describe( 'user preference defaults', () => {
	it.each( [ true, false ] )(
		'uses the rollout default %s only for an unset preference',
		( defaultEnabled ) => {
			const query = userPreferenceQuery(
				'notifications-subscriber-alerts-enabled',
				defaultEnabled
			);
			expect( query.select?.( {} ) ).toBe( defaultEnabled );
			expect( query.select?.( { 'notifications-subscriber-alerts-enabled': true } ) ).toBe( true );
			expect( query.select?.( { 'notifications-subscriber-alerts-enabled': false } ) ).toBe(
				false
			);
		}
	);
} );

describe( 'user preference mutation meta', () => {
	it( 'keeps stat IDs within the length limit', () => {
		const preferenceKeys: Array< keyof UserPreferences > = [
			'recentSites',
			'notifications-subscriber-alerts-enabled',
			'hosting-dashboard-dark-mode-announcement-dismissed',
			'account-recovery-interstitial-snoozed-until',
			'reader-profile-posts-visibility',
			'reader-profile-sites-visibility',
			'hosting-dashboard-overview-storage-notice-dismissed-123',
			'hosting-dashboard-time-mismatch-warning-dismissed-123',
			'cancellation-offer-accepted-notice-dismissed-123',
			'cancel-flow-start-123',
			'wordpress-labs-opt-in',
			'wordpress-labs-excluded-sites',
			'experimental-preference' as keyof UserPreferences,
		];

		preferenceKeys.forEach( ( preferenceKey ) => {
			expect( getPreferenceMutationStatId( preferenceKey )?.length ).toBeLessThanOrEqual( 28 );
			expect( getPreferenceOptimisticMutationStatId( preferenceKey )?.length ).toBeLessThanOrEqual(
				28
			);
		} );
	} );
} );
