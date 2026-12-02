import apiFetch from '@wordpress/api-fetch';
import { vi } from 'vitest';
import { SERVER_ABILITY_FALLBACKS } from '../server-ability-fallbacks';

vi.mock( '@wordpress/api-fetch' );

const run = ( name: string, input: unknown ) =>
	SERVER_ABILITY_FALLBACKS.find( ( ability ) => ability.name === name )?.callback?.( input );

const getBlockSchemas = ( input: unknown ) => run( 'wpcom/get-block-schemas', input );
const getContentGuidelines = ( input: unknown ) => run( 'wpcom/get-content-guidelines', input );

const notRegistered = ( name: string ) => ( { error: 'Block type not registered', name } );

beforeEach( () => {
	vi.mocked( apiFetch ).mockReset();
} );

describe( 'wpcom/get-block-schemas fallback', () => {
	it( "returns each block's registered schema, by name", async () => {
		vi.mocked( apiFetch ).mockImplementation( async ( { path } ) => ( { path } ) );

		const result = await getBlockSchemas( { block_names: [ 'core/group' ] } );

		expect( result ).toEqual( {
			'core/group': {
				path: expect.stringMatching( /^\/wp\/v2\/block-types\/core\/group\?_fields=/ ),
			},
		} );
	} );

	it( 'reports a block the site does not register, and keeps the rest', async () => {
		vi.mocked( apiFetch )
			.mockRejectedValueOnce( { code: 'rest_block_type_invalid' } )
			.mockResolvedValueOnce( { name: 'core/group' } );

		const result = await getBlockSchemas( { block_names: [ 'core/nope', 'core/group' ] } );

		expect( result ).toEqual( {
			'core/nope': notRegistered( 'core/nope' ),
			'core/group': { name: 'core/group' },
		} );
	} );

	it( 'reports a malformed name without asking the site', async () => {
		const result = await getBlockSchemas( { block_names: [ '../users' ] } );

		expect( result ).toEqual( { '../users': notRegistered( '../users' ) } );
		expect( apiFetch ).not.toHaveBeenCalled();
	} );

	it( 'passes on any other failure', async () => {
		vi.mocked( apiFetch ).mockRejectedValueOnce( new Error( 'offline' ) );

		await expect( getBlockSchemas( { block_names: [ 'core/group' ] } ) ).rejects.toThrow(
			'offline'
		);
	} );

	it.each( [ {}, { block_names: [] }, { block_names: [ 7 ] } ] )(
		'refuses input without block names: %o',
		async ( input ) => {
			await expect( getBlockSchemas( input ) ).rejects.toThrow( 'non-empty array' );
		}
	);
} );

describe( 'wpcom/get-content-guidelines fallback', () => {
	it.each( [
		[ 'a category', { category: 'copy' }, 'guideline-copy' ],
		[ 'a block', { category: 'images', block_type: 'core/image' }, 'guideline-block-core_image' ],
	] )( 'reads the guidelines of %s from the knowledge posts', async ( _, input, slug ) => {
		vi.mocked( apiFetch ).mockResolvedValueOnce( [ { content: { raw: 'Be playful.' } } ] );

		await expect( getContentGuidelines( input ) ).resolves.toBe( 'Be playful.' );
		expect( apiFetch ).toHaveBeenCalledWith( {
			path: expect.stringContaining( `slug=${ slug }` ),
		} );
	} );

	it.each( [
		[ 'no guideline post', [] ],
		[ 'a blank guideline post', [ { content: { raw: ' \n' } } ] ],
	] )( 'returns null for %s, as on Simple', async ( _, posts ) => {
		vi.mocked( apiFetch ).mockResolvedValueOnce( posts );

		await expect( getContentGuidelines( { category: 'site' } ) ).resolves.toBeNull();
	} );

	it( 'returns null on a site without the knowledge posts', async () => {
		vi.mocked( apiFetch ).mockRejectedValueOnce( { code: 'rest_no_route' } );

		await expect( getContentGuidelines( { category: 'site' } ) ).resolves.toBeNull();
	} );

	it( 'passes on any other failure', async () => {
		vi.mocked( apiFetch ).mockRejectedValueOnce( new Error( 'offline' ) );

		await expect( getContentGuidelines( { category: 'site' } ) ).rejects.toThrow( 'offline' );
	} );

	it( 'returns null for an unknown category, without asking the site', async () => {
		await expect( getContentGuidelines( { category: 'music' } ) ).resolves.toBeNull();
		expect( apiFetch ).not.toHaveBeenCalled();
	} );
} );
