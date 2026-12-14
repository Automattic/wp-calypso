import { errorResult } from '../abilities/ability-result';
import { reportsFailure } from '../utils/ability-completion-broadcast';
import { resolveCanvasKey } from '../utils/canvas-binding';
import { isLoadingWholePage } from '../utils/load-whole-page';
import {
	APPLY_BLOCK_EDITS_ABILITY_NAME,
	EDIT_ENTITY_RECORD_ABILITY_NAME,
	GET_BLOCK_TREE_ABILITY_NAME,
	GET_EDITOR_STATE_ABILITY_NAME,
	MENU_ENTITY,
	OPEN_PAGE_ABILITY_NAME,
	SITE_TITLE_ENTITY,
} from './contracts';
import { withErrorType } from './error-type';
import type { ToolProvider } from '../extension-types';

const PAGE_READ_ABILITY_NAMES = new Set( [
	GET_BLOCK_TREE_ABILITY_NAME,
	GET_EDITOR_STATE_ABILITY_NAME,
] );
const PAGE_NOT_READ_ERROR =
	'Nothing was changed, because the open page is not the one you last read. Read it with agents_manager__get_block_tree or agents_manager__get_editor_state before editing it.';
const PAGE_OPENING_ERROR =
	'Nothing was done, because the editor is opening another page. Call again once it is open. If it stays on this page, ask the user to reload it.';
const CALL_RUNNING_ERROR =
	'The editor stayed put, because another call is still running. Call again once it ends.';

// The site title and menus belong to no page, so an edit of only them needs no read.
const PAGELESS_ENTITY_NAMES = [ SITE_TITLE_ENTITY.entityName, MENU_ENTITY.entityName ];

const editsOpenPage = ( name: string, input: { editEntities: { entityName: string }[] } ) =>
	name === APPLY_BLOCK_EDITS_ABILITY_NAME ||
	( name === EDIT_ENTITY_RECORD_ABILITY_NAME &&
		input.editEntities.some(
			( { entityName } ) => ! PAGELESS_ENTITY_NAMES.includes( entityName )
		) );

// These live for the page load, so a replaced adapter keeps them. The key is `undefined` when it
// isn't known.
let lastReadCanvasKey: string | null | undefined;
let runningCalls = 0;
let isOpeningPage = false;

async function trackCall( name: string, run: () => Promise< unknown > ): Promise< unknown > {
	runningCalls++;
	isOpeningPage = name === OPEN_PAGE_ABILITY_NAME;

	try {
		return await run();
	} finally {
		runningCalls--;
		isOpeningPage = false;
	}
}

/**
 * Refuses an edit of the open page unless it's the page the agent last read, and keeps `open-page`
 * from overlapping another call, whose edit would land on the wrong page or be lost. Wraps the
 * other providers, so the block tree they read for themselves doesn't count as the agent's read.
 */
export function withOpenPageGuard( toolProvider: ToolProvider ): ToolProvider {
	return {
		getAbilities: () => toolProvider.getAbilities(),
		executeAbility: async ( name, input ) => {
			if ( isOpeningPage || isLoadingWholePage() ) {
				return withErrorType( 'page_opening', errorResult( PAGE_OPENING_ERROR ) );
			}

			if ( name === OPEN_PAGE_ABILITY_NAME && runningCalls ) {
				return withErrorType( 'call_running', errorResult( CALL_RUNNING_ERROR ) );
			}

			const canvasKey = resolveCanvasKey();

			if ( editsOpenPage( name, input ) && canvasKey !== lastReadCanvasKey ) {
				return withErrorType( 'page_not_read', errorResult( PAGE_NOT_READ_ERROR ) );
			}

			const result = await trackCall( name, () => toolProvider.executeAbility( name, input ) );

			if ( PAGE_READ_ABILITY_NAMES.has( name ) && ! reportsFailure( result ) ) {
				// The provider chain waits before it reads, so after a page change the result can be
				// either page's.
				lastReadCanvasKey = resolveCanvasKey() === canvasKey ? canvasKey : undefined;
			}

			return result;
		},
	};
}
