import { Meta, StoryObj } from '@storybook/react';
import { fn } from 'storybook/test';
import FreePlanTrialStatusNotice from './index';

const daysFromNow = ( days: number ) => new Date( Date.now() + days * 86400000 ).toISOString();

const meta: Meta< typeof FreePlanTrialStatusNotice > = {
	title: 'client/dashboard/FreePlanTrialStatusNotice',
	component: FreePlanTrialStatusNotice,
	tags: [ 'autodocs' ],
	args: {
		stage: 'started',
		planName: 'Business',
		trialEndDate: daysFromNow( 12 ),
		locale: 'en-US',
		manageTrialUrl: '#',
		onClose: fn(),
		recordTracksEvent: fn(),
	},
};

export default meta;

type Story = StoryObj< typeof FreePlanTrialStatusNotice >;

export const Started: Story = {};

export const EndingSoon: Story = {
	args: {
		stage: 'ending-soon',
		trialEndDate: daysFromNow( 3 ),
	},
};

export const EndsToday: Story = {
	args: {
		stage: 'ending-soon',
		trialEndDate: daysFromNow( 0 ),
	},
};
