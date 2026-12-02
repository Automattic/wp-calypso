import { queryClient } from '@automattic/api-queries';
import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from '@tanstack/react-router';
import { useMemo } from 'react';
import { AppProvider } from './context';
import { getRouter } from './router';
import type { AppConfig } from './context';

function Layout( { config }: { config: AppConfig } ) {
	const router = useMemo( () => getRouter( config ), [ config ] );

	return (
		<AppProvider config={ config }>
			<QueryClientProvider client={ queryClient }>
				<RouterProvider router={ router } context={ { config } } />
			</QueryClientProvider>
		</AppProvider>
	);
}
export default Layout;
