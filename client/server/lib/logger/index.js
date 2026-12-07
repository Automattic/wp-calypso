import fs from 'fs';
import os from 'os';
import { format, styleText } from 'util';

// Records keep Bunyan's JSON shape (fields, key order, numeric levels, `v: 0`), which is what
// whatever reads the server's logs expects.
const LEVELS = { trace: 10, debug: 20, info: 30, warn: 40, error: 50, fatal: 60 };
const MIN_LEVEL = LEVELS.info;

const PRETTY_LEVELS = {
	10: [ 'TRACE', 'white' ],
	20: [ 'DEBUG', 'yellow' ],
	30: [ ' INFO', 'cyan' ],
	40: [ ' WARN', 'magenta' ],
	50: [ 'ERROR', 'red' ],
	60: [ 'FATAL', 'inverse' ],
};

let logger;

function serializeError( err ) {
	if ( ! err?.stack ) {
		return err;
	}
	const { message, name, stack, code, signal } = err;
	return { message, name, stack, code, signal };
}

function stringify( record ) {
	try {
		return JSON.stringify( record );
	} catch {
		const seen = new WeakSet();
		return JSON.stringify( record, ( key, value ) => {
			if ( value && typeof value === 'object' ) {
				if ( seen.has( value ) ) {
					return '[Circular]';
				}
				seen.add( value );
			}
			return value;
		} );
	}
}

// Takes `( err, ...msg )`, `( fields, ...msg )` or `( ...msg )`.
function createRecord( fields, level, args ) {
	let extra = null;
	let msgArgs = args;
	if ( args[ 0 ] instanceof Error ) {
		extra = { err: serializeError( args[ 0 ] ) };
		msgArgs = args.length === 1 ? [ extra.err.message ] : args.slice( 1 );
	} else if ( args[ 0 ] && typeof args[ 0 ] === 'object' && ! Array.isArray( args[ 0 ] ) ) {
		extra = args[ 0 ];
		msgArgs =
			args.length === 1 && extra.err instanceof Error ? [ extra.err.message ] : args.slice( 1 );
	}
	const record = { ...fields, level, ...extra };
	record.msg = format( ...msgArgs );
	record.time ??= new Date();
	record.v = 0;
	return record;
}

const indent = ( text ) => '    ' + text.split( /\r?\n/ ).join( '\n    ' );

// Prints a parsed record on one line, with long or multiline fields, the message if multiline,
// and an error's stack in an indented block below. Other error fields show as `err.<field>`.
function prettify( { name, hostname, pid, level, msg, time, v, err, ...fields } ) {
	const [ label, color ] = PRETTY_LEVELS[ level ];
	const details = [];
	const extras = [];
	let message = ' ' + styleText( 'cyan', msg );
	if ( msg.includes( '\n' ) ) {
		message = '';
		details.push( indent( styleText( 'cyan', msg ) ) );
	}
	if ( err?.stack ) {
		const { message: errMessage, name: errName, stack, ...errFields } = err;
		details.push( indent( stack ) );
		for ( const [ key, value ] of Object.entries( errFields ) ) {
			fields[ `err.${ key }` ] = value;
		}
	} else if ( err !== undefined ) {
		fields.err = err;
	}
	for ( const [ key, value ] of Object.entries( fields ) ) {
		const text = typeof value === 'string' ? value : JSON.stringify( value, null, 2 );
		if ( text.includes( '\n' ) || text.length > 50 ) {
			details.push( indent( `${ key }: ${ text }` ) );
		} else if ( typeof value === 'string' && ( text.includes( ' ' ) || text === '' ) ) {
			extras.push( `${ key }=${ JSON.stringify( text ) }` );
		} else {
			extras.push( `${ key }=${ text }` );
		}
	}
	return (
		`${ time.slice( 11 ) } ${ styleText( color, label ) } ${ name }:${ message }` +
		( extras.length ? ` (${ extras.join( ', ' ) })` : '' ) +
		'\n' +
		( details.length ? details.join( '\n    --\n' ) + '\n' : '' )
	);
}

function createLogger( fields, write ) {
	const instance = {
		child: ( childFields ) => createLogger( { ...fields, ...childFields }, write ),
	};
	for ( const [ method, level ] of Object.entries( LEVELS ) ) {
		instance[ method ] = ( ...args ) => {
			if ( level >= MIN_LEVEL ) {
				write( stringify( createRecord( fields, level, args ) ) );
			}
		};
	}
	return instance;
}

function createRootLogger() {
	const pretty = process.env.NODE_ENV === 'development';
	const file =
		process.env.CALYPSO_LOGFILE &&
		fs.createWriteStream( process.env.CALYPSO_LOGFILE, { flags: 'a' } );
	const write = ( json ) => {
		process.stdout.write( pretty ? prettify( JSON.parse( json ) ) : json + os.EOL );
		file?.write( json + os.EOL );
	};
	return createLogger( { name: 'calypso', hostname: os.hostname(), pid: process.pid }, write );
}

export const getLogger = () => {
	if ( ! logger ) {
		logger = createRootLogger();
	}
	return logger;
};
