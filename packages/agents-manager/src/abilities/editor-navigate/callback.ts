import { store as coreStore } from '@wordpress/core-data';
import { dispatch, resolveSelect, select } from '@wordpress/data';
import { __, sprintf } from '@wordpress/i18n';
import { findPostContentClientId, getBlocks } from '../../utils/editor-blocks';
import { getEditorHistory, type EditorHistory } from '../../utils/editor-history';
import { isEditorPage } from '../../utils/is-editor-page';
import { loadWholePage } from '../../utils/load-whole-page';
import { getRenderedMenuIds } from '../../utils/navigation-menu';
import { waitForStore } from '../../utils/wait-for-store';
import { errorResult, successResult } from '../ability-result';
import { PAGE_PATH } from './page-path';
import type { AbilityResult } from '../types';

// The two navigable targets: one page, or the pages list. The backend
// documents both for this tool id — see `ability.editor-navigate.php`'s
// model instructions.
export const PAGES_LIST_PATH = 'all-pages';
const PAGES_LIST_ROUTE = '/page';

// `history.navigate()` resolves on the route change, not on the editor loading
// the page — until it does, reads and edits hit the departed one.
const EDITOR_LOAD_TIMEOUT_MS = 5000;

// The destination's blocks arrive with its render, not with its post entity.
const NAVIGATION_REFS_TIMEOUT_MS = 1500;

// `select`/`dispatch`/`resolveSelect` by store name are untyped, so each
// store's shape is declared once here and every cast lives in one accessor.
interface CoreSelectors {
	__experimentalGetDirtyEntityRecords?: () => {
		kind: string;
		name: string;
		key: string | number;
	}[];
}
interface CoreActions {
	editEntityRecord?: (
		kind: string,
		name: string,
		key: string | number,
		edits: Record< string, unknown >
	) => void;
	// Required, unlike its neighbours: skipping a missing save would navigate
	// away from the user's edits, so its absence should throw.
	saveEditedEntityRecord: (
		kind: string,
		name: string,
		key: string | number,
		options?: { throwOnError?: boolean }
	) => Promise< unknown >;
	invalidateResolution?: ( selector: string, args: unknown[] ) => void;
}
interface BlockEditorSelectors {
	getBlockEditingMode?: ( clientId: string ) => string | undefined;
}
interface BlockEditorActions {
	setBlockEditingMode?: ( clientId: string, mode: string ) => void;
	__unstableMarkNextChangeAsNotPersistent?: () => void;
}
interface EditorSelectors {
	getCurrentPostId?: () => unknown;
	getCurrentPostType?: () => unknown;
	getCurrentTemplateId?: () => string | undefined;
	getEditedPostContent?: () => string;
	getRenderingMode?: () => string;
}
interface CommandsActions {
	close?: () => void;
}
interface CoreResolvers {
	getEditedEntityRecord: ( kind: string, name: string, key: unknown ) => Promise< unknown >;
}

const coreSelect = () => select( coreStore ) as unknown as CoreSelectors;
const coreDispatch = () => dispatch( coreStore ) as unknown as CoreActions;
const blockEditorSelect = () => select( 'core/block-editor' ) as unknown as BlockEditorSelectors;
const blockEditorDispatch = () => dispatch( 'core/block-editor' ) as unknown as BlockEditorActions;
const editorSelect = () => select( 'core/editor' ) as unknown as EditorSelectors;
const commandsDispatch = () => dispatch( 'core/commands' ) as unknown as CommandsActions;
const coreResolve = () => resolveSelect( coreStore ) as unknown as CoreResolvers;

export interface EditorNavigateInput {
	path?: string;
	refresh_navigation?: boolean;
	summary?: string;
}

interface PostContent {
	/** The block that holds the page's content: the root, `''`, while the template is hidden. */
	clientId: string | undefined;
	templateId: string | undefined;
}

export interface EditorNavigateIO {
	/** Saves every dirty entity, so nothing is lost when the route changes. */
	saveEverything: () => Promise< void >;
	/** The site editor's router history, or undefined outside the site editor. */
	getHistory: () => EditorHistory | undefined;
	/** Resolves true once the editor holds `pageId`, false on timeout. */
	waitForPage: ( pageId: number ) => Promise< boolean >;
	/** Closes the command palette, which stays open over the destination. */
	closeCommandPalette: () => void;
	/** Where the open page's content is, and the template it's in. */
	getPostContent: () => PostContent;
	/** The page the editor holds now, for telling a page switch from a re-open. */
	getLoadedPageId: () => number | undefined;
	/**
	 * Re-enables editing on the destination's post-content block, waiting for
	 * its content to replace what `departing` holds — the tree lags the route
	 * change.
	 */
	restorePostContentEditing: ( departing: PostContent ) => Promise< void >;
	/** Refreshes the destination's menus; returns how many were refreshed. */
	refreshNavigationBlocks: () => Promise< number >;
	/** Full-page fallback when the site editor's router is out of reach. */
	navigateWholePage: ( destination: string ) => void;
}

/**
 * `file` under this install's wp-admin, so a subdirectory install is not sent
 * to the domain root. Falls back to the usual location off an admin screen,
 * which `isEditorPage()` already rules out.
 */
export const adminUrl = ( file: string ) => {
	const [ adminRoot = '/wp-admin' ] = window.location.pathname.match( /^.*\/wp-admin(?=\/)/ ) ?? [];

	return `${ adminRoot }/${ file }`;
};

/**
 * The `editor-navigate` flow, with its editor access injected.
 */
export async function editorNavigate(
	io: EditorNavigateIO,
	{ path, refresh_navigation: refreshNavigation, summary }: EditorNavigateInput
): Promise< AbilityResult > {
	const isPagesList = path === PAGES_LIST_PATH;
	const pageId = Number( PAGE_PATH.exec( path ?? '' )?.[ 1 ] );

	if ( ! isPagesList && ! pageId ) {
		return errorResult(
			'Invalid editor path. Look up the numeric id from <site_pages>, then retry with /page/{id}.',
			__(
				'I need a page id to open that page. Page navigation uses /page/{id}.',
				__i18n_text_domain__
			)
		);
	}

	// The schema admits `page/12`, `/page/12` and a trailing slash alike.
	const editorPath = isPagesList ? PAGES_LIST_ROUTE : `/page/${ pageId }`;

	// `execute-ability` hands callbacks the raw arguments, so the schema does
	// not police these: a stringified `"false"` must not read as true, and
	// `message` is typed a string. The same guard the sibling abilities use.
	const shouldRefreshNavigation = refreshNavigation === true;
	const agentSummary = ( typeof summary === 'string' && summary.trim() ) || '';

	// The list view has no canvas. Theme preview is URL state that edit-site
	// re-attaches in `beforeNavigate`, from its own React context rather than
	// ours — so without it here, navigating would leave the preview.
	const themePreview = new URLSearchParams( window.location.search ).get( 'wp_theme_preview' );
	const routeQuery = [
		...( isPagesList ? [] : [ 'canvas=edit' ] ),
		...( themePreview ? [ `wp_theme_preview=${ encodeURIComponent( themePreview ) }` ] : [] ),
	].join( '&' );

	// Read before the save: that awaits a round trip per dirty entity, and an
	// unmounting dock would take the history with it.
	const history = io.getHistory();

	// Its own step: a failed save cancels the navigation, and saying "I could
	// not open that page" would hide that the edits are still unsaved.
	try {
		await io.saveEverything();
	} catch ( error ) {
		return errorResult(
			`Could not save the pending changes, so the editor stayed put. Error: ${
				( error as Error ).message
			}`,
			__( 'I could not save your changes, so I stayed on this page.', __i18n_text_domain__ ),
			{ path: editorPath }
		);
	}

	// Read after the save: a page switch during it would leave these naming a
	// page the editor has already left. The restore compares them with the
	// destination, so stale values skip it and the page stays uneditable.
	const departingPostContent = io.getPostContent();
	const departingPageId = io.getLoadedPageId();
	// Once the route has changed, a failure must say so: a caller holding a
	// canvas binding for the destination keeps it, or the arrival reads as a
	// move.
	let navigated = false;

	try {
		// Outside the site editor there is no router, so the browser loads it
		// itself — after this turn's stream closes, since the backend acks
		// this tool from its envelope.
		if ( ! history ) {
			io.navigateWholePage(
				adminUrl(
					`site-editor.php?p=${ encodeURIComponent( editorPath ) }${
						routeQuery ? `&${ routeQuery }` : ''
					}`
				)
			);

			return successResult(
				agentSummary ||
					// translators: %s: the editor path being opened.
					sprintf( __( 'Opening %s…', __i18n_text_domain__ ), editorPath ),
				{ path: editorPath, fullPageLoad: true }
			);
		}

		await history.navigate( routeQuery ? `${ editorPath }?${ routeQuery }` : editorPath );
		navigated = true;
		io.closeCommandPalette();

		if ( isPagesList ) {
			return successResult( agentSummary || __( 'Opening the pages list.', __i18n_text_domain__ ), {
				path: editorPath,
			} );
		}

		if ( ! ( await io.waitForPage( pageId ) ) ) {
			return errorResult(
				`Navigated to ${ editorPath }, but the editor did not finish loading that page in time. Do not edit content yet — the editor may still be showing the previous page. Tell the user the page did not open, and stop.`,
				__( 'That page did not finish opening.', __i18n_text_domain__ ),
				{ path: editorPath, navigated }
			);
		}

		// Switching pages leaves post-content editing disabled. Re-opening the
		// same page switches nothing, so there is nothing to restore.
		if ( departingPageId !== pageId ) {
			await io.restorePostContentEditing( departingPostContent );
		}

		const refreshedNavigationBlocks = shouldRefreshNavigation
			? await io.refreshNavigationBlocks()
			: 0;

		return successResult(
			agentSummary ||
				// translators: %s: the editor path that was opened.
				sprintf( __( 'Saved your changes and opened %s.', __i18n_text_domain__ ), editorPath ),
			{
				path: editorPath,
				refreshNavigation: shouldRefreshNavigation,
				refreshedNavigationBlocks,
			}
		);
	} catch ( error ) {
		return errorResult(
			`Failed to navigate to ${ editorPath }. Error: ${ ( error as Error ).message }`,
			isPagesList
				? __( 'I could not open the pages list.', __i18n_text_domain__ )
				: __( 'I could not open that page.', __i18n_text_domain__ ),
			{ path: editorPath, ...( navigated && { navigated } ) }
		);
	}
}

/** Saves every dirty entity record, the way the editor's own save does. */
async function saveEverything(): Promise< void > {
	const { editEntityRecord, saveEditedEntityRecord } = coreDispatch();

	// Started together, like core's own save: awaiting each in turn would make
	// navigation wait for the sum of the round trips rather than the slowest.
	const saves = ( coreSelect().__experimentalGetDirtyEntityRecords?.() ?? [] ).map(
		( { kind, name, key } ) => {
			// Core's save publishes menus instead of leaving them as drafts
			// (`PUBLISH_ON_SAVE_ENTITIES` in `@wordpress/editor`) — without this
			// a menu built this turn stays invisible on the site.
			if ( kind === 'postType' && name === 'wp_navigation' ) {
				editEntityRecord?.( kind, name, key, { status: 'publish' } );
			}

			// Saves swallow their errors by default, and navigating then would
			// leave the edit behind.
			return saveEditedEntityRecord( kind, name, key, { throwOnError: true } );
		}
	);

	// `allSettled` rather than `all`: one rejection must not leave the other
	// saves' rejections unhandled, and the first failure is what to report.
	const failed = ( await Promise.allSettled( saves ) ).find(
		( save ) => save.status === 'rejected'
	);

	if ( failed?.status === 'rejected' ) {
		throw failed.reason;
	}
}

/**
 * The page the editor holds, or undefined when it holds something else.
 *
 * The post type is part of the identity: ids repeat across types, so a bare id
 * match could accept a template or a menu as the destination page — the same
 * invariant `utils/canvas-binding.ts` keys its canvases on.
 */
export const getLoadedPageId = (): number | undefined => {
	const editor = editorSelect();

	return editor?.getCurrentPostType?.() === 'page'
		? Number( editor.getCurrentPostId?.() )
		: undefined;
};

/** Resolves once the editor reports `pageId` as the page it holds. */
const waitForPage = ( pageId: number ) =>
	waitForStore( 'core/editor', () => getLoadedPageId() === pageId, EDITOR_LOAD_TIMEOUT_MS );

/** Drops cached navigation records, so a page just added to a menu appears. */
async function refreshNavigationBlocks(): Promise< number > {
	const core = coreDispatch();
	const resolve = coreResolve();

	// The destination's blocks settle after the route change, so the menus are
	// not in the tree on the first read.
	await waitForStore(
		'core/block-editor',
		() => getRenderedMenuIds().length > 0,
		NAVIGATION_REFS_TIMEOUT_MS
	);

	const refs = getRenderedMenuIds();

	let refreshed = 0;

	for ( const ref of refs ) {
		// Both selectors, because `getEditedEntityRecord`'s resolver forwards to
		// `getEntityRecord`: invalidating only the first would let the await
		// settle on the cached record instead of the refetch.
		for ( const selector of [ 'getEditedEntityRecord', 'getEntityRecord' ] ) {
			core.invalidateResolution?.( selector, [ 'postType', 'wp_navigation', ref ] );
		}

		try {
			await resolve.getEditedEntityRecord( 'postType', 'wp_navigation', ref );
			refreshed++;
		} catch {
			// A menu that fails to re-resolve keeps its cached copy.
		}
	}

	return refreshed;
}

function getPostContent(): PostContent {
	const editor = editorSelect();
	const isTemplateHidden = editor?.getRenderingMode?.() === 'post-only';

	return {
		clientId: findPostContentClientId() ?? ( isTemplateHidden ? '' : undefined ),
		templateId: editor?.getCurrentTemplateId?.(),
	};
}

/** Whether `clientId` holds the page's blocks, or the page has none. */
const hasPageBlocks = ( clientId: string ) =>
	getBlocks( clientId ).length > 0 || ! editorSelect()?.getEditedPostContent?.().trim();

/**
 * Re-enables editing on the destination's post-content block, which switching
 * pages leaves disabled.
 */
async function restorePostContentEditing( departing: PostContent ): Promise< void > {
	// Both conditions arrive late: the block must be the destination's, not the
	// page being left (the tree lags the entity), and core must already have
	// restricted it, or its effect would run afterwards and undo this.
	//
	// Pages that share a template can keep the block, which core restricted before.
	// The page being left can't leave its blocks in it, because core replaces them
	// before it changes the page ID, but the destination's can still be missing.
	//
	// A timeout is not an error: the page opened, and a block still there is
	// restored below.
	await waitForStore(
		[ 'core/block-editor', 'core/editor' ],
		() => {
			const { clientId, templateId } = getPostContent();

			if ( clientId === undefined ) {
				return false;
			}

			return clientId === departing.clientId
				? !! templateId && templateId === departing.templateId && hasPageBlocks( clientId )
				: !! clientId && blockEditorSelect().getBlockEditingMode?.( clientId ) !== 'default';
		},
		EDITOR_LOAD_TIMEOUT_MS
	);

	const { clientId } = getPostContent();

	// The editor root, which an absent clientId would default to, is core's tree,
	// not ours to put into default mode.
	if ( ! clientId ) {
		return;
	}

	const blockEditor = blockEditorDispatch();

	// This is UI state, not an edit: core marks the same change non-persistent
	// so it stays out of the destination's undo history.
	blockEditor.__unstableMarkNextChangeAsNotPersistent?.();
	blockEditor.setBlockEditingMode?.( clientId, 'default' );
}

const createIO = (): EditorNavigateIO => ( {
	saveEverything,
	getHistory: getEditorHistory,
	waitForPage,
	closeCommandPalette: () => commandsDispatch()?.close?.(),
	getPostContent,
	getLoadedPageId,
	restorePostContentEditing,
	refreshNavigationBlocks,
	navigateWholePage: loadWholePage,
} );

/**
 * The `editor-navigate` ability callback.
 */
export async function editorNavigateCallback(
	input: EditorNavigateInput
): Promise< AbilityResult > {
	// Registration is editor-only, but ownership of the tool call is not, so
	// the guard travels with the write.
	if ( ! isEditorPage() ) {
		return errorResult(
			'The editor is not open, so there is no editor route to navigate.',
			__( 'I can only navigate from the editor.', __i18n_text_domain__ )
		);
	}

	return editorNavigate( createIO(), input );
}

/**
 * Leaves for an editor path without saving first, for a caller whose write
 * must not publish the user's pending work — `edit-entity-record` moving off
 * a record it is about to delete, and `open-page`.
 */
export const navigateEditorWithoutSaving = (
	path: string,
	summary?: string
): Promise< AbilityResult > =>
	editorNavigate( { ...createIO(), saveEverything: async () => {} }, { path, summary } );
