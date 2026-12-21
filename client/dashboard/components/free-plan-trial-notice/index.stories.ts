import { Meta, StoryObj } from '@storybook/react';
import { fn } from 'storybook/test';
import FreePlanTrialNotice from './index';

const meta: Meta< typeof FreePlanTrialNotice > = {
	title: 'client/dashboard/FreePlanTrialNotice',
	component: FreePlanTrialNotice,
	tags: [ 'autodocs' ],
	args: {
		surface: 'plugins',
		trialDays: 14,
		onStartTrial: fn(),
		onClose: fn(),
		recordTracksEvent: fn(),
	},
	argTypes: {
		surface: {
			control: 'select',
			options: [ 'overview', 'plugins', 'themes', 'ai-tools', 'plans' ],
		},
	},
};

export default meta;

type Story = StoryObj< typeof FreePlanTrialNotice >;

export const Plugins: Story = {};

export const Themes: Story = {
	args: { surface: 'themes' },
};

export const AITools: Story = {
	args: { surface: 'ai-tools' },
};

export const Overview: Story = {
	args: { surface: 'overview' },
};

export const Plans: Story = {
	args: { surface: 'plans', onClose: undefined },
};
