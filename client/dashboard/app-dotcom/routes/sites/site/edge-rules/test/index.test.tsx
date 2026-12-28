/**
 * @vitest-environment jsdom
 */

import { siteEdgeRulesQuery } from '@automattic/api-queries';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import SiteEdgeRulesScreen from '..';
import { queryClient, renderLoaded } from '../../../../../../test-utils';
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

describe( '<SiteEdgeRulesScreen>', () => {
	test( 'lists rules grouped by phase, in the order the edge runs them', async () => {
		mockSite();
		mockRules( rulesResponse );

		await renderLoaded( <SiteEdgeRulesScreen siteSlug={ site.slug } />, { queryClient } );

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
		expect( screen.getByText( 'Runs 1st' ) ).toBeVisible();
		expect( screen.getByText( 'Runs 2nd' ) ).toBeVisible();
		expect(
			screen.getByText( 'Rules run from the top. The first one that matches a request acts on it.' )
		).toBeVisible();
		expect( screen.getByText( 'Every rule that matches a request applies to it.' ) ).toBeVisible();

		expect(
			screen.getByText( 'Skip the edge cache where the path is /wp-login.php' )
		).toBeVisible();
		expect( screen.getByText( 'Why: The login page must never be cached.' ) ).toBeVisible();
		expect( screen.getByText( 'Cache bypass · All domains · Added Nov 20, 2026' ) ).toBeVisible();
		expect( screen.getByText( 'Enabled' ) ).toBeVisible();

		expect(
			screen.getByText( 'Redirect requests where the path starts with /old-blog to /blog' )
		).toBeVisible();
		expect( screen.getByText( 'Redirect · example.com · Added Nov 20, 2026' ) ).toBeVisible();
		expect( screen.getByText( 'Enabling…' ) ).toBeVisible();
	} );

	test( 'numbers only the groups that have a rule turned on', async () => {
		mockSite();
		mockRules( {
			...rulesResponse,
			rules: [ cacheRule, { ...redirectRule, desired_state: 'disabled', edge_state: 'disabled' } ],
		} );

		await renderLoaded( <SiteEdgeRulesScreen siteSlug={ site.slug } />, { queryClient } );

		expect( await screen.findByText( 'Runs 1st' ) ).toBeVisible();
		expect( screen.getByRole( 'heading', { name: 'Redirect' } ) ).toBeVisible();
		expect( screen.queryByText( 'Runs 2nd' ) ).not.toBeInTheDocument();
	} );

	test( 'shows an empty state when the site has no rules', async () => {
		mockSite();
		mockRules( { rules: [], quota: { site: { used: 0, limit: 20 } } } );

		await renderLoaded( <SiteEdgeRulesScreen siteSlug={ site.slug } />, { queryClient } );

		expect( await screen.findByText( 'Your site has no edge rules yet.' ) ).toBeVisible();
		expect( screen.getAllByRole( 'button', { name: 'Add rule' } ) ).toHaveLength( 2 );
		expect( screen.getByRole( 'button', { name: 'Pause all' } ) ).toHaveAttribute(
			'aria-disabled',
			'true'
		);
	} );

	test( 'disables a rule from its menu', async () => {
		const user = userEvent.setup();
		mockSite();
		mockRules( { ...rulesResponse, rules: [ cacheRule ] } );

		await renderLoaded( <SiteEdgeRulesScreen siteSlug={ site.slug } />, { queryClient } );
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
		expect( await screen.findByText( 'Disabling…' ) ).toBeVisible();
		expect( screen.queryByText( 'Pausing…' ) ).not.toBeInTheDocument();
	} );

	test( 'links to adding a rule and to editing one', async () => {
		const user = userEvent.setup();
		mockSite();
		mockRules( { ...rulesResponse, rules: [ cacheRule ] } );

		await renderLoaded( <SiteEdgeRulesScreen siteSlug={ site.slug } />, { queryClient } );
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

	test( 'doesn’t offer Edit for a rule the wizard can’t show in full', async () => {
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
					query: '',
					conditions: [ { field: 'http.path', op: 'eq', value: '/old' } ],
				},
			},
		} as EdgeRule;
		mockSite();
		mockRules( { ...rulesResponse, rules: [ rewriteRule ] } );

		await renderLoaded( <SiteEdgeRulesScreen siteSlug={ site.slug } />, { queryClient } );
		await screen.findByText( 'Serve /new where the path is /old' );

		await user.click( screen.getByRole( 'button', { name: /^Actions for/ } ) );
		expect( await screen.findByRole( 'menuitem', { name: 'Delete' } ) ).toBeInTheDocument();
		expect( screen.queryByRole( 'menuitem', { name: 'Edit' } ) ).not.toBeInTheDocument();
	} );

	test( 'disables Add rule when the site has used all its rules', async () => {
		mockSite();
		mockRules( { ...rulesResponse, quota: { site: { used: 20, limit: 20 } } } );

		await renderLoaded( <SiteEdgeRulesScreen siteSlug={ site.slug } />, { queryClient } );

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

		await renderLoaded( <SiteEdgeRulesScreen siteSlug={ site.slug } />, { queryClient } );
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

	test( 'pauses all rules after confirmation', async () => {
		const user = userEvent.setup();
		mockSite();
		mockRules( rulesResponse );

		const { recordTracksEvent } = await renderLoaded(
			<SiteEdgeRulesScreen siteSlug={ site.slug } />,
			{ queryClient }
		);
		await screen.findByText( 'Rules used: 2 of 20' );

		const pause = api()
			.post( `/wpcom/v2/sites/${ site.ID }/hosting/edge-rules/suspend-all` )
			.reply( 200, {
				response_ticket: 't3',
				suspended: 2,
				skipped_disabled: 0,
				skipped_wpcloud: 0,
			} );
		mockRules( rulesResponse );

		await user.click( screen.getByRole( 'button', { name: 'Pause all' } ) );
		const dialog = screen.getByRole( 'dialog' );
		await user.click( within( dialog ).getByRole( 'button', { name: 'Pause all' } ) );

		await waitFor( () => expect( pause.isDone() ).toBe( true ) );
		await waitFor( () =>
			expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_dashboard_edge_rules_all_paused', {
				source: 'ui',
				blog_id: site.ID,
			} )
		);
	} );

	test( 'resumes all rules after confirmation', async () => {
		const user = userEvent.setup();
		const pausedResponse = {
			...rulesResponse,
			rules: [ { ...cacheRule, desired_state: 'suspended', edge_state: 'disabled' } as EdgeRule ],
		};
		mockSite();
		mockRules( pausedResponse );

		const { recordTracksEvent } = await renderLoaded(
			<SiteEdgeRulesScreen siteSlug={ site.slug } />,
			{ queryClient }
		);
		await screen.findByText( 'Rules used: 2 of 20' );

		expect( await screen.findByText( 'Paused' ) ).toBeVisible();
		const resume = api()
			.post( `/wpcom/v2/sites/${ site.ID }/hosting/edge-rules/restore-all` )
			.reply( 200, { response_ticket: 't4', restored: 1 } );
		mockRules( rulesResponse );

		await user.click( screen.getByRole( 'button', { name: 'Resume all' } ) );
		const dialog = screen.getByRole( 'dialog' );
		await user.click( within( dialog ).getByRole( 'button', { name: 'Resume all' } ) );

		await waitFor( () => expect( resume.isDone() ).toBe( true ) );
		await waitFor( () =>
			expect( recordTracksEvent ).toHaveBeenCalledWith(
				'calypso_dashboard_edge_rules_all_resumed',
				{
					source: 'ui',
					blog_id: site.ID,
				}
			)
		);
	} );

	test( 'records each action on a rule once it succeeds', async () => {
		const user = userEvent.setup();
		const disabledRule = { ...cacheRule, desired_state: 'disabled', edge_state: 'disabled' };
		const openMenu = async () => {
			await waitFor( () =>
				expect( screen.getByRole( 'button', { name: /^Actions for/ } ) ).toBeEnabled()
			);
			await user.click( screen.getByRole( 'button', { name: /^Actions for/ } ) );
		};
		const rulePath = `/wpcom/v2/sites/${ site.ID }/hosting/edge-rules/12`;
		const properties = { rule_key: 'managed.cache_bypass', source: 'ui', blog_id: site.ID };
		mockSite();
		mockRules( { ...rulesResponse, rules: [ cacheRule ] } );

		const { recordTracksEvent } = await renderLoaded(
			<SiteEdgeRulesScreen siteSlug={ site.slug } />,
			{ queryClient }
		);

		api().post( `${ rulePath }/disable` ).reply( 500, { message: 'Something broke' } );
		await openMenu();
		await user.click( screen.getByRole( 'menuitem', { name: 'Disable' } ) );
		await openMenu();
		expect( recordTracksEvent ).not.toHaveBeenCalled();

		api().post( `${ rulePath }/disable` ).reply( 200, { rule: disabledRule } );
		mockRules( { ...rulesResponse, rules: [ disabledRule as EdgeRule ] } );
		await user.click( screen.getByRole( 'menuitem', { name: 'Disable' } ) );
		await screen.findByText( 'Disabled' );
		expect( recordTracksEvent ).toHaveBeenLastCalledWith(
			'calypso_dashboard_edge_rules_rule_disabled',
			properties
		);

		api().post( `${ rulePath }/enable` ).reply( 200, { rule: cacheRule } );
		mockRules( { ...rulesResponse, rules: [ cacheRule ] } );
		await openMenu();
		await user.click( screen.getByRole( 'menuitem', { name: 'Enable' } ) );
		await screen.findByText( 'Enabled' );
		expect( recordTracksEvent ).toHaveBeenLastCalledWith(
			'calypso_dashboard_edge_rules_rule_enabled',
			properties
		);

		api().delete( rulePath ).reply( 202, { response_ticket: 't1' } );
		mockRules( { ...rulesResponse, rules: [] } );
		await openMenu();
		await user.click( screen.getByRole( 'menuitem', { name: 'Delete' } ) );
		await user.click(
			within( screen.getByRole( 'dialog' ) ).getByRole( 'button', { name: 'Delete' } )
		);
		await screen.findByText( 'Your site has no edge rules yet.' );
		expect( recordTracksEvent ).toHaveBeenLastCalledWith(
			'calypso_dashboard_edge_rules_rule_deleted',
			properties
		);
		expect( recordTracksEvent ).toHaveBeenCalledTimes( 3 );
	} );

	test( 'disables Resume all when no rule is paused', async () => {
		mockSite();
		mockRules( { ...rulesResponse, rules: [ cacheRule ] } );

		await renderLoaded( <SiteEdgeRulesScreen siteSlug={ site.slug } />, { queryClient } );
		await screen.findByText( 'Enabled' );

		expect( screen.getByRole( 'button', { name: 'Pause all' } ) ).not.toHaveAttribute(
			'aria-disabled'
		);
		expect( screen.getByRole( 'button', { name: 'Resume all' } ) ).toHaveAttribute(
			'aria-disabled',
			'true'
		);
	} );

	test( 'disables Pause all when no rule is on', async () => {
		mockSite();
		mockRules( {
			...rulesResponse,
			rules: [
				{ ...cacheRule, desired_state: 'suspended', edge_state: 'disabled' },
				{ ...redirectRule, desired_state: 'disabled', edge_state: 'disabled' },
			],
		} );

		await renderLoaded( <SiteEdgeRulesScreen siteSlug={ site.slug } />, { queryClient } );
		expect( await screen.findByText( 'Paused' ) ).toBeVisible();
		expect( screen.getByText( 'Disabled' ) ).toBeVisible();

		expect( screen.getByRole( 'button', { name: 'Pause all' } ) ).toHaveAttribute(
			'aria-disabled',
			'true'
		);
		expect( screen.getByRole( 'button', { name: 'Resume all' } ) ).not.toHaveAttribute(
			'aria-disabled'
		);
	} );

	test( 'shows a paused rule and offers Enable and Disable', async () => {
		const user = userEvent.setup();
		const pausedRule = {
			...cacheRule,
			desired_state: 'suspended',
			edge_state: 'disabled',
		} as EdgeRule;
		mockSite();
		mockRules( { ...rulesResponse, rules: [ pausedRule ] } );

		await renderLoaded( <SiteEdgeRulesScreen siteSlug={ site.slug } />, { queryClient } );

		expect( await screen.findByText( 'Paused' ) ).toBeVisible();
		expect(
			screen.getByText( 'Paused by Pause all. Resume all will turn this rule back on.' )
		).toBeVisible();

		const disable = api()
			.post( `/wpcom/v2/sites/${ site.ID }/hosting/edge-rules/12/disable` )
			.reply( 200, {
				response_ticket: 't5',
				rule: { ...cacheRule, desired_state: 'disabled', edge_state: 'disabled' },
			} );
		mockRules( {
			...rulesResponse,
			rules: [ { ...cacheRule, desired_state: 'disabled', edge_state: 'disabled' } ],
		} );

		await user.click( screen.getByRole( 'button', { name: /^Actions for/ } ) );
		expect( await screen.findByRole( 'menuitem', { name: 'Enable' } ) ).toBeInTheDocument();
		await user.click( screen.getByRole( 'menuitem', { name: 'Disable' } ) );

		await waitFor( () => expect( disable.isDone() ).toBe( true ) );
		await waitFor( () =>
			expect(
				screen.queryByText( 'Paused by Pause all. Resume all will turn this rule back on.' )
			).not.toBeInTheDocument()
		);
		expect( screen.getByText( 'Disabled' ) ).toBeVisible();
		expect( screen.queryByText( 'Paused' ) ).not.toBeInTheDocument();
	} );

	test( 'shows a rule being paused as pausing', async () => {
		mockSite();
		mockRules( {
			...rulesResponse,
			rules: [ { ...cacheRule, desired_state: 'suspended', edge_state: 'pending' } ],
		} );

		await renderLoaded( <SiteEdgeRulesScreen siteSlug={ site.slug } />, { queryClient } );

		expect( await screen.findByText( 'Pausing…' ) ).toBeVisible();
		expect( screen.queryByText( 'Enabling…' ) ).not.toBeInTheDocument();
	} );

	test( 'offers only Disable and Delete for an invalid rule', async () => {
		const user = userEvent.setup();
		mockSite();
		mockRules( {
			...rulesResponse,
			rules: [ { ...cacheRule, edge_state: 'invalid' } ],
		} );

		await renderLoaded( <SiteEdgeRulesScreen siteSlug={ site.slug } />, { queryClient } );
		expect( await screen.findByText( 'Invalid' ) ).toBeVisible();

		await user.click( screen.getByRole( 'button', { name: /^Actions for/ } ) );
		expect( await screen.findByRole( 'menuitem', { name: 'Disable' } ) ).toBeInTheDocument();
		expect( screen.getByRole( 'menuitem', { name: 'Delete' } ) ).toBeInTheDocument();
		expect( screen.queryByRole( 'menuitem', { name: 'Enable' } ) ).not.toBeInTheDocument();
	} );

	test( 'offers only Disable and Delete for an invalid paused rule', async () => {
		const user = userEvent.setup();
		mockSite();
		mockRules( {
			...rulesResponse,
			rules: [ { ...cacheRule, desired_state: 'suspended', edge_state: 'invalid' } ],
		} );

		await renderLoaded( <SiteEdgeRulesScreen siteSlug={ site.slug } />, { queryClient } );
		expect( await screen.findByText( 'Invalid' ) ).toBeVisible();
		expect(
			screen.queryByText( 'Paused by Pause all. Resume all will turn this rule back on.' )
		).not.toBeInTheDocument();

		await user.click( screen.getByRole( 'button', { name: /^Actions for/ } ) );
		expect( await screen.findByRole( 'menuitem', { name: 'Disable' } ) ).toBeInTheDocument();
		expect( screen.queryByRole( 'menuitem', { name: 'Enable' } ) ).not.toBeInTheDocument();
	} );

	test( 'shows rules the site doesn’t own without a menu', async () => {
		mockSite();
		mockRules( {
			...rulesResponse,
			rules: [ { ...cacheRule, scope: 'client', editable: false } ],
		} );

		await renderLoaded( <SiteEdgeRulesScreen siteSlug={ site.slug } />, { queryClient } );

		expect(
			await screen.findByText( 'Cache bypass · Managed by WordPress.com · Added Nov 20, 2026' )
		).toBeVisible();
		expect( screen.queryByRole( 'button', { name: /^Actions for/ } ) ).not.toBeInTheDocument();
		expect( screen.getByRole( 'button', { name: 'Pause all' } ) ).toHaveAttribute(
			'aria-disabled',
			'true'
		);
	} );

	test( 'shows an error, keeps Pause all and Resume all available and disables Add rule when the rules fail to load', async () => {
		mockSite();
		api()
			.get( `/wpcom/v2/sites/${ site.ID }/hosting/edge-rules` )
			.query( true )
			.reply( 500, { code: 'error', message: 'Something broke' } );
		queryClient.setQueryDefaults( siteEdgeRulesQuery( site.ID ).queryKey, { retry: false } );

		await renderLoaded( <SiteEdgeRulesScreen siteSlug={ site.slug } />, { queryClient } );

		expect( await screen.findByText( 'We couldn’t load your edge rules.' ) ).toBeVisible();
		expect( screen.getByRole( 'button', { name: 'Pause all' } ) ).not.toHaveAttribute(
			'aria-disabled',
			'true'
		);
		expect( screen.getByRole( 'button', { name: 'Resume all' } ) ).not.toHaveAttribute(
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

		await renderLoaded( <SiteEdgeRulesScreen siteSlug={ site.slug } />, { queryClient } );

		expect( await screen.findByText( 'Control traffic at the edge' ) ).toBeVisible();
		expect( screen.getByRole( 'button', { name: 'Upgrade plan' } ) ).toBeVisible();
		expect( screen.queryByText( 'Troubleshooting' ) ).not.toBeInTheDocument();
	} );
} );
