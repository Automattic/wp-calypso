import fs from 'fs';
import os from 'os';
import path from 'path';
import { vi } from 'vitest';
import keychain from '../../app/lib/keychain';

// Like real ciphertext, the fake starts with bytes that aren't valid UTF-8.
const prefix = Buffer.from( [ 0x76, 0x31, 0x30, 0xff, 0xfe, 0x80 ] );

const userData = fs.mkdtempSync( path.join( os.tmpdir(), 'keychain-' ) );

vi.mock( 'electron', () => ( {
	app: { getPath: () => userData },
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

describe( 'keychain', () => {
	afterAll( () => fs.rmSync( userData, { recursive: true } ) );

	it( 'reads back the value it wrote over a damaged file', async () => {
		fs.writeFileSync( path.join( userData, 'WordPress.com.json' ), '{"broken' );

		await keychain.write( 'wp_api_sec', 'user%7Ctoken' );

		expect( await keychain.read( 'wp_api_sec' ) ).toBe( 'user%7Ctoken' );
	} );
} );
