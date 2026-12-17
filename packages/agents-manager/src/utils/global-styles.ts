import { store as coreStore } from '@wordpress/core-data';
import { dispatch, select } from '@wordpress/data';
import deepmerge from 'deepmerge';
import { isRecord } from './is-record';
import { waitForStore } from './wait-for-store';

/** A theme.json `settings` or `styles` subtree. */
export type ThemeJson = Record< string, unknown >;

export interface GlobalStylesRecord {
	settings?: ThemeJson;
	styles?: ThemeJson;
}

// `select`/`dispatch` return `undefined` on surfaces where the `core-data`
// store is not registered — every access stays optional.
interface CoreSelect {
	__experimentalGetCurrentGlobalStylesId?: () => string | undefined;
	__experimentalGetCurrentThemeBaseGlobalStyles?: () => GlobalStylesRecord | null | undefined;
	// An unresolved record reads as `false`, not `undefined`.
	getEditedEntityRecord: (
		kind: string,
		name: string,
		id: string
	) => GlobalStylesRecord | false | undefined;
}

interface CoreDispatch {
	editEntityRecord: (
		kind: string,
		name: string,
		id: string,
		edits: GlobalStylesRecord,
		options: { undoIgnore: boolean }
	) => void;
}

const LOAD_TIMEOUT_MS = 10000;

export interface EditedGlobalStyles {
	id: string;
	record: Required< GlobalStylesRecord >;
}

/**
 * The editor's global styles with the session's unsaved edits, or `undefined`
 * until the record is loaded.
 */
export function getEditedGlobalStyles(): EditedGlobalStyles | undefined {
	const core = select( coreStore ) as CoreSelect | undefined;
	const id = core?.__experimentalGetCurrentGlobalStylesId?.();
	const record = id ? core?.getEditedEntityRecord( 'root', 'globalStyles', id ) : undefined;

	if ( ! id || ! record ) {
		return undefined;
	}

	return { id, record: { settings: record.settings ?? {}, styles: record.styles ?? {} } };
}

/**
 * The edited global styles once the record is loaded: reading it starts the
 * fetch on editors that do not load it at boot, like the post editor.
 * Resolves `undefined` after the timeout.
 */
export async function waitForEditedGlobalStyles(): Promise< EditedGlobalStyles | undefined > {
	const loaded = await waitForStore(
		coreStore.name,
		() => !! getEditedGlobalStyles(),
		LOAD_TIMEOUT_MS
	);

	return loaded ? getEditedGlobalStyles() : undefined;
}

// The editor's merge, from `@wordpress/global-styles-engine`, which this package doesn't depend on.
// Unlike `utils/merge-global-styles.ts`, it merges `border` by key.
const mergeUserOverTheme = ( theme: ThemeJson, user: ThemeJson ): ThemeJson =>
	deepmerge( theme, user, {
		isMergeableObject: isRecord,
		customMerge: ( key ) =>
			key === 'backgroundImage' ? ( _, userValue ) => userValue : undefined,
	} );

const getThemeBaseGlobalStyles = () =>
	(
		select( coreStore ) as CoreSelect | undefined
	 )?.__experimentalGetCurrentThemeBaseGlobalStyles?.();

/**
 * The site's global styles as the editor applies them: the active theme's own, with the user's
 * over them, unsaved edits included. Resolves `undefined` if either fails to load in time.
 */
export async function waitForMergedGlobalStyles(): Promise<
	Required< GlobalStylesRecord > | undefined
> {
	await waitForStore(
		coreStore.name,
		() => !! getEditedGlobalStyles() && !! getThemeBaseGlobalStyles(),
		LOAD_TIMEOUT_MS
	);

	const user = getEditedGlobalStyles()?.record;
	const theme = getThemeBaseGlobalStyles();

	if ( ! user || ! theme ) {
		return undefined;
	}

	return {
		settings: mergeUserOverTheme( theme.settings ?? {}, user.settings ),
		styles: mergeUserOverTheme( theme.styles ?? {}, user.styles ),
	};
}

/**
 * Edits the global styles outside the editor's undo stack — `restore-checkpoint`
 * is the undo the agent offers. Throws where the store is unavailable.
 */
export function editGlobalStyles( id: string, edits: GlobalStylesRecord ): void {
	const coreDispatch = dispatch( coreStore ) as CoreDispatch | undefined;

	if ( ! coreDispatch ) {
		throw new Error( 'Global styles are unavailable to edit.' );
	}

	coreDispatch.editEntityRecord( 'root', 'globalStyles', id, edits, { undoIgnore: true } );
}

/** The site's custom CSS in `record`, `''` when it holds none. */
export const getCustomCss = ( record: GlobalStylesRecord ): string =>
	typeof record.styles?.css === 'string' ? record.styles.css : '';

/** Replaces the site's custom CSS, keeping the rest of `styles`. */
export function setCustomCss( globalStyles: EditedGlobalStyles, css: string ): void {
	editGlobalStyles( globalStyles.id, { styles: { ...globalStyles.record.styles, css } } );
}
