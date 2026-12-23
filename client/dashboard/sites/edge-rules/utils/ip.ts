interface ParsedIp {
	version: 4 | 6;
	value: bigint;
}

function parseIpv4( address: string ): bigint | null {
	const parts = address.split( '.' );
	if ( parts.length !== 4 ) {
		return null;
	}
	let value = BigInt( 0 );
	for ( const part of parts ) {
		if ( ! /^(0|[1-9]\d{0,2})$/.test( part ) || Number( part ) > 255 ) {
			return null;
		}
		value = ( value << BigInt( 8 ) ) + BigInt( Number( part ) );
	}
	return value;
}

function parseIpv6Groups( part: string, canEndWithIpv4: boolean ): number[] | null {
	if ( part === '' ) {
		return [];
	}
	const groups: number[] = [];
	const pieces = part.split( ':' );
	for ( let i = 0; i < pieces.length; i++ ) {
		const piece = pieces[ i ];
		if ( canEndWithIpv4 && i === pieces.length - 1 && piece.includes( '.' ) ) {
			const v4 = parseIpv4( piece );
			if ( v4 === null ) {
				return null;
			}
			groups.push( Number( v4 >> BigInt( 16 ) ), Number( v4 & BigInt( 0xffff ) ) );
		} else if ( /^[0-9a-f]{1,4}$/i.test( piece ) ) {
			groups.push( parseInt( piece, 16 ) );
		} else {
			return null;
		}
	}
	return groups;
}

function parseIpv6( address: string ): bigint | null {
	const halves = address.replace( /%.*$/, '' ).split( '::' );
	if ( halves.length > 2 ) {
		return null;
	}
	const head = parseIpv6Groups( halves[ 0 ], halves.length === 1 );
	const tail = halves.length === 2 ? parseIpv6Groups( halves[ 1 ], true ) : [];
	if ( ! head || ! tail ) {
		return null;
	}
	const missing = 8 - head.length - tail.length;
	if ( halves.length === 2 ? missing < 1 : missing !== 0 ) {
		return null;
	}
	return [ ...head, ...new Array( missing ).fill( 0 ), ...tail ].reduce(
		( value, group ) => ( value << BigInt( 16 ) ) + BigInt( group ),
		BigInt( 0 )
	);
}

const IPV4_MASK = ( BigInt( 1 ) << BigInt( 32 ) ) - BigInt( 1 );

/**
 * Parses an IPv4 or IPv6 address. An IPv4-mapped IPv6 address, such as
 * `::ffff:203.0.113.10`, is read as the IPv4 address.
 */
export function parseIp( address: string ): ParsedIp | null {
	const trimmed = address.trim();
	if ( trimmed.includes( ':' ) ) {
		const value = parseIpv6( trimmed );
		if ( value === null ) {
			return null;
		}
		if ( value >> BigInt( 32 ) === BigInt( 0xffff ) ) {
			return { version: 4, value: value & IPV4_MASK };
		}
		return { version: 6, value };
	}
	const value = parseIpv4( trimmed );
	return value === null ? null : { version: 4, value };
}

/**
 * Whether `value` is an IP address or a CIDR range.
 */
export function isIpRange( value: string ) {
	return isIpInRange( value.split( '/' )[ 0 ], value ) !== null;
}

/**
 * Whether `address` is `range`: an address, or a CIDR range such as `198.51.100.0/24`.
 * Returns `null` when either can't be read.
 */
export function isIpInRange( address: string, range: string ): boolean | null {
	const ip = parseIp( address );
	const [ base, prefixText, ...rest ] = range.trim().split( '/' );
	const network = parseIp( base );
	if ( ! ip || ! network || rest.length ) {
		return null;
	}
	const bits = network.version === 4 ? 32 : 128;
	if ( prefixText !== undefined && ! /^\d{1,3}$/.test( prefixText ) ) {
		return null;
	}
	// An IPv4-mapped range, such as `::ffff:198.51.100.0/120`, counts its prefix over 128 bits.
	const offset = network.version === 4 && base.includes( ':' ) ? 96 : 0;
	const prefix = prefixText === undefined ? bits : Number( prefixText ) - offset;
	if ( prefix < 0 || prefix > bits ) {
		return null;
	}
	if ( ip.version !== network.version ) {
		return false;
	}
	const shift = BigInt( bits - prefix );
	return ip.value >> shift === network.value >> shift;
}
