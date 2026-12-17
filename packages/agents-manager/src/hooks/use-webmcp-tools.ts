import { useSelect } from '@wordpress/data';
import { useEffect } from '@wordpress/element';
import { AGENTS_MANAGER_STORE } from '../stores';
import { getWebMcpModelContext, isWpAdminScreen } from '../webmcp/eligibility';
import type { ToolProvider } from '../extension-types';
import type { LoadedProviders } from '../utils/load-external-providers';
import type { AgentsManagerSelect } from '@automattic/data-stores';

// A site with no agent provider still offers the flagged abilities in the abilities registries.
const NO_TOOL_PROVIDER: ToolProvider = {
	getAbilities: async () => [],
	executeAbility: async ( name ) => {
		throw new Error( `No tool provider runs ${ name }` );
	},
};

export default function useWebMcpTools( {
	providers,
	scope,
}: {
	providers: Pick< LoadedProviders, 'toolProvider' > | null;
	scope: string;
} ): void {
	const isDisabled = useSelect( ( select ) => {
		const store = select( AGENTS_MANAGER_STORE ) as AgentsManagerSelect;

		return store.getAgentsManagerState().isWebMcpDisabled;
	}, [] );

	useEffect( () => {
		// Every tool belongs to a wp-admin screen.
		if ( isDisabled || ! providers || ! isWpAdminScreen() ) {
			return;
		}

		const toolProvider = providers.toolProvider ?? NO_TOOL_PROVIDER;

		const modelContext = getWebMcpModelContext();

		if ( ! modelContext ) {
			return;
		}

		let disposed = false;
		let unsubscribe: ( () => void ) | undefined;
		let adapter: import( '../webmcp/types' ).WebMcpAdapter | undefined;

		import( /* webpackChunkName: "am-webmcp" */ '../webmcp/adapter' )
			.then(
				( {
					createWebMcpAdapter,
					subscribeToRegistryAbilities,
					withBlockEditCorrections,
					withOpenPageGuard,
					withRegistryAbilities,
					withServerAbilities,
					withoutChatToolCalls,
				} ) => {
					if ( disposed ) {
						return;
					}

					adapter = createWebMcpAdapter( {
						toolProvider: withOpenPageGuard(
							withServerAbilities(
								withBlockEditCorrections(
									withRegistryAbilities( withoutChatToolCalls( toolProvider ) )
								)
							)
						),
						modelContext,
					} );

					const sync = () => {
						adapter?.sync().catch( ( error ) => {
							// eslint-disable-next-line no-console
							console.warn( '[AgentsManager] Failed to synchronize WebMCP tools:', error );
						} );
					};

					sync();
					unsubscribe = subscribeToRegistryAbilities( sync );
				}
			)
			.catch( ( error ) => {
				// eslint-disable-next-line no-console
				console.warn( '[AgentsManager] Failed to load the WebMCP tools:', error );
			} );

		return () => {
			disposed = true;
			unsubscribe?.();
			adapter?.dispose();
		};
	}, [ isDisabled, scope, providers ] );
}
