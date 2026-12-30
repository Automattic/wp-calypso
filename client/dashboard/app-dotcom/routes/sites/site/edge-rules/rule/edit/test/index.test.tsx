/**
 * @vitest-environment jsdom
 */

import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import SiteEdgeRulesEditScreen from '..';
import { queryClient, renderLoaded } from '../../../../../../../../test-utils';
import type { EdgeRule, EdgeRuleCatalog, Site } from '@automattic/api-core';

const site = {
	ID: 1,
	slug: 'test-site.wordpress.com',
	is_wpcom_atomic: true,
	plan: {
		product_slug: 'business-bundle',
		product_name_short: 'Business',
		is_free: false,
		features: { active: [ 'atomic', 'edge-rules' ] },
	},
} as Site;

const catalog: EdgeRuleCatalog = {
	catalog: [
		{
			rule_key: 'managed.cache_ignore_args',
			tier: 'managed',
			name: 'Ignore query args in cache',
			description: 'Leaves query args out of the cache key.',
			phase: 'cache',
			phase_label: 'Cache',
			scopes: [ 'site', 'domain' ],
			risk: 'medium',
			verification: 'response_observable',
			version: 1,
			input_schema: { properties: { ignore: { type: 'string', enum: [ 'value', 'arg' ] } } },
		},
		{
			rule_key: 'managed.security_fence',
			tier: 'managed',
			name: 'Security fence',
			description: 'Blocks requests.',
			phase: 'security',
			phase_label: 'Security',
			scopes: [ 'site', 'domain' ],
			risk: 'high',
			verification: 'not_measurable',
			version: 1,
			input_schema: { properties: { action: { type: 'string', enum: [ 'block', 'challenge' ] } } },
		},
		{
			rule_key: 'managed.ip_allowlist',
			tier: 'managed',
			name: 'IP allowlist',
			description: 'Lets trusted IP addresses skip rules.',
			phase: 'security',
			phase_label: 'Security',
			scopes: [ 'site', 'domain' ],
			risk: 'high',
			verification: 'not_measurable',
			version: 1,
			input_schema: {
				properties: { action: { type: 'string', enum: [ 'allow', 'skip_challenge' ] } },
			},
		},
	],
	matchers: {
		fields: {
			'http.path': { ops: [ 'eq', 'starts_with' ], keyed: false, description: 'Path' },
			'ip.src': { ops: [ 'eq', 'in', 'in_cidr' ], keyed: false, description: 'IP' },
		},
		operators: {},
		condition_logic: [ 'all' ],
		limits: {},
		rule_order: { min: 0, max: 1000, default: 0, description: '' },
	},
};

const rule = {
	atomic_edge_rule_id: 21,
	rule_name: 'utm',
	rule_key: 'managed.cache_ignore_args',
	desired_state: 'enabled',
	edge_state: 'live',
	description: 'Ads traffic',
	rule_order: 0,
	phase: 'cache',
	phase_label: 'Cache',
	scope: 'domain',
	domain_name: 'example.com',
	owner: 'site',
	editable: true,
	created_at: '2026-11-20T10:00:00Z',
	updated_at: '2026-11-20T10:00:00Z',
	rule_definition: {
		version: 1,
		input: {
			args: [ 'utm_source' ],
			ignore: 'arg',
			conditions: [ { field: 'http.path', op: 'starts_with', value: '/' } ],
		},
	},
} as EdgeRule;

const api = () => nock( 'https://public-api.wordpress.com' );

function mockPage( rules: EdgeRule[] = [ rule ] ) {
	api().get( `/rest/v1.1/sites/${ site.slug }` ).query( true ).reply( 200, site ).persist();
	api()
		.get( `/wpcom/v2/sites/${ site.ID }/hosting/edge-rules` )
		.query( true )
		.reply( 200, { rules, quota: null } )
		.persist();
	api()
		.get( `/wpcom/v2/sites/${ site.ID }/hosting/edge-rules/catalog` )
		.query( true )
		.reply( 200, catalog );
	api()
		.get( `/rest/v1.2/sites/${ site.ID }/domains` )
		.query( true )
		.reply( 200, { domains: [ { domain: 'example.com' } ] } );
	api()
		.get( `/wpcom/v2/sites/${ site.ID }/hosting/edge-cache/active` )
		.query( true )
		.reply( 200, true );
}

describe( '<SiteEdgeRulesEditScreen>', () => {
	afterEach( () => {
		delete window.app;
	} );

	test( 'keeps a block rule’s status code, drops it when the rule only challenges, and saves it to run after the allowlist', async () => {
		const user = userEvent.setup();
		const conditions = [ { field: 'ip.src', op: 'in_cidr', values: [ '192.0.2.0/24' ] } ];
		mockPage( [
			{
				...rule,
				rule_key: 'managed.security_fence',
				scope: 'site',
				domain_name: '',
				phase: 'security',
				rule_definition: { version: 1, input: { action: 'block', status_code: 451, conditions } },
			},
		] );
		api()
			.get( '/geo/' )
			.query( true )
			.reply( 200, { country_short: 'PL', country_long: 'Poland' } );

		await renderLoaded( <SiteEdgeRulesEditScreen siteSlug={ site.slug } ruleId={ 21 } />, {
			queryClient,
		} );

		await user.click( await screen.findByRole( 'radio', { name: 'Challenge' } ) );
		const challenge = { version: 1, input: { action: 'challenge', conditions } };
		const validateChallenge = api()
			.post( `/wpcom/v2/sites/${ site.ID }/hosting/edge-rules/validate`, {
				rule_key: 'managed.security_fence',
				rule_definition: challenge,
				scope: 'site',
			} )
			.reply( 200, { valid: true, normalized_rule_definition: challenge, warnings: [] } );
		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );
		await screen.findByRole( 'heading', { name: 'Review' } );
		expect( validateChallenge.isDone() ).toBe( true );

		await user.click( screen.getByRole( 'button', { name: 'Back' } ) );
		await user.click( screen.getByRole( 'radio', { name: 'Block' } ) );
		const block = { version: 1, input: { action: 'block', status_code: 451, conditions } };
		const validateBlock = api()
			.post( `/wpcom/v2/sites/${ site.ID }/hosting/edge-rules/validate`, {
				rule_key: 'managed.security_fence',
				rule_definition: block,
				scope: 'site',
			} )
			.reply( 200, { valid: true, normalized_rule_definition: block, warnings: [] } );
		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );
		await screen.findByRole( 'heading', { name: 'Review' } );
		expect( validateBlock.isDone() ).toBe( true );

		const update = api()
			.post( `/wpcom/v2/sites/${ site.ID }/hosting/edge-rules/21`, {
				rule_definition: block,
				description: 'Ads traffic',
				rule_order: 100,
			} )
			.reply( 202, { response_ticket: 't1', rule } );
		await user.click(
			await screen.findByRole( 'checkbox', { name: 'I understand this rule could block me' } )
		);
		const save = screen.getByRole( 'button', { name: 'Save changes' } );
		await waitFor( () => expect( save ).toBeEnabled() );
		await user.click( save );
		await waitFor( () => expect( update.isDone() ).toBe( true ) );
	} );

	test( 'doesn’t offer your IP address when the allowlist already has it', async () => {
		window.app = { ...window.app, clientIp: '203.0.113.10' };
		mockPage( [
			{
				...rule,
				rule_key: 'managed.ip_allowlist',
				scope: 'site',
				domain_name: '',
				phase: 'security',
				rule_definition: {
					version: 1,
					input: { action: 'allow', ips: [ '203.0.113.10/32' ] },
				},
			},
		] );

		await renderLoaded( <SiteEdgeRulesEditScreen siteSlug={ site.slug } ruleId={ 21 } />, {
			queryClient,
		} );

		expect( await screen.findByText( '203.0.113.10/32' ) ).toBeVisible();
		expect(
			screen.getByRole( 'button', { name: 'Add my IP address (203.0.113.10)' } )
		).toBeDisabled();
	} );

	test( 'keeps a country code that isn’t in the list', async () => {
		const user = userEvent.setup();
		const input = ( values: string[] ) => ( {
			action: 'challenge',
			conditions: [ { field: 'geo.country', op: 'in', values, negate: true } ],
		} );
		mockPage( [
			{
				...rule,
				rule_key: 'managed.security_fence',
				scope: 'site',
				phase: 'security',
				rule_definition: { version: 1, input: input( [ 'PL', 'T1' ] ) },
			},
		] );
		api().get( '/geo/' ).query( true ).reply( 200, { country_short: 'PL' } );

		await renderLoaded( <SiteEdgeRulesEditScreen siteSlug={ site.slug } ruleId={ 21 } />, {
			queryClient,
		} );

		expect( await screen.findByText( 'Poland' ) ).toBeVisible();
		expect( screen.getByText( 'T1' ) ).toBeVisible();
		await user.type( screen.getByLabelText( 'Countries' ), 'Iran' );

		const definition = { version: 1, input: input( [ 'PL', 'T1', 'IR' ] ) };
		const validate = api()
			.post( `/wpcom/v2/sites/${ site.ID }/hosting/edge-rules/validate`, {
				rule_key: 'managed.security_fence',
				rule_definition: definition,
				scope: 'site',
			} )
			.reply( 200, { valid: true, normalized_rule_definition: definition, warnings: [] } );
		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );
		await screen.findByRole( 'heading', { name: 'Review' } );
		expect( validate.isDone() ).toBe( true );
	} );

	test( 'opens a rule for one bot in the simple form, and adds another bot', async () => {
		const user = userEvent.setup();
		const bot = ( value: string ) => ( { field: 'http.user_agent', op: 'contains', value } );
		const definition = ( conditions: nock.DataMatcherMap[] ) => ( {
			version: 1,
			input: { action: 'challenge', conditions },
		} );
		mockPage( [
			{
				...rule,
				rule_key: 'managed.security_fence',
				scope: 'site',
				phase: 'security',
				rule_definition: definition( [ bot( 'AhrefsBot' ) ] ),
			},
		] );
		api().get( '/geo/' ).query( true ).reply( 200, { country_short: 'PL' } );

		await renderLoaded( <SiteEdgeRulesEditScreen siteSlug={ site.slug } ruleId={ 21 } />, {
			queryClient,
		} );

		expect( await screen.findByText( 'AhrefsBot' ) ).toBeVisible();
		await user.type( screen.getByLabelText( 'Bot names' ), 'SemrushBot' );

		const changed = definition( [
			{ logic: 'any', conditions: [ bot( 'AhrefsBot' ), bot( 'SemrushBot' ) ] },
		] );
		const validate = api()
			.post( `/wpcom/v2/sites/${ site.ID }/hosting/edge-rules/validate`, {
				rule_key: 'managed.security_fence',
				rule_definition: changed,
				scope: 'site',
			} )
			.reply( 200, { valid: true, normalized_rule_definition: changed, warnings: [] } );
		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );
		await screen.findByRole( 'heading', { name: 'Review' } );
		expect( validate.isDone() ).toBe( true );
	} );

	test( 'opens at step 2 with the rule filled in, and saves the changes', async () => {
		const user = userEvent.setup();
		mockPage();

		const { recordTracksEvent } = await renderLoaded(
			<SiteEdgeRulesEditScreen siteSlug={ site.slug } ruleId={ 21 } />,
			{ queryClient }
		);

		expect( await screen.findByRole( 'heading', { name: 'Set it up' } ) ).toBeVisible();
		expect( screen.getByText( 'This rule applies to example.com.' ) ).toBeVisible();
		expect( screen.queryByRole( 'radio', { name: 'One domain' } ) ).not.toBeInTheDocument();
		expect( screen.getByText( 'utm_source' ) ).toBeVisible();

		await user.type( screen.getByLabelText( 'Query parameters' ), 'gclid' );

		const definition = {
			version: 1,
			input: {
				conditions: [ { field: 'http.path', op: 'starts_with', value: '/' } ],
				args: [ 'utm_source', 'gclid' ],
				ignore: 'arg',
			},
		};
		const validate = api()
			.post( `/wpcom/v2/sites/${ site.ID }/hosting/edge-rules/validate`, {
				rule_key: 'managed.cache_ignore_args',
				rule_definition: definition,
				scope: 'domain',
				domain_name: 'example.com',
			} )
			.reply( 200, { valid: true, normalized_rule_definition: definition, warnings: [] } );

		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );
		expect( await screen.findByRole( 'heading', { name: 'Review' } ) ).toBeVisible();
		expect( validate.isDone() ).toBe( true );
		expect( screen.getByLabelText( 'Why are you adding this rule? (optional)' ) ).toHaveValue(
			'Ads traffic'
		);

		const update = api()
			.post( `/wpcom/v2/sites/${ site.ID }/hosting/edge-rules/21`, {
				rule_definition: definition,
				description: 'Ads traffic',
			} )
			.reply( 202, { response_ticket: 't1', rule: { ...rule, rule_definition: definition } } );

		await user.click( screen.getByRole( 'button', { name: 'Save changes' } ) );

		await waitFor( () => expect( update.isDone() ).toBe( true ) );
		const properties = { rule_key: 'managed.cache_ignore_args', source: 'ui', blog_id: site.ID };
		await waitFor( () =>
			expect( recordTracksEvent ).toHaveBeenLastCalledWith(
				'calypso_dashboard_edge_rules_rule_edited',
				properties
			)
		);
		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_dashboard_edge_rules_wizard_started',
			{ ...properties, mode: 'edit' }
		);
	} );

	test( 'explains when the rule is gone', async () => {
		mockPage( [] );

		await renderLoaded( <SiteEdgeRulesEditScreen siteSlug={ site.slug } ruleId={ 21 } />, {
			queryClient,
		} );

		expect(
			await screen.findByText( 'We couldn’t find this rule. It may have been deleted.' )
		).toBeVisible();
	} );

	test( 'refuses to edit a rule whose conditions only need one match', async () => {
		mockPage( [
			{
				...rule,
				rule_definition: {
					...rule.rule_definition,
					input: { ...rule.rule_definition.input, condition_logic: 'any' },
				},
			},
		] );

		await renderLoaded( <SiteEdgeRulesEditScreen siteSlug={ site.slug } ruleId={ 21 } />, {
			queryClient,
		} );

		expect( await screen.findByText( 'This rule can’t be edited here yet.' ) ).toBeVisible();
	} );

	test( 'refuses to edit a rule the site doesn’t own', async () => {
		mockPage( [ { ...rule, editable: false, scope: 'platform' } ] );

		await renderLoaded( <SiteEdgeRulesEditScreen siteSlug={ site.slug } ruleId={ 21 } />, {
			queryClient,
		} );

		expect(
			await screen.findByText( 'This rule is managed by WordPress.com and can’t be edited.' )
		).toBeVisible();
	} );
} );
