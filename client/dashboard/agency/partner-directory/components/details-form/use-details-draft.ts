import fastDeepEqual from 'fast-deep-equal/es6';
import { useEffect } from 'react';
import { getEmptyDetailsFormData } from '../../hooks/use-details-form';
import type { DetailsFormData } from '../../hooks/use-details-form';

// Profile details can include an email address, so a forgotten draft on a
// shared machine shouldn't outlive a work week. Logging out clears it sooner.
const DRAFT_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

interface StoredDraft {
	savedAt: number;
	fields: Partial< DetailsFormData >;
}

// Shared by the classic app and the dashboard, so a draft started in one opens in the other.
const getDraftKey = ( agencyId: number ) => `a4a-partner-directory-details-draft-${ agencyId }`;

function isStringArray( value: unknown ): value is string[] {
	return Array.isArray( value ) && value.every( ( item ) => typeof item === 'string' );
}

function isSafeLogoUrl( value: string ) {
	if ( value === '' ) {
		return true;
	}
	try {
		return new URL( value ).protocol === 'https:';
	} catch {
		return false;
	}
}

/**
 * Keeps only the fields of the current form shape whose stored value has the
 * right type, so a draft from an older form, or one edited by hand, can't put
 * the form in a state it can't render.
 */
function parseDraftFields( value: unknown ): Partial< DetailsFormData > {
	if ( typeof value !== 'object' || value === null || Array.isArray( value ) ) {
		return {};
	}
	const stored = value as Record< string, unknown >;
	const fields: Record< string, unknown > = {};
	for ( const [ key, emptyValue ] of Object.entries( getEmptyDetailsFormData() ) ) {
		const field = stored[ key ];
		const isValid = Array.isArray( emptyValue )
			? isStringArray( field )
			: typeof field === typeof emptyValue;
		if ( isValid ) {
			fields[ key ] = field;
		}
	}
	if ( typeof fields.logoUrl === 'string' && ! isSafeLogoUrl( fields.logoUrl ) ) {
		delete fields.logoUrl;
	}
	return fields as Partial< DetailsFormData >;
}

function readDraft( agencyId: number ): Partial< DetailsFormData > | null {
	try {
		const raw = window.localStorage.getItem( getDraftKey( agencyId ) );
		if ( ! raw ) {
			return null;
		}
		const draft = JSON.parse( raw ) as Partial< StoredDraft > | null;
		if ( typeof draft?.savedAt !== 'number' || Date.now() - draft.savedAt > DRAFT_MAX_AGE_MS ) {
			clearDetailsDraft( agencyId );
			return null;
		}
		return parseDraftFields( draft.fields );
	} catch {
		return null;
	}
}

function writeDraft( agencyId: number, fields: Partial< DetailsFormData > ) {
	try {
		const draft: StoredDraft = { savedAt: Date.now(), fields };
		window.localStorage.setItem( getDraftKey( agencyId ), JSON.stringify( draft ) );
	} catch {
		// Storage can be full or blocked; losing the draft is acceptable.
	}
}

export function clearDetailsDraft( agencyId: number ) {
	try {
		window.localStorage.removeItem( getDraftKey( agencyId ) );
	} catch {
		// See writeDraft.
	}
}

function getChangedFields( formData: DetailsFormData, baseline: DetailsFormData ) {
	const changed: Partial< DetailsFormData > = {};
	for ( const key of Object.keys( formData ) as ( keyof DetailsFormData )[] ) {
		if ( ! fastDeepEqual( formData[ key ], baseline[ key ] ) ) {
			Object.assign( changed, { [ key ]: formData[ key ] } );
		}
	}
	return changed;
}

/**
 * The saved form data with the agency's unsaved draft on top, or null when
 * there's no usable draft. Only changed fields are stored, so restoring them
 * over the current profile doesn't undo edits made elsewhere since.
 */
export function getDraftedFormData( agencyId: number, savedFormData: DetailsFormData ) {
	const fields = readDraft( agencyId );
	return fields && Object.keys( fields ).length ? { ...savedFormData, ...fields } : null;
}

/**
 * Keeps unsaved edits to the details form in localStorage, so an accidental
 * reload or navigation doesn't wipe them. A picked logo file can't be stored.
 */
export default function useDetailsDraft(
	agencyId: number,
	formData: DetailsFormData,
	savedFormData: DetailsFormData
) {
	useEffect( () => {
		const changed = getChangedFields( formData, savedFormData );
		if ( Object.keys( changed ).length ) {
			writeDraft( agencyId, changed );
		} else {
			clearDetailsDraft( agencyId );
		}
	}, [ agencyId, formData, savedFormData ] );
}
