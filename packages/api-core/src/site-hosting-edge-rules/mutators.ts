import { wpcom } from '../wpcom-fetcher';
import type {
	EdgeRuleCreateData,
	EdgeRuleDeleteResponse,
	EdgeRuleId,
	EdgeRuleUpdateData,
	EdgeRuleValidateData,
	EdgeRuleValidateResponse,
	EdgeRuleWriteResponse,
	EdgeRulesPauseAllResponse,
	EdgeRulesResumeAllResponse,
} from './types';

const rulePath = ( siteId: number, rule: EdgeRuleId ) =>
	`/sites/${ siteId }/hosting/edge-rules/${ encodeURIComponent( rule ) }`;

export async function createEdgeRule(
	siteId: number,
	data: EdgeRuleCreateData
): Promise< EdgeRuleWriteResponse > {
	return wpcom.req.post( {
		path: `/sites/${ siteId }/hosting/edge-rules`,
		apiNamespace: 'wpcom/v2',
		body: data,
	} );
}

export async function validateEdgeRule(
	siteId: number,
	data: EdgeRuleValidateData
): Promise< EdgeRuleValidateResponse > {
	return wpcom.req.post( {
		path: `/sites/${ siteId }/hosting/edge-rules/validate`,
		apiNamespace: 'wpcom/v2',
		body: data,
	} );
}

export async function updateEdgeRule(
	siteId: number,
	rule: EdgeRuleId,
	data: EdgeRuleUpdateData
): Promise< EdgeRuleWriteResponse > {
	return wpcom.req.put( {
		path: rulePath( siteId, rule ),
		apiNamespace: 'wpcom/v2',
		body: data,
	} );
}

export async function enableEdgeRule(
	siteId: number,
	rule: EdgeRuleId
): Promise< EdgeRuleWriteResponse > {
	return wpcom.req.post( {
		path: `${ rulePath( siteId, rule ) }/enable`,
		apiNamespace: 'wpcom/v2',
	} );
}

export async function disableEdgeRule(
	siteId: number,
	rule: EdgeRuleId
): Promise< EdgeRuleWriteResponse > {
	return wpcom.req.post( {
		path: `${ rulePath( siteId, rule ) }/disable`,
		apiNamespace: 'wpcom/v2',
	} );
}

export async function deleteEdgeRule(
	siteId: number,
	rule: EdgeRuleId
): Promise< EdgeRuleDeleteResponse > {
	return wpcom.req.post( {
		method: 'DELETE',
		path: rulePath( siteId, rule ),
		apiNamespace: 'wpcom/v2',
	} );
}

/**
 * The API calls pausing all rules `suspend-all`.
 */
export async function pauseAllEdgeRules( siteId: number ): Promise< EdgeRulesPauseAllResponse > {
	return wpcom.req.post( {
		path: `/sites/${ siteId }/hosting/edge-rules/suspend-all`,
		apiNamespace: 'wpcom/v2',
	} );
}

/**
 * The API calls resuming all rules `restore-all`.
 */
export async function resumeAllEdgeRules( siteId: number ): Promise< EdgeRulesResumeAllResponse > {
	return wpcom.req.post( {
		path: `/sites/${ siteId }/hosting/edge-rules/restore-all`,
		apiNamespace: 'wpcom/v2',
	} );
}
