/**
 * @vitest-environment jsdom
 */

import config from '@automattic/calypso-config';
import '@testing-library/jest-dom';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { render, queryClient } from '../../../../../../test-utils';
import AgentsPermissionsScreen from '../index';
import type { UserSettings } from '@automattic/api-core';

function seed( enabled: boolean, preferences = {} ) {
	nock( 'https://public-api.wordpress.com' )
		.get( '/rest/v1.1/me/preferences' )
		.reply( 200, { calypso_preferences: preferences } )
		.get( '/rest/v1.2/read/teams' )
		.reply( 200, { number: 0, teams: [ { slug: 'a8c' } ] } )
		.get( '/rest/v1.1/me/settings' )
		.query( true )
		.reply( 200, {
			mcp_abilities: {
				account: {
					'wpcom-mcp/posts-list': {
						enabled,
						readonly: true,
						visible: true,
						title: 'List posts',
						description: 'List posts on your sites.',
					},
					'wpcom-mcp/subscribers-list': {
						enabled,
						readonly: true,
						visible: true,
						requires_opt_in: true,
						title: 'List subscribers',
						description: 'List the subscribers of your sites.',
					},
				},
				groups: [],
			},
		} );
}

beforeEach( () => {
	vi.spyOn( config, 'isEnabled' ).mockReturnValue( true );
	queryClient.setDefaultOptions( {
		queries: {
			retry: false,
			refetchOnMount: false,
			refetchOnWindowFocus: false,
			staleTime: Infinity,
		},
		mutations: { retry: false },
	} );
} );

afterEach( () => {
	vi.restoreAllMocks();
} );

describe( '<AgentsPermissionsScreen>', () => {
	test.each( [
		[ 'on leaves an opt-in tool alone', false, { 'wpcom-mcp/posts-list': true } ],
		[
			'off includes an opt-in tool',
			true,
			{ 'wpcom-mcp/posts-list': false, 'wpcom-mcp/subscribers-list': false },
		],
	] )( 'turning MCP access %s', async ( _label, initiallyEnabled, account ) => {
		const user = userEvent.setup();
		seed( initiallyEnabled );
		render( <AgentsPermissionsScreen />, { queryClient } );

		let body: { mcp_abilities: { account: unknown } } | undefined;
		const saveScope = nock( 'https://public-api.wordpress.com' )
			.post( '/rest/v1.1/me/settings' )
			.reply( 200, async ( request: Request ) => {
				body = await request.json();
				return {};
			} );

		await user.click( screen.getByRole( 'checkbox', { name: 'Allow connected agents' } ) );

		await waitFor( () => {
			expect( saveScope.isDone() ).toBe( true );
		} );
		expect( body?.mcp_abilities.account ).toEqual( account );
	} );

	test.each( [
		[ 'off', {}, true ],
		[ 'on', { 'agents-manager-webmcp-disabled': true }, false ],
	] )( 'turning site tools %s saves the preference', async ( _label, preferences, disabled ) => {
		const user = userEvent.setup();
		seed( true, preferences );
		await renderLoaded( <PreferencesMcpScreen />, { queryClient } );

		let body: { calypso_preferences: unknown } | undefined;
		const saveScope = nock( 'https://public-api.wordpress.com' )
			.post( '/rest/v1.1/me/preferences' )
			.reply( 200, async ( request: Request ) => {
				body = await request.json();
				return { calypso_preferences: { 'agents-manager-webmcp-disabled': disabled } };
			} );

		const toggle = screen.getByRole( 'checkbox', { name: 'Enable site tools for AI agents' } );
		await user.click( toggle );

		await waitFor( () => {
			expect( saveScope.isDone() ).toBe( true );
		} );
		expect( body?.calypso_preferences ).toEqual( { 'agents-manager-webmcp-disabled': disabled } );
		await waitFor( () => {
			expect( toggle ).toHaveProperty( 'checked', ! disabled );
		} );
	} );
} );
