/**
 * @vitest-environment jsdom
 */
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { FreePlanTrialNotice } from '..';
import { render } from '../../../test-utils';

describe( '<FreePlanTrialNotice>', () => {
	test( 'records the start click with the surface it was shown on', async () => {
		const recordTracksEvent = vi.fn();
		const onStartTrial = vi.fn();
		render(
			<FreePlanTrialNotice
				surface="plugins"
				trialDays={ 14 }
				onStartTrial={ onStartTrial }
				recordTracksEvent={ recordTracksEvent }
			/>
		);

		expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_free_plan_trial_notice_impression', {
			surface: 'plugins',
			trial_days: 14,
		} );

		await userEvent.click( screen.getByRole( 'button', { name: 'Start free trial' } ) );

		expect( onStartTrial ).toHaveBeenCalled();
		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_free_plan_trial_notice_start_click',
			{ surface: 'plugins', trial_days: 14 }
		);
	} );
} );
