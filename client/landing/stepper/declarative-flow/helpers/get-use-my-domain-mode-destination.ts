import { addQueryArgs, getQueryArgs } from '@wordpress/url';

/**
 * When the use-my-domain step submits a mode, e.g. `transfer-or-connect`, the flow stays on
 * the step and moves to that mode through the `step` query arg.
 */
export function getUseMyDomainModeDestination(
	providedDependencies: Record< string, unknown > | undefined
): { destination: string; replace: boolean } | null {
	if ( ! providedDependencies?.mode || ! providedDependencies.domain ) {
		return null;
	}

	return {
		destination: addQueryArgs( 'use-my-domain', {
			...getQueryArgs( window.location.href ),
			step: providedDependencies.mode,
			initialQuery: providedDependencies.domain,
		} ),
		replace: Boolean( providedDependencies.replace ),
	};
}
