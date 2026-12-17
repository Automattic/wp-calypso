import { resolveSelect } from '@wordpress/data';
import { type Mock, vi } from 'vitest';
import { readRecord, readViewableRecord } from '../read-record';

vi.mock( '@wordpress/core-data', () => ( { store: 'core' } ) );
vi.mock( '@wordpress/data', () => ( { resolveSelect: vi.fn() } ) );

const getEditedEntityRecord = vi.fn();
const getEntityRecord = vi.fn();

beforeEach( () => {
	vi.clearAllMocks();
	( resolveSelect as Mock ).mockReturnValue( { getEditedEntityRecord, getEntityRecord } );
} );

it( 'returns the record', async () => {
	getEditedEntityRecord.mockResolvedValue( { id: 7 } );

	await expect( readRecord( 'postType', 'page', 7 ) ).resolves.toEqual( { id: 7 } );
	expect( getEditedEntityRecord ).toHaveBeenCalledWith( 'postType', 'page', 7 );
} );

it( 'reads an unresolved record as no record', async () => {
	getEditedEntityRecord.mockResolvedValue( false );

	await expect( readRecord( 'postType', 'page', 7 ) ).resolves.toBeNull();
} );

// The store rejects a missing record rather than returning nothing.
it.each( [
	{ case: 'a 404', error: { data: { status: 404 } } },
	{ case: 'an invalid post id', error: { code: 'rest_post_invalid_id' } },
	{ case: 'a 404 response', error: new Response( null, { status: 404 } ) },
] )( 'reads $case as no record', async ( { error } ) => {
	getEditedEntityRecord.mockRejectedValue( error );

	await expect( readRecord( 'postType', 'page', 7 ) ).resolves.toBeNull();
} );

it( 'rethrows any other failure', async () => {
	getEditedEntityRecord.mockRejectedValue( new Error( 'offline' ) );

	await expect( readRecord( 'postType', 'page', 7 ) ).rejects.toThrow( 'offline' );
} );

it( 'reads a viewable record in view context', async () => {
	getEntityRecord.mockResolvedValue( { id: 3 } );

	await expect( readViewableRecord( 'taxonomy', 'category', 3 ) ).resolves.toEqual( { id: 3 } );
	expect( getEntityRecord ).toHaveBeenCalledWith( 'taxonomy', 'category', 3, { context: 'view' } );
} );

it( 'rethrows a failed response with its status', async () => {
	getEditedEntityRecord.mockRejectedValue( new Response( null, { status: 403 } ) );

	await expect( readRecord( 'postType', 'page', 7 ) ).rejects.toThrow( 'status 403' );
} );
