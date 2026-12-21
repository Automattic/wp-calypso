import {
	executeAbility as executeBundledAbility,
	getAbilities as getBundledAbilities,
	getAbility as getBundledAbility,
	store as bundledAbilitiesStore,
} from '@wordpress/abilities';
import { subscribe } from '@wordpress/data';
import type { ToolProvider } from '../extension-types';
import type { Ability } from '@wordpress/abilities';
import type { StoreDescriptor } from '@wordpress/data';

type WordPressAbilitiesApi = {
	getAbilities: () => Promise< Ability[] >;
	executeAbility: ( name: string, input: unknown ) => Promise< unknown >;
	store: StoreDescriptor;
};

// Agents Manager bundles its own copy of `@wordpress/abilities`, but WordPress's `wp.abilities`
// keeps a separate store, which is where plugins register.
function getWordPressAbilitiesApi(): WordPressAbilitiesApi | undefined {
	return ( window as { wp?: { abilities?: WordPressAbilitiesApi } } ).wp?.abilities;
}

/**
 * Adds the abilities registries as a source, so a plugin that isn't a provider can still expose a
 * flagged ability. The provider wins a name clash, because `withoutChatToolCalls()` marks only its
 * calls, and the bundled registry wins over WordPress's.
 */
export function withRegistryAbilities( toolProvider: ToolProvider ): ToolProvider {
	let didWarnAboutWordPressAbilities = false;

	return {
		getAbilities: async () => {
			const abilities = await toolProvider.getAbilities();
			const providerNames = new Set( abilities.map( ( ability ) => ability.name ) );
			let wordPressRegistryAbilities: Ability[] = [];

			try {
				wordPressRegistryAbilities = ( await getWordPressAbilitiesApi()?.getAbilities() ) ?? [];
				didWarnAboutWordPressAbilities = false;
			} catch ( error ) {
				if ( ! didWarnAboutWordPressAbilities ) {
					// eslint-disable-next-line no-console
					console.warn( '[AgentsManager] Failed to load WordPress abilities for WebMCP:', error );
					didWarnAboutWordPressAbilities = true;
				}
			}

			const registryAbilities = new Map(
				[ ...wordPressRegistryAbilities, ...getBundledAbilities() ].map( ( ability ) => [
					ability.name,
					ability,
				] )
			);

			return [
				...abilities,
				...[ ...registryAbilities.values() ].filter(
					( ability ) => ! providerNames.has( ability.name )
				),
			];
		},
		executeAbility: async ( name, input ) => {
			const abilities = await toolProvider.getAbilities();

			if ( abilities.some( ( ability ) => ability.name === name ) ) {
				return toolProvider.executeAbility( name, input );
			}

			const wordPressAbilitiesApi = getWordPressAbilitiesApi();

			if ( ! wordPressAbilitiesApi || getBundledAbility( name ) ) {
				return executeBundledAbility( name, input );
			}

			return wordPressAbilitiesApi.executeAbility( name, input );
		},
	};
}

export function subscribeToRegistryAbilities( listener: () => void ): () => void {
	const wordPressStore = getWordPressAbilitiesApi()?.store;
	const unsubscribes = [
		subscribe( listener, bundledAbilitiesStore ),
		...( wordPressStore ? [ subscribe( listener, wordPressStore ) ] : [] ),
	];

	return () => unsubscribes.forEach( ( unsubscribe ) => unsubscribe() );
}
