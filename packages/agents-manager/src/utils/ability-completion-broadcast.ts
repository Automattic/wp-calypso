/**
 * Announces every ability's completion on the merged provider.
 *
 * Installed on both dispatch paths, for the reason `canvas-guard` gives:
 * agenttic-client calls an ability's own `callback` when it has one and only
 * falls back to the provider's `executeAbility` when it does not, so a wrapper
 * on one path alone is inert for every ability that takes the other.
 *
 * Every ability, deliberately, rather than a curated list of the ones that
 * write. A listener that needs to know whether anything changed can ask the
 * editor once the event arrives; a list here would have to be kept in step with
 * every provider's abilities, and a missed entry would fail silently.
 */
import { broadcastAbilityCompleted } from './agent-activity-events';
import { isChatToolCall } from './canvas-guard';
import { recordAgentsManagerTracksEvent } from './tracks';
import type { ToolProvider } from '../types';
import type { Ability } from '@wordpress/abilities';

/**
 * Whether an ability answered that it did not do what it was asked.
 *
 * Reads both the `AbilityResult` envelope and the bare form, as `canvas-guard`
 * does, since the provider contract types both paths as `Promise< any >`.
 * @param result Whatever the ability answered.
 * @returns Whether it reported failure.
 */
export function reportsFailure( result: unknown ): boolean {
	const answer = result as { success?: unknown; result?: { success?: unknown } } | undefined;

	return false === ( answer?.result?.success ?? answer?.success );
}

/**
 * Announce a finished ability to listeners on the page and, for a chat call, to Tracks. Until
 * this, which abilities ran, and whether they worked, was only visible in Langfuse. Prop names
 * follow the AI Tracks standard (`ability_name`, `outcome`), as `wpcom_mcp_tool_called` does.
 * @param name       The ability name, in either form.
 * @param ok         Whether it did what it was asked.
 * @param isChatCall Whether the chat made the call.
 */
function announce( name: string, ok: boolean, isChatCall: boolean ): void {
	broadcastAbilityCompleted( { name, ok } );

	// WebMCP calls have their own event, `calypso_agents_manager_webmcp_tool_called`.
	if ( ! isChatCall ) {
		return;
	}

	recordAgentsManagerTracksEvent( 'calypso_agents_manager_ability_completed', {
		ability_name: name,
		outcome: ok ? 'success' : 'error',
	} );
}

/**
 * Run one ability and report whether it did what it was asked, however it ends.
 * @param dispatch Runs the ability itself.
 * @param report   Receives false when the ability throws or reports failure, then what it threw or
 *                 answered.
 * @returns Whatever the ability answered.
 */
export async function runAndReportOutcome(
	dispatch: () => Promise< unknown >,
	report: ( succeeded: boolean, answer: unknown ) => void
): Promise< unknown > {
	const reportWithoutThrowing = ( succeeded: boolean, answer: unknown ) => {
		try {
			report( succeeded, answer );
		} catch ( error ) {
			// Tracks runs other code's listeners synchronously; their errors mustn't change the answer.
			// eslint-disable-next-line no-console
			console.error( '[AgentsManager] Failed to report an ability outcome:', error );
		}
	};
	let result: unknown;

	try {
		result = await dispatch();
	} catch ( error ) {
		// Reported, not swallowed: the caller still sees the failure.
		reportWithoutThrowing( false, error );
		throw error;
	}

	reportWithoutThrowing( ! reportsFailure( result ), result );

	return result;
}

/**
 * Run one ability and announce its completion, however it ends.
 * @param name     The ability name, in either form.
 * @param args     What the ability is called with.
 * @param dispatch Runs the ability itself.
 * @returns Whatever the ability answered.
 */
function dispatchAndBroadcast(
	name: string,
	args: unknown,
	dispatch: () => Promise< unknown >
): Promise< unknown > {
	const isChatCall = isChatToolCall( args );

	return runAndReportOutcome( dispatch, ( succeeded ) => announce( name, succeeded, isChatCall ) );
}

/**
 * Put the announcement on an ability's own callback.
 * @param ability The ability as its provider registered it.
 * @returns The ability, with an announcing callback when it has one.
 */
function announceAbilityCallback( ability: Ability ): Ability {
	const { callback } = ability;

	if ( ! callback ) {
		return ability;
	}

	return {
		...ability,
		callback: ( input ) =>
			dispatchAndBroadcast( ability.name, input, async () => callback( input ) ),
	};
}

/**
 * Announce every ability's completion, whichever path dispatches it.
 * @param toolProvider The merged tool provider, if any.
 * @returns The wrapped provider, or undefined when there is nothing to wrap.
 */
export function withAbilityCompletionBroadcast(
	toolProvider: ToolProvider | undefined
): ToolProvider | undefined {
	if ( ! toolProvider ) {
		return undefined;
	}

	return {
		getAbilities: async () => ( await toolProvider.getAbilities() ).map( announceAbilityCallback ),
		executeAbility: ( name: string, args: unknown ) =>
			dispatchAndBroadcast( name, args, async () => toolProvider.executeAbility( name, args ) ),
	};
}
