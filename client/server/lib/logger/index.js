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
const PRETTY_HIDDEN_FIELDS = new Set( [
	'name',
	'hostname',
	'pid',
	'level',
	'msg',
	'time',
	'v',
	'err',
] );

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

function prettify( record ) {
	const [ label, color ] = PRETTY_LEVELS[ record.level ];
	const time = new Date( record.time ).toISOString().slice( 11 );
	let line = `${ time } ${ styleText( color, label ) } ${ record.name }: ${ styleText(
		'cyan',
		record.msg
	) }`;
	const details = Object.entries( record )
		.filter( ( [ key, value ] ) => ! PRETTY_HIDDEN_FIELDS.has( key ) && value !== undefined )
		.map( ( [ key, value ] ) => {
			const text = typeof value === 'string' ? value : JSON.stringify( value );
			return `${ key }=${ text === '' || /[\s,=()"]/.test( text ) ? JSON.stringify( text ) : text }`;
		} );
	if ( details.length ) {
		line += ` (${ details.join( ', ' ) })`;
	}
	if ( record.err?.stack ) {
		line += '\n' + record.err.stack.replace( /^/gm, '    ' );
	}
	return line + os.EOL;
}

function createLogger( fields, writers ) {
	const instance = {
		child: ( childFields ) => createLogger( { ...fields, ...childFields }, writers ),
	};
	for ( const [ method, level ] of Object.entries( LEVELS ) ) {
		instance[ method ] = ( ...args ) => {
			if ( level >= MIN_LEVEL ) {
				const record = createRecord( fields, level, args );
				writers.forEach( ( write ) => write( record ) );
			}
		};
	}
	return instance;
}

function createRootLogger() {
	const writers = [
		process.env.NODE_ENV === 'development'
			? ( record ) => process.stdout.write( prettify( record ) )
			: ( record ) => process.stdout.write( stringify( record ) + os.EOL ),
	];
	if ( process.env.CALYPSO_LOGFILE ) {
		const file = fs.createWriteStream( process.env.CALYPSO_LOGFILE, { flags: 'a' } );
		writers.push( ( record ) => file.write( stringify( record ) + os.EOL ) );
	}
	return createLogger( { name: 'calypso', hostname: os.hostname(), pid: process.pid }, writers );
}

export const getLogger = () => {
	if ( ! logger ) {
		logger = createRootLogger();
	}
	return logger;
};
