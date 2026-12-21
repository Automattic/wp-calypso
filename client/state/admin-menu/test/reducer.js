import deepFreeze from 'deep-freeze';
import { vi } from 'vitest';
import { ADMIN_MENU_RECEIVE, ADMIN_MENU_REQUEST } from 'calypso/state/action-types';
import { serialize, deserialize } from 'calypso/state/utils';
import {
	groupsBySite as groupsBySiteReducer,
	menus as menusReducer,
	requesting as requestingReducer,
} from '../reducer';
import menuFixture from './fixture/menu-fixture';

const groupsFixture = [
	{
		id: 'plugins',
		label: 'My Plugins',
		default_expanded: false,
		signal: { attention: true, count: 3 },
	},
];

describe( 'reducer', () => {
	describe( 'menus reducer', () => {
		test( 'returns default state when no arguments provided', () => {
			const defaultState = deepFreeze( {} );
			expect( menusReducer( undefined, {} ) ).toEqual( defaultState );
		} );

		test( 'adds menu to state keyed by provided siteId', () => {
			const action = {
				type: ADMIN_MENU_RECEIVE,
				siteId: 123456,
				menu: menuFixture,
			};
			const initialState = deepFreeze( {} );

			expect( menusReducer( initialState, action ) ).toEqual( {
				123456: menuFixture,
			} );
		} );

		test( 'updates menu when there already is a menu', () => {
			const originalMenu = [
				{
					icon: 'dashicons-feedback',
					slug: 'the-original-menu-item',
					title: 'The Original Menu Item',
					type: 'menu-item',
					url: 'https://examplewebsite.wordpress.com/wp-admin/admin.php?page=original',
				},
			];

			const newMenu = menuFixture;

			// Populate initial state with a different menu from
			// the one we will be replacing it with.
			const initialState = deepFreeze( {
				123456: originalMenu,
			} );

			const action = {
				type: ADMIN_MENU_RECEIVE,
				siteId: 123456,
				menu: newMenu,
			};

			// Check the menu updates to reflect the new menu.
			expect( menusReducer( initialState, action ) ).toEqual( {
				123456: newMenu,
			} );
		} );

		describe( 'persistence', () => {
			test( 'correctly serializes state for persistence', () => {
				const initialState = deepFreeze( {
					123456: menuFixture,
				} );

				const serializationResult = serialize( menusReducer, initialState ).root();

				expect( serializationResult ).toEqual( {
					123456: menuFixture,
				} );
			} );

			test( 'correctly loads valid persisted state', () => {
				const stateToDeserialize = deepFreeze( {
					123456: menuFixture,
				} );

				expect( deserialize( menusReducer, stateToDeserialize ) ).toEqual( {
					123456: menuFixture,
				} );
			} );

			test.each( [
				{
					12345: [
						{
							title: 'Menu Item',
						},
					],
				},
				{
					12345: [
						{
							title: 'Menu Item',
							type: 'menu-item',
							children: [
								{
									title: 'Child Menu',
									type: 'sub-menu-item',
								},
							],
						},
					],
				},
				[
					{
						title: 'Hello world',
					},
				],
				{
					12345: [
						{
							title: 'Menu Item',
							type: 'menu-item',
							HREF: 'javascript:alert(1)',
						},
					],
				},
				{
					12345: [
						{
							title: 'Menu Item',
							type: 'menu-item',
							children: [
								{
									title: 'Child Menu',
									type: 'submenu-item',
									parent: 'menu-item',
									link: 'https://example.com',
								},
							],
						},
					],
				},
			] )(
				'loads default state when persisted state fails schema validation',
				( persistedState ) => {
					// Disable console here as `isValidStateWithSchema` util emits logs.
					// see: https://github.com/Automattic/wp-calypso/blob/02c3a452881ff89fce240c09d16874c0c4e4d429/client/state/utils/schema-utils.js#L14
					vi.spyOn( console, 'warn' ).mockImplementation( () => {} );

					// This is the state that will be returned for the `deserialize` call
					// if the persisted state fails schema validation
					const defaultReducerState = deepFreeze( {} );

					// This is the state to be validated against the schema.
					const stateToDeserialize = deepFreeze( persistedState );

					const state = deserialize( menusReducer, stateToDeserialize );
					expect( state ).toEqual( defaultReducerState );
				}
			);
		} );
	} );

	describe( 'groupsBySite reducer', () => {
		test( 'returns default state when no arguments provided', () => {
			expect( groupsBySiteReducer( undefined, {} ) ).toEqual( {} );
		} );

		test( 'adds groups to state keyed by provided siteId', () => {
			const action = {
				type: ADMIN_MENU_RECEIVE,
				siteId: 123456,
				menu: menuFixture,
				groups: groupsFixture,
			};
			const initialState = deepFreeze( {} );

			expect( groupsBySiteReducer( initialState, action ) ).toEqual( {
				123456: groupsFixture,
			} );
		} );

		test( 'clears groups when a legacy flat response is received', () => {
			const initialState = deepFreeze( {
				123456: groupsFixture,
			} );
			const action = {
				type: ADMIN_MENU_RECEIVE,
				siteId: 123456,
				menu: menuFixture,
			};

			expect( groupsBySiteReducer( initialState, action ) ).toEqual( {} );
		} );
	} );

	describe( 'requesting reducer', () => {
		test( 'returns default state when no action provided', () => {
			expect( requestingReducer( undefined, {} ) ).toBe( false );
		} );

		test( 'returns true for ADMIN_MENU_REQUEST action', () => {
			const initialState = deepFreeze( false );
			expect(
				requestingReducer( initialState, {
					type: ADMIN_MENU_REQUEST,
				} )
			).toBe( true );
		} );

		test( 'resets to false for ADMIN_MENU_RECEIVE action', () => {
			const initialState = deepFreeze( true );
			expect(
				requestingReducer( initialState, {
					type: ADMIN_MENU_RECEIVE,
				} )
			).toBe( false );
		} );

		test.each( [ false, true ] )( 'ignores invalid action types', ( theInitialStateBool ) => {
			const initialState = deepFreeze( theInitialStateBool );
			expect(
				requestingReducer( initialState, {
					type: 'A_FAKE_ACTION_SHOULD_BE_IGNORED',
				} )
			).toBe( theInitialStateBool );
		} );
	} );
} );
