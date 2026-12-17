/**
 * @vitest-environment jsdom
 */

import { vi } from 'vitest';
import { addQueryArgs } from 'calypso/lib/url';
import { requestAdminMenu, receiveAdminMenu } from 'calypso/state/admin-menu/actions';
import { http } from 'calypso/state/data-layer/wpcom-http/actions';
import { requestFetchAdminMenu, handleSuccess } from '../';

describe( 'requestFetchAdminMenu', () => {
	test( 'should create the correct http request action', () => {
		const action = requestAdminMenu( 73738 );
		const output = requestFetchAdminMenu( action );
		expect( output ).toEqual(
			http(
				{
					method: 'GET',
					path: '/sites/73738/admin-menu/?_locale=user',
					apiNamespace: 'wpcom/v2',
				},
				action
			)
		);
	} );
} );

describe( 'handlers', () => {
	const getState = () => ( {
		sites: {
			items: { 73738: { options: { admin_url: 'https://example.wordpress.com/wp-admin' } } },
		},
	} );

	test( 'should create correct success action on fetch success', () => {
		const dispatch = vi.fn();
		const menuData = {};
		const action = receiveAdminMenu( 73738, menuData );
		handleSuccess( { siteId: 73738 }, menuData )( dispatch, getState );
		expect( dispatch ).toHaveBeenCalledTimes( 1 );
		expect( dispatch ).toHaveBeenCalledWith( expect.objectContaining( action ) );
	} );

	test( 'should keep dashboard URLs and pin them', () => {
		const dispatch = vi.fn();
		const menu = [
			{
				slug: 'hosting',
				title: 'Hosting',
				type: 'menu-item',
				url: 'https://my.wordpress.com/sites/example.wordpress.com',
			},
			{
				slug: 'lookalike',
				title: 'Lookalike',
				type: 'menu-item',
				url: 'https://my.wordpress.com.example.com/sites/example.wordpress.com',
			},
		];

		handleSuccess( { siteId: 73738 }, menu )( dispatch, getState );

		const [ hosting, lookalike ] = dispatch.mock.calls[ 0 ][ 0 ].menu;
		expect( hosting ).toMatchObject( {
			url: 'https://my.wordpress.com/sites/example.wordpress.com',
			group_id: null,
			reassignable: false,
		} );
		expect( lookalike.url ).toBe( '' );
	} );

	test( 'should sanitize menu URLs', () => {
		const dispatch = vi.fn();
		const unsafeMenu = [
			{
				icon: 'dashicons-warning',
				slug: 'my-custom-menu',
				title: 'Click here',
				type: 'menu-item',
				url: 'javascript:alert("hello")',
				children: [
					{
						parent: 'my-custom-menu',
						slug: 'my-custom-menu-2',
						title: 'Or here',
						type: 'submenu-item',
						url: 'http://example.com',
					},
				],
			},
			{
				icon: 'dashicons-default',
				slug: 'my-custom-menu-3',
				title: 'Home',
				type: 'menu-item',
				url: '/home',
				children: [
					{
						parent: 'my-custom-menu-3',
						slug: 'my-custom-menu-3',
						title: 'Settings',
						type: 'submenu-item',
						url: 'https://example.wordpress.com/wp-admin/settings.php',
					},
					{
						parent: 'my-custom-menu-4',
						slug: 'my-custom-menu-4',
						title: 'Malicious Child',
						type: 'submenu-item',
						url: 'javascript:alert("not good")',
					},
				],
			},
		];
		const sanitizedMenu = [ ...unsafeMenu ];
		sanitizedMenu[ 0 ].url = '';
		sanitizedMenu[ 0 ].children[ 0 ].url = '';
		sanitizedMenu[ 1 ].children[ 0 ].url = addQueryArgs(
			{
				return: document.location.href,
			},
			sanitizedMenu[ 1 ].children[ 0 ].url
		);
		sanitizedMenu[ 1 ].children[ 1 ].url = '';
		const action = receiveAdminMenu( 73738, sanitizedMenu );

		handleSuccess( { siteId: 73738 }, unsafeMenu )( dispatch, getState );

		expect( dispatch ).toHaveBeenCalledTimes( 1 );
		expect( dispatch ).toHaveBeenCalledWith( expect.objectContaining( action ) );
	} );

	test( 'should drop menu item fields the sidebar does not use', () => {
		const dispatch = vi.fn();
		const unexpectedFields = {
			HREF: 'javascript:alert(document.domain)',
			link: 'https://evil.example/',
			style: { color: 'red' },
			onClick: 'alert(1)',
			dangerouslySetInnerHTML: { __html: '<img src=x onerror=alert(1)>' },
		};
		const menu = [
			{
				...unexpectedFields,
				icon: 'dashicons-admin-post',
				slug: 'posts',
				title: 'Posts',
				type: 'menu-item',
				url: '/posts/example.wordpress.com',
				count: 2,
				badge: 'New',
				inlineText: 'Premium',
				inlineIcon: 'dashicons-star-filled',
				itemId: 'core:core:-:edit.php',
				source: 'core',
				default_weight: 5,
				reassignable: true,
				group_id: null,
				signal: {
					...unexpectedFields,
					count: 2,
					numeric_badge: null,
					badge: null,
					inline_text: null,
					inline_icon: null,
					attention: true,
				},
				children: [
					{
						...unexpectedFields,
						parent: 'posts',
						slug: 'all-posts',
						title: 'All Posts',
						type: 'submenu-item',
						url: '/posts/example.wordpress.com',
						children: [ { slug: 'grandchild', type: 'submenu-item' } ],
					},
				],
			},
		];

		handleSuccess( { siteId: 73738 }, menu )( dispatch, getState );

		const [ posts ] = dispatch.mock.calls[ 0 ][ 0 ].menu;
		expect( posts ).toEqual( {
			icon: 'dashicons-admin-post',
			slug: 'posts',
			title: 'Posts',
			type: 'menu-item',
			url: '/posts/example.wordpress.com',
			count: 2,
			badge: 'New',
			inlineText: 'Premium',
			inlineIcon: 'dashicons-star-filled',
			itemId: 'core:core:-:edit.php',
			source: 'core',
			default_weight: 5,
			reassignable: true,
			group_id: null,
			signal: {
				count: 2,
				numeric_badge: null,
				badge: null,
				inline_text: null,
				inline_icon: null,
				attention: true,
			},
			children: [
				{
					parent: 'posts',
					slug: 'all-posts',
					title: 'All Posts',
					type: 'submenu-item',
					url: '/posts/example.wordpress.com',
				},
			],
		} );
	} );

	test( 'should drop menu item fields with unexpected types', () => {
		const dispatch = vi.fn();
		const menu = [
			{
				slug: 'posts',
				title: { $$typeof: 'react.element' },
				type: 'menu-item',
				url: [ '/posts/example.wordpress.com' ],
				count: '2',
				reassignable: 'true',
				signal: [ 'attention' ],
				children: 'not-an-array',
			},
			'not-an-item',
		];

		handleSuccess( { siteId: 73738 }, menu )( dispatch, getState );

		expect( dispatch.mock.calls[ 0 ][ 0 ].menu ).toEqual( [
			{ slug: 'posts', type: 'menu-item', url: '' },
			null,
		] );
	} );

	test( 'should normalize WordPress.com admin shell links', () => {
		const dispatch = vi.fn();
		const menu = [
			{
				icon: 'dashicons-admin-home',
				slug: 'httpswordpress-comhomeexample-wordpress-com',
				title: 'My Home',
				type: 'menu-item',
				url: '/home/example.wordpress.com',
				group_id: 'plugins',
				itemId: 'plugin:unknown:-:https://wordpress.com/home/example.wordpress.com',
				reassignable: true,
			},
			{
				icon: 'dashicons-admin-plugins',
				slug: 'jetpack',
				title: 'Jetpack',
				type: 'menu-item',
				url: 'https://example.wordpress.com/wp-admin/admin.php?page=jetpack',
				group_id: 'plugins',
				itemId: 'plugin:unknown:-:jetpack',
				reassignable: true,
			},
		];

		handleSuccess( { siteId: 73738 }, { menu, groups: [] } )( dispatch, getState );

		expect( dispatch ).toHaveBeenCalledWith(
			expect.objectContaining(
				receiveAdminMenu(
					73738,
					[
						expect.objectContaining( {
							title: 'My Home',
							group_id: null,
							reassignable: false,
						} ),
						expect.objectContaining( {
							title: 'Jetpack',
							group_id: 'plugins',
							reassignable: true,
						} ),
					],
					[]
				)
			)
		);
	} );
} );
