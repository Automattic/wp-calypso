import { QueryClientProvider, QueryClient } from '@tanstack/react-query';
import free from './fixtures/setup-free';
import LaunchpadInternal from './launchpad-internal';
import { setRequester } from './wpcom-request';
import type { Meta, StoryObj } from '@storybook/react';

const queryClient = new QueryClient();

const respondAfter = ( ms: number ) => () =>
	setRequester( ( { path } ) =>
		path?.includes( '/launchpad' )
			? new Promise( ( resolve ) => setTimeout( () => resolve( free as never ), ms ) )
			: Promise.reject( new Error( `No Storybook fixture for ${ path }` ) )
	);

const meta: Meta< typeof LaunchpadInternal > = {
	title: 'Launchpad/LaunchpadInternal',
	component: LaunchpadInternal,
	decorators: [
		( Story ) => (
			<QueryClientProvider client={ queryClient }>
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
