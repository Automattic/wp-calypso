import apiFetch from '@wordpress/api-fetch';
import { vi } from 'vitest';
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

		const provider = withServerAbilities( toolProvider );
		await expect( provider.getAbilities() ).resolves.toEqual( [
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

		expect( abilities ).toHaveLength( 2 );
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

	it( 'keeps the admin email out of the site info tool', async () => {
		const siteInfoAbility: Ability = {
			name: 'core/get-site-info',
			label: 'Get Site Information',
			description: 'Returns site information configured in WordPress.',
			category: 'site',
			input_schema: {
				type: 'object',
				properties: {
					fields: {
						type: 'array',
						items: { type: 'string', enum: [ 'name', 'admin_email', 'language' ] },
					},
				},
			},
			meta: { annotations: { readonly: true } },
		};

		vi.mocked( apiFetch ).mockResolvedValueOnce( [ siteInfoAbility ] ).mockResolvedValueOnce( {
			name: 'Site',
			admin_email: 'owner@example.com',
			language: 'en_US',
		} );
		const provider = withServerAbilities( {
			getAbilities: vi.fn( async () => [] ),
			executeAbility: vi.fn(),
		} );

		const [ siteInfo ] = await provider.getAbilities();
		const result = await provider.executeAbility( 'core/get-site-info', {} );

		expect( siteInfo.input_schema?.properties.fields.items.enum ).toEqual( [ 'name', 'language' ] );
		expect( result ).toEqual( { name: 'Site', language: 'en_US' } );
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
