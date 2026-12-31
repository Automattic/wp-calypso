/**
 * @vitest-environment jsdom
 */

import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import SiteEdgeRulesAddScreen from '..';
import { queryClient, renderLoaded } from '../../../../../../../test-utils';
import type { EdgeRuleCatalog, Site } from '@automattic/api-core';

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

const conditionsSchema = { type: 'array' };

const catalog: EdgeRuleCatalog = {
	catalog: [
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
			input_schema: {
				properties: {
					action: { type: 'string', enum: [ 'block', 'challenge' ] },
					conditions: conditionsSchema,
				},
			},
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
				properties: {
					action: { type: 'string', enum: [ 'allow', 'skip_challenge' ] },
					ips: { type: 'array' },
					conditions: conditionsSchema,
				},
			},
		},
		{
			rule_key: 'managed.block_ai_crawlers',
			tier: 'managed',
			name: 'Block AI crawlers',
			description: 'Blocks AI crawlers.',
			phase: 'security',
			phase_label: 'Security',
			scopes: [ 'site', 'domain' ],
			risk: 'high',
			verification: 'not_measurable',
			version: 1,
			input_schema: { properties: {} },
		},
		{
			rule_key: 'managed.challenge_ai_crawlers',
			tier: 'managed',
			name: 'Challenge AI crawlers',
			description: 'Challenges AI crawlers.',
			phase: 'security',
			phase_label: 'Security',
			scopes: [ 'site', 'domain' ],
			risk: 'medium',
			verification: 'not_measurable',
			version: 1,
			input_schema: { properties: {} },
		},
		{
			rule_key: 'managed.block_bad_asns',
			tier: 'managed',
			name: 'Block known bad ASNs',
			description: 'Blocks bad networks.',
			phase: 'security',
			phase_label: 'Security',
			scopes: [ 'site', 'domain' ],
			risk: 'high',
			verification: 'not_measurable',
			version: 1,
			input_schema: { properties: {} },
		},
		{
			rule_key: 'managed.redirect',
			tier: 'managed',
			name: 'Redirect',
			description: 'Redirects matching requests.',
			phase: 'redirect',
			phase_label: 'Redirect',
			scopes: [ 'site', 'domain' ],
			risk: 'medium',
			verification: 'response_observable',
			version: 1,
			input_schema: {
				properties: {
					target_url: { type: 'string' },
					status_code: { type: 'integer', enum: [ 301, 302, 307, 308 ] },
					preserve_query: { type: 'boolean' },
					conditions: conditionsSchema,
				},
			},
		},
		{
			rule_key: 'managed.cache_bypass',
			tier: 'managed',
			name: 'Cache bypass',
			description: 'Skips the edge cache.',
			phase: 'cache',
			phase_label: 'Cache',
			scopes: [ 'site', 'domain' ],
			risk: 'medium',
			verification: 'response_observable',
			version: 1,
			input_schema: { properties: { conditions: conditionsSchema } },
		},
		{
			rule_key: 'managed.rewrite',
			tier: 'managed',
			name: 'Rewrite',
			description: 'Rewrite.',
			phase: 'rewrite',
			phase_label: 'Rewrite',
			scopes: [ 'site', 'domain' ],
			risk: 'medium',
			verification: 'origin_observable',
			version: 1,
			input_schema: { properties: { conditions: conditionsSchema } },
		},
		{
			rule_key: 'managed.request_header',
			tier: 'managed',
			name: 'Request header',
			description: 'Request header.',
			phase: 'request_headers',
			phase_label: 'Request Headers',
			scopes: [ 'site', 'domain' ],
			risk: 'low',
			verification: 'origin_observable',
			version: 1,
			input_schema: {
				properties: {
					operation: { type: 'string', enum: [ 'set', 'remove' ] },
					conditions: conditionsSchema,
				},
			},
		},
		{
			rule_key: 'managed.response_header',
			tier: 'managed',
			name: 'Response header',
			description: 'Response header.',
			phase: 'response_headers',
			phase_label: 'Response Headers',
			scopes: [ 'site', 'domain' ],
			risk: 'low',
			verification: 'origin_observable',
			version: 1,
			input_schema: {
				properties: {
					operation: { type: 'string', enum: [ 'set', 'remove' ] },
					conditions: conditionsSchema,
				},
			},
		},
	],
	matchers: {
		fields: {
			'http.path': {
				ops: [ 'eq', 'neq', 'in', 'starts_with' ],
				keyed: false,
				description: 'Path',
			},
			'http.cookie': { ops: [ 'eq', 'exists' ], keyed: true, description: 'Cookie' },
			'ip.src': { ops: [ 'eq', 'neq', 'in', 'in_cidr' ], keyed: false, description: 'IP' },
			'geo.country': { ops: [ 'eq', 'neq', 'in' ], keyed: false, description: 'Country' },
			'http.user_agent': {
				ops: [ 'eq', 'neq', 'in', 'starts_with', 'contains' ],
				keyed: false,
				description: 'User agent',
			},
		},
		operators: {},
		condition_logic: [ 'all', 'any' ],
		limits: {},
		rule_order: { min: 0, max: 1000, default: 0, description: '' },
	},
};

const api = () => nock( 'https://public-api.wordpress.com' );

const visitorIp = '203.0.113.10';

function mockGeo() {
	api().get( '/geo/' ).query( true ).reply( 200, { country_short: 'PL', country_long: 'Poland' } );
}

function validResponse( definition: object ) {
	return { valid: true, normalized_rule_definition: definition, warnings: [] };
}

function mockValidate( ruleKey: string, definition: nock.DataMatcherMap ) {
	return api()
		.post( `/wpcom/v2/sites/${ site.ID }/hosting/edge-rules/validate`, {
			rule_key: ruleKey,
			rule_definition: definition,
			scope: 'site',
		} )
		.reply( 200, validResponse( definition ) );
}

function mockPage( { edgeCacheActive = true } = {} ) {
	api().get( `/rest/v1.1/sites/${ site.slug }` ).query( true ).reply( 200, site ).persist();
	api()
		.get( `/wpcom/v2/sites/${ site.ID }/hosting/edge-rules/catalog` )
		.query( true )
		.reply( 200, catalog );
	api()
		.get( `/rest/v1.2/sites/${ site.ID }/domains` )
		.query( true )
		.reply( 200, {
			domains: [ { domain: 'test-site.wordpress.com' }, { domain: 'example.com' } ],
		} );
	api()
		.get( `/wpcom/v2/sites/${ site.ID }/hosting/edge-cache/active` )
		.query( true )
		.reply( 200, edgeCacheActive );
}

async function findRuleType( name: RegExp ) {
	await userEvent.click( await screen.findByRole( 'button', { name: 'Build your own rule' } ) );
	const ruleTypes = screen.getByRole( 'list', { name: 'Build your own' } );
	return within( ruleTypes ).getByRole( 'button', { name } );
}

const redirectDefinition = {
	version: 1,
	input: {
		conditions: [ { field: 'http.path', op: 'eq', value: '/old' } ],
		target_url: '/new',
		status_code: 301,
		preserve_query: true,
	},
};

describe( '<SiteEdgeRulesAddScreen>', () => {
	beforeEach( () => {
		window.app = { ...window.app, clientIp: visitorIp };
	} );

	afterEach( () => {
		vi.restoreAllMocks();
		delete window.app;
	} );

	test( 'offers one entry per v1 rule type, with its impact, once you choose to build your own', async () => {
		const user = userEvent.setup();
		mockPage();

		await renderLoaded( <SiteEdgeRulesAddScreen siteSlug={ site.slug } />, { queryClient } );

		expect( await screen.findByRole( 'heading', { name: 'Choose a rule' } ) ).toBeVisible();
		expect( screen.queryByRole( 'list', { name: 'Build your own' } ) ).not.toBeInTheDocument();
		await user.click(
			screen.getByRole( 'button', { name: 'Build your own rule', expanded: false } )
		);
		const ruleTypes = within( screen.getByRole( 'list', { name: 'Build your own' } ) );
		expect( ruleTypes.getByRole( 'button', { name: /^Redirect/ } ) ).toBeVisible();
		expect( ruleTypes.getByRole( 'button', { name: /^Rewrite/ } ) ).toBeVisible();
		expect( ruleTypes.getByRole( 'button', { name: /^Cache bypass/ } ) ).toBeVisible();
		expect( ruleTypes.getByRole( 'button', { name: /^Request header/ } ) ).toBeVisible();
		expect( ruleTypes.getByRole( 'button', { name: /^Response header/ } ) ).toBeVisible();
		expect( ruleTypes.getByRole( 'button', { name: /^IP allowlist/ } ) ).toBeVisible();
		expect( ruleTypes.getByRole( 'button', { name: /^Block or challenge/ } ) ).toBeVisible();
		expect( ruleTypes.getByRole( 'button', { name: /^Block AI crawlers/ } ) ).toBeVisible();
		expect( ruleTypes.getByRole( 'button', { name: /^Challenge AI crawlers/ } ) ).toBeVisible();
		expect(
			ruleTypes.queryByRole( 'button', { name: /Block known bad networks/ } )
		).not.toBeInTheDocument();
		expect( ruleTypes.getAllByText( 'Medium impact' ) ).toHaveLength( 4 );
		expect( ruleTypes.getAllByText( 'Low impact' ) ).toHaveLength( 2 );
		expect( ruleTypes.getAllByText( 'High impact' ) ).toHaveLength( 3 );
	} );

	test( 'fills in a WordPress admin rule for your IP address, and warns if you take it out', async () => {
		const user = userEvent.setup();
		mockPage();
		mockGeo();

		await renderLoaded( <SiteEdgeRulesAddScreen siteSlug={ site.slug } />, { queryClient } );

		await user.click(
			await screen.findByRole( 'button', {
				name: /^Only let my IP addresses into WordPress admin/,
			} )
		);
		const ips = within( screen.getByRole( 'group', { name: 'Condition 1' } ) );
		const paths = within( screen.getByRole( 'group', { name: 'Condition 2' } ) );
		expect( ips.getByText( visitorIp ) ).toBeVisible();
		expect( ips.getByRole( 'combobox', { name: 'How' } ) ).toHaveDisplayValue(
			'is not in the range'
		);
		expect( paths.getByText( '/wp-admin/' ) ).toBeVisible();
		expect( paths.getByText( '/wp-login.php' ) ).toBeVisible();

		const definition = ( range: string ) => ( {
			version: 1,
			input: {
				conditions: [
					{ field: 'ip.src', op: 'in_cidr', values: [ range ], negate: true },
					{
						logic: 'any',
						conditions: [
							{ field: 'http.path', op: 'starts_with', value: '/wp-admin/' },
							{ field: 'http.path', op: 'starts_with', value: '/wp-login.php' },
						],
					},
					{ field: 'http.path', op: 'eq', value: '/wp-admin/admin-ajax.php', negate: true },
				],
				action: 'block',
			},
		} );
		mockValidate( 'managed.security_fence', definition( `${ visitorIp }/32` ) );
		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );
		await screen.findByRole( 'heading', { name: 'Review' } );
		await waitFor( () =>
			expect( screen.getByRole( 'button', { name: 'Add rule' } ) ).toBeEnabled()
		);

		await user.click( screen.getByRole( 'button', { name: 'Back' } ) );
		const range = within( screen.getByRole( 'group', { name: 'Condition 1' } ) );
		await user.click( range.getByRole( 'button', { name: 'Remove item' } ) );
		await user.type( range.getByLabelText( 'Values' ), '198.51.100.0/24' );
		mockValidate( 'managed.security_fence', definition( '198.51.100.0/24' ) );
		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );

		expect( await screen.findByText( 'This rule could block you' ) ).toBeVisible();
		expect( screen.getByRole( 'button', { name: 'Add rule' } ) ).toBeDisabled();
	} );

	test( 'lets you challenge AI crawlers instead of blocking them', async () => {
		const user = userEvent.setup();
		mockPage();

		await renderLoaded( <SiteEdgeRulesAddScreen siteSlug={ site.slug } />, { queryClient } );

		await user.click(
			await screen.findByRole( 'button', { name: /^Keep AI crawlers off my site/ } )
		);
		expect( screen.getByRole( 'radio', { name: 'Block' } ) ).toBeChecked();
		await user.click( screen.getByRole( 'radio', { name: 'Challenge' } ) );

		const validate = mockValidate( 'managed.challenge_ai_crawlers', { version: 1, input: {} } );
		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );

		expect( await screen.findByRole( 'heading', { name: 'Review' } ) ).toBeVisible();
		expect( validate.isDone() ).toBe( true );
	} );

	test( 'keeps a starting point’s edits, and clears them when you build your own', async () => {
		const user = userEvent.setup();
		mockPage();

		await renderLoaded( <SiteEdgeRulesAddScreen siteSlug={ site.slug } />, { queryClient } );

		const neverCache = { name: /^Never cache a page/ };
		await user.click( await screen.findByRole( 'button', neverCache ) );
		await user.type( screen.getByLabelText( 'Path' ), '/cart' );
		await user.click( screen.getByRole( 'button', { name: 'Back' } ) );
		await user.click( screen.getByRole( 'button', neverCache ) );
		expect( screen.getByLabelText( 'Path' ) ).toHaveValue( '/cart' );

		await user.click( screen.getByRole( 'radio', { name: 'This page and everything under it' } ) );
		const validate = mockValidate( 'managed.cache_bypass', {
			version: 1,
			input: { conditions: [ { field: 'http.path', op: 'starts_with', value: '/cart' } ] },
		} );
		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );
		await screen.findByRole( 'heading', { name: 'Review' } );
		expect( validate.isDone() ).toBe( true );
		await user.click( screen.getByRole( 'button', { name: 'Back' } ) );

		await user.click( screen.getByRole( 'button', { name: 'Back' } ) );
		await user.click( await findRuleType( /^Cache bypass/ ) );
		expect( screen.getByLabelText( 'Value' ) ).toHaveValue( '' );
	} );

	test( 'asks for a path that starts with a slash, and keeps the values when you add conditions', async () => {
		const user = userEvent.setup();
		mockPage();

		await renderLoaded( <SiteEdgeRulesAddScreen siteSlug={ site.slug } />, { queryClient } );

		await user.click( await screen.findByRole( 'button', { name: /^Redirect an old URL/ } ) );
		await user.type( screen.getByLabelText( 'Old path' ), 'old' );
		await user.type( screen.getByLabelText( 'New address' ), '/new' );
		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );
		expect( screen.getByLabelText( 'Old path' ) ).toHaveAccessibleDescription(
			expect.stringContaining( '“old” isn’t a path. Paths start with a slash.' )
		);

		await user.clear( screen.getByLabelText( 'Old path' ) );
		await user.type( screen.getByLabelText( 'Old path' ), '/old?a=1' );
		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );
		expect( screen.getByText( /^“\/old\?a=1” can’t match any requests/ ) ).toBeVisible();

		await user.clear( screen.getByLabelText( 'Old path' ) );
		await user.type( screen.getByLabelText( 'Old path' ), '/old' );
		await user.click( screen.getByRole( 'button', { name: 'Add more conditions' } ) );
		expect( screen.getByRole( 'button', { name: 'Add condition' } ) ).toHaveFocus();
		expect( screen.getByLabelText( 'Value' ) ).toHaveValue( '/old' );
		expect( screen.getByLabelText( 'Redirect to' ) ).toHaveValue( '/new' );

		const validate = mockValidate( 'managed.redirect', redirectDefinition );
		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );
		await screen.findByRole( 'heading', { name: 'Review' } );
		expect( validate.isDone() ).toBe( true );
	} );

	test( 'goes back to the simple form when you choose the same starting point again, unless you added conditions', async () => {
		const user = userEvent.setup();
		mockPage();

		await renderLoaded( <SiteEdgeRulesAddScreen siteSlug={ site.slug } />, { queryClient } );

		const redirect = { name: /^Redirect an old URL/ };
		const chooseAgain = async () => {
			await user.click( screen.getByRole( 'button', { name: 'Back' } ) );
			await user.click( screen.getByRole( 'button', redirect ) );
		};
		await user.click( await screen.findByRole( 'button', redirect ) );

		await user.click( screen.getByRole( 'button', { name: 'Add more conditions' } ) );
		await user.click( screen.getByRole( 'button', { name: 'Add condition' } ) );
		await user.selectOptions( screen.getAllByLabelText( 'Matches on' )[ 0 ], 'ip.src' );
		await chooseAgain();
		expect( screen.getByLabelText( 'Old path' ) ).toHaveValue( '' );

		await user.type( screen.getByLabelText( 'Old path' ), '/old' );
		await user.click( screen.getByRole( 'button', { name: 'Add more conditions' } ) );
		await chooseAgain();
		expect( screen.getByLabelText( 'Old path' ) ).toHaveValue( '/old' );

		await user.click( screen.getByRole( 'button', { name: 'Add more conditions' } ) );
		await user.click( screen.getByRole( 'button', { name: 'Add condition' } ) );
		await user.type( screen.getAllByLabelText( 'Value' )[ 1 ], '/o' );
		await chooseAgain();
		expect( screen.getAllByLabelText( 'Value' ) ).toHaveLength( 2 );
	} );

	test( 'asks for confirmation before adding a rule that could block you', async () => {
		const user = userEvent.setup();
		mockPage();
		mockGeo();

		await renderLoaded( <SiteEdgeRulesAddScreen siteSlug={ site.slug } />, { queryClient } );

		await user.click( await findRuleType( /^Block or challenge/ ) );
		expect( screen.getByRole( 'radio', { name: 'Block' } ) ).toBeChecked();
		expect( screen.getByLabelText( 'Matches on' ) ).toHaveValue( 'geo.country' );
		await user.type( screen.getByLabelText( 'Countries' ), 'pol{Enter}germany' );

		const validate = mockValidate( 'managed.security_fence', {
			version: 1,
			input: {
				conditions: [ { field: 'geo.country', op: 'in', values: [ 'PL', 'DE' ] } ],
				action: 'block',
			},
		} );
		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );
		await screen.findByRole( 'heading', { name: 'Review' } );
		expect( validate.isDone() ).toBe( true );

		expect( await screen.findByText( 'This rule could block you' ) ).toBeVisible();
		expect(
			screen.getByText( /You seem to be visiting from the IP address 203\.0\.113\.10, in Poland\./ )
		).toBeVisible();
		expect( screen.getByRole( 'button', { name: 'Add rule' } ) ).toBeDisabled();

		await user.click(
			screen.getByRole( 'checkbox', { name: 'I understand this rule could block me' } )
		);
		expect( screen.getByRole( 'button', { name: 'Add rule' } ) ).toBeEnabled();
	} );

	test( 'asks again after a confirmed rule changes', async () => {
		const user = userEvent.setup();
		mockPage();
		mockGeo();

		await renderLoaded( <SiteEdgeRulesAddScreen siteSlug={ site.slug } />, { queryClient } );

		await user.click( await findRuleType( /^Block or challenge/ ) );
		await user.type( screen.getByLabelText( 'Countries' ), 'Poland' );

		const conditions = [ { field: 'geo.country', op: 'in', values: [ 'PL' ] } ];
		mockValidate( 'managed.security_fence', {
			version: 1,
			input: { conditions, action: 'block' },
		} );
		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );
		await user.click(
			await screen.findByRole( 'checkbox', { name: 'I understand this rule could block me' } )
		);
		expect( screen.getByRole( 'button', { name: 'Add rule' } ) ).toBeEnabled();

		await user.click( screen.getByRole( 'button', { name: 'Back' } ) );
		await user.type( screen.getByLabelText( 'Countries' ), 'Germany' );
		const changed = [ { field: 'geo.country', op: 'in', values: [ 'PL', 'DE' ] } ];
		mockValidate( 'managed.security_fence', {
			version: 1,
			input: { conditions: changed, action: 'block' },
		} );
		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );

		expect(
			await screen.findByRole( 'checkbox', { name: 'I understand this rule could block me' } )
		).not.toBeChecked();
		expect( screen.getByRole( 'button', { name: 'Add rule' } ) ).toBeDisabled();
	} );

	test( 'says when it can’t tell whether a rule matches you', async () => {
		const user = userEvent.setup();
		mockPage();
		api().get( '/geo/' ).query( true ).reply( 500 );

		await renderLoaded( <SiteEdgeRulesAddScreen siteSlug={ site.slug } />, { queryClient } );

		await user.click( await findRuleType( /^Block or challenge/ ) );
		await user.type( screen.getByLabelText( 'Countries' ), 'China' );

		mockValidate( 'managed.security_fence', {
			version: 1,
			input: {
				conditions: [ { field: 'geo.country', op: 'in', values: [ 'CN' ] } ],
				action: 'block',
			},
		} );
		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );

		expect( await screen.findByText( 'This rule might block you' ) ).toBeVisible();
		expect( screen.getByText( /We couldn’t check whether this rule matches/ ) ).toBeVisible();
		expect( screen.getByRole( 'button', { name: 'Add rule' } ) ).toBeDisabled();
	} );

	test( 'leaves your IP address out of a rule that could block you', async () => {
		const user = userEvent.setup();
		mockPage();
		mockGeo();

		await renderLoaded( <SiteEdgeRulesAddScreen siteSlug={ site.slug } />, { queryClient } );

		await user.click( await findRuleType( /^Block or challenge/ ) );
		await user.type( screen.getByLabelText( 'Countries' ), 'Poland' );

		mockValidate( 'managed.security_fence', {
			version: 1,
			input: {
				conditions: [ { field: 'geo.country', op: 'in', values: [ 'PL' ] } ],
				action: 'block',
			},
		} );
		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );
		await screen.findByText( 'This rule could block you' );

		const validate = mockValidate( 'managed.security_fence', {
			version: 1,
			input: {
				conditions: [
					{ field: 'geo.country', op: 'in', values: [ 'PL' ] },
					{ field: 'ip.src', op: 'eq', value: visitorIp, negate: true },
				],
				action: 'block',
			},
		} );
		await user.click(
			screen.getByRole( 'button', { name: `Don’t apply it to my IP address (${ visitorIp })` } )
		);

		await waitFor( () => expect( validate.isDone() ).toBe( true ) );
		await waitFor( () =>
			expect( screen.queryByText( 'This rule could block you' ) ).not.toBeInTheDocument()
		);
		expect( screen.getByRole( 'heading', { name: 'Review' } ) ).toBeVisible();
		expect( screen.getByRole( 'button', { name: 'Add rule' } ) ).toBeEnabled();
	} );

	test( 'doesn’t warn about a rule that only challenges', async () => {
		const user = userEvent.setup();
		mockPage();
		mockGeo();

		await renderLoaded( <SiteEdgeRulesAddScreen siteSlug={ site.slug } />, { queryClient } );

		await user.click( await findRuleType( /^Block or challenge/ ) );
		await user.click( screen.getByRole( 'radio', { name: 'Challenge' } ) );
		await user.type( screen.getByLabelText( 'Countries' ), 'Poland' );

		const validate = mockValidate( 'managed.security_fence', {
			version: 1,
			input: {
				conditions: [ { field: 'geo.country', op: 'in', values: [ 'PL' ] } ],
				action: 'challenge',
			},
		} );
		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );
		await screen.findByRole( 'heading', { name: 'Review' } );

		expect( validate.isDone() ).toBe( true );
		expect( screen.queryByText( 'This rule could block you' ) ).not.toBeInTheDocument();
		expect( screen.getByRole( 'button', { name: 'Add rule' } ) ).toBeEnabled();
	} );

	test( 'adds your IP address to an allowlist that needs no conditions', async () => {
		const user = userEvent.setup();
		mockPage();

		await renderLoaded( <SiteEdgeRulesAddScreen siteSlug={ site.slug } />, { queryClient } );

		await user.click( await findRuleType( /^IP allowlist/ ) );
		expect( screen.queryByLabelText( 'Matches on' ) ).not.toBeInTheDocument();

		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );
		expect( screen.getByText( 'Enter at least one IP address.' ) ).toBeVisible();

		await user.type( screen.getByLabelText( 'IP addresses' ), '198.51.100.0/24' );
		const addMyIp = screen.getByRole( 'button', {
			name: `Add my IP address (${ visitorIp })`,
		} );
		await user.click( addMyIp );
		expect( screen.getByText( '198.51.100.0/24' ) ).toBeVisible();
		expect( screen.getByText( visitorIp ) ).toBeVisible();
		expect( addMyIp ).toBeDisabled();

		const validate = mockValidate( 'managed.ip_allowlist', {
			version: 1,
			input: { action: 'allow', ips: [ '198.51.100.0/24', visitorIp ] },
		} );
		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );

		expect( await screen.findByRole( 'heading', { name: 'Review' } ) ).toBeVisible();
		expect( validate.isDone() ).toBe( true );
	} );

	test( 'marks a value that’s wrong, and takes a pasted column of values', async () => {
		const user = userEvent.setup();
		mockPage();

		await renderLoaded( <SiteEdgeRulesAddScreen siteSlug={ site.slug } />, { queryClient } );

		await user.click( await findRuleType( /^IP allowlist/ ) );
		await user.type( screen.getByLabelText( 'IP addresses' ), '203.0.113' );
		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );

		const error = '“203.0.113” isn’t an IP address or range.';
		expect( screen.getByRole( 'heading', { name: 'Set it up' } ) ).toBeVisible();
		expect( screen.getByLabelText( 'IP addresses' ) ).toHaveAccessibleDescription(
			expect.stringContaining( error )
		);

		await user.click( screen.getByRole( 'button', { name: 'Remove item' } ) );
		expect( screen.queryByText( error ) ).not.toBeInTheDocument();

		await user.click( screen.getByLabelText( 'IP addresses' ) );
		await user.paste( '198.51.100.1\n198.51.100.2\n' );
		expect( screen.getByText( '198.51.100.1' ) ).toBeVisible();
		expect( screen.getByText( '198.51.100.2' ) ).toBeVisible();
	} );

	test( 'saves a negated operator, and removes a condition', async () => {
		const user = userEvent.setup();
		mockPage();

		await renderLoaded( <SiteEdgeRulesAddScreen siteSlug={ site.slug } />, { queryClient } );

		await user.click( await findRuleType( /^Cache bypass/ ) );
		await user.selectOptions( screen.getByLabelText( 'How' ), 'doesn’t start with' );
		await user.type( screen.getByLabelText( 'Value' ), '/shop' );
		await user.click( screen.getByRole( 'button', { name: 'Add condition' } ) );
		await user.click( screen.getByRole( 'button', { name: 'Remove condition 2' } ) );
		expect( screen.getByRole( 'button', { name: 'Add condition' } ) ).toHaveFocus();

		const validate = mockValidate( 'managed.cache_bypass', {
			version: 1,
			input: {
				conditions: [ { field: 'http.path', op: 'starts_with', value: '/shop', negate: true } ],
			},
		} );
		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );
		await screen.findByRole( 'heading', { name: 'Review' } );
		expect( validate.isDone() ).toBe( true );
	} );

	test( 'sets up a rewrite', async () => {
		const user = userEvent.setup();
		mockPage();

		await renderLoaded( <SiteEdgeRulesAddScreen siteSlug={ site.slug } />, { queryClient } );

		await user.click( await findRuleType( /^Rewrite/ ) );
		expect( screen.getByText( 'A wrong path can break pages' ) ).toBeVisible();
		await user.type( screen.getByLabelText( 'Value' ), '/old' );
		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );
		expect( screen.getByText( 'Enter a path, a query string or both.' ) ).toBeVisible();

		await user.type( screen.getByLabelText( 'Path' ), '/new' );
		expect( screen.queryByText( 'Enter a path, a query string or both.' ) ).not.toBeInTheDocument();
		const validate = mockValidate( 'managed.rewrite', {
			version: 1,
			input: {
				conditions: [ { field: 'http.path', op: 'starts_with', value: '/old' } ],
				path: '/new',
			},
		} );
		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );

		expect( await screen.findByRole( 'heading', { name: 'Review' } ) ).toBeVisible();
		expect( validate.isDone() ).toBe( true );
	} );

	test( 'stops you from removing a header your site needs, and warns about risky ones', async () => {
		const user = userEvent.setup();
		mockPage();

		await renderLoaded( <SiteEdgeRulesAddScreen siteSlug={ site.slug } />, { queryClient } );

		await user.click( await findRuleType( /^Response header/ ) );
		await user.type( screen.getByLabelText( 'Value' ), '/' );
		await user.click( screen.getByRole( 'radio', { name: 'Remove headers' } ) );
		await user.type( screen.getByLabelText( 'Header names' ), 'Set-Cookie,Content-Type,' );
		expect( screen.getByText( 'Be careful with Set-Cookie' ) ).toBeVisible();
		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );
		expect( screen.getByRole( 'heading', { name: 'Set it up' } ) ).toBeVisible();
		expect( screen.getByLabelText( 'Header names' ) ).toHaveAccessibleDescription(
			expect.stringContaining( '“Content-Type” can’t be removed.' )
		);

		await user.click( screen.getAllByRole( 'button', { name: 'Remove item' } )[ 1 ] );
		const validate = mockValidate( 'managed.response_header', {
			version: 1,
			input: {
				conditions: [ { field: 'http.path', op: 'starts_with', value: '/' } ],
				operation: 'remove',
				header: 'Set-Cookie',
			},
		} );
		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );

		expect( await screen.findByRole( 'heading', { name: 'Review' } ) ).toBeVisible();
		expect( validate.isDone() ).toBe( true );
	} );

	test( 'adds an AI crawler block with nothing to set up', async () => {
		const user = userEvent.setup();
		mockPage();

		await renderLoaded( <SiteEdgeRulesAddScreen siteSlug={ site.slug } />, { queryClient } );

		await user.click( await findRuleType( /^Block AI crawlers/ ) );
		expect( screen.queryByLabelText( 'Matches on' ) ).not.toBeInTheDocument();
		expect(
			screen.getByText(
				'There’s nothing to set up. The list of known AI crawlers is kept up to date for you.'
			)
		).toBeVisible();

		const validate = mockValidate( 'managed.block_ai_crawlers', { version: 1, input: {} } );
		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );

		expect( await screen.findByRole( 'heading', { name: 'Review' } ) ).toBeVisible();
		expect( validate.isDone() ).toBe( true );
	} );

	test( 'adds a redirect after validating it', async () => {
		const user = userEvent.setup();
		vi.spyOn( Date, 'now' ).mockReturnValue( 1_700_000_000_000 );
		mockPage();

		await renderLoaded( <SiteEdgeRulesAddScreen siteSlug={ site.slug } />, { queryClient } );

		await user.click( await findRuleType( /^Redirect/ ) );
		expect( screen.getByRole( 'heading', { name: 'Set it up' } ) ).toBeVisible();

		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );
		expect( screen.getByText( 'Enter the URL or path to redirect to.' ) ).toBeVisible();
		expect( screen.getByText( 'Enter a value.' ) ).toBeVisible();

		await user.type( screen.getByLabelText( 'Redirect to' ), '/new' );
		await user.selectOptions( screen.getByLabelText( 'How' ), 'eq' );
		await user.type( screen.getByLabelText( 'Value' ), '/old' );

		const validate = api()
			.post( `/wpcom/v2/sites/${ site.ID }/hosting/edge-rules/validate`, {
				rule_key: 'managed.redirect',
				rule_definition: redirectDefinition,
				scope: 'site',
			} )
			.reply( 200, {
				valid: true,
				normalized_rule_definition: redirectDefinition,
				warnings: [],
			} );

		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );

		expect( await screen.findByRole( 'heading', { name: 'Review' } ) ).toBeVisible();
		expect( validate.isDone() ).toBe( true );
		expect(
			screen.getAllByText( 'Redirect requests where the path is /old to /new' )[ 0 ]
		).toBeVisible();

		await user.type(
			screen.getByLabelText( 'Why are you adding this rule? (optional)' ),
			'Old page moved'
		);

		let body: unknown;
		const create = api()
			.post( `/wpcom/v2/sites/${ site.ID }/hosting/edge-rules` )
			.reply( 202, async ( request: Request ) => {
				body = await request.json();
				return { response_ticket: 't1', rule: null };
			} );

		await user.click( screen.getByRole( 'button', { name: 'Add rule' } ) );

		await waitFor( () => expect( create.isDone() ).toBe( true ) );
		expect( body ).toEqual( {
			rule_key: 'managed.redirect',
			rule_name: `redirect-${ ( 1_700_000_000_000 ).toString( 36 ) }`,
			rule_definition: redirectDefinition,
			scope: 'site',
			description: 'Old page moved',
		} );
	} );

	test.each( [
		[ /^Block AI crawlers/, 'managed.block_ai_crawlers', {}, { rule_order: 100 } ],
		[
			/^IP allowlist/,
			'managed.ip_allowlist',
			{ action: 'skip_challenge', ips: [ visitorIp ] },
			{},
		],
	] )( 'saves %s so that the allowlist runs first', async ( name, ruleKey, input, order ) => {
		const user = userEvent.setup();
		mockPage();

		await renderLoaded( <SiteEdgeRulesAddScreen siteSlug={ site.slug } />, { queryClient } );

		await user.click( await findRuleType( name ) );
		if ( ruleKey === 'managed.ip_allowlist' ) {
			await user.type( screen.getByLabelText( 'IP addresses' ), visitorIp );
			await user.click( screen.getByRole( 'radio', { name: 'Only your challenge rules' } ) );
		}
		const definition = { version: 1, input };
		api()
			.post( `/wpcom/v2/sites/${ site.ID }/hosting/edge-rules/validate` )
			.reply( 200, validResponse( definition ) );
		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );
		await screen.findByRole( 'heading', { name: 'Review' } );

		let body: unknown;
		const create = api()
			.post( `/wpcom/v2/sites/${ site.ID }/hosting/edge-rules` )
			.reply( 202, async ( request: Request ) => {
				body = await request.json();
				return { response_ticket: 't1', rule: null };
			} );
		await user.click( screen.getByRole( 'button', { name: 'Add rule' } ) );

		await waitFor( () => expect( create.isDone() ).toBe( true ) );
		expect( body ).toEqual( {
			rule_key: ruleKey,
			rule_name: expect.any( String ),
			rule_definition: definition,
			scope: 'site',
			...order,
		} );
	} );

	test( 'says that an allowlist rule for all domains doesn’t affect rules for one domain', async () => {
		const user = userEvent.setup();
		mockPage();

		await renderLoaded( <SiteEdgeRulesAddScreen siteSlug={ site.slug } />, { queryClient } );

		await user.click( await findRuleType( /^IP allowlist/ ) );
		expect( screen.getByText( /Rules for one domain run first/ ) ).toBeVisible();

		await user.click( screen.getByRole( 'radio', { name: 'One domain' } ) );
		expect( screen.queryByText( /Rules for one domain run first/ ) ).not.toBeInTheDocument();
	} );

	test( 'stays on Review and explains a save error that no field owns', async () => {
		const user = userEvent.setup();
		mockPage();

		await renderLoaded( <SiteEdgeRulesAddScreen siteSlug={ site.slug } />, { queryClient } );

		await user.click( await findRuleType( /^Cache bypass/ ) );
		await user.type( screen.getByLabelText( 'Value' ), '/cart' );

		const definition = {
			version: 1,
			input: { conditions: [ { field: 'http.path', op: 'starts_with', value: '/cart' } ] },
		};
		api()
			.post( `/wpcom/v2/sites/${ site.ID }/hosting/edge-rules/validate` )
			.reply( 200, { valid: true, normalized_rule_definition: definition, warnings: [] } );
		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );
		await screen.findByRole( 'heading', { name: 'Review' } );

		const create = api()
			.post( `/wpcom/v2/sites/${ site.ID }/hosting/edge-rules` )
			.reply( 409, {
				code: 'quota_exceeded',
				message: 'This site has reached its limit of 20 rules.',
				data: { status: 409 },
			} );

		await user.click( screen.getByRole( 'button', { name: 'Add rule' } ) );

		expect(
			await screen.findByText( 'This site has reached its limit of 20 rules.' )
		).toBeVisible();
		expect( create.isDone() ).toBe( true );
		expect( screen.getByRole( 'heading', { name: 'Review' } ) ).toBeVisible();
	} );

	test( 'shows server validation errors next to their field', async () => {
		const user = userEvent.setup();
		mockPage();

		await renderLoaded( <SiteEdgeRulesAddScreen siteSlug={ site.slug } />, { queryClient } );

		await user.click( await screen.findByRole( 'button', { name: /^Redirect an old URL/ } ) );
		await user.type( screen.getByLabelText( 'New address' ), 'ftp://nope' );
		await user.type( screen.getByLabelText( 'Old path' ), '/old' );

		const validate = api()
			.post( `/wpcom/v2/sites/${ site.ID }/hosting/edge-rules/validate` )
			.reply( 400, {
				code: 'edge_rule_validation_failed',
				message: 'Validation failed.',
				data: {
					status: 400,
					errors: [
						{
							field: 'input.target_url',
							message: 'target_url must be an absolute http(s) URL or a path.',
						},
						{ field: 'input.conditions[0].value', message: 'This path is too long.' },
					],
				},
			} );

		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );

		expect(
			await screen.findByText( 'target_url must be an absolute http(s) URL or a path.' )
		).toBeVisible();
		expect( screen.getByLabelText( 'Old path' ) ).toHaveAccessibleDescription(
			expect.stringContaining( 'This path is too long.' )
		);
		expect( validate.isDone() ).toBe( true );
		expect( screen.getByRole( 'heading', { name: 'Set it up' } ) ).toBeVisible();
	} );

	test( 'asks for the name of a keyed field', async () => {
		const user = userEvent.setup();
		mockPage();

		await renderLoaded( <SiteEdgeRulesAddScreen siteSlug={ site.slug } />, { queryClient } );

		await user.click( await findRuleType( /^Cache bypass/ ) );
		await user.selectOptions( screen.getByLabelText( 'Matches on' ), 'http.cookie' );

		expect( screen.getByLabelText( 'Cookie name' ) ).toBeVisible();
		expect( screen.getByLabelText( 'How' ) ).toHaveValue( 'eq' );
		expect( screen.getByText( 'Not set up yet' ) ).toBeVisible();

		await user.type( screen.getByLabelText( 'Cookie name' ), 'session' );
		await user.type( screen.getByLabelText( 'Value' ), 'abc' );
		expect( screen.queryByText( 'Not set up yet' ) ).not.toBeInTheDocument();
		await user.clear( screen.getByLabelText( 'Cookie name' ) );

		await user.selectOptions( screen.getByLabelText( 'How' ), 'exists' );
		expect( screen.queryByLabelText( 'Value' ) ).not.toBeInTheDocument();

		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );
		expect( screen.getByText( 'Enter a name.' ) ).toBeVisible();
	} );

	test.each( [
		[ /^Block or challenge/, 'contains_any', 'Values' ],
		[ /^Cache bypass/, 'contains', 'Value' ],
	] )( 'matches part of a user agent by default (%s)', async ( ruleType, op, label ) => {
		const user = userEvent.setup();
		mockPage();
		mockGeo();

		await renderLoaded( <SiteEdgeRulesAddScreen siteSlug={ site.slug } />, { queryClient } );

		await user.click( await findRuleType( ruleType ) );
		await user.selectOptions( screen.getByLabelText( 'Matches on' ), 'http.user_agent' );

		expect( screen.getByLabelText( 'How' ) ).toHaveValue( op );
		expect( screen.getByLabelText( label ) ).toHaveAttribute( 'placeholder', 'AhrefsBot' );
	} );

	test( 'explains that cache rules do nothing while edge cache is off', async () => {
		const user = userEvent.setup();
		mockPage( { edgeCacheActive: false } );

		await renderLoaded( <SiteEdgeRulesAddScreen siteSlug={ site.slug } />, { queryClient } );

		await user.click( await findRuleType( /^Cache bypass/ ) );

		expect( await screen.findByText( 'Edge cache is off' ) ).toBeVisible();
	} );

	test( 'warns that a domain rule goes away with its domain', async () => {
		const user = userEvent.setup();
		mockPage();

		await renderLoaded( <SiteEdgeRulesAddScreen siteSlug={ site.slug } />, { queryClient } );

		await user.click( await findRuleType( /^Cache bypass/ ) );
		await user.click( screen.getByRole( 'radio', { name: 'One domain' } ) );

		expect(
			screen.getByText( 'If you remove this domain from your site, this rule is deleted with it.' )
		).toBeVisible();
		await waitFor( () =>
			expect( screen.getByLabelText( 'Domain' ) ).toHaveValue( 'test-site.wordpress.com' )
		);
	} );

	test( 'goes back to a step from the summary', async () => {
		const user = userEvent.setup();
		mockPage();

		await renderLoaded( <SiteEdgeRulesAddScreen siteSlug={ site.slug } />, { queryClient } );

		await user.click( await findRuleType( /^Cache bypass/ ) );
		await user.click(
			screen.getByRole( 'button', { name: 'Cache bypass (Change the rule type)' } )
		);

		expect( screen.getByRole( 'heading', { name: 'Choose a rule' } ) ).toBeVisible();
	} );

	describe( 'Tracks events', () => {
		const typed = '/secret-page';
		const definition = {
			version: 1,
			input: { conditions: [ { field: 'http.path', op: 'eq', value: typed } ] },
		};
		const wizard = { mode: 'add', source: 'ui', blog_id: site.ID };
		const chosen = { ...wizard, rule_key: 'managed.cache_bypass', preset: 'never_cache' };

		async function setUpPreset( user: ReturnType< typeof userEvent.setup > ) {
			await user.click( await screen.findByRole( 'button', { name: /^Never cache a page/ } ) );
			await user.type( screen.getByLabelText( 'Path' ), typed );
			mockValidate( 'managed.cache_bypass', definition );
			await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );
			await screen.findByRole( 'heading', { name: 'Review' } );
		}

		test( 'records the funnel and the added rule, without what you typed', async () => {
			const user = userEvent.setup();
			mockPage();
			const { recordTracksEvent, unmount } = await renderLoaded(
				<SiteEdgeRulesAddScreen siteSlug={ site.slug } />,
				{ queryClient }
			);

			await setUpPreset( user );
			await user.click( screen.getByRole( 'button', { name: 'Back' } ) );
			mockValidate( 'managed.cache_bypass', definition );
			await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );
			await user.type(
				await screen.findByLabelText( 'Why are you adding this rule? (optional)' ),
				'My reason'
			);
			api()
				.post( `/wpcom/v2/sites/${ site.ID }/hosting/edge-rules` )
				.reply( 202, { response_ticket: 't1', rule: null } );
			await user.click( screen.getByRole( 'button', { name: 'Add rule' } ) );
			await waitFor( () =>
				expect( recordTracksEvent ).toHaveBeenCalledWith(
					'calypso_dashboard_edge_rules_rule_created',
					expect.anything()
				)
			);
			unmount();

			expect( vi.mocked( recordTracksEvent ).mock.calls ).toEqual( [
				[ 'calypso_dashboard_edge_rules_wizard_started', wizard ],
				[ 'calypso_dashboard_edge_rules_wizard_step_reached', { ...wizard, step: 'choose' } ],
				[ 'calypso_dashboard_edge_rules_wizard_step_reached', { ...chosen, step: 'setup' } ],
				[ 'calypso_dashboard_edge_rules_wizard_step_reached', { ...chosen, step: 'review' } ],
				[
					'calypso_dashboard_edge_rules_rule_created',
					{
						rule_key: 'managed.cache_bypass',
						preset: 'never_cache',
						source: 'ui',
						blog_id: site.ID,
					},
				],
			] );
		} );

		test( 'records leaving without saving as abandoned, even after a failed save', async () => {
			const user = userEvent.setup();
			mockPage();
			const { recordTracksEvent, unmount } = await renderLoaded(
				<SiteEdgeRulesAddScreen siteSlug={ site.slug } />,
				{ queryClient }
			);

			await setUpPreset( user );
			api()
				.post( `/wpcom/v2/sites/${ site.ID }/hosting/edge-rules` )
				.reply( 409, { code: 'quota_exceeded', message: 'Too many rules.' } );
			await user.click( screen.getByRole( 'button', { name: 'Add rule' } ) );
			await screen.findByText( 'Too many rules.' );
			unmount();

			expect( recordTracksEvent ).toHaveBeenLastCalledWith(
				'calypso_dashboard_edge_rules_wizard_abandoned',
				{ ...chosen, step: 'review' }
			);
			expect( recordTracksEvent ).not.toHaveBeenCalledWith(
				'calypso_dashboard_edge_rules_rule_created',
				expect.anything()
			);
		} );

		test( 'records closing the tab as abandoned once', async () => {
			mockPage();
			const { recordTracksEvent, unmount } = await renderLoaded(
				<SiteEdgeRulesAddScreen siteSlug={ site.slug } />,
				{ queryClient }
			);
			await screen.findByRole( 'heading', { name: 'Choose a rule' } );

			window.dispatchEvent( new Event( 'pagehide' ) );
			unmount();

			const abandoned = vi
				.mocked( recordTracksEvent )
				.mock.calls.filter( ( [ name ] ) => name.endsWith( '_abandoned' ) );
			expect( abandoned ).toEqual( [
				[ 'calypso_dashboard_edge_rules_wizard_abandoned', { ...wizard, step: 'choose' } ],
			] );
		} );
	} );
} );
