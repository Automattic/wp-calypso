import {
	registerAbility,
	registerAbilityCategory,
	unregisterAbility,
	unregisterAbilityCategory,
} from '@wordpress/abilities';
import { createReduxStore, dispatch, register } from '@wordpress/data';
import { onTestFinished, vi } from 'vitest';
import { subscribeToRegistryAbilities, withRegistryAbilities } from '../registry-ability-provider';
import type { ToolProvider } from '../../extension-types';
import type { Ability } from '@wordpress/abilities';

const CATEGORY = 'webmcp-test';

const createAbility = ( name: string, callback = vi.fn() ): Ability => ( {
	name,
	label: name,
	description: `Description for ${ name }`,
	category: CATEGORY,
	callback,
} );

describe( 'withRegistryAbilities', () => {
	const registryCallback = vi.fn().mockResolvedValue( 'from registry' );
	const providerAbility = createAbility( 'test/shared' );
	const toolProvider: ToolProvider = {
		getAbilities: vi.fn().mockResolvedValue( [ providerAbility ] ),
		executeAbility: vi.fn().mockResolvedValue( 'from provider' ),
	};

	beforeEach( () => {
		registerAbilityCategory( CATEGORY, { label: 'Test', description: 'Test abilities' } );
		registerAbility( createAbility( 'test/shared', registryCallback ) );
		registerAbility( createAbility( 'test/registry-only', registryCallback ) );
	} );

	afterEach( () => {
		unregisterAbility( 'test/shared' );
		unregisterAbility( 'test/registry-only' );
		unregisterAbilityCategory( CATEGORY );
		vi.clearAllMocks();
	} );

	it( 'adds registry abilities and keeps the provider ability on a name clash', async () => {
		const abilities = await withRegistryAbilities( toolProvider ).getAbilities();

		expect( abilities.map( ( ability ) => ability.name ) ).toEqual( [
			'test/shared',
			'test/registry-only',
		] );
		expect( abilities[ 0 ] ).toBe( providerAbility );
	} );

	it( 'runs a provider ability through the provider and the rest through the registry', async () => {
		const provider = withRegistryAbilities( toolProvider );

		await expect( provider.executeAbility( 'test/shared', {} ) ).resolves.toBe( 'from provider' );
		await expect( provider.executeAbility( 'test/registry-only', {} ) ).resolves.toBe(
			'from registry'
		);
		expect( registryCallback ).toHaveBeenCalledTimes( 1 );
	} );

	describe( "with WordPress's own abilities registry", () => {
		const createChangingStore = ( name: string ) =>
			createReduxStore( name, {
				reducer: ( state: number = 0, action: { type: string } ) =>
					action.type === 'CHANGE' ? state + 1 : state,
				actions: { change: () => ( { type: 'CHANGE' } ) },
				selectors: { getChanges: ( state: number ) => state },
			} );

		const wordPressStore = createChangingStore( 'webmcp-test/wordpress-abilities' );
		const otherStore = createChangingStore( 'webmcp-test/other' );
		const wordPressAbilitiesApi = {
			getAbilities: vi
				.fn()
				.mockResolvedValue( [
					createAbility( 'test/shared' ),
					createAbility( 'test/registry-only' ),
					createAbility( 'test/wordpress-only' ),
				] ),
			executeAbility: vi.fn().mockResolvedValue( 'from WordPress' ),
			store: wordPressStore,
		};

		beforeAll( () => {
			register( wordPressStore );
			register( otherStore );
		} );

		beforeEach( () => {
			vi.stubGlobal( 'wp', { abilities: wordPressAbilitiesApi } );
		} );

		afterEach( () => {
			vi.unstubAllGlobals();
		} );

		it( 'adds its abilities, keeping the provider and then the bundled one on a name clash', async () => {
			const abilities = await withRegistryAbilities( toolProvider ).getAbilities();

			expect( abilities.map( ( ability ) => ability.name ) ).toEqual( [
				'test/shared',
				'test/registry-only',
				'test/wordpress-only',
			] );
			expect( abilities[ 0 ] ).toBe( providerAbility );
			expect( abilities[ 1 ].callback ).toBe( registryCallback );
		} );

		it( "runs an ability only WordPress's registry has through that registry", async () => {
			const provider = withRegistryAbilities( toolProvider );

			await expect( provider.executeAbility( 'test/wordpress-only', {} ) ).resolves.toBe(
				'from WordPress'
			);
			await expect( provider.executeAbility( 'test/registry-only', {} ) ).resolves.toBe(
				'from registry'
			);
			expect( wordPressAbilitiesApi.executeAbility ).toHaveBeenCalledExactlyOnceWith(
				'test/wordpress-only',
				{}
			);
		} );

		it( 'keeps the other abilities and warns once when it fails to load', async () => {
			const warn = vi.spyOn( globalThis.console, 'warn' ).mockImplementation( () => {} );
			onTestFinished( () => warn.mockRestore() );
			wordPressAbilitiesApi.getAbilities
				.mockRejectedValueOnce( new Error( 'Blocked' ) )
				.mockRejectedValueOnce( new Error( 'Blocked' ) );
			const provider = withRegistryAbilities( toolProvider );

			await provider.getAbilities();
			const abilities = await provider.getAbilities();

			expect( abilities.map( ( ability ) => ability.name ) ).toEqual( [
				'test/shared',
				'test/registry-only',
			] );
			expect( warn ).toHaveBeenCalledOnce();
		} );

		it( 'calls the listener when its store changes, until unsubscribed', () => {
			const listener = vi.fn();
			const unsubscribe = subscribeToRegistryAbilities( listener );

			dispatch( otherStore ).change();
			dispatch( wordPressStore ).change();
			unsubscribe();
			dispatch( wordPressStore ).change();

			expect( listener ).toHaveBeenCalledOnce();
		} );
	} );
} );
