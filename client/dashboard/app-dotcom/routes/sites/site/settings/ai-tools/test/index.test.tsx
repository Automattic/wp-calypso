/**
 * @vitest-environment jsdom
 */

import {
	bigSkyPluginQuery,
	siteAbilitiesQuery,
	siteBySlugQuery,
	sitePostByEmailSettingsQuery,
	userSettingsQuery,
} from '@automattic/api-queries';
import { disable, enable } from '@automattic/calypso-config';
import { browserLocation } from '@automattic/calypso-url';
import '@testing-library/jest-dom';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { type Mock, vi } from 'vitest';
import { loadExperimentAssignment } from 'calypso/lib/explat';
import SiteSettingsAIToolsScreen, { getAgentEmailAddress, getAgentEmailVCard } from '..';
import { APP_CONTEXT_DEFAULT_CONFIG } from '../../../../../../../app/context';
import { AGENT_DISCOVERY_EXPERIMENT } from '../../../../../../../sites/ai-tools/hooks/use-is-agent-discovery-treatment';
import { assignAgentDiscovery } from '../../../../../../../sites/ai-tools/test/assign-agent-discovery';
import { render, queryClient } from '../../../../../../../test-utils';
import { dashboardLink } from '../../../../../../../utils/link';
import type { Site, UserSettings } from '@automattic/api-core';

const site = {
	ID: 123,
	slug: 'email-assistant.wordpress.com',
	name: 'Email Assistant',
	title: 'Email Assistant',
	is_wpcom_atomic: true,
	jetpack: true,
	options: {
		admin_url: 'https://email-assistant.wordpress.com/wp-admin/',
	},
} as unknown as Site;

const simpleSite = {
	...site,
	ID: 456,
	slug: 'simple-email-assistant.wordpress.com',
	is_wpcom_atomic: false,
	jetpack: false,
} as Site;

const jetpackSite = {
	...site,
	ID: 789,
	slug: 'jetpack-email-assistant.example.com',
	is_wpcom_atomic: false,
	jetpack: true,
} as Site;

const freeSimpleSite = {
	...simpleSite,
	plan: { product_slug: 'free_plan' },
	capabilities: { manage_options: true },
} as Site;

async function clickUpgrade( activeSite: Site, name = 'Upgrade plan' ) {
	window.history.replaceState( null, '', `/sites/${ activeSite.slug }/settings/ai-tools` );
	vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );
	await userEvent.click( screen.getByRole( 'button', { name } ) );
	return new URL( vi.mocked( browserLocation.assign ).mock.calls[ 0 ][ 0 ] as string );
}

let clipboardWriteText: Mock;

beforeAll( () => {
	enable( 'dolly/telegram' );
} );

afterAll( () => {
	disable( 'dolly/telegram' );
} );

function seedQueries(
	postByEmailAddress = '',
	seedPostByEmailSettings = true,
	activeSite = site,
	isAvailable = true,
	isMcpEnabled = false
) {
	queryClient.setQueryData( siteBySlugQuery( activeSite.slug ).queryKey, activeSite );
	queryClient.setQueryData( bigSkyPluginQuery( activeSite.ID ).queryKey, {
		blog_id: activeSite.ID,
		enabled: false,
		available: isAvailable,
		on_free_trial: false,
	} );
	queryClient.setQueryData( userSettingsQuery().queryKey, {
		mcp_abilities: {
			sites: isMcpEnabled
				? [
						{
							blog_id: activeSite.ID,
							site_level_enabled: true,
							abilities: {},
						},
					]
				: [],
		},
	} as UserSettings );
	if ( seedPostByEmailSettings ) {
		queryClient.setQueryData( sitePostByEmailSettingsQuery( activeSite ).queryKey, {
			post_by_email_address: postByEmailAddress,
		} );
	}
}

function mockJetpackPostByEmailMutation(
	action: string,
	postByEmailAddress?: string,
	activeSite = site
) {
	return nock( 'https://public-api.wordpress.com' )
		.post( `/rest/v1.1/jetpack-blogs/${ activeSite.ID }/rest-api/`, {
			path: '/jetpack/v4/settings/',
			body: JSON.stringify( { post_by_email_address: action } ),
			json: true,
		} )
		.query( true )
		.reply( 200, {
			post_by_email_address: postByEmailAddress ?? 'noop',
		} );
}

function mockWpcomPostByEmailMutation(
	action: 'create' | 'regenerate' | 'delete',
	postByEmailAddress?: string,
	activeSite = simpleSite
) {
	const path = `/wpcom/v2/sites/${ activeSite.ID }/post-by-email`;
	const scope = nock( 'https://public-api.wordpress.com' );

	if ( action === 'create' ) {
		return scope.post( path ).reply( 200, {
			is_enabled: true,
			email: postByEmailAddress,
		} );
	}

	if ( action === 'regenerate' ) {
		return scope.put( path ).reply( 200, {
			email: postByEmailAddress,
		} );
	}

	return scope.delete( path ).reply( 200 );
}

function mockWpcomPostByEmailStatus( activeSite = simpleSite, postByEmailAddress?: string ) {
	return nock( 'https://public-api.wordpress.com' )
		.get( `/wpcom/v2/sites/${ activeSite.ID }/post-by-email` )
		.reply( 200, {
			is_enabled: !! postByEmailAddress,
			email: postByEmailAddress,
		} );
}

function mockJetpackPostByEmailSettings( activeSite = site, postByEmailAddress?: string ) {
	return nock( 'https://public-api.wordpress.com' )
		.get( `/rest/v1.1/jetpack-blogs/${ activeSite.ID }/rest-api/` )
		.query( true )
		.reply( 200, {
			data: { post_by_email_address: postByEmailAddress ?? 'NULL' },
		} );
}

function mockJetpackPostByEmailSettingsFailure( activeSite = jetpackSite ) {
	return nock( 'https://public-api.wordpress.com' )
		.get( `/rest/v1.1/jetpack-blogs/${ activeSite.ID }/rest-api/` )
		.query( true )
		.reply( 404, {
			message: 'No route was found matching the URL and request method.',
		} );
}

function renderAIToolsSettings(
	postByEmailAddress = '',
	seedPostByEmailSettings = true,
	activeSite = site,
	isAvailable = true,
	isMcpEnabled = false
) {
	seedQueries( postByEmailAddress, seedPostByEmailSettings, activeSite, isAvailable, isMcpEnabled );

	return render( <SiteSettingsAIToolsScreen siteSlug={ activeSite.slug } />, { queryClient } );
}

function mockClipboard() {
	Object.defineProperty( window.navigator, 'clipboard', {
		value: {
			writeText: clipboardWriteText,
		},
		configurable: true,
	} );
}

beforeEach( () => {
	clipboardWriteText = vi.fn().mockResolvedValue( undefined );
	queryClient.setDefaultOptions( {
		queries: {
			retry: false,
			refetchOnMount: false,
			refetchOnWindowFocus: false,
			staleTime: Infinity,
		},
		mutations: {
			retry: false,
		},
	} );
	mockClipboard();
	nock( 'https://public-api.wordpress.com' )
		.persist()
		.get( '/rest/v1.2/read/teams' )
		.query( true )
		.reply( 200, { number: 0, teams: [] } );
	for ( const activeSite of [ site, simpleSite, jetpackSite ] ) {
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( `/rest/v1.1/sites/${ activeSite.slug }` )
			.query( true )
			.reply( 200, activeSite );
	}
	nock( 'https://public-api.wordpress.com' )
		.get( `/rest/v1.1/jetpack-blogs/${ site.ID }/rest-api/` )
		.query( ( query ) => query.path === '/wp-abilities/v1/abilities' )
		.reply( 200, { data: [] } );
} );

describe( 'getAgentEmailAddress', () => {
	test.each( [ '', 'NULL', 'noop', 'not-an-email' ] )(
		'returns null for an unusable Post by Email value: %s',
		( postByEmailAddress ) => {
			expect( getAgentEmailAddress( postByEmailAddress ) ).toBeNull();
		}
	);

	test( 'adds the agent prefix to a Post by Email address', () => {
		expect( getAgentEmailAddress( 'secret@post.wordpress.com' ) ).toBe(
			'agent+secret@post.wordpress.com'
		);
	} );

	test( 'does not double-prefix an agent address', () => {
		expect( getAgentEmailAddress( 'agent+secret@post.wordpress.com' ) ).toBe(
			'agent+secret@post.wordpress.com'
		);
	} );
} );

describe( 'getAgentEmailVCard', () => {
	test( 'generates a contact card named after the site domain', () => {
		expect(
			getAgentEmailVCard( 'email-assistant.wordpress.com', 'agent+secret@post.wordpress.com' )
		).toBe(
			[
				'BEGIN:VCARD',
				'VERSION:3.0',
				'FN:email-assistant.wordpress.com',
				'N:email-assistant.wordpress.com;;;;',
				'EMAIL;TYPE=INTERNET:agent+secret@post.wordpress.com',
				'END:VCARD',
				'',
			].join( '\r\n' )
		);
	} );
} );

describe( '<SiteSettingsAIToolsScreen>', () => {
	test( 'shows MCP cards above the gated WordPress Agent when the Agent is unavailable', async () => {
		const user = userEvent.setup();
		queryClient.setQueryData( siteAbilitiesQuery( site.ID, 'en_US' ).queryKey, [] );
		const { container } = renderAIToolsSettings( '', false, site, false, true );

		const agentUpsell = screen.getByText( 'Your dream site is just a prompt away' );
		expect( agentUpsell ).toBeVisible();
		expect( screen.getByRole( 'button', { name: 'Upgrade plan' } ) ).toBeEnabled();
		expect( container.querySelectorAll( '.ai-tools-settings__locked-card' ) ).toHaveLength( 3 );

		expect( screen.getByRole( 'heading', { name: 'WordPress Agent' } ) ).toBeVisible();
		const agentToggle = screen.getByRole( 'checkbox', { name: 'Enable WordPress Agent' } );
		expect( agentToggle ).toBeDisabled();

		expect( screen.getByRole( 'heading', { name: 'Email WordPress Agent' } ) ).toBeVisible();
		const emailToggle = screen.getByRole( 'checkbox', {
			name: 'Enable WordPress Agent email address',
		} );
		expect( emailToggle ).toBeDisabled();
		expect(
			queryClient.getQueryState( sitePostByEmailSettingsQuery( site ).queryKey )?.fetchStatus
		).toBe( 'idle' );

		expect(
			screen.queryByText( 'Upgrade your plan to enable this setting.' )
		).not.toBeInTheDocument();
		const upgradeBadges = screen.getAllByText( 'Upgrade required' );
		expect( upgradeBadges ).toHaveLength( 3 );
		await user.hover( upgradeBadges[ 0 ] );
		expect( await screen.findByRole( 'tooltip' ) ).toHaveTextContent(
			'Upgrade your plan to enable this setting.'
		);

		const telegramButton = screen.getByRole( 'button', {
			name: /Connect WordPress Agent to Telegram/,
		} );
		expect( telegramButton ).toHaveClass( 'dashboard-summary-button' );
		expect( telegramButton ).toHaveAttribute( 'aria-disabled', 'true' );

		const connectHeading = screen.getByRole( 'heading', {
			name: 'Connect your AI tool to this site',
		} );
		const accessHeading = screen.getByRole( 'heading', { name: 'External AI agent access' } );
		const agentHeading = screen.getByRole( 'heading', { name: 'WordPress Agent' } );
		expect( connectHeading.compareDocumentPosition( accessHeading ) ).toBe(
			Node.DOCUMENT_POSITION_FOLLOWING
		);
		expect( accessHeading.compareDocumentPosition( agentUpsell ) ).toBe(
			Node.DOCUMENT_POSITION_FOLLOWING
		);
		expect( agentUpsell.compareDocumentPosition( agentHeading ) ).toBe(
			Node.DOCUMENT_POSITION_FOLLOWING
		);
		expect(
			screen.getByRole( 'checkbox', { name: 'Enable MCP access for this site' } )
		).toBeEnabled();
		expect( connectHeading ).toBeVisible();
		expect( accessHeading ).toBeVisible();
		expect( screen.getByRole( 'link', { name: 'ChatGPT' } ) ).toBeVisible();
		expect( screen.getByRole( 'link', { name: 'Claude' } ) ).toBeVisible();
		expect( screen.getByRole( 'link', { name: /^Read/ } ) ).toBeVisible();
		expect( screen.getByRole( 'link', { name: /^Write/ } ) ).toBeVisible();
		expect( screen.getByRole( 'link', { name: 'Manual setup' } ) ).toBeVisible();
	} );

	test( 'shows the MCP connector and access toggle while access is off on a Free site', () => {
		renderAIToolsSettings( '', false, simpleSite, false );

		expect(
			screen.getByRole( 'heading', { name: 'Connect your AI tool to this site' } )
		).toBeVisible();
		expect( screen.getByRole( 'link', { name: 'ChatGPT' } ) ).toBeVisible();
		expect( screen.getByText( 'MCP access is off for this site' ) ).toBeVisible();
		expect(
			screen.getByRole( 'checkbox', { name: 'Enable MCP access for this site' } )
		).toBeEnabled();
		expect( screen.getByRole( 'checkbox', { name: 'Enable WordPress Agent' } ) ).toBeDisabled();
	} );

	test( 'shows MCP settings without upgrade badging when available', async () => {
		renderAIToolsSettings( '', true, site, true, true );

		expect( await screen.findByText( 'Learn more' ) ).toBeVisible();
		expect( screen.getByRole( 'heading', { name: 'External AI agent access' } ) ).toBeVisible();
		expect(
			screen.getByRole( 'checkbox', { name: 'Enable MCP access for this site' } )
		).toBeEnabled();
		expect( screen.getByRole( 'link', { name: /^Read/ } ) ).toBeVisible();
		expect( screen.getByRole( 'link', { name: /^Write/ } ) ).toBeVisible();
		expect(
			screen.getByRole( 'heading', { name: 'Connect your AI tool to this site' } )
		).toBeVisible();
		expect( screen.getByRole( 'link', { name: 'Manual setup' } ) ).toHaveAttribute(
			'href',
			`/sites/${ site.slug }/settings/ai-tools/setup`
		);
		expect( screen.queryByText( 'MCP access is off for this site' ) ).not.toBeInTheDocument();
		expect( screen.queryByText( 'Upgrade required' ) ).not.toBeInTheDocument();
	} );

	test.each( [ false, true ] )(
		'preserves individual consent when toggling site MCP from %s',
		async ( initiallyEnabled ) => {
			const user = userEvent.setup();
			seedQueries( '', true, site, true, initiallyEnabled );
			const settings = queryClient.getQueryData< UserSettings >( userSettingsQuery().queryKey )!;
			const tool = {
				name: 'wpcom-mcp/posts-list',
				title: 'Read posts',
				description: 'Read posts',
				category: 'posts',
				type: 'tool',
				enabled: initiallyEnabled,
				readonly: true,
			};
			queryClient.setQueryData( userSettingsQuery().queryKey, {
				...settings,
				mcp_abilities: {
					...settings.mcp_abilities,
					account: {
						'wpcom-mcp/posts-list': tool,
						'wpcom-mcp/subscribers-list': { ...tool, requires_opt_in: true },
						'wpcom-mcp/posts-create': { ...tool, readonly: false },
					},
				},
			} );
			const scope = nock( 'https://public-api.wordpress.com' )
				.post( '/rest/v1.1/me/settings', {
					mcp_abilities: {
						sites: [
							{
								blog_id: site.ID,
								site_level_enabled: ! initiallyEnabled,
								abilities: initiallyEnabled ? {} : { 'wpcom-mcp/posts-list': true },
							},
						],
					},
				} )
				.reply( 200, settings );
			const { unmount } = render( <SiteSettingsAIToolsScreen siteSlug={ site.slug } />, {
				queryClient,
			} );

			const control = initiallyEnabled
				? screen.getByRole( 'checkbox', { name: 'Enable MCP access for this site' } )
				: screen.getByRole( 'button', { name: 'Turn on MCP access' } );
			await user.click( control );
			await waitFor( () => expect( scope.isDone() ).toBe( true ) );
			unmount();
		}
	);

	test( 'shows the connect card while MCP is off, and turns MCP on for this site', async () => {
		let body: unknown;
		const save = nock( 'https://public-api.wordpress.com' )
			.post( '/rest/v1.1/me/settings' )
			.reply( 200, async ( request: Request ) => {
				body = await request.json();
				return {};
			} );
		renderAIToolsSettings( '', true, site, true, false );

		expect(
			await screen.findByRole( 'heading', { name: 'Connect your AI tool to this site' } )
		).toBeVisible();
		expect( screen.getByText( 'MCP access is off for this site' ) ).toBeVisible();
		expect( screen.queryByRole( 'link', { name: 'Manual setup' } ) ).not.toBeInTheDocument();

		await userEvent.click( screen.getByRole( 'button', { name: 'Turn on MCP access' } ) );

		await waitFor( () => expect( save.isDone() ).toBe( true ) );
		expect( body ).toMatchObject( {
			mcp_abilities: {
				sites: [ { blog_id: site.ID, site_level_enabled: true } ],
			},
		} );
	} );

	test( 'counts site-published groups in the badges so they cannot claim All enabled while those are off', () => {
		seedQueries( '', true, jetpackSite, true, true );
		queryClient.setQueryData( userSettingsQuery().queryKey, {
			mcp_abilities: {
				account: {
					'wpcom-mcp/posts-list': {
						enabled: true,
						readonly: true,
						visible: true,
						title: 'List posts',
						description: 'List posts on your sites.',
					},
				},
				sites: [
					{
						blog_id: jetpackSite.ID,
						site_level_enabled: true,
						abilities: { 'wpcom-mcp/posts-list': true },
						remote_groups: { 'read:jetpack-forms': false },
					},
				],
			},
		} as unknown as UserSettings );
		queryClient.setQueryData( siteAbilitiesQuery( jetpackSite.ID, 'en_US' ).queryKey, [
			{
				name: 'jetpack-forms/get-form',
				label: 'Get form',
				meta: { annotations: { readonly: true } },
			},
			{
				name: 'jetpack-forms/list-forms',
				label: 'List forms',
				meta: { annotations: { readonly: true } },
			},
			{
				name: 'akismet/check-comment',
				label: 'Check comment',
				meta: { annotations: {} },
			},
		] );

		render( <SiteSettingsAIToolsScreen siteSlug={ jetpackSite.slug } />, { queryClient } );

		// The wpcom read tool is on; the site's two read abilities (sharing one
		// group key) are not, and the write side has nothing enabled at all.
		expect( screen.getByText( '1 of 3 enabled' ) ).toBeVisible();
		expect( screen.getByText( 'Disabled' ) ).toBeVisible();
		expect( screen.queryByText( 'All enabled' ) ).not.toBeInTheDocument();
	} );

	test.each( [
		[ 'with site overrides', { 'wpcom-mcp/posts-list': true } ],
		[ 'without site overrides', {} ],
	] )(
		'%s, an opt-in tool counts as off and leaves unsaved site-published abilities on',
		( _label, abilities ) => {
			seedQueries( '', true, jetpackSite, true, true );
			queryClient.setQueryData( userSettingsQuery().queryKey, {
				mcp_abilities: {
					site_level_enabled_default: true,
					account: {
						'wpcom-mcp/posts-list': {
							enabled: true,
							readonly: true,
							visible: true,
							title: 'List posts',
							description: 'List posts on your sites.',
						},
						'wpcom-mcp/subscribers-list': {
							enabled: false,
							readonly: true,
							visible: true,
							requires_opt_in: true,
							title: 'List subscribers',
							description: 'List the subscribers of your sites.',
						},
					},
					sites: [ { blog_id: jetpackSite.ID, site_level_enabled: true, abilities } ],
				},
			} as unknown as UserSettings );
			queryClient.setQueryData( siteAbilitiesQuery( jetpackSite.ID, 'en_US' ).queryKey, [
				{
					name: 'jetpack-forms/get-form',
					label: 'Get form',
					meta: { annotations: { readonly: true } },
				},
			] );

			render( <SiteSettingsAIToolsScreen siteSlug={ jetpackSite.slug } />, { queryClient } );

			expect( screen.getByText( '2 of 3 enabled' ) ).toBeVisible();
		}
	);

	test( 'a site with MCP switched on and nothing saved counts read tools as on and write tools at their account state', () => {
		seedQueries( '', true, jetpackSite, true, true );
		const tool = { enabled: false, visible: true, title: 'Tool', description: 'Tool' };
		queryClient.setQueryData( userSettingsQuery().queryKey, {
			mcp_abilities: {
				account: {
					'wpcom-mcp/posts-list': { ...tool, readonly: true },
					'wpcom-mcp/posts-create': { ...tool, readonly: false },
				},
				sites: [ { blog_id: jetpackSite.ID, site_level_enabled: true } ],
			},
		} as unknown as UserSettings );
		queryClient.setQueryData( siteAbilitiesQuery( jetpackSite.ID, 'en_US' ).queryKey, [] );

		render( <SiteSettingsAIToolsScreen siteSlug={ jetpackSite.slug } />, { queryClient } );

		expect( screen.getByText( 'All enabled' ) ).toBeVisible();
		expect( screen.getByText( 'Disabled' ) ).toBeVisible();
	} );

	test.each( [
		{ readIntent: undefined, badge: 'All enabled' },
		{ readIntent: false, badge: '1 of 2 enabled' },
	] )(
		'a site with MCP switched on counts unsaved site-published read abilities as on unless the account turned Read off (read: $readIntent)',
		( { readIntent, badge } ) => {
			seedQueries( '', true, jetpackSite, true, true );
			const tool = { enabled: false, visible: true, title: 'Tool', description: 'Tool' };
			queryClient.setQueryData( userSettingsQuery().queryKey, {
				mcp_abilities: {
					account: {
						'wpcom-mcp/posts-list': { ...tool, readonly: true },
						'wpcom-mcp/posts-create': { ...tool, readonly: false },
					},
					group_intents: readIntent === undefined ? {} : { read: readIntent },
					sites: [ { blog_id: jetpackSite.ID, site_level_enabled: true } ],
				},
			} as unknown as UserSettings );
			queryClient.setQueryData( siteAbilitiesQuery( jetpackSite.ID, 'en_US' ).queryKey, [
				{
					name: 'jetpack-forms/get-form',
					label: 'Get form',
					meta: { annotations: { readonly: true } },
				},
			] );

			render( <SiteSettingsAIToolsScreen siteSlug={ jetpackSite.slug } />, { queryClient } );

			expect( screen.getByText( badge ) ).toBeVisible();
		}
	);

	test( 'manages the WordPress Agent email address on an Atomic site', async () => {
		const user = userEvent.setup();
		mockClipboard();
		renderAIToolsSettings();

		expect( screen.getByRole( 'heading', { name: 'Email WordPress Agent' } ) ).toBeVisible();
		expect(
			screen.getByRole( 'link', { name: /Connect WordPress Agent to Telegram/ } )
		).toHaveAttribute( 'href', '/me/agent' );
		expect(
			screen.getByText(
				'Connect your WordPress.com account to Telegram. This connection is shared across multiple sites.'
			)
		).toBeVisible();
		const postByEmailNotice =
			'Enabling this also enables Post by Email. Disabling it deletes the Post by Email address, so both Post by Email and this WordPress Agent address will stop working.';
		expect( screen.queryByText( postByEmailNotice ) ).not.toBeInTheDocument();

		const toggle = screen.getByRole( 'checkbox', {
			name: 'Enable WordPress Agent email address',
		} );
		expect( toggle ).not.toBeChecked();
		expect( screen.queryByLabelText( 'WordPress Agent email address' ) ).not.toBeInTheDocument();

		const createScope = mockJetpackPostByEmailMutation(
			'create',
			'first-secret@post.wordpress.com',
			site
		);
		await user.click( toggle );

		await waitFor( () => {
			expect( createScope.isDone() ).toBe( true );
		} );

		const addressInput = await screen.findByLabelText( 'WordPress Agent email address' );
		expect( addressInput ).toHaveValue( 'agent+first-secret@post.wordpress.com' );
		expect( toggle ).toBeChecked();
		expect( screen.getByText( postByEmailNotice ) ).toBeVisible();

		const addToContactsLink = screen.getByRole( 'link', { name: 'Add to contacts' } );
		expect( addToContactsLink ).toHaveAttribute( 'download', 'email-assistant.wordpress.com.vcf' );
		expect(
			decodeURIComponent(
				addToContactsLink.getAttribute( 'href' )?.replace( 'data:text/vcard;charset=utf-8,', '' ) ??
					''
			)
		).toContain( 'FN:email-assistant.wordpress.com\r\n' );
		expect(
			decodeURIComponent(
				addToContactsLink.getAttribute( 'href' )?.replace( 'data:text/vcard;charset=utf-8,', '' ) ??
					''
			)
		).toContain( 'EMAIL;TYPE=INTERNET:agent+first-secret@post.wordpress.com' );

		await user.click(
			screen.getByRole( 'button', { name: 'Copy WordPress Agent email address' } )
		);
		expect( clipboardWriteText ).toHaveBeenCalledWith( 'agent+first-secret@post.wordpress.com' );

		const regenerateScope = mockJetpackPostByEmailMutation(
			'regenerate',
			'second-secret@post.wordpress.com',
			site
		);
		await user.click( screen.getByRole( 'button', { name: 'Regenerate address' } ) );

		await waitFor( () => {
			expect( regenerateScope.isDone() ).toBe( true );
		} );
		await waitFor( () => {
			expect( screen.getByLabelText( 'WordPress Agent email address' ) ).toHaveValue(
				'agent+second-secret@post.wordpress.com'
			);
		} );

		const deleteScope = mockJetpackPostByEmailMutation( 'delete', undefined, site );
		await user.click( toggle );

		await waitFor( () => {
			expect( deleteScope.isDone() ).toBe( true );
		} );
		await waitFor( () => {
			expect( toggle ).not.toBeChecked();
			expect( screen.queryByLabelText( 'WordPress Agent email address' ) ).not.toBeInTheDocument();
			expect( screen.queryByText( postByEmailNotice ) ).not.toBeInTheDocument();
		} );
	} );

	test( 'shows the Post by Email notice once WordPress Agent is enabled', async () => {
		const user = userEvent.setup();
		renderAIToolsSettings();

		const postByEmailNotice =
			'Enabling this also enables Post by Email. Disabling it deletes the Post by Email address, so both Post by Email and this WordPress Agent address will stop working.';
		expect( screen.queryByText( postByEmailNotice ) ).not.toBeInTheDocument();

		const pluginStatus = {
			blog_id: site.ID,
			enabled: true,
			available: true,
			on_free_trial: false,
		};
		const enableScope = nock( 'https://public-api.wordpress.com' )
			.post( `/rest/v1.1/sites/${ site.ID }/big-sky-plugin` )
			.reply( 200, pluginStatus )
			.get( `/rest/v1.1/sites/${ site.ID }/big-sky-plugin` )
			.reply( 200, pluginStatus );
		mockJetpackPostByEmailSettings();

		await user.click( screen.getByRole( 'checkbox', { name: 'Enable WordPress Agent' } ) );

		await waitFor( () => {
			expect( enableScope.isDone() ).toBe( true );
		} );
		expect( await screen.findByText( postByEmailNotice ) ).toBeVisible();
		expect(
			screen.getByRole( 'checkbox', { name: 'Enable WordPress Agent email address' } )
		).not.toBeChecked();
	} );

	test( 'uses Jetpack settings for an external Jetpack site', async () => {
		const user = userEvent.setup();
		renderAIToolsSettings( '', true, jetpackSite );

		const createScope = mockJetpackPostByEmailMutation(
			'create',
			'jetpack-secret@post.wordpress.com',
			jetpackSite
		);
		await user.click(
			screen.getByRole( 'checkbox', {
				name: 'Enable WordPress Agent email address',
			} )
		);

		await waitFor( () => {
			expect( createScope.isDone() ).toBe( true );
		} );
		expect( await screen.findByLabelText( 'WordPress Agent email address' ) ).toHaveValue(
			'agent+jetpack-secret@post.wordpress.com'
		);
	} );

	test( 'uses the WordPress.com Post by Email endpoint for simple sites', async () => {
		const user = userEvent.setup();
		renderAIToolsSettings( '', true, simpleSite );

		const toggle = screen.getByRole( 'checkbox', {
			name: 'Enable WordPress Agent email address',
		} );

		const createScope = mockWpcomPostByEmailMutation(
			'create',
			'simple-secret@post.wordpress.com'
		);
		await user.click( toggle );

		await waitFor( () => {
			expect( createScope.isDone() ).toBe( true );
		} );
		expect( await screen.findByLabelText( 'WordPress Agent email address' ) ).toHaveValue(
			'agent+simple-secret@post.wordpress.com'
		);

		const regenerateScope = mockWpcomPostByEmailMutation(
			'regenerate',
			'new-simple-secret@post.wordpress.com'
		);
		await user.click( screen.getByRole( 'button', { name: 'Regenerate address' } ) );

		await waitFor( () => {
			expect( regenerateScope.isDone() ).toBe( true );
		} );
		await waitFor( () => {
			expect( screen.getByLabelText( 'WordPress Agent email address' ) ).toHaveValue(
				'agent+new-simple-secret@post.wordpress.com'
			);
		} );

		const deleteScope = mockWpcomPostByEmailMutation( 'delete' );
		await user.click( toggle );

		await waitFor( () => {
			expect( deleteScope.isDone() ).toBe( true );
		} );
		await waitFor( () => {
			expect( screen.queryByLabelText( 'WordPress Agent email address' ) ).not.toBeInTheDocument();
		} );
	} );

	test( 'loads simple site Post by Email status from the WordPress.com endpoint', async () => {
		const settingsScope = mockWpcomPostByEmailStatus();

		renderAIToolsSettings( '', false, simpleSite );

		await waitFor( () => {
			expect( settingsScope.isDone() ).toBe( true );
		} );
		expect(
			screen.getByRole( 'checkbox', {
				name: 'Enable WordPress Agent email address',
			} )
		).not.toBeChecked();
	} );

	test( 'loads Atomic site Post by Email status from Jetpack settings', async () => {
		const settingsScope = mockJetpackPostByEmailSettings(
			site,
			'atomic-secret@post.wordpress.com'
		);

		renderAIToolsSettings( '', false, site );

		expect( await screen.findByLabelText( 'WordPress Agent email address' ) ).toHaveValue(
			'agent+atomic-secret@post.wordpress.com'
		);
		expect(
			screen.getByRole( 'checkbox', {
				name: 'Enable WordPress Agent email address',
			} )
		).toBeChecked();
		expect( settingsScope.isDone() ).toBe( true );
	} );

	test( 'does not fail the page when Jetpack settings are unavailable', async () => {
		const settingsScope = mockJetpackPostByEmailSettingsFailure( jetpackSite );

		renderAIToolsSettings( '', false, jetpackSite );

		expect( screen.getByRole( 'heading', { name: 'Email WordPress Agent' } ) ).toBeVisible();
		await waitFor( () => {
			expect( settingsScope.isDone() ).toBe( true );
		} );
		expect(
			screen.getByRole( 'checkbox', {
				name: 'Enable WordPress Agent email address',
			} )
		).not.toBeChecked();
	} );

	describe( 'in the agent discovery experiment', () => {
		beforeEach( () => {
			window.localStorage.clear();
		} );

		afterEach( () => {
			vi.restoreAllMocks();
		} );

		function renderUpgrade( activeSite: Site ) {
			seedQueries( '', false, activeSite, false );
			return render( <SiteSettingsAIToolsScreen siteSlug={ activeSite.slug } />, {
				queryClient,
				config: {
					...APP_CONTEXT_DEFAULT_CONFIG,
					supports: { ...APP_CONTEXT_DEFAULT_CONFIG.supports, agentDiscovery: true },
				},
			} );
		}

		// Hold the request for an assignment until the test answers it.
		function holdAssignment() {
			let answer!: ( variationName: string ) => void;
			const variation = new Promise< string >( ( resolve ) => {
				answer = resolve;
			} );
			const request = nock( 'https://public-api.wordpress.com' )
				.get( '/wpcom/v2/experiments/0.1.0/assignments/calypso' )
				.query( true )
				.reply( 200, () =>
					variation.then( ( variationName ) => ( {
						variations: { [ AGENT_DISCOVERY_EXPERIMENT ]: variationName },
						ttl: 3600,
					} ) )
				);
			return { request, answer };
		}

		test( 'introduces the agent to a Free Simple site in the treatment, in place of the upgrade callout and the locked settings', async () => {
			assignAgentDiscovery( 'wp_agent_promotion' );
			const { container } = renderUpgrade( freeSimpleSite );

			expect( screen.getByRole( 'heading', { name: 'Meet the WordPress Agent' } ) ).toBeVisible();
			expect(
				screen.getByText( 'Included in every paid plan, with a 14-day money-back guarantee.' )
			).toBeVisible();
			expect(
				screen.queryByText( 'Your dream site is just a prompt away' )
			).not.toBeInTheDocument();
			expect( screen.queryByRole( 'button', { name: 'Upgrade plan' } ) ).not.toBeInTheDocument();
			expect( container.querySelectorAll( '.ai-tools-settings__locked-card' ) ).toHaveLength( 0 );
			expect( screen.queryByText( 'Upgrade required' ) ).not.toBeInTheDocument();
			expect(
				screen.queryByRole( 'checkbox', { name: 'Enable WordPress Agent' } )
			).not.toBeInTheDocument();
			expect( screen.getByRole( 'heading', { name: 'External AI agent access' } ) ).toBeVisible();

			// jsdom does not play media.
			const play = vi.spyOn( HTMLMediaElement.prototype, 'play' ).mockResolvedValue();
			await userEvent.click(
				screen.getByRole( 'button', {
					name: 'Play the demo video: See the WordPress Agent in action',
				} )
			);
			expect(
				screen.getByRole( 'dialog', { name: 'See the WordPress Agent in action' } )
			).toBeVisible();
			expect( play ).toHaveBeenCalledTimes( 1 );

			// The video can be paused and played again from the keyboard.
			const pause = vi.spyOn( HTMLMediaElement.prototype, 'pause' ).mockImplementation( () => {} );
			const dialog = screen.getByRole( 'dialog', { name: 'See the WordPress Agent in action' } );
			fireEvent.play( dialog.querySelector( 'video' ) as HTMLVideoElement );
			await userEvent.click( screen.getByRole( 'button', { name: 'Pause video' } ) );
			expect( pause ).toHaveBeenCalledTimes( 1 );
			fireEvent.pause( dialog.querySelector( 'video' ) as HTMLVideoElement );
			expect( screen.getByRole( 'button', { name: 'Play video' } ) ).toBeVisible();
		} );

		test( 'sends an upgrade in the treatment through checkout to the Site Editor, with the source and the variation', async () => {
			assignAgentDiscovery( 'wp_agent_promotion' );
			const { recordTracksEvent } = renderUpgrade( freeSimpleSite );

			const url = await clickUpgrade( freeSimpleSite, 'Upgrade to use the WordPress Agent' );

			expect( url.pathname ).toBe( '/setup/plan-upgrade' );
			expect( Object.fromEntries( url.searchParams ) ).toEqual( {
				siteSlug: freeSimpleSite.slug,
				feature: 'big-sky',
				source: 'agent-discovery-dashboard',
				cancel_to: dashboardLink( `/sites/${ freeSimpleSite.slug }/settings/ai-tools` ),
				redirect_to:
					'https://email-assistant.wordpress.com/wp-admin/site-editor.php?canvas=edit&easy-mode=true&ai-open=true',
				dashboard: 'dotcom',
			} );
			for ( const eventName of [
				'calypso_dashboard_upsell_impression',
				'calypso_dashboard_upsell_click',
			] ) {
				expect( recordTracksEvent ).toHaveBeenCalledWith( eventName, {
					variation: 'wp_agent_promotion',
					upsell_id: 'ai-tools',
					upsell_feature_id: 'ai-tools',
				} );
			}
		} );

		test( 'leaves the page of a Free Simple site in control unchanged', () => {
			assignAgentDiscovery( null );
			const { recordTracksEvent, container } = renderUpgrade( freeSimpleSite );

			expect( screen.getByText( 'Your dream site is just a prompt away' ) ).toBeVisible();
			expect( screen.getByRole( 'button', { name: 'Upgrade plan' } ) ).toBeVisible();
			expect( screen.queryByText( 'Meet the WordPress Agent' ) ).not.toBeInTheDocument();
			expect( container.querySelectorAll( '.ai-tools-settings__locked-card' ) ).toHaveLength( 3 );
			expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_dashboard_upsell_impression', {
				upsell_id: 'ai-tools',
				upsell_feature_id: 'ai-tools',
			} );
		} );

		test( 'shows the upgrade callout while the assignment loads and the agent once it is the treatment', async () => {
			const { request, answer } = holdAssignment();
			const { recordTracksEvent } = renderUpgrade( freeSimpleSite );
			await waitFor( () => expect( request.isDone() ).toBe( true ) );

			expect( screen.getByRole( 'button', { name: 'Upgrade plan' } ) ).toBeVisible();
			expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_dashboard_upsell_impression', {
				upsell_id: 'ai-tools',
				upsell_feature_id: 'ai-tools',
			} );

			answer( 'wp_agent_promotion' );
			// Wait for the held assignment, which the screen's own request is loading.
			await act( () => loadExperimentAssignment( AGENT_DISCOVERY_EXPERIMENT ) );
			const url = await clickUpgrade( freeSimpleSite, 'Upgrade to use the WordPress Agent' );

			expect( url.searchParams.get( 'source' ) ).toBe( 'agent-discovery-dashboard' );
			expect( screen.queryByRole( 'button', { name: 'Upgrade plan' } ) ).not.toBeInTheDocument();
			// One for each callout: the first without a variation, the agent's with it.
			const impressions = vi
				.mocked( recordTracksEvent )
				.mock.calls.filter(
					( [ eventName ] ) => eventName === 'calypso_dashboard_upsell_impression'
				);
			expect( impressions ).toHaveLength( 2 );
			expect( impressions[ 1 ][ 1 ] ).toMatchObject( { variation: 'wp_agent_promotion' } );
		} );
	} );
} );
