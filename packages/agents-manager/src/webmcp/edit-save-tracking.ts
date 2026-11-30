import { store as coreStore } from '@wordpress/core-data';
import { select, subscribe } from '@wordpress/data';
import { reportsFailure } from '../utils/ability-completion-broadcast';
import { recordAgentsManagerTracksEvent } from '../utils/tracks';
import type { DirtyEntityRecord } from '../abilities/save-changes/callback';
import type { Ability } from '@wordpress/abilities';

type RecordArgs = [ kind: string, name: string, key: DirtyEntityRecord[ 'key' ] ];

type CoreSelectors = {
	__experimentalGetDirtyEntityRecords: () => DirtyEntityRecord[];
	getEntityRecordNonTransientEdits: ( ...args: RecordArgs ) => Record< string, unknown >;
	getLastEntitySaveError: ( ...args: RecordArgs ) => unknown;
	isAutosavingEntityRecord: ( ...args: RecordArgs ) => boolean;
	isSavingEntityRecord: ( ...args: RecordArgs ) => boolean;
};

type EditStatus = 'unsaved' | 'saving' | 'autosaved' | 'saved' | 'discarded';

type EditedRecord = {
	args: RecordArgs;
	fields: Set< string >;
	abilityNames: Set< string >;
	status: EditStatus;
};

// Lives for the page load, keyed by record: moving to another page in the site editor replaces the
// adapter, but the edits stay unsaved.
const editedRecords = new Map< string, EditedRecord >();
let unsubscribe: ( () => void ) | undefined;

const selectCore = () => select( coreStore ) as unknown as CoreSelectors;

function getUnsavedRecords() {
	const core = selectCore();

	return new Map(
		core.__experimentalGetDirtyEntityRecords().map( ( { kind, name, key } ) => {
			const args: RecordArgs = [ kind, name, key ];

			return [
				args.join( ':' ),
				{ args, edits: core.getEntityRecordNonTransientEdits( ...args ) },
			] as const;
		} )
	);
}

// Previewing a draft saves it without the autosave flag.
function isPreviewingPost(): boolean {
	const editor = select( 'core/editor' ) as { isPreviewingPost?: () => boolean } | undefined;

	return editor?.isPreviewingPost?.() === true;
}

function getNextStatus( { args, fields, status }: EditedRecord ): EditStatus {
	const core = selectCore();

	if ( core.isSavingEntityRecord( ...args ) ) {
		return core.isAutosavingEntityRecord( ...args ) || isPreviewingPost() ? 'autosaved' : 'saving';
	}

	const edits = core.getEntityRecordNonTransientEdits( ...args );

	if ( [ ...fields ].some( ( field ) => field in edits ) ) {
		return 'unsaved';
	}

	switch ( status ) {
		case 'saving':
			// A failed save keeps the edits, unless an autosave had already cleared them.
			return core.getLastEntitySaveError( ...args ) ? 'autosaved' : 'saved';
		case 'autosaved':
			// Autosaving a draft clears its edits, but the user hasn't saved them yet.
			return 'autosaved';
		default:
			return 'discarded';
	}
}

function recordSave( { args: [ , name ], abilityNames }: EditedRecord ): void {
	recordAgentsManagerTracksEvent( 'calypso_agents_manager_webmcp_edits_saved', {
		ability_names: [ ...abilityNames ].sort().join( ',' ),
		record_type: name,
	} );
}

function updateEditedRecords(): void {
	for ( const [ id, record ] of editedRecords ) {
		const status = getNextStatus( record );

		if ( status === 'saved' || status === 'discarded' ) {
			editedRecords.delete( id );
		} else {
			editedRecords.set( id, { ...record, status } );
		}

		if ( status === 'saved' ) {
			recordSave( record );
		}
	}

	if ( ! editedRecords.size ) {
		unsubscribe?.();
		unsubscribe = undefined;
	}
}

function trackEdits(
	abilityName: string,
	recordsBefore: ReturnType< typeof getUnsavedRecords >
): void {
	for ( const [ id, { args, edits } ] of getUnsavedRecords() ) {
		const editsBefore = recordsBefore.get( id )?.edits;
		const changedFields = Object.keys( edits ).filter(
			( field ) => edits[ field ] !== editsBefore?.[ field ]
		);

		if ( changedFields.length ) {
			const record = editedRecords.get( id );

			editedRecords.set( id, {
				args,
				fields: new Set( [ ...( record?.fields ?? [] ), ...changedFields ] ),
				abilityNames: new Set( [ ...( record?.abilityNames ?? [] ), abilityName ] ),
				status: 'unsaved',
			} );
			unsubscribe ??= subscribe( updateEditedRecords, coreStore );
		}
	}
}

/**
 * Runs a WebMCP tool's ability, and records one event for each record it left unsaved once
 * the user saves it. Only WebMCP calls come through here, so the chat's edits don't count.
 */
export async function runWithEditSaveTracking(
	ability: Ability,
	run: () => Promise< unknown >
): Promise< unknown > {
	// The user can edit while a call is pending, and those edits aren't the tool's, so a call that
	// only reads or fails isn't tracked.
	if ( ability.meta?.annotations?.readonly === true ) {
		return run();
	}

	const recordsBefore = getUnsavedRecords();
	const result = await run();

	if ( ! reportsFailure( result ) ) {
		trackEdits( ability.name, recordsBefore );
	}

	return result;
}
