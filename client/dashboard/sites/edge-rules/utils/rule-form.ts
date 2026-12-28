import { isWpError } from '@automattic/api-core';
import { __, sprintf } from '@wordpress/i18n';
import { isRecord, readValuesGroup } from './condition-groups';
import {
	MAX_REMOVED_HEADERS,
	getHeaderNameError,
	getHeaderValueError,
	isHeaderRule,
} from './headers';
import { parseIp } from './ip';
import {
	fitsInList,
	getListError,
	getListValueError,
	getQueryParameterError,
	joinList,
	splitList,
} from './list-values';
import type {
	EdgeRule,
	EdgeRuleCatalogEntry,
	EdgeRuleDefinition,
	EdgeRuleWritableScope,
} from '@automattic/api-core';

/**
 * The rule types the wizard offers, most requested first. The catalog may list more.
 */
export const WIZARD_RULE_KEYS = [
	'managed.security_fence',
	'managed.block_ai_crawlers',
	'managed.challenge_ai_crawlers',
	'managed.redirect',
	'managed.response_header',
	'managed.ip_allowlist',
	'managed.request_header',
	'managed.rewrite',
	'managed.cache_bypass',
	'managed.cache_ignore_args',
];

/**
 * Rule types that take no settings and no conditions.
 */
const NO_INPUT_RULE_KEYS = [ 'managed.block_ai_crawlers', 'managed.challenge_ai_crawlers' ];

/**
 * Rule types whose conditions are optional.
 */
const OPTIONAL_CONDITIONS_RULE_KEYS = [ 'managed.ip_allowlist' ];

/**
 * The most addresses an IP allowlist rule takes.
 */
export const MAX_ALLOWLIST_IPS = 100;

export function takesConditions( ruleKey: string ) {
	return ! NO_INPUT_RULE_KEYS.includes( ruleKey );
}

/**
 * The fewest conditions a rule type takes.
 */
export function getMinConditions( ruleKey: string ) {
	return takesConditions( ruleKey ) && ! OPTIONAL_CONDITIONS_RULE_KEYS.includes( ruleKey ) ? 1 : 0;
}

/**
 * Operators that take a list of values.
 */
const LIST_OPS = [ 'in', 'in_cidr' ];

/**
 * The wizard's own operators, saved as a condition group: see `readValuesGroup`.
 */
export const STARTS_WITH_ANY_OP = 'starts_with_any';
export const CONTAINS_ANY_OP = 'contains_any';

/**
 * The saved operator of each condition in the group.
 */
const GROUP_OPS: Record< string, string > = {
	[ STARTS_WITH_ANY_OP ]: 'starts_with',
	[ CONTAINS_ANY_OP ]: 'contains',
};

/**
 * The most conditions a group takes, so the most values for these operators.
 */
const MAX_GROUP_CONDITIONS = 20;

/**
 * Rule types whose conditions can be groups.
 */
const GROUP_RULE_KEYS = [ 'managed.ip_allowlist', 'managed.security_fence' ];

export function takesConditionGroups( ruleKey: string ) {
	return GROUP_RULE_KEYS.includes( ruleKey );
}

/**
 * Rule types that block or challenge. An IP allowlist rule affects only the rules that run
 * after it, and rules run from the lowest `rule_order`. The allowlist stays at 0, the default
 * and the lowest, so these need a higher one.
 */
const RUN_AFTER_ALLOWLIST_RULE_KEYS = [
	'managed.security_fence',
	'managed.block_ai_crawlers',
	'managed.challenge_ai_crawlers',
];

const AFTER_ALLOWLIST_RULE_ORDER = 100;

/**
 * The `rule_order` to save a rule with, or `undefined` to leave it as it is. A rule saved
 * with the default order moves after the allowlist; any other order was set on purpose.
 */
export function getRuleOrderToSave( ruleKey: string, currentOrder = 0 ): number | undefined {
	return RUN_AFTER_ALLOWLIST_RULE_KEYS.includes( ruleKey ) && currentOrder === 0
		? AFTER_ALLOWLIST_RULE_ORDER
		: undefined;
}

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
	action: string;
	ips: string;
	blockStatusCode: number | null;
	path: string;
	query: string;
	operation: string;
	/**
	 * One name to set, or a list of names to remove.
	 */
	header: string;
	value: string;
	description: string;
}

/**
 * Errors keyed by form field: `target_url`, `args`, `ignore`, `action`, `ips`, `path`, `query`,
 * `operation`, `header`, `value`, `conditions`, `domain_name`, or
 * `conditions.<index>.<field|op|key|value>`. `general` holds what no field owns.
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

function getDefaultConditions( ruleKey: string ): ConditionDraft[] {
	if ( getMinConditions( ruleKey ) === 0 ) {
		return [];
	}
	if ( ruleKey === 'managed.security_fence' ) {
		return [ createCondition( { field: 'geo.country', op: 'in' } ) ];
	}
	return [ createCondition() ];
}

function getDefaultAction( ruleKey: string ) {
	switch ( ruleKey ) {
		case 'managed.security_fence':
			return 'block';
		case 'managed.ip_allowlist':
			return 'allow';
		default:
			return '';
	}
}

export function getDefaultFormData( ruleKey = '' ): RuleFormData {
	return {
		ruleKey,
		conditions: getDefaultConditions( ruleKey ),
		scope: 'site',
		domainName: '',
		targetUrl: '',
		statusCode: 301,
		preserveQuery: true,
		args: '',
		ignore: 'arg',
		action: getDefaultAction( ruleKey ),
		ips: '',
		blockStatusCode: null,
		path: '',
		query: '',
		operation: 'set',
		header: '',
		value: '',
		description: '',
	};
}

function toArray( value: unknown ): unknown[] {
	return Array.isArray( value ) ? value : [];
}

function toText( value: unknown ): string {
	if ( Array.isArray( value ) ) {
		return joinList( value.map( String ) );
	}
	return value === undefined || value === null ? '' : String( value );
}

/**
 * The condition row for a group, or `null` when one row can't hold it: another kind of
 * group, or a value that the row's comma-separated list would change.
 */
function getConditionFromGroup( group: unknown ): Partial< ConditionDraft > | null {
	const valuesGroup = readValuesGroup( group );
	if ( ! valuesGroup ) {
		return null;
	}
	const { field, op, key = '', values, negate } = valuesGroup;
	const formOp = op === 'contains' ? CONTAINS_ANY_OP : STARTS_WITH_ANY_OP;
	return fitsInList( values )
		? { field, op: formOp, key, value: joinList( values ), negate }
		: null;
}

function isRewriteOrHeaderRule( ruleKey: string ) {
	return ruleKey === 'managed.rewrite' || isHeaderRule( ruleKey );
}

function getRewriteAndHeaderFormData( input: Record< string, unknown > ) {
	return {
		path: toText( input.path ),
		query: toText( input.query ),
		operation: typeof input.operation === 'string' ? input.operation : 'set',
		header: toText( input.header ),
		value: toText( input.value ),
	};
}

function buildRewriteOrHeaderInput( data: RuleFormData ): Record< string, unknown > {
	if ( data.ruleKey === 'managed.rewrite' ) {
		const path = data.path.trim();
		const query = data.query.trim();
		return { ...( path && { path } ), ...( query && { query } ) };
	}
	if ( data.operation === 'remove' ) {
		const names = splitList( data.header );
		return { operation: data.operation, header: names.length === 1 ? names[ 0 ] : names };
	}
	return { operation: data.operation, header: data.header.trim(), value: data.value.trim() };
}

function getRewriteAndHeaderErrors( data: RuleFormData ): Record< string, string > {
	const errors: Record< string, string | undefined > = {};

	if ( data.ruleKey === 'managed.rewrite' ) {
		const path = data.path.trim();
		const query = data.query.trim();
		if ( ! path && ! query ) {
			errors.path = __( 'Enter a path, a query string or both.' );
		} else if ( path && ! path.startsWith( '/' ) ) {
			errors.path = __( 'Enter a path on this site that starts with a slash, such as /new-page/.' );
		} else if ( /[?#]/.test( path ) ) {
			errors.path = __( 'Enter only the path. The query string has its own field.' );
		}
		if ( /^\?|[\s#]/.test( query ) ) {
			errors.query = __(
				'Enter the query string without a question mark, spaces or #, such as lang=en.'
			);
		}
	} else if ( isHeaderRule( data.ruleKey ) ) {
		const isRemoving = data.operation === 'remove';
		const names = isRemoving ? splitList( data.header ) : [ data.header.trim() ].filter( Boolean );
		if ( ! names.length ) {
			errors.header = isRemoving
				? __( 'Enter at least one header name.' )
				: __( 'Enter a header name.' );
		} else if ( names.length > MAX_REMOVED_HEADERS ) {
			errors.header = sprintf(
				/* translators: %d: the most headers a rule removes, e.g. 32 */
				__( 'Enter at most %d header names.' ),
				MAX_REMOVED_HEADERS
			);
		} else {
			errors.header = getListError( names, ( name ) =>
				getHeaderNameError( data.ruleKey, data.operation, name )
			);
		}
		if ( ! isRemoving ) {
			const value = data.value.trim();
			errors.value = value ? getHeaderValueError( data.ruleKey, value ) : __( 'Enter a value.' );
		}
	}

	return Object.fromEntries(
		Object.entries( errors ).filter( ( entry ): entry is [ string, string ] => !! entry[ 1 ] )
	);
}

/**
 * Whether the form saves a rewrite or header rule's settings just as they are. Settings it
 * has no way to show, such as an empty query string, or that it doesn't accept fail this.
 */
function keepsRewriteOrHeaderSettings( ruleKey: string, input: Record< string, unknown > ) {
	const data = { ...getDefaultFormData( ruleKey ), ...getRewriteAndHeaderFormData( input ) };
	const built = buildRewriteOrHeaderInput( data );
	const toList = ( value: unknown ) => ( Array.isArray( value ) ? value : [ value ] );
	return (
		Object.keys( getRewriteAndHeaderErrors( data ) ).length === 0 &&
		Object.entries( input ).every( ( [ key, value ] ) => {
			if ( key === 'conditions' || key === 'condition_logic' ) {
				return true;
			}
			const saved = toList( value );
			const kept = toList( built[ key ] );
			return saved.length === kept.length && saved.every( ( item, i ) => item === kept[ i ] );
		} )
	);
}

/**
 * Whether the wizard can edit a rule without losing anything: one of its rule types,
 * with one list of conditions that must all match, only groups that fit in a row, no
 * value that the form's comma-separated lists would split, and settings the form keeps.
 */
export function canEditInWizard( rule: Pick< EdgeRule, 'rule_key' | 'rule_definition' > ) {
	const input = rule.rule_definition?.input ?? {};
	const conditions = Array.isArray( input.conditions ) ? input.conditions : [];
	return (
		WIZARD_RULE_KEYS.includes( rule.rule_key ) &&
		( input.condition_logic === undefined || input.condition_logic === 'all' ) &&
		conditions.every(
			( condition ) =>
				isRecord( condition ) &&
				( Array.isArray( condition.conditions )
					? takesConditionGroups( rule.rule_key ) && getConditionFromGroup( condition )
					: condition.field && fitsInList( toArray( condition.values ) ) )
		) &&
		fitsInList( toArray( input.args ) ) &&
		( ! isRewriteOrHeaderRule( rule.rule_key ) ||
			keepsRewriteOrHeaderSettings( rule.rule_key, input ) )
	);
}

/**
 * The form's operator for a saved one. `neq` is `eq` negated, and a country is always
 * picked from a list, where one value matches the same requests as `eq`.
 */
function getFormOp( field: string, op: string ) {
	const formOp = op === 'neq' ? 'eq' : op;
	return field === 'geo.country' && formOp === 'eq' ? 'in' : formOp;
}

/**
 * Form data for an existing rule.
 */
export function getFormDataFromRule( rule: EdgeRule ): RuleFormData {
	const input = rule.rule_definition?.input ?? {};
	const conditions = Array.isArray( input.conditions ) ? input.conditions : [];
	const defaults = getDefaultFormData( rule.rule_key );

	return {
		...defaults,
		conditions: conditions.length
			? conditions.map( ( condition: Record< string, unknown > ) => {
					const fromGroup = getConditionFromGroup( condition );
					if ( fromGroup ) {
						return createCondition( fromGroup );
					}
					const isNeq = condition.op === 'neq';
					return createCondition( {
						field: toText( condition.field ),
						op: getFormOp( toText( condition.field ), toText( condition.op ) ),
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
		action: typeof input.action === 'string' ? input.action : defaults.action,
		ips: toText( input.ips ),
		blockStatusCode:
			rule.rule_key === 'managed.security_fence' && typeof input.status_code === 'number'
				? input.status_code
				: null,
		...getRewriteAndHeaderFormData( input ),
		description: rule.description ?? '',
	};
}

/**
 * `in_cidr` takes ranges only, so a single address becomes a range of one. An IPv4-mapped
 * IPv6 address, such as `::ffff:203.0.113.10`, is saved as the IPv4 address.
 */
function toIpRange( value: string ) {
	if ( value.includes( '/' ) || ! parseIp( value ) ) {
		return value;
	}
	const address = value.replace( /^::ffff:(?=[\d.]+$)/i, '' );
	return `${ address }/${ address.includes( ':' ) ? 128 : 32 }`;
}

function buildCondition( condition: ConditionDraft, isKeyed: boolean ): Record< string, unknown > {
	const groupOp = GROUP_OPS[ condition.op ];
	if ( groupOp ) {
		const conditions = splitList( condition.value ).map( ( value ) =>
			buildCondition( { ...condition, op: groupOp, value }, isKeyed )
		);
		return conditions.length === 1
			? conditions[ 0 ]
			: { logic: condition.negate ? 'all' : 'any', conditions };
	}

	const built: Record< string, unknown > = { field: condition.field, op: condition.op };
	if ( isKeyed ) {
		built.key = condition.key.trim();
	}
	if ( LIST_OPS.includes( condition.op ) ) {
		const values = splitList( condition.value );
		built.values = condition.op === 'in_cidr' ? values.map( toIpRange ) : values;
	} else if ( condition.op !== 'exists' ) {
		built.value = condition.value.trim();
	}
	if ( condition.negate ) {
		built.negate = true;
	}
	return built;
}

export function isListOp( op: string ) {
	return LIST_OPS.includes( op ) || op in GROUP_OPS;
}

/**
 * The `rule_definition` for the form, with only the inputs the rule type takes.
 */
export function buildRuleDefinition(
	data: RuleFormData,
	entry: Pick< EdgeRuleCatalogEntry, 'version' >,
	keyedFields: string[] = []
): EdgeRuleDefinition {
	if ( ! takesConditions( data.ruleKey ) ) {
		return { version: entry.version, input: {} };
	}

	const input: Record< string, unknown > = {};
	if ( data.conditions.length || getMinConditions( data.ruleKey ) > 0 ) {
		input.conditions = data.conditions.map( ( condition ) =>
			buildCondition(
				condition,
				keyedFields.includes( condition.field ) || !! condition.key.trim()
			)
		);
	}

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
		case 'managed.ip_allowlist':
			input.action = data.action;
			input.ips = splitList( data.ips );
			break;
		case 'managed.security_fence':
			input.action = data.action;
			if ( data.action === 'block' && data.blockStatusCode !== null ) {
				input.status_code = data.blockStatusCode;
			}
			break;
		case 'managed.rewrite':
		case 'managed.request_header':
		case 'managed.response_header':
			Object.assign( input, buildRewriteOrHeaderInput( data ) );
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
		// A group is one row in the form, so its errors belong to that row.
		.replace( /^(conditions\.\d+)\.(?:logic|conditions(?:\.\d+)?)(?=\.|$)/, '$1' )
		.replace( /^(args|ips|header|conditions\.\d+\.values)\.\d+$/, '$1' );

	if ( key === 'domain_name' || key === 'scope' ) {
		return 'domain_name';
	}
	if ( /^conditions(\.\d+(\.(field|op|key|value|values|negate))?)?$/.test( key ) ) {
		return key.replace( /\.values$/, '.value' ).replace( /\.negate$/, '.op' );
	}
	if (
		[
			'target_url',
			'status_code',
			'preserve_query',
			'args',
			'ignore',
			'action',
			'ips',
			'path',
			'query',
			'operation',
			'header',
			'value',
		].includes( key )
	) {
		return key;
	}
	return null;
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

/**
 * For errors of these fields, the form fields whose edits make them out of date.
 */
const FIELDS_THAT_CLEAR_ERRORS: Record< string, ( keyof RuleFormData )[] > = {
	args: [ 'args' ],
	ips: [ 'ips' ],
	path: [ 'path', 'query' ],
	query: [ 'query' ],
	header: [ 'header', 'operation' ],
	value: [ 'value', 'operation' ],
};

/**
 * The errors that still hold after an edit: those of a field that changed are dropped.
 */
export function getErrorsAfterEdit(
	errors: RuleFormErrors,
	data: RuleFormData,
	edits: Partial< RuleFormData >
): RuleFormErrors {
	const { conditions } = edits;
	const isStale = ( key: string ) => {
		const [ field, index ] = key.split( '.' );
		if ( field === 'conditions' && conditions ) {
			return (
				index === undefined ||
				conditions.length < data.conditions.length ||
				conditions[ Number( index ) ] !== data.conditions[ Number( index ) ]
			);
		}
		return !! FIELDS_THAT_CLEAR_ERRORS[ field ]?.some( ( name ) => edits[ name ] !== undefined );
	};
	return {
		...errors,
		fields: Object.fromEntries(
			Object.entries( errors.fields ).filter( ( [ key ] ) => ! isStale( key ) )
		),
	};
}

export function hasErrors( errors: RuleFormErrors ) {
	return Object.keys( errors.fields ).length > 0 || errors.general.length > 0;
}

/**
 * The checks the form makes before asking the server: required values, and values in lists
 * that can't be right.
 */
export function getRequiredFieldErrors(
	data: RuleFormData,
	keyedFields: string[] = []
): RuleFormErrors {
	const fields: Record< string, string > = {};
	const addListError = (
		key: string,
		list: string,
		getError: ( value: string ) => string | undefined
	) => {
		const error = getListError( splitList( list ), getError );
		if ( error ) {
			fields[ key ] = error;
		}
	};

	if ( data.conditions.length < getMinConditions( data.ruleKey ) ) {
		fields.conditions = __( 'Add at least one condition.' );
	}
	data.conditions.forEach( ( condition, index ) => {
		if ( keyedFields.includes( condition.field ) && ! condition.key.trim() ) {
			fields[ `conditions.${ index }.key` ] = __( 'Enter a name.' );
		}
		const valueCount = splitList( condition.value ).length;
		if ( condition.op !== 'exists' && ! valueCount ) {
			fields[ `conditions.${ index }.value` ] = __( 'Enter a value.' );
		} else if ( condition.op in GROUP_OPS && valueCount > MAX_GROUP_CONDITIONS ) {
			fields[ `conditions.${ index }.value` ] = sprintf(
				/* translators: %d: the most values a condition takes, e.g. 20 */
				__( 'Enter at most %d values.' ),
				MAX_GROUP_CONDITIONS
			);
		} else if ( isListOp( condition.op ) ) {
			addListError( `conditions.${ index }.value`, condition.value, ( value ) =>
				getListValueError( condition.field, condition.op, value )
			);
		} else if (
			condition.field === 'http.path' &&
			[ 'eq', 'starts_with' ].includes( condition.op )
		) {
			const error = getListValueError( condition.field, condition.op, condition.value.trim() );
			if ( error ) {
				fields[ `conditions.${ index }.value` ] = error;
			}
		}
	} );

	if ( data.ruleKey === 'managed.redirect' && ! data.targetUrl.trim() ) {
		fields.target_url = __( 'Enter the URL or path to redirect to.' );
	}
	if ( data.ruleKey === 'managed.cache_ignore_args' ) {
		if ( splitList( data.args ).length ) {
			addListError( 'args', data.args, getQueryParameterError );
		} else {
			fields.args = __( 'Enter at least one query parameter.' );
		}
	}
	if ( data.ruleKey === 'managed.ip_allowlist' ) {
		const ipCount = splitList( data.ips ).length;
		if ( ! ipCount ) {
			fields.ips = __( 'Enter at least one IP address.' );
		} else if ( ipCount > MAX_ALLOWLIST_IPS ) {
			fields.ips = sprintf(
				/* translators: %d: the most IP addresses a rule takes, e.g. 100 */
				__( 'Enter at most %d IP addresses.' ),
				MAX_ALLOWLIST_IPS
			);
		} else {
			addListError( 'ips', data.ips, ( value ) => getListValueError( 'ip.src', 'in_cidr', value ) );
		}
	}
	Object.assign( fields, getRewriteAndHeaderErrors( data ) );
	if ( data.scope === 'domain' && ! data.domainName ) {
		fields.domain_name = __( 'Choose a domain.' );
	}

	return { fields, general: [] };
}
