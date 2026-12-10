import { Meta, StoryObj } from '@storybook/react';
import { __experimentalText as Text } from '@wordpress/components';
import { fn } from 'storybook/test';
import { SectionHeader } from '../section-header';
import { CollapsibleCard } from './index';

const meta: Meta< typeof CollapsibleCard > = {
	title: 'client/dashboard/CollapsibleCard',
	component: CollapsibleCard,
	tags: [ 'autodocs' ],
	args: {
		onToggle: fn(),
	},
	decorators: [
		( Story ) => (
			<div style={ { maxWidth: '600px', margin: '0 auto' } }>
				<Story />
			</div>
		),
	],
};

export default meta;

type Story = StoryObj< typeof CollapsibleCard >;

export const Default: Story = {
	args: {
		header: <SectionHeader level={ 3 } title="Site settings" />,
		toggleLabel: 'Toggle card content visibility',
		children: (
			<Text>
				Here are your site settings. You can toggle this section to keep it out of the way when not
				needed.
			</Text>
		),
	},
};

export const TopAlignedToggle: Story = {
	args: {
		header: (
			<SectionHeader
				level={ 3 }
				title="Get up to 6 months of free Pressable hosting on new Signature and Premium plans"
				description="Automattic for Agencies & Pressable"
			/>
		),
		toggleLabel: 'Toggle card content visibility',
		toggleAlignment: 'top',
		children: (
			<Text>
				A header that wraps keeps the small toggle level with its first line instead of centred on
				the whole header.
			</Text>
		),
	},
};
