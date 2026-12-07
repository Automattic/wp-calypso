import { store as coreStore } from '@wordpress/core-data';
import { resolveSelect } from '@wordpress/data';

type MaybeRecordPromise = Promise< Record< string, unknown > | false | null | undefined >;

interface CoreResolve {
	getEditedEntityRecord: ( kind: string, name: string, id: number | string ) => MaybeRecordPromise;
	getEntityRecord: (
		kind: string,
		name: string,
		id: number | string,
		query: { context: 'view' }
	) => MaybeRecordPromise;
}

// The resolver fetches with `parse: false`, so core's fetch handler can reject with the raw `Response`.
const isNotFound = ( error: unknown ): boolean => {
	const { code, data, status } = ( error ?? {} ) as {
		code?: string;
		data?: { status?: number };
		status?: number;
	};

	return status === 404 || data?.status === 404 || code === 'rest_post_invalid_id';
};

// The store rejects a missing record rather than returning nothing; any other failure still throws.
async function orNullWhenMissing( read: ( resolve: CoreResolve ) => MaybeRecordPromise ) {
	try {
		return ( await read( resolveSelect( coreStore ) as unknown as CoreResolve ) ) || null;
	} catch ( error ) {
		if ( isNotFound( error ) ) {
			return null;
		}

		// A `Response` has no message, which would reach the agent as "undefined".
		throw error instanceof Response
			? new Error( `The request failed with status ${ error.status }.` )
			: error;
	}
}

/** The edited record, or `null` when it no longer exists. */
export const readRecord = ( kind: string, name: string, id: number | string ) =>
	orNullWhenMissing( ( resolve ) => resolve.getEditedEntityRecord( kind, name, id ) );

/**
 * The record as the user may view it, or `null` when it doesn't exist. Unlike `readRecord()`,
 * it needs no right to edit the record, such as a term or another author's image the user may use.
 */
export const readViewableRecord = ( kind: string, name: string, id: number | string ) =>
	orNullWhenMissing( ( resolve ) =>
		resolve.getEntityRecord( kind, name, id, { context: 'view' } )
	);
