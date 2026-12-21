import { isEditorPage } from '../utils/is-editor-page';
import type { WebMcpModelContext } from './types';
import type { Ability } from '@wordpress/abilities';

type ModelContextHost = {
	modelContext?: unknown;
};

function isModelContext( value: unknown ): value is WebMcpModelContext {
	return (
		value !== null &&
		typeof value === 'object' &&
		typeof ( value as WebMcpModelContext ).registerTool === 'function'
	);
}

export function getWebMcpModelContext(
	documentHost: ModelContextHost | undefined = typeof document === 'undefined'
		? undefined
		: ( document as unknown as ModelContextHost ),
	navigatorHost: ModelContextHost | undefined = typeof navigator === 'undefined'
		? undefined
		: ( navigator as unknown as ModelContextHost )
): WebMcpModelContext | undefined {
	if ( isModelContext( documentHost?.modelContext ) ) {
		return documentHost.modelContext;
	}

	if ( isModelContext( navigatorHost?.modelContext ) ) {
		return navigatorHost.modelContext;
	}

	return undefined;
}

// Calypso, the Dashboard and the site's frontend don't set `pagenow`.
export function isWpAdminScreen(): boolean {
	return !! window.pagenow;
}

export function isAbilityOnCurrentScreen( ability: Ability ): boolean {
	const screens: unknown = ability.meta?.webmcp?.screens;

	if ( ! Array.isArray( screens ) ) {
		return isEditorPage();
	}

	return isWpAdminScreen() && screens.includes( window.pagenow );
}
