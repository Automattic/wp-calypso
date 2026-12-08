import { safeStorage } from 'electron';
import ElectronStore from 'electron-store';

const keychainService = 'WordPress.com';
// Encrypted bytes aren't valid UTF-8, so they're stored as base64 to survive the JSON file.
const encoding = 'base64';

const store = new ElectronStore( {
	name: keychainService,
	watch: true,
} );

export async function write( key, value ) {
	if ( ! safeStorage.isEncryptionAvailable() ) {
		throw new Error( 'Encryption is not avaialble.' );
	}

	const buffer = safeStorage.encryptString( value );
	store.set( key, buffer.toString( encoding ) );
}

export async function read( key ) {
	if ( store.has( key ) ) {
		const buffer = store.get( key );
		return safeStorage.decryptString( Buffer.from( buffer, encoding ) );
	}
	throw new Error( 'Requested value not found.' );
}

export async function clear() {
	store.clear();
}

export default {
	clear,
	write,
	read,
};
