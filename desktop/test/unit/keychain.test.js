import { vi } from 'vitest';
import keychain from '../../app/lib/keychain';

// Like real ciphertext, the fake starts with bytes that aren't valid UTF-8.
const prefix = Buffer.from( [ 0x76, 0x31, 0x30, 0xff, 0xfe, 0x80 ] );

vi.mock( 'electron', () => ( {
	safeStorage: {
		isEncryptionAvailable: () => true,
		encryptString: ( value ) => Buffer.concat( [ prefix, Buffer.from( value ) ] ),
		decryptString: ( buffer ) => {
			if ( ! buffer.subarray( 0, prefix.length ).equals( prefix ) ) {
				throw new Error( 'Error while decrypting the ciphertext' );
			}
			return buffer.subarray( prefix.length ).toString();
		},
	},
} ) );
vi.mock( 'electron-store', () => ( {
	default: class {
		data = new Map();
		set( key, value ) {
			this.data.set( key, JSON.parse( JSON.stringify( value ) ) );
		}
		get( key ) {
			return this.data.get( key );
		}
		has( key ) {
			return this.data.has( key );
		}
		clear() {
			this.data.clear();
		}
	},
} ) );

describe( 'keychain', () => {
	it( 'reads back the value it wrote', async () => {
		await keychain.write( 'wp_api_sec', 'user%7Ctoken' );

		expect( await keychain.read( 'wp_api_sec' ) ).toBe( 'user%7Ctoken' );
	} );
} );
