import {
	createEdgeRule,
	deleteEdgeRule,
	disableEdgeRule,
	enableEdgeRule,
	fetchEdgeRule,
	fetchEdgeRuleCatalog,
	fetchEdgeRules,
	restoreAllEdgeRules,
	suspendAllEdgeRules,
	updateEdgeRule,
	validateEdgeRule,
} from '@automattic/api-core';
import { mutationOptions, queryOptions } from '@tanstack/react-query';
import { queryClient } from './query-client';
import type {
	EdgeRule,
	EdgeRuleCreateData,
	EdgeRuleId,
	EdgeRuleUpdateData,
	EdgeRuleValidateData,
	EdgeRuleVerify,
	EdgeRuleWritableScope,
	EdgeRuleWriteResponse,
	EdgeRulesResponse,
} from '@automattic/api-core';

export const EDGE_RULES_PENDING_POLL_INTERVAL = 5000;

const isRule = ( rule: EdgeRule, id: EdgeRuleId ) =>
	String( rule.atomic_edge_rule_id ) === String( id ) || rule.rule_name === String( id );

const isPending = ( rule: EdgeRule ) => rule.edge_state === 'pending';

/**
 * A failed request stops polling, so the error shows instead of retrying every interval.
 */
const pollWhile =
	< TData >( hasPending: ( data: TData ) => boolean ) =>
	( query: { state: { data: TData | undefined; error: unknown } } ) =>
		! query.state.error && query.state.data && hasPending( query.state.data )
			? EDGE_RULES_PENDING_POLL_INTERVAL
			: false;

/**
 * Polls while any rule is still being applied at the edge.
 */
export const siteEdgeRulesQuery = ( siteId: number ) =>
	queryOptions( {
		queryKey: [ 'site', siteId, 'edge-rules' ],
		queryFn: () => fetchEdgeRules( siteId, { verify: 'cached' } ),
		refetchInterval: pollWhile( ( data: EdgeRulesResponse ) => data.rules.some( isPending ) ),
	} );

const siteEdgeRuleQueryKeyPrefix = ( siteId: number, rule: EdgeRuleId ) =>
	[ ...siteEdgeRulesQuery( siteId ).queryKey, 'rule', String( rule ) ] as const;

/**
 * Polls while the rule is still being applied at the edge.
 */
export const siteEdgeRuleQuery = (
	siteId: number,
	rule: EdgeRuleId,
	verify: EdgeRuleVerify = 'cached'
) =>
	queryOptions( {
		queryKey: [ ...siteEdgeRuleQueryKeyPrefix( siteId, rule ), verify ],
		queryFn: () => fetchEdgeRule( siteId, rule, { verify } ),
		refetchInterval: pollWhile( isPending ),
	} );

export const siteEdgeRuleCatalogQuery = ( siteId: number, scope?: EdgeRuleWritableScope ) =>
	queryOptions( {
		queryKey: [ 'site', siteId, 'edge-rule-catalog', scope ?? 'all' ],
		queryFn: () => fetchEdgeRuleCatalog( siteId, scope ),
		staleTime: 5 * 60 * 1000,
	} );

/**
 * Puts the rule from a write response in the list as `pending`, so polling starts
 * straight away, then refetches the list and any rule queries.
 */
function onRuleWritten( siteId: number, response: EdgeRuleWriteResponse ) {
	queryClient.setQueryData( siteEdgeRulesQuery( siteId ).queryKey, ( current ) => {
		if ( ! current || ! response.rule ) {
			return current;
		}
		const rule = { ...response.rule, edge_state: response.rule.edge_state ?? 'pending' };
		const exists = current.rules.some(
			( r ) => r.atomic_edge_rule_id === rule.atomic_edge_rule_id
		);
		return {
			...current,
			rules: exists
				? current.rules.map( ( r ) =>
						r.atomic_edge_rule_id === rule.atomic_edge_rule_id ? rule : r
					)
				: [ ...current.rules, rule ],
		};
	} );
	return queryClient.invalidateQueries( siteEdgeRulesQuery( siteId ) );
}

export const siteEdgeRuleCreateMutation = ( siteId: number ) =>
	mutationOptions( {
		meta: { statId: 'site-edge-rule-create' },
		mutationFn: ( data: EdgeRuleCreateData ) => createEdgeRule( siteId, data ),
		onSuccess: ( response ) => onRuleWritten( siteId, response ),
	} );

export const siteEdgeRuleValidateMutation = ( siteId: number ) =>
	mutationOptions( {
		meta: { statId: 'site-edge-rule-validate' },
		mutationFn: ( data: EdgeRuleValidateData ) => validateEdgeRule( siteId, data ),
	} );

export const siteEdgeRuleUpdateMutation = ( siteId: number ) =>
	mutationOptions( {
		meta: { statId: 'site-edge-rule-update' },
		mutationFn: ( { rule, data }: { rule: EdgeRuleId; data: EdgeRuleUpdateData } ) =>
			updateEdgeRule( siteId, rule, data ),
		onSuccess: ( response ) => onRuleWritten( siteId, response ),
	} );

export const siteEdgeRuleEnableMutation = ( siteId: number ) =>
	mutationOptions( {
		meta: { statId: 'site-edge-rule-enable' },
		mutationFn: ( rule: EdgeRuleId ) => enableEdgeRule( siteId, rule ),
		onSuccess: ( response ) => onRuleWritten( siteId, response ),
	} );

export const siteEdgeRuleDisableMutation = ( siteId: number ) =>
	mutationOptions( {
		meta: { statId: 'site-edge-rule-disable' },
		mutationFn: ( rule: EdgeRuleId ) => disableEdgeRule( siteId, rule ),
		onSuccess: ( response ) => onRuleWritten( siteId, response ),
	} );

export const siteEdgeRuleDeleteMutation = ( siteId: number ) =>
	mutationOptions( {
		meta: { statId: 'site-edge-rule-delete' },
		mutationFn: ( rule: EdgeRuleId ) => deleteEdgeRule( siteId, rule ),
		onSuccess: ( _, rule ) => {
			const listKey = siteEdgeRulesQuery( siteId ).queryKey;
			const deleted = queryClient.getQueryData( listKey )?.rules.find( ( r ) => isRule( r, rule ) );
			const ids = deleted ? [ deleted.atomic_edge_rule_id, deleted.rule_name ] : [ rule ];
			ids.forEach( ( id ) =>
				queryClient.removeQueries( { queryKey: siteEdgeRuleQueryKeyPrefix( siteId, id ) } )
			);
			queryClient.setQueryData( listKey, ( current ) =>
				current
					? { ...current, rules: current.rules.filter( ( r ) => ! isRule( r, rule ) ) }
					: current
			);
			return queryClient.invalidateQueries( siteEdgeRulesQuery( siteId ) );
		},
	} );

export const siteEdgeRulesSuspendAllMutation = ( siteId: number ) =>
	mutationOptions( {
		meta: { statId: 'site-edge-rules-suspend-all' },
		mutationFn: () => suspendAllEdgeRules( siteId ),
		onSuccess: () => queryClient.invalidateQueries( siteEdgeRulesQuery( siteId ) ),
	} );

export const siteEdgeRulesRestoreAllMutation = ( siteId: number ) =>
	mutationOptions( {
		meta: { statId: 'site-edge-rules-restore-all' },
		mutationFn: () => restoreAllEdgeRules( siteId ),
		onSuccess: () => queryClient.invalidateQueries( siteEdgeRulesQuery( siteId ) ),
	} );
