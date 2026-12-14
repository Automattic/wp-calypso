/**
 * @vitest-environment jsdom
 */

import { queryClient, siteEdgeRulesQuery } from '@automattic/api-queries';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import EdgeRules from '..';
import { render } from '../../../../../../test-utils';
import type { EdgeRule, EdgeRulesResponse, Site } from '@automattic/api-core';

const site = {
	ID: 1,
	slug: 'test-site.wordpress.com',
	is_wpcom_atomic: true,
	plan: {
		product_slug: 'business-bundle',
		product_name_short: 'Business',
		is_free: false,
		features: {
			active: [ 'atomic', 'edge-rules' ],
		},
	},
} as Site;

const baseRule = {
	desired_state: 'enabled',
	edge_state: 'live',
	rule_order: 100,
	scope: 'site',
	domain_name: 'test-site.wordpress.com',
	owner: 'site',
	editable: true,
	created_at: '2026-11-20T10:00:00Z',
	updated_at: '2026-11-20T10:00:00Z',
} as const;

const cacheRule = {
	...baseRule,
	atomic_edge_rule_id: 12,
	rule_name: 'login-no-cache',
	rule_key: 'managed.cache_bypass',
	description: 'The login page must never be cached.',
	phase: 'cache',
	phase_label: 'Cache',
	rule_definition: {
		version: 1,
		input: { conditions: [ { field: 'http.path', op: 'eq', value: '/wp-login.php' } ] },
	},
} as EdgeRule;

const redirectRule = {
	...baseRule,
	atomic_edge_rule_id: 13,
	rule_name: 'old-blog',
	rule_key: 'managed.redirect',
	edge_state: 'pending',
	scope: 'domain',
	domain_name: 'example.com',
	phase: 'redirect',
	phase_label: 'Redirect',
	rule_definition: {
		version: 1,
		input: {
			target_url: '/blog',
			conditions: [ { field: 'http.path', op: 'starts_with', value: '/old-blog' } ],
		},
	},
} as EdgeRule;

const api = () => nock( 'https://public-api.wordpress.com' );

function mockSite( mockedSite: Site = site ) {
	api().get( `/rest/v1.1/sites/${ mockedSite.slug }` ).query( true ).reply( 200, mockedSite );
}

function mockRules( response: EdgeRulesResponse ) {
	api()
		.get( `/wpcom/v2/sites/${ site.ID }/hosting/edge-rules` )
		.query( { verify: 'cached' } )
		.reply( 200, response );
}

const rulesResponse = {
	rules: [ cacheRule, redirectRule ],
	quota: { site: { used: 2, limit: 20 } },
};

describe( '<EdgeRules>', () => {
	afterEach( () => {
		// Unmount first: a page that re-renders after the shared client is cleared fetches its
		// data again, with no mocks left to answer it.
		cleanup();
		queryClient.clear();
		nock.cleanAll();
	} );

	test( 'lists rules grouped by phase, in the order the edge runs them', async () => {
		mockSite();
		mockRules( rulesResponse );

		render( <EdgeRules siteSlug={ site.slug } />, { queryClient } );

		expect(
			await screen.findByRole( 'heading', {
				name: 'Edge rules (unreleased, not enabled in production)',
			} )
		).toBeVisible();
		expect( await screen.findByText( 'Rules used: 2 of 20' ) ).toBeVisible();

		const groupHeadings = screen
			.getAllByRole( 'heading', { level: 2 } )
			.map( ( heading ) => heading.textContent );
		expect( groupHeadings ).toEqual( [ 'Redirect', 'Cache' ] );
		expect(
			screen.getByText( 'Rules run from the top. The first one that matches a request acts on it.' )
		).toBeVisible();
		expect( screen.getByText( 'Every rule that matches a request applies to it.' ) ).toBeVisible();

		expect(
			screen.getByText( 'Skip the edge cache where the path is /wp-login.php' )
		).toBeVisible();
		expect( screen.getByText( 'Why: The login page must never be cached.' ) ).toBeVisible();
		expect( screen.getByText( 'Cache bypass · All domains · Added Nov 20, 2026' ) ).toBeVisible();
		expect( screen.getByText( 'Active' ) ).toBeVisible();

		expect(
			screen.getByText( 'Redirect requests where the path starts with /old-blog to /blog' )
		).toBeVisible();
		expect( screen.getByText( 'Redirect · example.com · Added Nov 20, 2026' ) ).toBeVisible();
		expect( screen.getByText( 'Activating…' ) ).toBeVisible();
	} );

	test( 'shows an empty state when the site has no rules', async () => {
		mockSite();
		mockRules( { rules: [], quota: { site: { used: 0, limit: 20 } } } );

		render( <EdgeRules siteSlug={ site.slug } />, { queryClient } );

		expect( await screen.findByText( 'Your site has no edge rules yet.' ) ).toBeVisible();
		expect( screen.getByRole( 'button', { name: 'Suspend all' } ) ).toHaveAttribute(
			'aria-disabled',
			'true'
		);
	} );

	test( 'disables a rule from its menu', async () => {
		const user = userEvent.setup();
		mockSite();
		mockRules( { ...rulesResponse, rules: [ cacheRule ] } );

		render( <EdgeRules siteSlug={ site.slug } />, { queryClient } );
		await screen.findByText( 'Skip the edge cache where the path is /wp-login.php' );

		const disable = api()
			.post( `/wpcom/v2/sites/${ site.ID }/hosting/edge-rules/12/disable` )
			.reply( 200, {
				response_ticket: 't1',
				rule: { ...cacheRule, desired_state: 'disabled', edge_state: 'pending' },
			} );
		mockRules( {
			...rulesResponse,
			rules: [ { ...cacheRule, desired_state: 'disabled', edge_state: 'pending' } ],
		} );

		await user.click( screen.getByRole( 'button', { name: /^Actions for/ } ) );
		await user.click( screen.getByRole( 'menuitem', { name: 'Disable' } ) );

		await waitFor( () => expect( disable.isDone() ).toBe( true ) );
		expect( await screen.findByText( 'Pausing…' ) ).toBeVisible();
	} );

	test( 'links to adding a rule and to editing one', async () => {
		const user = userEvent.setup();
		mockSite();
		mockRules( { ...rulesResponse, rules: [ cacheRule ] } );

		render( <EdgeRules siteSlug={ site.slug } />, { queryClient } );
		await screen.findByText( 'Skip the edge cache where the path is /wp-login.php' );

		expect( screen.getByRole( 'button', { name: 'Add rule' } ) ).not.toHaveAttribute(
			'aria-disabled'
		);

		await user.click( screen.getByRole( 'button', { name: /^Actions for/ } ) );
		expect( screen.getByRole( 'menuitem', { name: 'Edit' } ) ).toHaveAttribute(
			'href',
			`/sites/${ site.slug }/edge-rules/12/edit`
		);
	} );

	test( 'doesn’t offer Edit for rule types the wizard doesn’t cover yet', async () => {
		const user = userEvent.setup();
		const rewriteRule = {
			...baseRule,
			atomic_edge_rule_id: 14,
			rule_name: 'rewrite',
			rule_key: 'managed.rewrite',
			phase: 'rewrite',
			phase_label: 'Rewrite',
			rule_definition: {
				version: 1,
				input: {
					path: '/new',
					conditions: [ { field: 'http.path', op: 'eq', value: '/old' } ],
				},
			},
		} as EdgeRule;
		mockSite();
		mockRules( { ...rulesResponse, rules: [ rewriteRule ] } );

		render( <EdgeRules siteSlug={ site.slug } />, { queryClient } );
		await screen.findByText( 'Serve /new where the path is /old' );

		await user.click( screen.getByRole( 'button', { name: /^Actions for/ } ) );
		expect( await screen.findByRole( 'menuitem', { name: 'Delete' } ) ).toBeInTheDocument();
		expect( screen.queryByRole( 'menuitem', { name: 'Edit' } ) ).not.toBeInTheDocument();
	} );

	test( 'disables Add rule when the site has used all its rules', async () => {
		mockSite();
		mockRules( { ...rulesResponse, quota: { site: { used: 20, limit: 20 } } } );

		render( <EdgeRules siteSlug={ site.slug } />, { queryClient } );

		expect( await screen.findByText( 'Rules used: 20 of 20' ) ).toBeVisible();
		expect( screen.getByRole( 'button', { name: 'Add rule' } ) ).toHaveAttribute(
			'aria-disabled',
			'true'
		);
	} );

	test( 'deletes a rule after confirmation', async () => {
		const user = userEvent.setup();
		mockSite();
		mockRules( { ...rulesResponse, rules: [ cacheRule ] } );

		render( <EdgeRules siteSlug={ site.slug } />, { queryClient } );
		await screen.findByText( 'Skip the edge cache where the path is /wp-login.php' );

		const remove = api()
			.delete( `/wpcom/v2/sites/${ site.ID }/hosting/edge-rules/12` )
			.reply( 202, { response_ticket: 't2' } );
		mockRules( { rules: [], quota: { site: { used: 0, limit: 20 } } } );

		await user.click( screen.getByRole( 'button', { name: /^Actions for/ } ) );
		await user.click( screen.getByRole( 'menuitem', { name: 'Delete' } ) );
		const dialog = screen.getByRole( 'dialog' );
		await user.click( within( dialog ).getByRole( 'button', { name: 'Delete' } ) );

		await waitFor( () => expect( remove.isDone() ).toBe( true ) );
		expect( await screen.findByText( 'Your site has no edge rules yet.' ) ).toBeVisible();
	} );

	test( 'suspends all rules after confirmation', async () => {
		const user = userEvent.setup();
		mockSite();
		mockRules( rulesResponse );

		render( <EdgeRules siteSlug={ site.slug } />, { queryClient } );
		await screen.findByText( 'Rules used: 2 of 20' );

		const suspend = api()
			.post( `/wpcom/v2/sites/${ site.ID }/hosting/edge-rules/suspend-all` )
			.reply( 200, {
				response_ticket: 't3',
				suspended: 2,
				skipped_disabled: 0,
				skipped_wpcloud: 0,
			} );
		mockRules( rulesResponse );

		await user.click( screen.getByRole( 'button', { name: 'Suspend all' } ) );
		const dialog = screen.getByRole( 'dialog' );
		await user.click( within( dialog ).getByRole( 'button', { name: 'Suspend all' } ) );

		await waitFor( () => expect( suspend.isDone() ).toBe( true ) );
	} );

	test( 'restores all rules after confirmation', async () => {
		const user = userEvent.setup();
		mockSite();
		mockRules( rulesResponse );

		render( <EdgeRules siteSlug={ site.slug } />, { queryClient } );
		await screen.findByText( 'Rules used: 2 of 20' );

		const restore = api()
			.post( `/wpcom/v2/sites/${ site.ID }/hosting/edge-rules/restore-all` )
			.reply( 200, { response_ticket: 't4', restored: 2 } );
		mockRules( rulesResponse );

		await user.click( screen.getByRole( 'button', { name: 'Restore all' } ) );
		const dialog = screen.getByRole( 'dialog' );
		await user.click( within( dialog ).getByRole( 'button', { name: 'Restore all' } ) );

		await waitFor( () => expect( restore.isDone() ).toBe( true ) );
	} );

	test( 'offers only Disable and Delete for an invalid rule', async () => {
		const user = userEvent.setup();
		mockSite();
		mockRules( {
			...rulesResponse,
			rules: [ { ...cacheRule, edge_state: 'invalid' } ],
		} );

		render( <EdgeRules siteSlug={ site.slug } />, { queryClient } );
		expect( await screen.findByText( 'Invalid' ) ).toBeVisible();

		await user.click( screen.getByRole( 'button', { name: /^Actions for/ } ) );
		expect( await screen.findByRole( 'menuitem', { name: 'Disable' } ) ).toBeInTheDocument();
		expect( screen.getByRole( 'menuitem', { name: 'Delete' } ) ).toBeInTheDocument();
		expect( screen.queryByRole( 'menuitem', { name: 'Enable' } ) ).not.toBeInTheDocument();
	} );

	test( 'shows rules the site doesn’t own without a menu', async () => {
		mockSite();
		mockRules( {
			...rulesResponse,
			rules: [ { ...cacheRule, scope: 'client', editable: false } ],
		} );

		render( <EdgeRules siteSlug={ site.slug } />, { queryClient } );

		expect(
			await screen.findByText( 'Cache bypass · Managed by WordPress.com · Added Nov 20, 2026' )
		).toBeVisible();
		expect( screen.queryByRole( 'button', { name: /^Actions for/ } ) ).not.toBeInTheDocument();
		expect( screen.getByRole( 'button', { name: 'Suspend all' } ) ).toHaveAttribute(
			'aria-disabled',
			'true'
		);
	} );

	test( 'shows an error, keeps Suspend all available and disables Add rule when the rules fail to load', async () => {
		mockSite();
		api()
			.get( `/wpcom/v2/sites/${ site.ID }/hosting/edge-rules` )
			.query( true )
			.reply( 500, { code: 'error', message: 'Something broke' } );
		queryClient.setQueryDefaults( siteEdgeRulesQuery( site.ID ).queryKey, { retry: false } );

		render( <EdgeRules siteSlug={ site.slug } />, { queryClient } );

		expect( await screen.findByText( 'We couldn’t load your edge rules.' ) ).toBeVisible();
		expect( screen.getByRole( 'button', { name: 'Suspend all' } ) ).not.toHaveAttribute(
			'aria-disabled',
			'true'
		);
		expect( screen.getByRole( 'button', { name: 'Add rule' } ) ).toHaveAttribute(
			'aria-disabled',
			'true'
		);
	} );

	test( 'renders the upsell when the site does not have the plan feature', async () => {
		mockSite( {
			...site,
			plan: {
				product_slug: 'personal-bundle',
				product_name_short: 'Personal',
				is_free: false,
				features: { active: [] },
			},
		} as unknown as Site );

		render( <EdgeRules siteSlug={ site.slug } />, { queryClient } );

		expect( await screen.findByText( 'Control traffic at the edge' ) ).toBeVisible();
		expect( screen.getByRole( 'button', { name: 'Upgrade plan' } ) ).toBeVisible();
		expect( screen.queryByText( 'Troubleshooting' ) ).not.toBeInTheDocument();
	} );
} );
