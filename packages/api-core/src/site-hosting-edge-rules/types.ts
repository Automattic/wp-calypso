export type EdgeRuleScope = 'site' | 'domain' | 'client' | 'platform';

export type EdgeRuleWritableScope = Extract< EdgeRuleScope, 'site' | 'domain' >;

/**
 * `suspended` is the API's name for a rule paused by `pauseAllEdgeRules`, which is the only way
 * to set it. `resumeAllEdgeRules` and enable turn it back to `enabled`, and disable keeps it off
 * through `resumeAllEdgeRules`.
 */
export type EdgeRuleDesiredState = 'enabled' | 'disabled' | 'suspended';

/**
 * `pending` until WP Cloud has applied the latest change at the edge. An `invalid` rule
 * is removed from the edge; it can still be disabled or deleted, not updated or enabled.
 */
export type EdgeRuleEdgeState = 'pending' | 'live' | 'disabled' | 'invalid';

/**
 * How the API resolves `edge_state`: `cached` reads it through WP Cloud's cache, `skip`
 * leaves it out.
 */
export type EdgeRuleVerify = 'cached' | 'skip';

/**
 * A rule's `atomic_edge_rule_id` or `rule_name`.
 */
export type EdgeRuleId = number | string;

export interface EdgeRuleDefinition {
	version: number;
	input: Record< string, unknown >;
}

export interface EdgeRule {
	atomic_edge_rule_id: number;
	rule_name: string;
	desired_state: EdgeRuleDesiredState;
	/**
	 * Present unless the request used `verify=skip`.
	 */
	edge_state?: EdgeRuleEdgeState;
	rule_key: string;
	description?: string;
	rule_definition: EdgeRuleDefinition;
	rule_order: number;
	phase: string;
	phase_label: string;
	scope: EdgeRuleScope;
	domain_name: string;
	owner: string;
	/**
	 * False for rules the site doesn't own, such as client- or platform-scope rules.
	 */
	editable: boolean;
	created_at: string;
	updated_at: string;
}

export interface EdgeRulesQuotaUsage {
	used: number;
	limit: number;
}

export interface EdgeRulesQuota {
	site: EdgeRulesQuotaUsage;
	domain?: EdgeRulesQuotaUsage;
}

export interface EdgeRulesResponse {
	rules: EdgeRule[];
	quota: EdgeRulesQuota | null;
}

export interface EdgeRuleParams {
	scope?: EdgeRuleWritableScope;
	domain?: string;
	include_managed?: boolean;
	verify?: EdgeRuleVerify;
}

export interface EdgeRulesListParams extends EdgeRuleParams {
	phase?: string;
	sort?: 'order' | 'updated';
}

export interface EdgeRuleCatalogEntry {
	rule_key: string;
	tier: string;
	name: string;
	description: string;
	phase: string;
	phase_label: string;
	scopes: EdgeRuleScope[];
	risk: string;
	verification: string;
	verification_note?: string;
	version: number;
	constraints?: string[];
	input_schema: Record< string, unknown >;
}

export interface EdgeRuleMatchers {
	fields: Record< string, { ops: string[]; keyed: boolean; description: string } >;
	operators: Record< string, string >;
	condition_logic: string[];
	limits: Record< string, number >;
	rule_order: { min: number; max: number; default: number; description: string };
}

export interface EdgeRuleCatalog {
	catalog: EdgeRuleCatalogEntry[];
	matchers: EdgeRuleMatchers | null;
}

export interface EdgeRuleCreateData {
	rule_key: string;
	rule_name: string;
	rule_definition: EdgeRuleDefinition;
	description?: string;
	rule_order?: number;
	scope?: EdgeRuleWritableScope;
	domain_name?: string;
}

export interface EdgeRuleUpdateData {
	rule_definition?: EdgeRuleDefinition;
	rule_order?: number;
	desired_state?: Exclude< EdgeRuleDesiredState, 'suspended' >;
	description?: string;
}

export type EdgeRuleValidateData = Pick<
	EdgeRuleCreateData,
	'rule_key' | 'rule_definition' | 'scope' | 'domain_name'
>;

export interface EdgeRuleValidateResponse {
	valid: boolean;
	normalized_rule_definition: EdgeRuleDefinition;
	warnings: unknown[];
}

/**
 * WP Cloud applies a change at the edge later; `response_ticket` tracks it.
 */
export interface EdgeRuleWriteResponse {
	response_ticket: string;
	rule: EdgeRule;
}

export interface EdgeRuleDeleteResponse {
	response_ticket: string;
}

export interface EdgeRulesPauseAllResponse {
	response_ticket: string;
	suspended: number;
	skipped_disabled: number;
	skipped_wpcloud: number;
}

export interface EdgeRulesResumeAllResponse {
	response_ticket: string;
	restored: number;
}
