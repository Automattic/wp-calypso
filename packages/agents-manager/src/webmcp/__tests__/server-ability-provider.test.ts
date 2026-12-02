import apiFetch from '@wordpress/api-fetch';
import { onTestFinished, vi } from 'vitest';
import { SERVER_ABILITY_FALLBACKS } from '../server-ability-fallbacks';
import { withServerAbilities } from '../server-ability-provider';
import type { ToolProvider } from '../../extension-types';
import type { Ability } from '@wordpress/abilities';

vi.mock( '@wordpress/api-fetch' );

const clientAbility: Ability = {
	name: 'agents-manager/get-block-tree',
	label: 'Get block tree',
	description: 'Read the editor block tree.',
	category: 'big-sky',
	input_schema: { type: 'object', properties: {} },
	meta: { annotations: { clientRegistered: true } },
};

const serverAbility: Ability = {
	name: 'wpcom/get-block-schemas',
	label: 'Get block schemas',
	description: 'Get the block schemas for this site.',
	category: 'wpcom',
	input_schema: { type: 'object', properties: {} },
	meta: { annotations: { readonly: true, idempotent: true } },
};

describe( 'WebMCP server ability provider', () => {
	beforeEach( () => {
		vi.mocked( apiFetch ).mockReset();
	} );

	it( 'adds only allowlisted REST abilities and marks their provenance', async () => {
		vi.mocked( apiFetch ).mockResolvedValueOnce( [
			serverAbility,
			{ ...serverAbility, name: 'wpcom/delete-site' },
		] );
		const toolProvider: ToolProvider = {
			getAbilities: vi.fn( async () => [ clientAbility ] ),
			executeAbility: vi.fn(),
		};

		const abilities = await withServerAbilities( toolProvider ).getAbilities();

		expect( abilities.slice( 0, 2 ) ).toEqual( [
			clientAbility,
			{
				...serverAbility,
				meta: {
					...serverAbility.meta,
					annotations: {
						...serverAbility.meta?.annotations,
						serverRegistered: true,
					},
				},
			},
		] );
		expect( abilities.map( ( ability ) => ability.name ) ).not.toContain( 'wpcom/delete-site' );
		expect( apiFetch ).toHaveBeenCalledWith( {
			path: expect.stringContaining( 'webmcp=1' ),
		} );
	} );

	it( 'prefers the REST definition when the provider already advertises the ability', async () => {
		vi.mocked( apiFetch ).mockResolvedValueOnce( [ serverAbility ] );
		const toolProvider: ToolProvider = {
			getAbilities: vi.fn( async () => [
				clientAbility,
				{
					...serverAbility,
					meta: { annotations: { readonly: true } },
				},
			] ),
			executeAbility: vi.fn(),
		};

		const abilities = await withServerAbilities( toolProvider ).getAbilities();

		expect( abilities.filter( ( ability ) => ability.name === serverAbility.name ) ).toHaveLength(
			1
		);
		expect( abilities.find( ( ability ) => ability.name === serverAbility.name ) ).toEqual(
			expect.objectContaining( {
				meta: expect.objectContaining( {
					annotations: expect.objectContaining( { serverRegistered: true } ),
				} ),
			} )
		);
	} );

	it( 'executes server abilities through the read-only REST route', async () => {
		vi.mocked( apiFetch )
			.mockResolvedValueOnce( [ serverAbility ] )
			.mockResolvedValueOnce( { blocks: [] } );
		const toolProvider: ToolProvider = {
			getAbilities: vi.fn( async () => [ clientAbility ] ),
			executeAbility: vi.fn(),
		};
		const provider = withServerAbilities( toolProvider );

		await expect(
			provider.executeAbility( 'wpcom/get-block-schemas', { fields: 'summary' } )
		).resolves.toEqual( { blocks: [] } );
		expect( apiFetch ).toHaveBeenLastCalledWith( {
			method: 'GET',
			path: expect.stringMatching( /wp-abilities\/v1\/abilities\/wpcom\/get-block-schemas\/run/ ),
		} );
		expect( toolProvider.executeAbility ).not.toHaveBeenCalled();
	} );

	// Atomic sites don't serve the `wpcom/` tools.
	it( 'adds a fallback for each server tool the site does not serve, after its own', async () => {
		vi.mocked( apiFetch ).mockResolvedValueOnce( [ serverAbility ] );
		const toolProvider: ToolProvider = {
			getAbilities: vi.fn( async () => [] ),
			executeAbility: vi.fn(),
		};

		const abilities = await withServerAbilities( toolProvider ).getAbilities();

		expect( abilities.map( ( ability ) => ability.name ) ).toEqual( [
			'wpcom/get-block-schemas',
			'wpcom/get-content-guidelines',
		] );
		expect( abilities[ 0 ].callback ).toBeUndefined();
		expect( abilities[ 1 ] ).toEqual(
			expect.objectContaining( {
				callback: expect.any( Function ),
				meta: expect.objectContaining( {
					annotations: expect.objectContaining( { serverRegistered: true, readonly: true } ),
				} ),
			} )
		);
	} );

	it( 'runs a fallback in the browser, not through the REST route', async () => {
		const fallback = SERVER_ABILITY_FALLBACKS.find(
			( ability ) => ability.name === 'wpcom/get-content-guidelines'
		);
		const callback = vi.spyOn( fallback!, 'callback' ).mockResolvedValue( 'Be playful.' );
		onTestFinished( () => callback.mockRestore() );
		vi.mocked( apiFetch ).mockResolvedValueOnce( [] );
		const toolProvider: ToolProvider = {
			getAbilities: vi.fn( async () => [] ),
			executeAbility: vi.fn(),
		};
		const input = { category: 'copy' };

		await expect(
			withServerAbilities( toolProvider ).executeAbility( 'wpcom/get-content-guidelines', input )
		).resolves.toBe( 'Be playful.' );
		expect( callback ).toHaveBeenCalledWith( input );
		expect( apiFetch ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'keeps client ability execution on the existing provider', async () => {
		vi.mocked( apiFetch ).mockResolvedValueOnce( [ serverAbility ] );
		const toolProvider: ToolProvider = {
			getAbilities: vi.fn( async () => [ clientAbility ] ),
			executeAbility: vi.fn( async () => ( { ok: true } ) ),
		};
		const provider = withServerAbilities( toolProvider );

		await expect( provider.executeAbility( clientAbility.name, {} ) ).resolves.toEqual( {
			ok: true,
		} );
		expect( toolProvider.executeAbility ).toHaveBeenCalledWith( clientAbility.name, {} );
	} );

	it( 'keeps client abilities available when the REST request fails', async () => {
		vi.mocked( apiFetch ).mockRejectedValueOnce( new Error( 'Request failed' ) );
		// eslint-disable-next-line no-console
		const warn = vi.spyOn( console, 'warn' ).mockImplementation( () => {} );
		const toolProvider: ToolProvider = {
			getAbilities: vi.fn( async () => [ clientAbility ] ),
			executeAbility: vi.fn(),
		};

		await expect( withServerAbilities( toolProvider ).getAbilities() ).resolves.toEqual( [
			clientAbility,
		] );
		expect( warn ).toHaveBeenCalledWith(
			'[AgentsManager] Failed to load WebMCP server abilities:',
			expect.any( Error )
		);
	} );
} );
