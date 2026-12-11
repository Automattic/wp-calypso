import { isWpError } from '@automattic/api-core';
import { __ } from '@wordpress/i18n';
import type {
	EdgeRule,
	EdgeRuleCatalogEntry,
	EdgeRuleDefinition,
	EdgeRuleWritableScope,
} from '@automattic/api-core';

/**
 * The rule types the wizard offers. The catalog may list more.
 */
export const WIZARD_RULE_KEYS = [
	'managed.redirect',
	'managed.cache_bypass',
	'managed.cache_ignore_args',
];

/**
 * Operators that take a list of values.
 */
const LIST_OPS = [ 'in', 'in_cidr' ];

export interface ConditionDraft {
	id: string;
	field: string;
	op: string;
	negate: boolean;
	key: string;
	value: string;
}

export interface RuleFormData {
	ruleKey: string;
	conditions: ConditionDraft[];
	scope: EdgeRuleWritableScope;
	domainName: string;
	targetUrl: string;
	statusCode: number;
	preserveQuery: boolean;
	args: string;
	ignore: string;
	description: string;
}

/**
 * Errors keyed by form field: `target_url`, `args`, `ignore`, `conditions`, `domain_name`,
 * or `conditions.<index>.<field|op|key|value>`. `general` holds what no field owns.
 */
export interface RuleFormErrors {
	fields: Record< string, string >;
	general: string[];
}

let nextConditionId = 0;

export function createCondition( fields: Partial< ConditionDraft > = {} ): ConditionDraft {
	nextConditionId += 1;
	return {
		id: `condition-${ nextConditionId }`,
		field: 'http.path',
		op: 'starts_with',
		negate: false,
		key: '',
		value: '',
		...fields,
	};
}

/**
 * Catalog entries the wizard offers, one per `rule_key`, in the order of `WIZARD_RULE_KEYS`.
 */
export function getWizardCatalogEntries( catalog: EdgeRuleCatalogEntry[] ) {
	return WIZARD_RULE_KEYS.map( ( key ) =>
		catalog.find( ( entry ) => entry.rule_key === key )
	).filter( ( entry ): entry is EdgeRuleCatalogEntry => !! entry );
}

export function getDefaultFormData( ruleKey = '' ): RuleFormData {
	return {
		ruleKey,
		conditions: [ createCondition() ],
		scope: 'site',
		domainName: '',
		targetUrl: '',
		statusCode: 301,
		preserveQuery: true,
		args: '',
		ignore: 'arg',
		description: '',
	};
}

function toText( value: unknown ): string {
	if ( Array.isArray( value ) ) {
		return value.map( String ).join( ', ' );
	}
	return value === undefined || value === null ? '' : String( value );
}

export function splitList( value: string ): string[] {
	return value
		.split( /[\n,]/ )
		.map( ( item ) => item.trim() )
		.filter( Boolean );
}

/**
 * Whether the wizard can edit a rule without losing anything: one of its rule types,
 * with one flat list of conditions that must all match.
 */
export function canEditInWizard( rule: Pick< EdgeRule, 'rule_key' | 'rule_definition' > ) {
	const input = rule.rule_definition?.input ?? {};
	const conditions = Array.isArray( input.conditions ) ? input.conditions : [];
	return (
		WIZARD_RULE_KEYS.includes( rule.rule_key ) &&
		( input.condition_logic === undefined || input.condition_logic === 'all' ) &&
		conditions.every(
			( condition ) =>
				isRecord( condition ) && ! Array.isArray( condition.conditions ) && condition.field
		)
	);
}

/**
 * Form data for an existing rule. `neq` becomes `eq` with Not ticked, which is what the
 * wizard offers.
 */
export function getFormDataFromRule( rule: EdgeRule ): RuleFormData {
	const input = rule.rule_definition?.input ?? {};
	const conditions = Array.isArray( input.conditions ) ? input.conditions : [];
	const defaults = getDefaultFormData( rule.rule_key );

	return {
		...defaults,
		conditions: conditions.length
			? conditions.map( ( condition: Record< string, unknown > ) => {
					const isNeq = condition.op === 'neq';
					return createCondition( {
						field: toText( condition.field ),
						op: isNeq ? 'eq' : toText( condition.op ),
						negate: Boolean( condition.negate ) !== isNeq,
						key: toText( condition.key ),
						value: toText( condition.values ?? condition.value ),
					} );
				} )
			: defaults.conditions,
		scope: rule.scope === 'domain' ? 'domain' : 'site',
		domainName: rule.scope === 'domain' ? rule.domain_name : '',
		targetUrl: toText( input.target_url ),
		statusCode: typeof input.status_code === 'number' ? input.status_code : defaults.statusCode,
		preserveQuery:
			typeof input.preserve_query === 'boolean' ? input.preserve_query : defaults.preserveQuery,
		args: toText( input.args ),
		ignore: typeof input.ignore === 'string' ? input.ignore : defaults.ignore,
		description: rule.description ?? '',
	};
}

function buildCondition( condition: ConditionDraft, isKeyed: boolean ) {
	const built: Record< string, unknown > = { field: condition.field, op: condition.op };
	if ( isKeyed ) {
		built.key = condition.key.trim();
	}
	if ( LIST_OPS.includes( condition.op ) ) {
		built.values = splitList( condition.value );
	} else if ( condition.op !== 'exists' ) {
		built.value = condition.value.trim();
	}
	if ( condition.negate ) {
		built.negate = true;
	}
	return built;
}

export function isListOp( op: string ) {
	return LIST_OPS.includes( op );
}

/**
 * The `rule_definition` for the form, with only the inputs the rule type takes.
 */
export function buildRuleDefinition(
	data: RuleFormData,
	entry: Pick< EdgeRuleCatalogEntry, 'version' >,
	keyedFields: string[] = []
): EdgeRuleDefinition {
	const input: Record< string, unknown > = {
		conditions: data.conditions.map( ( condition ) =>
			buildCondition(
				condition,
				keyedFields.includes( condition.field ) || !! condition.key.trim()
			)
		),
	};

	switch ( data.ruleKey ) {
		case 'managed.redirect':
			input.target_url = data.targetUrl.trim();
			input.status_code = data.statusCode;
			input.preserve_query = data.preserveQuery;
			break;
		case 'managed.cache_ignore_args':
			input.args = splitList( data.args );
			input.ignore = data.ignore;
			break;
	}

	return { version: entry.version, input };
}

/**
 * A rule name for a new rule, such as `redirect-mi8k2x7c`. WP Cloud requires
 * `^[a-z0-9][a-z0-9_-]{0,190}$` and a name that's unique on the site.
 */
export function generateRuleName( ruleKey: string, now = Date.now() ): string {
	const type = ruleKey
		.replace( /^managed\./, '' )
		.replace( /[^a-z0-9]+/g, '-' )
		.replace( /^-+|-+$/g, '' );
	return `${ type || 'rule' }-${ now.toString( 36 ) }`;
}

/**
 * Turns a server field path, such as `rule_definition.input.conditions[1].value`, into
 * the form's key for it, `conditions.1.value`.
 */
export function getFormFieldKey( path: string ): string | null {
	const key = path
		.replace( /^rule_definition\./, '' )
		.replace( /^input\.?/, '' )
		.replace( /\[(\d+)\]/g, '.$1' )
		.replace( /^(args|conditions\.\d+\.values)\.\d+$/, '$1' );

	if ( key === 'domain_name' || key === 'scope' ) {
		return 'domain_name';
	}
	if ( /^conditions(\.\d+(\.(field|op|key|value|values|negate))?)?$/.test( key ) ) {
		return key.replace( /\.values$/, '.value' ).replace( /\.negate$/, '.op' );
	}
	if ( [ 'target_url', 'status_code', 'preserve_query', 'args', 'ignore' ].includes( key ) ) {
		return key;
	}
	return null;
}

function isRecord( value: unknown ): value is Record< string, unknown > {
	return typeof value === 'object' && value !== null && ! Array.isArray( value );
}

/**
 * Sorts a validation or write error into the fields it belongs to. The API sends
 * either `data.field` with the message, or `data.errors` as `{ field, message }` entries.
 */
export function getRuleFormErrors( error: unknown ): RuleFormErrors {
	const result: RuleFormErrors = { fields: {}, general: [] };
	const add = ( field: unknown, message: string ) => {
		const key = typeof field === 'string' ? getFormFieldKey( field ) : null;
		if ( key && ! result.fields[ key ] ) {
			result.fields[ key ] = message;
		} else if ( ! key ) {
			result.general.push( message );
		}
	};

	const message = error instanceof Error ? error.message : String( error );
	const data = isWpError( error ) && isRecord( error.data ) ? error.data : null;

	if ( data && Array.isArray( data.errors ) && data.errors.length ) {
		data.errors.filter( isRecord ).forEach( ( entry ) => {
			add( entry.field, typeof entry.message === 'string' ? entry.message : message );
		} );
	} else {
		add( data?.field, message );
	}

	return result;
}

export function hasErrors( errors: RuleFormErrors ) {
	return Object.keys( errors.fields ).length > 0 || errors.general.length > 0;
}

/**
 * The checks the form makes before asking the server: required values only.
 */
export function getRequiredFieldErrors(
	data: RuleFormData,
	keyedFields: string[] = []
): RuleFormErrors {
	const fields: Record< string, string > = {};

	if ( data.conditions.length === 0 ) {
		fields.conditions = __( 'Add at least one condition.' );
	}
	data.conditions.forEach( ( condition, index ) => {
		if ( keyedFields.includes( condition.field ) && ! condition.key.trim() ) {
			fields[ `conditions.${ index }.key` ] = __( 'Enter a name.' );
		}
		if ( condition.op !== 'exists' && ! splitList( condition.value ).length ) {
			fields[ `conditions.${ index }.value` ] = __( 'Enter a value.' );
		}
	} );

	if ( data.ruleKey === 'managed.redirect' && ! data.targetUrl.trim() ) {
		fields.target_url = __( 'Enter the URL or path to redirect to.' );
	}
	if ( data.ruleKey === 'managed.cache_ignore_args' && ! splitList( data.args ).length ) {
		fields.args = __( 'Enter at least one query parameter.' );
	}
	if ( data.scope === 'domain' && ! data.domainName ) {
		fields.domain_name = __( 'Choose a domain.' );
	}

	return { fields, general: [] };
}
