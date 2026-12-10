import fs from 'fs';
import path from 'path';
import { app, safeStorage } from 'electron';

// Encrypted bytes aren't valid UTF-8, so they're stored as base64 to survive the JSON file.
const encoding = 'base64';

function getFile() {
	return path.join( app.getPath( 'userData' ), 'WordPress.com.json' );
}

// A missing or damaged file reads as empty: the session saves the cookies again on the next launch.
function load() {
	try {
		return JSON.parse( fs.readFileSync( getFile(), 'utf8' ) );
	} catch ( error ) {
		if ( error.code === 'ENOENT' || error instanceof SyntaxError ) {
			return {};
		}
		throw error;
	}
}

function save( data ) {
	fs.writeFileSync( getFile(), JSON.stringify( data, null, '\t' ) );
}

export async function write( key, value ) {
	if ( ! safeStorage.isEncryptionAvailable() ) {
		throw new Error( 'Encryption is not avaialble.' );
	}

	const data = load();
	data[ key ] = safeStorage.encryptString( value ).toString( encoding );
	save( data );
}

export async function read( key ) {
	const data = load();
	if ( typeof data[ key ] === 'string' ) {
		return safeStorage.decryptString( Buffer.from( data[ key ], encoding ) );
	}
	throw new Error( 'Requested value not found.' );
}

export async function clear() {
	save( {} );
}

export default {
	clear,
	write,
	read,
};
