import { select, subscribe } from '@wordpress/data';
import { reportsFailure } from '../utils/ability-completion-broadcast';
import { recordAgentsManagerTracksEvent } from '../utils/tracks';
import type { DirtyEntityRecord } from '../abilities/save-changes/callback';
import type { Ability } from '@wordpress/abilities';

type RecordRef = [ kind: string, name: string, key: DirtyEntityRecord[ 'key' ] ];

type CoreSelectors = {
	__experimentalGetDirtyEntityRecords: () => DirtyEntityRecord[];
	getEntityRecordNonTransientEdits: ( ...recordRef: RecordRef ) => Record< string, unknown >;
	getLastEntitySaveError: ( ...recordRef: RecordRef ) => unknown;
	getRawEntityRecord: ( ...recordRef: RecordRef ) => Record< string, unknown >;
	isAutosavingEntityRecord: ( ...recordRef: RecordRef ) => boolean;
	isSavingEntityRecord: ( ...recordRef: RecordRef ) => boolean;
};

type EditStatus = 'unsaved' | 'saving' | 'autosaved' | 'saved' | 'discarded';

type EditedField = {
	recordRef: RecordRef;
	field: string;
	valueBefore: unknown;
	abilityName: string;
	status: EditStatus;
};

// Lives for the page load, keyed by record and field: moving to another page in the site editor
// can replace the adapter, but the edits stay unsaved.
const editedFields = new Map< string, EditedField >();
let unsubscribe: ( () => void ) | undefined;

// By name: Calypso bundles `@wordpress/core-data`, so importing its store would add 3 MB here.
const CORE_STORE = 'core';

const selectCore = () => select( CORE_STORE ) as unknown as CoreSelectors;
const getRecordId = ( recordRef: RecordRef ) => recordRef.join( ':' );

function getUnsavedRecords() {
	const core = selectCore();

	return new Map(
		core.__experimentalGetDirtyEntityRecords().map( ( { kind, name, key } ) => {
			const recordRef: RecordRef = [ kind, name, key ];

			return [
				getRecordId( recordRef ),
				{ recordRef, edits: core.getEntityRecordNonTransientEdits( ...recordRef ) },
			] as const;
		} )
	);
}

// Previewing a draft saves it without the autosave flag.
function isPreviewingPost(): boolean {
	const editor = select( 'core/editor' ) as { isPreviewingPost?: () => boolean } | undefined;

	return editor?.isPreviewingPost?.() === true;
}

function getNextStatus( { recordRef, field, valueBefore, status }: EditedField ): EditStatus {
	const core = selectCore();

	if ( core.isSavingEntityRecord( ...recordRef ) ) {
		return core.isAutosavingEntityRecord( ...recordRef ) || isPreviewingPost()
			? 'autosaved'
			: 'saving';
	}

	const edits = core.getEntityRecordNonTransientEdits( ...recordRef );

	if ( field in edits ) {
		// The tool's edit was undone, back to the value from before it.
		return edits[ field ] === valueBefore ? 'discarded' : 'unsaved';
	}

	switch ( status ) {
		case 'saving':
			// A failed save keeps the edits, unless an autosave had already cleared them.
			return core.getLastEntitySaveError( ...recordRef ) ? 'autosaved' : 'saved';
		case 'autosaved':
			// Autosaving a draft clears its edits, but the user hasn't saved them yet.
			return 'autosaved';
		default:
			return 'discarded';
	}
}

function reportSavedEdits( savedFields: EditedField[] ): void {
	const [ , recordType ] = savedFields[ 0 ].recordRef;
	const abilityNames = new Set( savedFields.map( ( { abilityName } ) => abilityName ) );

	recordAgentsManagerTracksEvent( 'calypso_agents_manager_webmcp_edits_saved', {
		ability_names: [ ...abilityNames ].sort().join( ',' ),
		record_type: recordType,
	} );
}

function updateEditedFields(): void {
	const savedFieldsByRecord = new Map< string, EditedField[] >();

	for ( const [ id, editedField ] of editedFields ) {
		const status = getNextStatus( editedField );

		if ( status === 'saved' || status === 'discarded' ) {
			editedFields.delete( id );
		} else {
			editedFields.set( id, { ...editedField, status } );
		}

		if ( status === 'saved' ) {
			const recordId = getRecordId( editedField.recordRef );

			savedFieldsByRecord.set( recordId, [
				...( savedFieldsByRecord.get( recordId ) ?? [] ),
				editedField,
			] );
		}
	}

	if ( ! editedFields.size ) {
		unsubscribe?.();
		unsubscribe = undefined;
	}

	savedFieldsByRecord.forEach( reportSavedEdits );
}

function trackEdits(
	abilityName: string,
	recordsBefore: ReturnType< typeof getUnsavedRecords >
): void {
	for ( const [ recordId, { recordRef, edits } ] of getUnsavedRecords() ) {
		// The saved values too: an autosaved edit can be put back to them.
		const valuesBefore = {
			...selectCore().getRawEntityRecord( ...recordRef ),
			...recordsBefore.get( recordId )?.edits,
		};
		const changedFields = Object.keys( edits ).filter(
			( field ) => edits[ field ] !== valuesBefore[ field ]
		);

		for ( const field of changedFields ) {
			const id = `${ recordId }:${ field }`;
			const { valueBefore } = editedFields.get( id ) ?? { valueBefore: valuesBefore[ field ] };

			editedFields.set( id, {
				recordRef,
				field,
				valueBefore,
				abilityName,
				status: 'unsaved',
			} );
			unsubscribe ??= subscribe( updateEditedFields, CORE_STORE );
		}
	}
}

/**
 * Runs a WebMCP tool's ability and tracks the fields it leaves unsaved, so a later save records one
 * event per record. Only WebMCP calls come through here, so the chat's edits don't count.
 */
export async function runWithSaveTracking(
	ability: Ability,
	run: () => Promise< unknown >
): Promise< unknown > {
	// The user can edit while a call is pending, and those edits aren't the tool's, so a call that
	// only reads or fails isn't tracked. Neither is one on a page that doesn't load core-data.
	if ( ability.meta?.annotations?.readonly === true || ! select( CORE_STORE ) ) {
		return run();
	}

	const recordsBefore = getUnsavedRecords();
	const result = await run();

	if ( ! reportsFailure( result ) ) {
		trackEdits( ability.name, recordsBefore );
	}

	return result;
}
