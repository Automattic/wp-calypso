import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom';
import { vi } from 'vitest';
import wpcomRequest from 'wpcom-proxy-request';
import { useCurrentSupportInteraction } from '../use-current-support-interaction';
import type { ReactNode } from 'react';

vi.mock( '@automattic/zendesk-client', () => ( {
	isTestModeEnvironment: () => false,
} ) );

vi.mock( 'wpcom-proxy-request', () => ( {
	default: vi.fn(),
	canAccessWpcomApis: () => true,
} ) );

const interactions: Record< string, { uuid: string; environment: string; events: [] } > = {
	'staging-interaction': { uuid: 'staging-interaction', environment: 'staging', events: [] },
	'production-interaction': {
		uuid: 'production-interaction',
		environment: 'production',
		events: [],
	},
};

vi.mocked( wpcomRequest ).mockImplementation( ( { path = '' } ) =>
	Promise.resolve( interactions[ path.split( '?' )[ 0 ].replace( '/support-interactions/', '' ) ] )
);

const renderAtRoute = ( route: string ) => {
	const queryClient = new QueryClient();
	const wrapper = ( { children }: { children: ReactNode } ) => (
		<QueryClientProvider client={ queryClient }>
			<MemoryRouter initialEntries={ [ route ] }>{ children }</MemoryRouter>
		</QueryClientProvider>
	);

	return renderHook(
		() => ( {
			interaction: useCurrentSupportInteraction(),
			location: useLocation(),
			navigate: useNavigate(),
		} ),
		{ wrapper }
	);
};

describe( 'useCurrentSupportInteraction', () => {
	// Opening a chat from Support history after the Help Center dropped another environment's chat
	// showed an empty new chat: the dropped chat's error marked the next one as not found too.
	it( 'keeps the next chat after dropping a chat from the other environment', async () => {
		const { result } = renderAtRoute( '/odie?id=staging-interaction' );
		await waitFor( () => expect( result.current.location.search ).toBe( '' ) );

		await act( async () => {
			result.current.navigate( '/odie?id=production-interaction' );
		} );

		await waitFor( () =>
			expect( result.current.interaction.data?.uuid ).toBe( 'production-interaction' )
		);
		expect( result.current.location.search ).toBe( '?id=production-interaction' );
	} );
} );
