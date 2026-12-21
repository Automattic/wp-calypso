import { QueryClientProvider, QueryClient } from '@tanstack/react-query';
import free from './fixtures/setup-free';
import LaunchpadInternal from './launchpad-internal';
import { setRequester } from './wpcom-request';
import type { Meta, StoryObj } from '@storybook/react';

// Each story gets its own query client, so it never reuses the previous story's pending request.
const respondAfter = ( ms: number ) => () => {
	setRequester(
		() => new Promise( ( resolve ) => setTimeout( () => resolve( free as never ), ms ) )
	);
	return { queryClient: new QueryClient() };
};

const meta: Meta< typeof LaunchpadInternal > = {
	title: 'Launchpad/LaunchpadInternal',
	component: LaunchpadInternal,
	decorators: [
		( Story, { loaded } ) => (
			<QueryClientProvider client={ loaded.queryClient }>
				<Story />
			</QueryClientProvider>
		),
	],
	loaders: [ respondAfter( 300 ) ],
	args: {
		site: null,
		siteSlug: 'example.wordpress.com',
		launchpadContext: 'fullscreen',
		checklistSlug: 'free',
	},
	argTypes: {
		checklistSlug: {
			options: [ 'free' ],
			control: { type: 'select' },
		},
	},
};

type Story = StoryObj< typeof meta >;
export const Default: Story = {};
export const Loading: Story = {
	loaders: [ respondAfter( 1000 ) ],
};

export default meta;
