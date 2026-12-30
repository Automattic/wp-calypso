import { fn } from 'storybook/test';
import CelebrationModal from './index';
import type { Meta, StoryObj } from '@storybook/react';

// The Dashboard loads the design tokens globally, Storybook doesn't.
import '@wordpress/theme/design-tokens.css';

const meta: Meta< typeof CelebrationModal > = {
	title: 'client/dashboard/CelebrationModal',
	component: CelebrationModal,
	args: {
		siteName: 'Morning Loaf',
		siteDomain: 'morningloaf.wordpress.com',
		siteUrl: 'https://morningloaf.wordpress.com',
		preview: (
			<div
				style={ {
					aspectRatio: '16 / 9',
					backgroundColor: 'var( --wpds-color-background-surface-neutral-weak )',
				} }
			/>
		),
		hasCustomDomain: false,
		hasFreeDomainOffer: true,
		upsellHref: '#',
		onUpsellClick: fn(),
		onClose: fn(),
	},
};

export default meta;

type Story = StoryObj< typeof CelebrationModal >;

export const Default: Story = {};

export const WithCustomDomain: Story = {
	args: {
		siteDomain: 'morningloaf.com',
		siteUrl: 'https://morningloaf.com',
		hasCustomDomain: true,
	},
};
