import { __, sprintf } from '@wordpress/i18n';
import { COUNTRY_CODES } from './countries';
import { isIpRange, parseIp } from './ip';

export function splitList( value: string ): string[] {
	return value
		.split( /[\n,]/ )
		.map( ( item ) => item.trim() )
		.filter( Boolean );
}

export function joinList( values: string[] ): string {
	return values.join( ', ' );
}

/**
 * Whether the form's comma-separated list keeps these values as they are.
 */
export function fitsInList( values: unknown[] ) {
	const items = values.map( String );
	const split = splitList( joinList( items ) );
	return split.length === items.length && split.every( ( item, i ) => item === items[ i ] );
}

/**
 * What's wrong with one value of a list, or `undefined` when it looks right. It catches
 * values that could never match; the server has the final say.
 */
export function getListValueError( field: string, op: string, value: string ): string | undefined {
	switch ( field ) {
		case 'ip.src':
			if ( op === 'in_cidr' ) {
				return isIpRange( value )
					? undefined
					: sprintf(
							/* translators: %s: what the user entered */
							__( '“%s” isn’t an IP address or range.' ),
							value
						);
			}
			return parseIp( value )
				? undefined
				: /* translators: %s: what the user entered */
					sprintf( __( '“%s” isn’t an IP address.' ), value );
		case 'geo.country':
			// A saved code that isn’t in the list, such as one for traffic without a country, is kept.
			return COUNTRY_CODES.includes( value.toUpperCase() ) || /^[A-Z][A-Z0-9]$/.test( value )
				? undefined
				: sprintf(
						/* translators: %s: what the user entered */
						__( '“%s” can’t match any visitors. Remove it, then choose a country from the list.' ),
						value
					);
		case 'geo.asn':
			return /^\d{1,10}$/.test( value )
				? undefined
				: sprintf(
						/* translators: %s: what the user entered */
						__( '“%s” isn’t a network number, such as 64496.' ),
						value
					);
		case 'http.path':
			if ( ! value.startsWith( '/' ) ) {
				/* translators: %s: what the user entered */
				return sprintf( __( '“%s” isn’t a path. Paths start with a slash.' ), value );
			}
			return /[?#]/.test( value )
				? sprintf(
						/* translators: %s: what the user entered */
						__(
							'“%s” can’t match any requests. Leave out the query string and anything after a #.'
						),
						value
					)
				: undefined;
		default:
			return undefined;
	}
}

/**
 * What's wrong with the name of a query parameter to ignore.
 */
export function getQueryParameterError( value: string ): string | undefined {
	return /[\s=&?#]/.test( value )
		? sprintf(
				/* translators: %s: what the user entered */
				__( '“%s” isn’t a parameter name. Leave out its value.' ),
				value
			)
		: undefined;
}

/**
 * The first error among the values of a list.
 */
export function getListError(
	values: string[],
	getError: ( value: string ) => string | undefined
): string | undefined {
	for ( const value of values ) {
		const error = getError( value );
		if ( error ) {
			return error;
		}
	}
	return undefined;
}
