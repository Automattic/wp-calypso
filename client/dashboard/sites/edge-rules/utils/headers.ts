import { __, sprintf } from '@wordpress/i18n';
import { splitList } from './list-values';
import type { RuleFormData } from './rule-form';

/**
 * The most headers one rule removes.
 */
export const MAX_REMOVED_HEADERS = 32;

const MAX_HEADER_NAME_LENGTH = 128;

/**
 * Headers a rule can't set. The API accepts most of them, but the edge then skips the
 * rule without an error.
 */
const UNSETTABLE_HEADERS: Record< string, string[] > = {
	'managed.request_header': [ 'host', 'authorization', 'cookie' ],
	'managed.response_header': [
		'set-cookie',
		'content-length',
		'content-encoding',
		'transfer-encoding',
	],
};

/**
 * Headers a rule can't remove. The API rejects them.
 */
const UNREMOVABLE_HEADERS: Record< string, string[] > = {
	'managed.request_header': [ 'host', 'authorization', 'cookie', 'x-forwarded-for', 'x-real-ip' ],
	'managed.response_header': [
		'content-type',
		'content-length',
		'content-encoding',
		'transfer-encoding',
	],
};

/**
 * Response headers the edge adds after its rules run, so removing them does nothing.
 */
const ADDED_LATER_HEADERS = [ 'date', 'server', 'strict-transport-security' ];

const CACHE_HEADERS = [ 'cache-control', 'etag', 'expires', 'last-modified', 'pragma', 'vary' ];

const SECURITY_HEADERS = [
	'access-control-allow-credentials',
	'access-control-allow-headers',
	'access-control-allow-methods',
	'access-control-allow-origin',
	'content-security-policy',
	'cross-origin-embedder-policy',
	'cross-origin-opener-policy',
	'cross-origin-resource-policy',
	'permissions-policy',
	'referrer-policy',
	'strict-transport-security',
	'x-content-type-options',
	'x-frame-options',
];

const VISITOR_HEADERS = [ 'x-forwarded-for', 'x-forwarded-host', 'x-forwarded-proto', 'x-real-ip' ];

const REQUEST_BODY_HEADERS = [
	'content-encoding',
	'content-length',
	'content-type',
	'transfer-encoding',
	'x-wp-nonce',
];

export function isHeaderRule( ruleKey: string ) {
	return ruleKey === 'managed.request_header' || ruleKey === 'managed.response_header';
}

/**
 * What's wrong with the name of a header to set or remove.
 */
export function getHeaderNameError(
	ruleKey: string,
	operation: string,
	name: string
): string | undefined {
	if ( ! /^[a-z0-9!#$%&'*+\-.^_`|~]+$/i.test( name ) || name.length > MAX_HEADER_NAME_LENGTH ) {
		return sprintf(
			/* translators: %s: what the user entered */
			__( '“%s” isn’t a header name. Use letters, numbers and hyphens, such as X-Robots-Tag.' ),
			name
		);
	}
	const isRemoving = operation === 'remove';
	const blocked = ( isRemoving ? UNREMOVABLE_HEADERS : UNSETTABLE_HEADERS )[ ruleKey ] ?? [];
	if ( ! blocked.includes( name.toLowerCase() ) ) {
		return undefined;
	}
	return isRemoving
		? /* translators: %s: HTTP header name, e.g. Content-Type */
			sprintf( __( '“%s” can’t be removed. Your site needs it to work.' ), name )
		: /* translators: %s: HTTP header name, e.g. Set-Cookie */
			sprintf( __( '“%s” can’t be set by a rule.' ), name );
}

/**
 * What's wrong with the value of a header to set. A request header takes text or one
 * placeholder, such as `{{geo.country}}`; a response header takes text only. `\{` and `\\`
 * are escapes.
 */
export function getHeaderValueError( ruleKey: string, value: string ): string | undefined {
	const unescaped = value.replace( /\\[\\{]/g, '_' );
	if ( ! unescaped.includes( '{{' ) ) {
		return undefined;
	}
	if ( ruleKey === 'managed.response_header' ) {
		return __( 'Response headers can’t use placeholders. Enter the text to send.' );
	}
	return /^\{\{(?:(?!\}\}).)+\}\}$/.test( value )
		? undefined
		: __(
				'Use one placeholder on its own, such as {{geo.country}}, or text without placeholders.'
			);
}

/**
 * The headers of a rule that the site or its visitors' browsers rely on, grouped by what
 * changing them can break. Leaves out headers the rule can't have, which get an error.
 */
export function getHeaderRisks( {
	ruleKey,
	operation,
	header,
}: Pick< RuleFormData, 'ruleKey' | 'operation' | 'header' > ): {
	headers: string[];
	warning: string;
}[] {
	const risks: { names: string[]; warning: string }[] = [];

	if ( ruleKey === 'managed.request_header' ) {
		risks.push(
			{
				names: VISITOR_HEADERS,
				warning: __(
					'Your site uses this to tell who is visiting and whether the connection is secure. Changing it can break logins and security checks, or send visitors into a redirect loop.'
				),
			},
			{
				names: REQUEST_BODY_HEADERS,
				warning: __(
					'Your site needs this to read what visitors send. Changing it can break forms, uploads and the editor.'
				),
			}
		);
	} else if ( ruleKey === 'managed.response_header' ) {
		if ( operation === 'remove' ) {
			risks.push( {
				names: ADDED_LATER_HEADERS,
				warning: __( 'The edge adds this after your rules run, so removing it has no effect.' ),
			} );
		}
		risks.push(
			{
				names: CACHE_HEADERS,
				warning: __(
					'This controls what browsers keep a copy of. Changing it can show visitors outdated pages. To skip the edge cache, add a cache bypass rule instead.'
				),
			},
			{
				names:
					operation === 'remove'
						? SECURITY_HEADERS.filter( ( name ) => ! ADDED_LATER_HEADERS.includes( name ) )
						: SECURITY_HEADERS,
				warning: __(
					'This helps protect your site and its visitors. Changing it can make your site less secure, or stop parts of it from loading.'
				),
			},
			{
				names: [ 'set-cookie' ],
				warning: __(
					'Logins, carts and forms need cookies. Only remove this on pages that work without them.'
				),
			},
			{
				names: [ 'content-type', 'location' ],
				warning: __( 'Browsers need this to open your pages. Changing it can break them.' ),
			}
		);
	}

	const names = splitList( header ).filter(
		( name ) => ! getHeaderNameError( ruleKey, operation, name )
	);
	return risks
		.map( ( { names: risky, warning } ) => ( {
			warning,
			headers: names.filter( ( name ) => risky.includes( name.toLowerCase() ) ),
		} ) )
		.filter( ( { headers } ) => headers.length > 0 );
}
