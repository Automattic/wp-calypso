/**
 * @vitest-environment jsdom
 */

import { isAutomatticianQuery, userSettingsQuery } from '@automattic/api-queries';
import '@testing-library/jest-dom';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import PreferencesMcpReadScreen from '..';
import { render, queryClient } from '../../../../../../../test-utils';
import type { UserSettings } from '@automattic/api-core';

function seed( { optInPages = false } = {} ) {
	queryClient.setQueryData( userSettingsQuery().queryKey, {
		mcp_abilities: {
			account: {
				'wpcom-mcp/posts-list': {
					enabled: true,
					readonly: true,
					visible: true,
					title: 'List posts',
					description: 'List posts on your sites.',
					group: 'content-authoring',
				},
				'wpcom-mcp/pages-list': {
					enabled: false,
					readonly: true,
					visible: true,
					title: 'List pages',
					description: 'List pages on your sites.',
					group: 'content-authoring',
					requires_opt_in: optInPages,
				},
				'wpcom-mcp/post-create': {
					enabled: false,
					readonly: false,
					visible: true,
					title: 'Create post',
					description: 'Create a post on a site.',
					group: 'content-authoring',
				},
			},
			groups: [
				{
					name: 'content-authoring',
					label: 'Content Authoring',
					description: 'Create and manage content.',
					order: 1,
				},
			],
		},
	} as unknown as UserSettings );
	queryClient.setQueryData( isAutomatticianQuery().queryKey, {
		number: 0,
		teams: [ { slug: 'a8c' } ],
	} );
}

function mockClipboard() {
	const writeText = vi.fn().mockResolvedValue( undefined );
	Object.defineProperty( window.navigator, 'clipboard', {
		value: { writeText },
		configurable: true,
	} );
	return writeText;
}

// jsdom doesn't implement scrollIntoView, so define it for the test and
// remove it again afterwards.
function mockScrollIntoView() {
	const scrollIntoView = vi.fn();
	Object.defineProperty( Element.prototype, 'scrollIntoView', {
		value: scrollIntoView,
		configurable: true,
		writable: true,
	} );
	return scrollIntoView;
}

afterEach( () => {
	delete ( Element.prototype as Partial< Element > ).scrollIntoView;
} );

beforeEach( () => {
	window.location.hash = '';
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

describe( '<PreferencesMcpReadScreen> group Enable all', () => {
	test( 'shows the skipped-tools note once and keeps it as the switch’s description', () => {
		seed( { optInPages: true } );
		render( <PreferencesMcpReadScreen />, { queryClient } );

		const help =
			'This switch skips 1 tool that needs separate approval. Turn it on or off by itself.';
		const [ , groupToggle ] = screen.getAllByRole( 'checkbox', { name: 'Enable all' } );
		expect( groupToggle ).toHaveAccessibleDescription( help );
		const visibleNotes = screen
			.getAllByText( help )
			.filter( ( element ) => element.closest( '[aria-hidden="true"]' ) );
		expect( visibleNotes ).toHaveLength( 1 );
	} );
} );

describe( '<PreferencesMcpReadScreen> search and anchors', () => {
	test( 'search filters tools and renders groups open', async () => {
		const user = userEvent.setup();
		seed();
		render( <PreferencesMcpReadScreen />, { queryClient } );

		expect( screen.queryByRole( 'checkbox', { name: 'List pages' } ) ).not.toBeInTheDocument();

		await user.type( screen.getByRole( 'searchbox' ), 'pages' );

		expect( await screen.findByRole( 'checkbox', { name: 'List pages' } ) ).toBeVisible();
		expect( screen.queryByRole( 'checkbox', { name: 'List posts' } ) ).not.toBeInTheDocument();
	} );

	test( 'a tool anchor opens its group and keeps the other tools visible', () => {
		window.location.hash = '#wpcom-mcp/pages-list';
		seed();
		render( <PreferencesMcpReadScreen />, { queryClient } );

		expect( screen.getByRole( 'searchbox' ) ).toHaveValue( '' );
		expect( screen.getByRole( 'checkbox', { name: 'List pages' } ) ).toBeVisible();
		expect( screen.getByRole( 'checkbox', { name: 'List posts' } ) ).toBeVisible();
		expect( document.getElementById( 'wpcom-mcp/pages-list' ) ).not.toBeNull();
	} );

	test( 'a tool anchor in a collapsed group scrolls to that tool once it renders', () => {
		const scrollIntoView = mockScrollIntoView();
		window.location.hash = '#wpcom-mcp/pages-list';
		seed();
		render( <PreferencesMcpReadScreen />, { queryClient } );

		expect( scrollIntoView ).toHaveBeenCalledTimes( 1 );
		expect( scrollIntoView.mock.contexts[ 0 ] ).toBe(
			document.getElementById( 'wpcom-mcp/pages-list' )
		);
	} );

	test( 'a tool anchor focuses the linked tool, and Tab moves to its toggle', async () => {
		const user = userEvent.setup();
		mockScrollIntoView();
		window.location.hash = '#wpcom-mcp/pages-list';
		seed();
		render( <PreferencesMcpReadScreen />, { queryClient } );

		expect( document.getElementById( 'wpcom-mcp/pages-list' ) ).toHaveFocus();

		await user.tab();

		expect( screen.getByRole( 'checkbox', { name: 'List pages' } ) ).toHaveFocus();

		await user.click( screen.getByText( 'List pages on your sites.' ) );

		expect( document.getElementById( 'wpcom-mcp/pages-list' ) ).not.toHaveFocus();
	} );

	test( 'an anchor copy button copies that tool’s anchor URL', async () => {
		const user = userEvent.setup();
		const writeText = mockClipboard();
		seed();
		render( <PreferencesMcpReadScreen />, { queryClient } );

		await user.click( screen.getByRole( 'button', { name: 'Show operations' } ) );
		await user.click( screen.getAllByRole( 'button', { name: 'Copy link to this setting' } )[ 0 ] );

		expect( writeText ).toHaveBeenCalledWith(
			`${ window.location.origin }${ window.location.pathname }#wpcom-mcp/posts-list`
		);
	} );
} );
