import { errorResult } from '../abilities/ability-result';
import { reportsFailure } from '../utils/ability-completion-broadcast';
import { resolveCanvasKey } from '../utils/canvas-binding';
import { isLoadingWholePage } from '../utils/load-whole-page';
import {
	APPLY_BLOCK_EDITS_ABILITY_NAME,
	EDIT_ENTITY_RECORD_ABILITY_NAME,
	GET_BLOCK_TREE_ABILITY_NAME,
	GET_EDITOR_STATE_ABILITY_NAME,
	OPEN_PAGE_ABILITY_NAME,
} from './contracts';
import type { ToolProvider } from '../extension-types';

const PAGE_READ_ABILITY_NAMES = new Set( [
	GET_BLOCK_TREE_ABILITY_NAME,
	GET_EDITOR_STATE_ABILITY_NAME,
] );
const PAGE_EDIT_ABILITY_NAMES = new Set( [
	APPLY_BLOCK_EDITS_ABILITY_NAME,
	EDIT_ENTITY_RECORD_ABILITY_NAME,
] );
const PAGE_NOT_READ_ERROR =
	'Nothing was changed, because the open page is not the one you last read. Read it with agents_manager__get_block_tree or agents_manager__get_editor_state before editing it.';
const PAGE_LOADING_ERROR =
	'Nothing was done, because the editor is reloading to open another page. Call again once it is open. If it stays on this page, call agents_manager__open_page again.';

// `undefined` when it isn't known. Lives for the page load, so a replaced adapter keeps it.
let lastReadCanvasKey: string | null | undefined;

/**
 * Refuses an edit of the open page unless it's the page the agent last read, and any call while
 * another page loads. Wraps the other providers, so the block tree they read for themselves
 * doesn't count as the agent's read.
 */
export function withOpenPageGuard( toolProvider: ToolProvider ): ToolProvider {
	return {
		getAbilities: () => toolProvider.getAbilities(),
		executeAbility: async ( name, input ) => {
			if ( isLoadingWholePage() && name !== OPEN_PAGE_ABILITY_NAME ) {
				return errorResult( PAGE_LOADING_ERROR );
			}

			const canvasKey = resolveCanvasKey();

			if ( PAGE_EDIT_ABILITY_NAMES.has( name ) && canvasKey !== lastReadCanvasKey ) {
				return errorResult( PAGE_NOT_READ_ERROR );
			}

			const result = await toolProvider.executeAbility( name, input );

			if ( PAGE_READ_ABILITY_NAMES.has( name ) && ! reportsFailure( result ) ) {
				// The provider chain waits before it reads, so after a page change the result can be
				// either page's.
				lastReadCanvasKey = resolveCanvasKey() === canvasKey ? canvasKey : undefined;
			}

			return result;
		},
	};
}
