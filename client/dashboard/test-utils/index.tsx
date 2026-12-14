import { queryClient as sharedQueryClient } from '@automattic/api-queries';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, createRouter, createRootRoute } from '@tanstack/react-router';
import { render as testingLibraryRender } from '@testing-library/react';
import { Suspense } from 'react';
import { beforeEach, vi } from 'vitest';
import { type AnalyticsClient, AnalyticsProvider } from '../app/analytics';
import { AuthContext } from '../app/auth';
import { AppProvider, APP_CONTEXT_DEFAULT_CONFIG } from '../app/context';
import type { AppConfig } from '../app/context';
import type { User } from '@automattic/api-core';
import type { RenderOptions as TestingLibraryRenderOptions } from '@testing-library/react';

beforeEach( () => {
	sharedQueryClient.clear();
} );

export { sharedQueryClient as queryClient };

export const defaultUser = {
	ID: 1,
	username: 'testuser',
	email: 'test@example.com',
	email_verified: true,
	language: 'en',
} as User;

function createTestRouter( ui: React.ReactElement ) {
	const Component = () => ui;

	const router = createRouter( {
		routeTree: createRootRoute( {
			pendingMs: 0,
			component: () => (
				<Suspense fallback={ <div data-testid="loading" /> }>
					<Component />
				</Suspense>
			),
		} ),
	} );

	// The router resolves its first matches after mounting. Seed them so the UI
	// renders synchronously, as tests query it right after `render()`. Seed the
	// resolved location too, or the router loads the same matches again on mount
	// and updates state after a synchronous test has ended.
	router.stores.setMatches(
		router
			.matchRoutes( router.latestLocation )
			.map( ( match ) => ( { ...match, status: 'success' as const } ) )
	);
	router.stores.resolvedLocation.set( router.latestLocation );

	return router;
}

type RenderResult = ReturnType< typeof testingLibraryRender > &
	AnalyticsClient & {
		router: ReturnType< typeof createTestRouter >;
		queryClient: QueryClient;
	};

interface RenderOptions {
	user?: User;
	queryClient?: QueryClient;
	config?: AppConfig;
	/** Handles errors that an error boundary catches, instead of React logging them. */
	onCaughtError?: TestingLibraryRenderOptions[ 'onCaughtError' ];
}

export function render( ui: React.ReactElement, options: RenderOptions = {} ): RenderResult {
	const {
		user = defaultUser,
		queryClient: providedClient,
		config = APP_CONTEXT_DEFAULT_CONFIG,
		onCaughtError,
	} = options;
	const queryClient =
		providedClient ??
		new QueryClient( {
			defaultOptions: {
				queries: { retry: false, staleTime: Infinity },
			},
		} );
	const router = createTestRouter( ui );

	const recordTracksEvent = vi.fn();
	const recordPageView = vi.fn();

	const testingLibraryResult = testingLibraryRender(
		<QueryClientProvider client={ queryClient }>
			<AppProvider config={ config }>
				<AnalyticsProvider client={ { recordTracksEvent, recordPageView } }>
					<AuthContext.Provider value={ { user, logout: vi.fn() } }>
						<RouterProvider router={ router } context={ { config: { basePath: '/' } } } />
					</AuthContext.Provider>
				</AnalyticsProvider>
			</AppProvider>
		</QueryClientProvider>,
		{ onCaughtError }
	);

	return {
		...testingLibraryResult,
		router,
		queryClient,
		recordTracksEvent,
		recordPageView,
	};
}
