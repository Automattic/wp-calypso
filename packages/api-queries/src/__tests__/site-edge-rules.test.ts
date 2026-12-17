import nock from 'nock';
import { vi } from 'vitest';
import { queryClient } from '../query-client';
import {
	EDGE_RULES_PENDING_POLL_INTERVAL,
	siteEdgeRuleCatalogQuery,
	siteEdgeRuleCreateMutation,
	siteEdgeRuleDeleteMutation,
	siteEdgeRuleDisableMutation,
	siteEdgeRuleEnableMutation,
	siteEdgeRuleQuery,
	siteEdgeRulesQuery,
	siteEdgeRulesRestoreAllMutation,
	siteEdgeRulesSuspendAllMutation,
	siteEdgeRuleUpdateMutation,
	siteEdgeRuleValidateMutation,
} from '../site-edge-rules';
import type { EdgeRule, EdgeRulesResponse } from '@automattic/api-core';
import type { MutationOptions } from '@tanstack/react-query';

vi.mock( '../query-client', async () => {
	const { QueryClient } =
		await vi.importActual< typeof import( '@tanstack/react-query' ) >( '@tanstack/react-query' );
	return {
		queryClient: new QueryClient( {
			defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
		} ),
	};
} );

const BASE = 'https://public-api.wordpress.com';
const SITE_ID = 123;
const RULES_PATH = `/wpcom/v2/sites/${ SITE_ID }/hosting/edge-rules`;

const rule = ( overrides: Partial< EdgeRule > = {} ): EdgeRule => ( {
	atomic_edge_rule_id: 1,
	rule_name: 'block-crawlers',
	desired_state: 'enabled',
	edge_state: 'live',
	rule_key: 'managed.block_ai_crawlers',
	description: 'Blocks AI crawlers.',
	rule_definition: { version: 1, input: {} },
	rule_order: 0,
	phase: 'security',
	phase_label: 'Security',
	scope: 'site',
	domain_name: '',
	owner: 'client',
	editable: true,
	created_at: '2026-11-20 12:00:00',
	updated_at: '2026-11-20 12:00:00',
	...overrides,
} );

const listResponse = ( rules: EdgeRule[] ): EdgeRulesResponse => ( {
	rules,
	quota: { site: { used: rules.length, limit: 20 } },
} );

const refetchIntervalFor = ( data: EdgeRulesResponse | undefined, error: Error | null = null ) => {
	const { refetchInterval } = siteEdgeRulesQuery( SITE_ID );
	if ( typeof refetchInterval !== 'function' ) {
		throw new Error( 'Expected refetchInterval to be a function' );
	}
	return refetchInterval( { state: { data, error } } as Parameters< typeof refetchInterval >[ 0 ] );
};

const ruleRefetchIntervalFor = ( data: EdgeRule ) => {
	const { refetchInterval } = siteEdgeRuleQuery( SITE_ID, data.rule_name );
	if ( typeof refetchInterval !== 'function' ) {
		throw new Error( 'Expected refetchInterval to be a function' );
	}
	return refetchInterval( {
		state: { data, error: null },
	} as Parameters< typeof refetchInterval >[ 0 ] );
};

const runMutation = < TData, TVariables >(
	options: MutationOptions< TData, Error, TVariables >,
	variables: TVariables
) => queryClient.getMutationCache().build( queryClient, options ).execute( variables );

describe( 'site edge rules queries', () => {
	afterEach( () => {
		nock.cleanAll();
		queryClient.clear();
	} );

	describe( 'siteEdgeRulesQuery', () => {
		it( 'asks for the cached edge state', async () => {
			nock( BASE )
				.get( RULES_PATH )
				.query( { verify: 'cached' } )
				.reply( 200, listResponse( [ rule() ] ) );

			const data = await queryClient.fetchQuery( siteEdgeRulesQuery( SITE_ID ) );

			expect( data.rules ).toHaveLength( 1 );
			expect( nock.isDone() ).toBe( true );
		} );

		it( 'polls while a rule is pending', () => {
			expect(
				refetchIntervalFor(
					listResponse( [ rule(), rule( { atomic_edge_rule_id: 2, edge_state: 'pending' } ) ] )
				)
			).toBe( EDGE_RULES_PENDING_POLL_INTERVAL );
		} );

		it( 'stops polling once no rule is pending', () => {
			expect(
				refetchIntervalFor(
					listResponse( [ rule(), rule( { atomic_edge_rule_id: 2, edge_state: 'disabled' } ) ] )
				)
			).toBe( false );
			expect( refetchIntervalFor( undefined ) ).toBe( false );
		} );

		it( 'stops polling when the list request fails', () => {
			expect(
				refetchIntervalFor( listResponse( [ rule( { edge_state: 'pending' } ) ] ), new Error() )
			).toBe( false );
		} );
	} );

	describe( 'siteEdgeRuleQuery', () => {
		it( 'passes verify through and keys the cache by it', async () => {
			nock( BASE )
				.get( `${ RULES_PATH }/block-crawlers` )
				.query( { verify: 'skip' } )
				.reply( 200, rule( { edge_state: undefined } ) );

			const query = siteEdgeRuleQuery( SITE_ID, 'block-crawlers', 'skip' );
			const data = await queryClient.fetchQuery( query );

			expect( data.rule_name ).toBe( 'block-crawlers' );
			expect( query.queryKey ).not.toEqual(
				siteEdgeRuleQuery( SITE_ID, 'block-crawlers', 'cached' ).queryKey
			);
		} );

		it( 'polls while the rule is pending', () => {
			expect( ruleRefetchIntervalFor( rule( { edge_state: 'pending' } ) ) ).toBe(
				EDGE_RULES_PENDING_POLL_INTERVAL
			);
			expect( ruleRefetchIntervalFor( rule() ) ).toBe( false );
		} );
	} );

	describe( 'siteEdgeRuleCatalogQuery', () => {
		it( 'passes the scope through', async () => {
			nock( BASE )
				.get( `${ RULES_PATH }/catalog` )
				.query( { scope: 'site' } )
				.reply( 200, { catalog: [ { rule_key: 'managed.block_ai_crawlers' } ], matchers: null } );

			const data = await queryClient.fetchQuery( siteEdgeRuleCatalogQuery( SITE_ID, 'site' ) );

			expect( data.catalog ).toHaveLength( 1 );
		} );
	} );

	describe( 'mutations', () => {
		const listKey = siteEdgeRulesQuery( SITE_ID ).queryKey;

		it( 'adds a created rule to the list as pending, so polling starts', async () => {
			const created = rule( {
				atomic_edge_rule_id: 2,
				rule_name: 'redirect',
				edge_state: 'pending',
			} );
			queryClient.setQueryData( listKey, listResponse( [ rule() ] ) );

			nock( BASE )
				.post( RULES_PATH, ( body: { rule_name?: string } ) => body.rule_name === 'redirect' )
				.reply( 202, { response_ticket: 'ticket-1', rule: created } );

			await runMutation( siteEdgeRuleCreateMutation( SITE_ID ), {
				rule_key: 'managed.redirect',
				rule_name: 'redirect',
				rule_definition: { version: 1, input: {} },
			} );

			const data = queryClient.getQueryData( listKey );
			expect( data?.rules.map( ( r ) => r.rule_name ) ).toEqual( [ 'block-crawlers', 'redirect' ] );
			expect( refetchIntervalFor( data ) ).toBe( EDGE_RULES_PENDING_POLL_INTERVAL );
			expect( queryClient.getQueryState( listKey )?.isInvalidated ).toBe( true );
		} );

		it( 'replaces a changed rule in the list', async () => {
			queryClient.setQueryData( listKey, listResponse( [ rule() ] ) );

			nock( BASE )
				.post( `${ RULES_PATH }/1/disable` )
				.reply( 202, {
					response_ticket: 'ticket-2',
					rule: rule( { desired_state: 'disabled', edge_state: 'pending' } ),
				} );

			await runMutation( siteEdgeRuleDisableMutation( SITE_ID ), 1 );

			expect( queryClient.getQueryData( listKey )?.rules ).toEqual( [
				rule( { desired_state: 'disabled', edge_state: 'pending' } ),
			] );
		} );

		it( 'removes a deleted rule from the list by name', async () => {
			queryClient.setQueryData(
				listKey,
				listResponse( [ rule(), rule( { atomic_edge_rule_id: 2, rule_name: 'redirect' } ) ] )
			);

			nock( BASE )
				.delete( `${ RULES_PATH }/redirect` )
				.reply( 202, { response_ticket: 'ticket-3' } );

			await runMutation( siteEdgeRuleDeleteMutation( SITE_ID ), 'redirect' );

			expect( queryClient.getQueryData( listKey )?.rules.map( ( r ) => r.rule_name ) ).toEqual( [
				'block-crawlers',
			] );
			expect( queryClient.getQueryState( listKey )?.isInvalidated ).toBe( true );
		} );

		it( 'removes a rule deleted by a numeric string ID, and its cached rule queries', async () => {
			const redirect = rule( { atomic_edge_rule_id: 2, rule_name: 'redirect' } );
			queryClient.setQueryData( listKey, listResponse( [ rule(), redirect ] ) );
			queryClient.setQueryData( siteEdgeRuleQuery( SITE_ID, 'redirect' ).queryKey, redirect );
			queryClient.setQueryData( siteEdgeRuleQuery( SITE_ID, 2, 'skip' ).queryKey, redirect );
			queryClient.setQueryData( siteEdgeRuleQuery( SITE_ID, 'block-crawlers' ).queryKey, rule() );

			nock( BASE ).delete( `${ RULES_PATH }/2` ).reply( 202, { response_ticket: 'ticket-5' } );

			await runMutation( siteEdgeRuleDeleteMutation( SITE_ID ), '2' );

			expect( queryClient.getQueryData( listKey )?.rules.map( ( r ) => r.rule_name ) ).toEqual( [
				'block-crawlers',
			] );
			expect(
				queryClient.getQueryData( siteEdgeRuleQuery( SITE_ID, 'redirect' ).queryKey )
			).toBeUndefined();
			expect(
				queryClient.getQueryData( siteEdgeRuleQuery( SITE_ID, 2, 'skip' ).queryKey )
			).toBeUndefined();
			expect(
				queryClient.getQueryData( siteEdgeRuleQuery( SITE_ID, 'block-crawlers' ).queryKey )
			).toEqual( rule() );
		} );

		it( 'marks an updated rule pending when the response leaves out its edge state', async () => {
			queryClient.setQueryData( listKey, listResponse( [ rule() ] ) );

			nock( BASE )
				.post( `${ RULES_PATH }/block-crawlers`, { description: 'New.' } )
				.reply( 202, {
					response_ticket: 'ticket-6',
					rule: rule( { description: 'New.', edge_state: undefined } ),
				} );

			await runMutation( siteEdgeRuleUpdateMutation( SITE_ID ), {
				rule: 'block-crawlers',
				data: { description: 'New.' },
			} );

			expect( queryClient.getQueryData( listKey )?.rules ).toEqual( [
				rule( { description: 'New.', edge_state: 'pending' } ),
			] );
		} );

		it( 'leaves the list uncached when a rule is created before it loads', async () => {
			nock( BASE )
				.post( RULES_PATH )
				.reply( 202, { response_ticket: 'ticket-7', rule: rule( { edge_state: 'pending' } ) } );

			await runMutation( siteEdgeRuleCreateMutation( SITE_ID ), {
				rule_key: 'managed.block_ai_crawlers',
				rule_name: 'block-crawlers',
				rule_definition: { version: 1, input: {} },
			} );

			expect( queryClient.getQueryData( listKey ) ).toBeUndefined();
		} );

		it( 'enables a rule and refetches the list after restoring all rules', async () => {
			queryClient.setQueryData(
				listKey,
				listResponse( [ rule( { desired_state: 'disabled' } ) ] )
			);

			nock( BASE )
				.post( `${ RULES_PATH }/block-crawlers/enable` )
				.reply( 202, { response_ticket: 'ticket-8', rule: rule( { edge_state: 'pending' } ) } );
			nock( BASE )
				.post( `${ RULES_PATH }/restore-all` )
				.reply( 202, { response_ticket: 'ticket-9', restored: 1 } );

			await runMutation( siteEdgeRuleEnableMutation( SITE_ID ), 'block-crawlers' );
			expect( queryClient.getQueryData( listKey )?.rules[ 0 ].desired_state ).toBe( 'enabled' );

			await runMutation( siteEdgeRulesRestoreAllMutation( SITE_ID ), undefined );
			expect( queryClient.getQueryState( listKey )?.isInvalidated ).toBe( true );
			expect( nock.isDone() ).toBe( true );
		} );

		it( 'validates a rule without touching the list', async () => {
			queryClient.setQueryData( listKey, listResponse( [ rule() ] ) );

			nock( BASE )
				.post( `${ RULES_PATH }/validate` )
				.reply( 200, {
					valid: true,
					normalized_rule_definition: { version: 1, input: {} },
					warnings: [],
				} );

			const result = await runMutation( siteEdgeRuleValidateMutation( SITE_ID ), {
				rule_key: 'managed.block_ai_crawlers',
				rule_definition: { version: 1, input: {} },
			} );

			expect( result.valid ).toBe( true );
			expect( queryClient.getQueryState( listKey )?.isInvalidated ).toBe( false );
		} );

		it( 'refetches the list after suspending all rules', async () => {
			queryClient.setQueryData( listKey, listResponse( [ rule() ] ) );

			nock( BASE ).post( `${ RULES_PATH }/suspend-all` ).reply( 202, {
				response_ticket: 'ticket-4',
				suspended: 1,
				skipped_disabled: 0,
				skipped_wpcloud: 0,
			} );

			await runMutation( siteEdgeRulesSuspendAllMutation( SITE_ID ), undefined );

			expect( queryClient.getQueryState( listKey )?.isInvalidated ).toBe( true );
		} );
	} );
} );
