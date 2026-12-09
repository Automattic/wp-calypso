import { wpcom } from '../wpcom-fetcher';
import type {
	EdgeRule,
	EdgeRuleCatalog,
	EdgeRuleId,
	EdgeRuleParams,
	EdgeRuleWritableScope,
	EdgeRulesListParams,
	EdgeRulesResponse,
} from './types';

export async function fetchEdgeRules(
	siteId: number,
	params: EdgeRulesListParams = {}
): Promise< EdgeRulesResponse > {
	return wpcom.req.get(
		{
			path: `/sites/${ siteId }/hosting/edge-rules`,
			apiNamespace: 'wpcom/v2',
		},
		params
	);
}

export async function fetchEdgeRule(
	siteId: number,
	rule: EdgeRuleId,
	params: EdgeRuleParams = {}
): Promise< EdgeRule > {
	return wpcom.req.get(
		{
			path: `/sites/${ siteId }/hosting/edge-rules/${ encodeURIComponent( rule ) }`,
			apiNamespace: 'wpcom/v2',
		},
		params
	);
}

export async function fetchEdgeRuleCatalog(
	siteId: number,
	scope?: EdgeRuleWritableScope
): Promise< EdgeRuleCatalog > {
	return wpcom.req.get(
		{
			path: `/sites/${ siteId }/hosting/edge-rules/catalog`,
			apiNamespace: 'wpcom/v2',
		},
		scope ? { scope } : {}
	);
}
