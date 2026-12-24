import { normalizeAbilityName } from '../abilities/ability-name';
import { runAndReportOutcome } from '../utils/ability-completion-broadcast';
import { recordAgentsManagerTracksEvent } from '../utils/tracks';
import {
	GET_BLOCK_TREE_ABILITY_NAME,
	getWebMcpDescription,
	getWebMcpInputSchema,
	isWebMcpServerAbilityName,
} from './contracts';
import { isAbilityOnCurrentScreen } from './eligibility';
import { getErrorType, withErrorType } from './error-type';
import { runWithSaveTracking } from './save-tracking';
import {
	adaptToolResult,
	prepareToolInput,
	rememberBlockClientIds,
	toErrorResult,
} from './tool-calls';
import type { ToolProvider } from '../extension-types';
import type { ToolCallContext } from './tool-calls';
import type { WebMcpAdapter, WebMcpModelContext, WebMcpTool } from './types';
import type { Ability } from '@wordpress/abilities';

export { withBlockEditCorrections } from './block-edit-correction-provider';
export { withoutChatToolCalls } from './non-chat-call-provider';
export { withOpenPageGuard } from './open-page-guard-provider';
export { subscribeToRegistryAbilities, withRegistryAbilities } from './registry-ability-provider';
export { withServerAbilities } from './server-ability-provider';

type Registration = {
	abortController: AbortController;
	fingerprint: string;
	toolName: string;
};

type CreateWebMcpAdapterOptions = {
	toolProvider: ToolProvider;
	modelContext: WebMcpModelContext;
};

function getFlagRefusalReason( ability: Ability ): string | undefined {
	if ( ability.meta?.webmcp?.public !== true || isWebMcpServerAbilityName( ability.name ) ) {
		return undefined;
	}

	if ( ability.meta?.annotations?.serverRegistered === true ) {
		return 'it is server-registered, and `meta.webmcp.public` exposes only client abilities';
	}

	if ( typeof ability.callback !== 'function' ) {
		return 'it has no client callback';
	}

	return undefined;
}

export function shouldExposeWebMcpAbility( ability: Ability ): boolean {
	const annotations = ability.meta?.annotations;

	if ( ! isAbilityOnCurrentScreen( ability ) ) {
		return false;
	}

	if ( isWebMcpServerAbilityName( ability.name ) ) {
		return annotations?.serverRegistered === true && annotations.readonly === true;
	}

	return ability.meta?.webmcp?.public === true && ! getFlagRefusalReason( ability );
}

type ExposedAbilities = {
	exposed: Map< string, Ability >;
	collisions: Map< string, string[] >;
};

/**
 * `normalizeAbilityName()` isn't one-to-one: `demo/read--panel` and `demo/read/panel` both become
 * `demo__read__panel`. Abilities that share a tool name would replace each other, so none of them
 * is exposed.
 */
function selectExposedAbilities( abilities: Ability[] ): ExposedAbilities {
	const exposed = new Map(
		abilities
			.filter( shouldExposeWebMcpAbility )
			.map( ( ability ) => [ ability.name, ability ] as const )
	);
	const abilityNamesByToolName = new Map< string, string[] >();

	for ( const abilityName of exposed.keys() ) {
		const toolName = normalizeAbilityName( abilityName );

		abilityNamesByToolName.set( toolName, [
			...( abilityNamesByToolName.get( toolName ) ?? [] ),
			abilityName,
		] );
	}

	const collisions = new Map(
		[ ...abilityNamesByToolName ].filter( ( [ , abilityNames ] ) => abilityNames.length > 1 )
	);

	for ( const abilityName of [ ...collisions.values() ].flat() ) {
		exposed.delete( abilityName );
	}

	return { exposed, collisions };
}

export function normalizeInputSchema( schema: unknown ): Record< string, unknown > {
	if ( ! schema || typeof schema !== 'object' || Array.isArray( schema ) ) {
		return { type: 'object', properties: {} };
	}

	const normalized = schema as Record< string, unknown >;

	if ( ! ( 'type' in normalized ) && ! ( 'anyOf' in normalized ) && ! ( 'oneOf' in normalized ) ) {
		return { ...normalized, type: 'object' };
	}

	return normalized;
}

function createAbortError(): Error {
	const error = new Error( 'WebMCP tool execution was aborted.' );
	error.name = 'AbortError';

	return withErrorType( 'aborted', error );
}

function recordToolCall( abilityName: string, succeeded: boolean, answer: unknown ): void {
	recordAgentsManagerTracksEvent( 'calypso_agents_manager_webmcp_tool_called', {
		ability_name: abilityName,
		outcome: succeeded ? 'success' : 'error',
		...( ! succeeded && { error_type: getErrorType( answer ) } ),
	} );
}

function createTool(
	ability: Ability,
	toolProvider: ToolProvider,
	toolCallContext: ToolCallContext
): WebMcpTool {
	const runAbility: WebMcpTool[ 'execute' ] = async ( input, options ) => {
		// The ability can change before the next sync replaces this tool, e.g. an unflagged one
		// registered under the same name, or one that now shares its tool name.
		const { exposed } = selectExposedAbilities( await toolProvider.getAbilities() );

		// Checked after the lookup, so a call cancelled while it was pending never edits.
		if ( options?.signal?.aborted ) {
			throw createAbortError();
		}

		if ( ! exposed.has( ability.name ) ) {
			throw withErrorType(
				'tool_unavailable',
				new Error( `WebMCP tool is no longer available: ${ normalizeAbilityName( ability.name ) }` )
			);
		}

		const preparedInput = prepareToolInput( ability.name, input, toolCallContext );
		const result = await runWithSaveTracking( ability, () =>
			toolProvider.executeAbility( ability.name, preparedInput )
		);

		if ( ability.name === GET_BLOCK_TREE_ABILITY_NAME ) {
			rememberBlockClientIds( result, toolCallContext );
		}

		return result;
	};

	return {
		name: normalizeAbilityName( ability.name ),
		title: ability.label || ability.name,
		description: getWebMcpDescription( ability ),
		inputSchema: normalizeInputSchema( getWebMcpInputSchema( ability ) ),
		// The WebMCP draft's `ToolAnnotations`, which has no MCP-style `destructiveHint` or
		// `idempotentHint`.
		annotations: {
			readOnlyHint: ability.meta?.annotations?.readonly === true,
			// Results carry site content and other plugins' output, which Agents Manager can't
			// vouch for.
			untrustedContentHint: true,
			consequentialHint:
				ability.meta?.annotations?.destructive === true ||
				ability.meta?.webmcp?.consequential === true,
			debugging: ability.meta?.webmcp?.debugging === true,
		},
		execute: async ( input, options ) => {
			const result = await runAndReportOutcome(
				() => runAbility( input ?? {}, options ),
				( succeeded, answer ) => recordToolCall( ability.name, succeeded, answer )
			).catch( ( error ) => {
				if ( options?.signal?.aborted ) {
					throw error;
				}

				// Chrome replaces a rejection with "Tool execution failed.", so the agent would never see
				// the reason.
				return toErrorResult( error );
			} );

			return adaptToolResult( ability.name, result );
		},
	};
}

function fingerprintTool( tool: WebMcpTool ): string {
	return JSON.stringify( {
		name: tool.name,
		title: tool.title,
		description: tool.description,
		inputSchema: tool.inputSchema,
		annotations: tool.annotations,
	} );
}

export function createWebMcpAdapter( {
	toolProvider,
	modelContext,
}: CreateWebMcpAdapterOptions ): WebMcpAdapter {
	const registrations = new Map< string, Registration >();
	const pendingControllers = new Set< AbortController >();
	const toolCallContext: ToolCallContext = { knownBlockClientIds: new Set() };
	const warnedAbilityNames = new Set< string >();
	const warnedToolNames = new Set< string >();
	let disposed = false;
	let syncRequested = false;
	let syncQueue = Promise.resolve();

	const unregister = async ( registration: Registration ): Promise< void > => {
		registration.abortController.abort();

		if ( modelContext.unregisterTool ) {
			try {
				await modelContext.unregisterTool( registration.toolName );
			} catch {
				// Aborting the registration signal may already have removed the tool.
			}
		}
	};

	const warnAboutRefusedFlags = ( abilities: Ability[] ) => {
		for ( const ability of abilities ) {
			const reason = getFlagRefusalReason( ability );

			if ( reason && ! warnedAbilityNames.has( ability.name ) ) {
				warnedAbilityNames.add( ability.name );
				// eslint-disable-next-line no-console
				console.warn( `[AgentsManager] WebMCP doesn't expose ${ ability.name }: ${ reason }.` );
			}
		}
	};

	const warnAboutSharedToolNames = ( collisions: Map< string, string[] > ) => {
		for ( const [ toolName, abilityNames ] of collisions ) {
			if ( ! warnedToolNames.has( toolName ) ) {
				warnedToolNames.add( toolName );
				// eslint-disable-next-line no-console
				console.warn(
					`[AgentsManager] WebMCP doesn't expose ${ abilityNames.join(
						', '
					) }: they share the tool name ${ toolName }.`
				);
			}
		}
	};

	const reconcile = async () => {
		const abilities = await toolProvider.getAbilities();

		if ( disposed ) {
			return;
		}

		warnAboutRefusedFlags( abilities.filter( isAbilityOnCurrentScreen ) );

		const { exposed: eligible, collisions } = selectExposedAbilities( abilities );
		const registrationErrors: unknown[] = [];

		warnAboutSharedToolNames( collisions );

		for ( const [ abilityName, registration ] of registrations ) {
			if ( ! eligible.has( abilityName ) ) {
				await unregister( registration );
				registrations.delete( abilityName );
			}
		}

		for ( const [ abilityName, ability ] of eligible ) {
			const tool = createTool( ability, toolProvider, toolCallContext );
			const current = registrations.get( abilityName );
			let fingerprint: string;

			try {
				fingerprint = fingerprintTool( tool );
			} catch {
				// A schema that can't be serialized, such as a cyclic one, is that ability's defect.
				registrationErrors.push(
					new Error( `The WebMCP tool for ${ abilityName } cannot be serialized.` )
				);

				if ( current ) {
					await unregister( current );
					registrations.delete( abilityName );
				}

				continue;
			}

			if ( current?.fingerprint === fingerprint ) {
				continue;
			}

			if ( current ) {
				await unregister( current );
				registrations.delete( abilityName );
			}

			const abortController = new AbortController();
			pendingControllers.add( abortController );

			try {
				await modelContext.registerTool( tool, { signal: abortController.signal } );
			} catch ( error ) {
				// One rejected tool, such as a plugin's invalid schema, must not hide the others.
				abortController.abort();
				registrationErrors.push( error );
				continue;
			} finally {
				pendingControllers.delete( abortController );
			}

			if ( disposed ) {
				abortController.abort();
				continue;
			}

			registrations.set( abilityName, {
				abortController,
				fingerprint,
				toolName: tool.name,
			} );
		}

		if ( registrationErrors.length ) {
			throw registrationErrors[ 0 ];
		}
	};

	const sync = (): Promise< void > => {
		if ( disposed ) {
			return Promise.resolve();
		}

		syncRequested = true;

		const result = syncQueue.then( async () => {
			while ( syncRequested && ! disposed ) {
				syncRequested = false;
				await reconcile();
			}
		} );

		syncQueue = result.catch( () => {} );
		return result;
	};

	return {
		sync,
		dispose: () => {
			disposed = true;
			syncRequested = false;

			for ( const controller of pendingControllers ) {
				controller.abort();
			}
			pendingControllers.clear();

			for ( const registration of registrations.values() ) {
				void unregister( registration );
			}
			registrations.clear();
			toolCallContext.knownBlockClientIds.clear();
		},
	};
}
