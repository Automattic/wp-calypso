import { select, subscribe } from '@wordpress/data';
import { reportsFailure } from '../utils/ability-completion-broadcast';
import { recordAgentsManagerTracksEvent } from '../utils/tracks';
import { OPEN_PAGE_ABILITY_NAME } from './contracts';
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

// Keyed by record and field. Lives for the page load, because unsaved edits outlive the adapter.
const editedFields = new Map< string, EditedField >();
let unsubscribe: ( () => void ) | undefined;

// By name: importing the store would bundle core-data (3 MB) into Calypso's chunk.
const CORE_STORE = 'core';

const selectCore = () => select( CORE_STORE ) as unknown as CoreSelectors;
const getRecordId = ( recordRef: RecordRef ) => recordRef.join( ':' );

// Each edit of a list such as `categories` is a new array, so equal items count as the same value.
const isSameValue = ( a: unknown, b: unknown ) =>
	a === b ||
	( Array.isArray( a ) &&
		Array.isArray( b ) &&
		a.length === b.length &&
		a.every( ( item, index ) => item === b[ index ] ) );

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
		// The value from before the tool is back, so its edit was undone.
		return isSameValue( edits[ field ], valueBefore ) ? 'discarded' : 'unsaved';
	}

	switch ( status ) {
		case 'saving':
			// A failed save has no edits left only if an autosave had cleared them.
			return core.getLastEntitySaveError( ...recordRef ) ? 'autosaved' : 'saved';
		case 'autosaved':
			// A draft's autosave clears the edits, but it isn't the user's save.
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
		// With the saved values, because an autosaved edit can be put back to them.
		const valuesBefore = {
			...selectCore().getRawEntityRecord( ...recordRef ),
			...recordsBefore.get( recordId )?.edits,
		};
		const changedFields = Object.keys( edits ).filter(
			( field ) => ! isSameValue( edits[ field ], valuesBefore[ field ] )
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
 * Runs a WebMCP call, and records one event for each record it changed once the user saves it.
 */
export async function runWithSaveTracking(
	ability: Ability,
	run: () => Promise< unknown >
): Promise< unknown > {
	// The user's own edits during a call that edits nothing don't count, and a page without core-data
	// has nothing to track.
	const editsNothing =
		ability.meta?.annotations?.readonly === true || ability.name === OPEN_PAGE_ABILITY_NAME;

	if ( editsNothing || ! select( CORE_STORE ) ) {
		return run();
	}

	const recordsBefore = getUnsavedRecords();
	const result = await run();

	if ( ! reportsFailure( result ) ) {
		trackEdits( ability.name, recordsBefore );
	}

	return result;
}
