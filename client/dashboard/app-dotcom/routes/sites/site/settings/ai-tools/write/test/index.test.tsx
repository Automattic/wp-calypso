/**
 * @vitest-environment jsdom
 */

import { siteAbilitiesQuery, siteBySlugQuery, userSettingsQuery } from '@automattic/api-queries';
import '@testing-library/jest-dom';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import SiteSettingsAIToolsWriteScreen from '..';
import { render, queryClient } from '../../../../../../../../test-utils';
import type { Site, UserSettings } from '@automattic/api-core';

const JETPACK_SITE = {
	ID: 789,
	slug: 'remote-jetpack.example.com',
	name: 'Remote Jetpack',
	jetpack: true,
} as unknown as Site;

const writeTool = ( title: string ) => ( {
	enabled: false,
	readonly: false,
	visible: true,
	title,
	description: title,
	group: 'content-authoring',
} );

// An account with every tool off, on a site with nothing saved.
function seedReadOnlyAccount( sites: unknown[] = [], groupIntents?: Record< string, boolean > ) {
	queryClient.setQueryData( siteBySlugQuery( JETPACK_SITE.slug ).queryKey, JETPACK_SITE );
	queryClient.setQueryData( userSettingsQuery().queryKey, {
		mcp_abilities: {
			account: {
				'wpcom-mcp/posts-create': writeTool( 'Create posts' ),
				'wpcom-mcp/pages-create': writeTool( 'Create pages' ),
				'wpcom-mcp/posts-list': { ...writeTool( 'List posts' ), readonly: true },
			},
			site_level_enabled_default: true,
			groups: [
				{
					name: 'content-authoring',
					label: 'Content Authoring',
					description: 'Create and manage content.',
					order: 1,
				},
			],
			sites,
			...( groupIntents && { group_intents: groupIntents } ),
		},
	} as unknown as UserSettings );
	queryClient.setQueryData( siteAbilitiesQuery( JETPACK_SITE.ID, 'en_US' ).queryKey, [
		{ name: 'jetpack-forms/update-form', label: 'Update form', meta: { annotations: {} } },
	] );
}

beforeEach( () => {
	queryClient.setDefaultOptions( {
		queries: {
			retry: false,
			refetchOnMount: false,
			refetchOnWindowFocus: false,
			staleTime: Infinity,
		},
		mutations: { retry: false },
	} );
	nock( 'https://public-api.wordpress.com' )
		.persist()
		.get( '/rest/v1.2/read/teams' )
		.query( true )
		.reply( 200, { number: 0, teams: [] } );
} );

describe( '<SiteSettingsAIToolsWriteScreen>', () => {
	test( 'shows every switch off for a Read-only account on a site with nothing saved', () => {
		seedReadOnlyAccount();
		render( <SiteSettingsAIToolsWriteScreen siteSlug={ JETPACK_SITE.slug } />, { queryClient } );

		expect( screen.getByRole( 'checkbox', { name: 'Enable all' } ) ).not.toBeChecked();
		// The WordPress.com group, then the site-published group.
		expect(
			screen.getAllByText( /^\(\d+ of \d+ enabled\)$/ ).map( ( count ) => count.textContent )
		).toEqual( [ '(0 of 2 enabled)', '(0 of 1 enabled)' ] );
	} );

	test.each( [
		{ writeIntent: undefined, count: '(1 of 1 enabled)' },
		{ writeIntent: false, count: '(0 of 1 enabled)' },
	] )(
		'unsaved site-published abilities on a site with every write tool saved on are on unless the account turned Write off (write: $writeIntent)',
		( { writeIntent, count } ) => {
			seedReadOnlyAccount(
				[
					{
						blog_id: JETPACK_SITE.ID,
						abilities: { 'wpcom-mcp/posts-create': true, 'wpcom-mcp/pages-create': true },
					},
				],
				writeIntent === undefined ? undefined : { write: writeIntent }
			);
			render( <SiteSettingsAIToolsWriteScreen siteSlug={ JETPACK_SITE.slug } />, { queryClient } );

			const counts = screen.getAllByText( /^\(\d+ of \d+ enabled\)$/ );
			expect( counts[ 1 ].textContent ).toBe( count );
		}
	);

	test( 'the first tool switched on saves only that tool', async () => {
		const user = userEvent.setup();
		seedReadOnlyAccount();
		render( <SiteSettingsAIToolsWriteScreen siteSlug={ JETPACK_SITE.slug } />, { queryClient } );

		const saveScope = nock( 'https://public-api.wordpress.com' )
			.post( '/rest/v1.1/me/settings', {
				mcp_abilities: {
					sites: [
						{
							blog_id: JETPACK_SITE.ID,
							abilities: { 'wpcom-mcp/posts-create': true },
						},
					],
				},
			} )
			.reply( 200, {} );
		await user.click( screen.getAllByRole( 'button', { name: 'Show operations' } )[ 0 ] );
		await user.click( screen.getByRole( 'checkbox', { name: 'Create posts' } ) );

		await waitFor( () => expect( saveScope.isDone() ).toBe( true ) );
	} );

	test( 'the first save on a site with MCP switched on also saves the read tools the site grants', async () => {
		const user = userEvent.setup();
		seedReadOnlyAccount( [ { blog_id: JETPACK_SITE.ID, site_level_enabled: true } ] );
		render( <SiteSettingsAIToolsWriteScreen siteSlug={ JETPACK_SITE.slug } />, { queryClient } );

		const saveScope = nock( 'https://public-api.wordpress.com' )
			.post( '/rest/v1.1/me/settings', {
				mcp_abilities: {
					sites: [
						{
							blog_id: JETPACK_SITE.ID,
							abilities: { 'wpcom-mcp/posts-list': true, 'wpcom-mcp/posts-create': true },
						},
					],
				},
			} )
			.reply( 200, {} );
		await user.click( screen.getAllByRole( 'button', { name: 'Show operations' } )[ 0 ] );
		await user.click( screen.getByRole( 'checkbox', { name: 'Create posts' } ) );

		await waitFor( () => expect( saveScope.isDone() ).toBe( true ) );
	} );
} );
