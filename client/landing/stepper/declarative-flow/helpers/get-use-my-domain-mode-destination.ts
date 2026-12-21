import { addQueryArgs, getQueryArgs } from '@wordpress/url';
import { STEPS } from '../internals/steps';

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
		destination: addQueryArgs( STEPS.USE_MY_DOMAIN.slug, {
			...getQueryArgs( window.location.href ),
			step: providedDependencies.mode,
			initialQuery: providedDependencies.domain,
		} ),
		replace: Boolean( providedDependencies.replace ),
	};
}
