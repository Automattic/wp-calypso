import apiFetch from '@wordpress/api-fetch';
import { addQueryArgs } from '@wordpress/url';
import { isRecord } from '../utils/is-record';
import { isWebMcpServerAbilityName } from './contracts';
import type { ToolProvider } from '../extension-types';
import type { Ability } from '@wordpress/abilities';

// A tool's result reaches the browser agent's AI provider, and page edits never need the admin email.
const SITE_INFO_ABILITY_NAME = 'core/get-site-info';
const ADMIN_EMAIL_FIELD = 'admin_email';

function withoutAdminEmailField( ability: Ability ): Ability {
	const fields = ability.input_schema?.properties?.fields;

	if ( ability.name !== SITE_INFO_ABILITY_NAME || ! Array.isArray( fields?.items?.enum ) ) {
		return ability;
	}

	return {
		...ability,
		input_schema: {
			...ability.input_schema,
			properties: {
				...ability.input_schema?.properties,
				fields: {
					...fields,
					items: {
						...fields.items,
						enum: fields.items.enum.filter( ( field: unknown ) => field !== ADMIN_EMAIL_FIELD ),
					},
				},
			},
		},
	};
}

function markServerRegistered( ability: Ability ): Ability {
	return {
		...ability,
		meta: {
			...ability.meta,
			annotations: {
				...ability.meta?.annotations,
				serverRegistered: true,
			},
		},
	};
}

/**
 * Adds the allowlisted server abilities from the site's Abilities REST API, in place of any
 * same-named ability, and runs them over GET.
 */
export function withServerAbilities( toolProvider: ToolProvider ): ToolProvider {
	let serverAbilitiesPromise: Promise< Ability[] > | undefined;
	let didWarnAboutServerAbilities = false;

	const getServerAbilities = (): Promise< Ability[] > => {
		if ( ! serverAbilitiesPromise ) {
			serverAbilitiesPromise = apiFetch< Ability[] >( {
				path: addQueryArgs( '/wp-abilities/v1/abilities', {
					context: 'edit',
					per_page: -1,
					webmcp: 1,
				} ),
			} )
				.then( ( abilities ) =>
					abilities
						.filter( ( ability ) => isWebMcpServerAbilityName( ability.name ) )
						.map( ( ability ) => markServerRegistered( withoutAdminEmailField( ability ) ) )
				)
				.catch( ( error ) => {
					serverAbilitiesPromise = undefined;
					throw error;
				} );
		}

		return serverAbilitiesPromise;
	};

	return {
		getAbilities: async () => {
			const abilities = await toolProvider.getAbilities();
			let serverAbilities: Ability[] = [];

			try {
				serverAbilities = await getServerAbilities();
				didWarnAboutServerAbilities = false;
			} catch ( error ) {
				if ( ! didWarnAboutServerAbilities ) {
					// eslint-disable-next-line no-console
					console.warn( '[AgentsManager] Failed to load WebMCP server abilities:', error );
					didWarnAboutServerAbilities = true;
				}
			}

			const serverNames = new Set( serverAbilities.map( ( ability ) => ability.name ) );

			return [
				...abilities.filter( ( ability ) => ! serverNames.has( ability.name ) ),
				...serverAbilities,
			];
		},
		executeAbility: async ( name, input ) => {
			if ( ! isWebMcpServerAbilityName( name ) ) {
				return toolProvider.executeAbility( name, input );
			}

			const ability = ( await getServerAbilities() ).find( ( item ) => item.name === name );
			if ( ! ability ) {
				throw new Error( `WebMCP server ability is unavailable: ${ name }` );
			}

			const result = await apiFetch( {
				method: 'GET',
				path: addQueryArgs( `/wp-abilities/v1/abilities/${ name }/run`, {
					input,
					webmcp: 1,
				} ),
			} );

			if ( name === SITE_INFO_ABILITY_NAME && isRecord( result ) ) {
				const { [ ADMIN_EMAIL_FIELD ]: adminEmail, ...siteInfo } = result;

				return siteInfo;
			}

			return result;
		},
	};
}
