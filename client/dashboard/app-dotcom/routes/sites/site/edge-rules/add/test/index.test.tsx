/**
 * @vitest-environment jsdom
 */

import { queryClient } from '@automattic/api-queries';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import AddEdgeRule from '..';
import { render } from '../../../../../../../test-utils';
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
			input_schema: {},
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
	],
	matchers: {
		fields: {
			'http.path': {
				ops: [ 'eq', 'neq', 'in', 'starts_with' ],
				keyed: false,
				description: 'Path',
			},
			'http.cookie': { ops: [ 'eq', 'exists' ], keyed: true, description: 'Cookie' },
		},
		operators: {},
		condition_logic: [ 'all', 'any' ],
		limits: {},
		rule_order: { min: 0, max: 1000, default: 0, description: '' },
	},
};

const api = () => nock( 'https://public-api.wordpress.com' );

function mockPage( { edgeCacheActive = true } = {} ) {
	api().get( `/rest/v1.1/sites/${ site.slug }` ).query( true ).reply( 200, site );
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

const redirectDefinition = {
	version: 1,
	input: {
		conditions: [ { field: 'http.path', op: 'eq', value: '/old' } ],
		target_url: '/new',
		status_code: 301,
		preserve_query: true,
	},
};

describe( '<AddEdgeRule>', () => {
	afterEach( () => {
		queryClient.clear();
		vi.restoreAllMocks();
	} );

	test( 'offers one entry per v1 rule type, with its impact', async () => {
		mockPage();

		render( <AddEdgeRule siteSlug={ site.slug } />, { queryClient } );

		expect( await screen.findByRole( 'heading', { name: 'Choose a rule' } ) ).toBeVisible();
		expect( screen.getByRole( 'button', { name: /^Redirect/ } ) ).toBeVisible();
		expect( screen.getByRole( 'button', { name: /^Cache bypass/ } ) ).toBeVisible();
		expect(
			screen.queryByRole( 'button', { name: /Block or challenge/ } )
		).not.toBeInTheDocument();
		expect( screen.getAllByText( 'Medium impact' ) ).toHaveLength( 2 );
	} );

	test( 'adds a redirect after validating it', async () => {
		const user = userEvent.setup();
		vi.spyOn( Date, 'now' ).mockReturnValue( 1_700_000_000_000 );
		mockPage();

		render( <AddEdgeRule siteSlug={ site.slug } />, { queryClient } );

		await user.click( await screen.findByRole( 'button', { name: /^Redirect/ } ) );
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

	test( 'stays on Review and explains a save error that no field owns', async () => {
		const user = userEvent.setup();
		mockPage();

		render( <AddEdgeRule siteSlug={ site.slug } />, { queryClient } );

		await user.click( await screen.findByRole( 'button', { name: /^Cache bypass/ } ) );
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

		render( <AddEdgeRule siteSlug={ site.slug } />, { queryClient } );

		await user.click( await screen.findByRole( 'button', { name: /^Redirect/ } ) );
		await user.type( screen.getByLabelText( 'Redirect to' ), 'ftp://nope' );
		await user.type( screen.getByLabelText( 'Value' ), '/old' );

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
					],
				},
			} );

		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );

		expect(
			await screen.findByText( 'target_url must be an absolute http(s) URL or a path.' )
		).toBeVisible();
		expect( validate.isDone() ).toBe( true );
		expect( screen.getByRole( 'heading', { name: 'Set it up' } ) ).toBeVisible();
	} );

	test( 'asks for the name of a keyed field', async () => {
		const user = userEvent.setup();
		mockPage();

		render( <AddEdgeRule siteSlug={ site.slug } />, { queryClient } );

		await user.click( await screen.findByRole( 'button', { name: /^Cache bypass/ } ) );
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

	test( 'explains that cache rules do nothing while edge cache is off', async () => {
		const user = userEvent.setup();
		mockPage( { edgeCacheActive: false } );

		render( <AddEdgeRule siteSlug={ site.slug } />, { queryClient } );

		await user.click( await screen.findByRole( 'button', { name: /^Cache bypass/ } ) );

		expect( await screen.findByText( 'Edge cache is off' ) ).toBeVisible();
	} );

	test( 'warns that a domain rule goes away with its domain', async () => {
		const user = userEvent.setup();
		mockPage();

		render( <AddEdgeRule siteSlug={ site.slug } />, { queryClient } );

		await user.click( await screen.findByRole( 'button', { name: /^Cache bypass/ } ) );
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

		render( <AddEdgeRule siteSlug={ site.slug } />, { queryClient } );

		await user.click( await screen.findByRole( 'button', { name: /^Cache bypass/ } ) );
		await user.click(
			screen.getByRole( 'button', { name: 'Cache bypass (Change the rule type)' } )
		);

		expect( screen.getByRole( 'heading', { name: 'Choose a rule' } ) ).toBeVisible();
	} );
} );
