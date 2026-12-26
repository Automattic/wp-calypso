import { createHmac } from 'node:crypto';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

/**
 * Decodes a base32 TOTP secret.
 *
 * @param {string} text Base32 text, with or without padding.
 * @returns {Buffer} Decoded bytes.
 * @throws {Error} If the text has a character outside the base32 alphabet.
 */
function decodeBase32( text: string ): Buffer {
	let bits = '';
	for ( const character of text.toUpperCase().replace( /=+$/, '' ) ) {
		const value = BASE32_ALPHABET.indexOf( character );
		if ( value === -1 ) {
			throw new Error( 'Invalid base32 character in TOTP secret.' );
		}
		bits += value.toString( 2 ).padStart( 5, '0' );
	}
	return Buffer.from( ( bits.match( /.{8}/g ) ?? [] ).map( ( byte ) => parseInt( byte, 2 ) ) );
}

/**
 * Client to generate TOTP codes, used for 2FA on WordPress.com.
 */
export class TOTPClient {
	private secret: string;

	/**
	 * Constructs an instance of the TOTP client.
	 *
	 * @param {string} secret Secret value used to generate TOTP codes.
	 */
	constructor( secret: string ) {
		this.secret = secret;
	}

	/**
	 * Returns the TOTP code.
	 *
	 * @returns {string} TOTP code valid for the epoch for which it was generated.
	 */
	getToken(): string {
		const counter = Buffer.alloc( 8 );
		counter.writeBigUInt64BE( BigInt( Math.floor( Date.now() / 30_000 ) ) );

		// RFC 6238: the hash's last four bits say where in it to read the code.
		const hash = createHmac( 'sha1', decodeBase32( this.secret ) ).update( counter ).digest();
		const code = hash.readUInt32BE( hash[ 19 ] & 0xf ) & 0x7fffffff;
		return String( code % 1_000_000 ).padStart( 6, '0' );
	}
}
