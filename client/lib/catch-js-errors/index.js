import {
	redactChatGPTDiagnosticValue,
	stripChatGPTDiagnosticUrl,
} from '@automattic/calypso-sentry';
import debug from 'debug';
import TraceKit from 'tracekit';
import wpcom from 'calypso/lib/wp';

/**
 * Module variables
 */

/**
 * Interval for error reports so we don't flood te endpoint. More frequent
 * reports get throttled.
 * @type {number}
 */
const REPORT_INTERVAL = 60000;

/**
 * Debug logger
 * @type {Function}
 */
const log = debug( 'calypso:error-logger' );

export default class ErrorLogger {
	constructor() {
		this.diagnosticData = {
			commit: COMMIT_SHA,
			extra: {
				previous_paths: [],
				throttled: 0,
			},
		};
		this.diagnosticReducers = [];
		this.lastReport = 0;

		if ( ! window.onerror ) {
			TraceKit.report.subscribe( ( errorReport ) => {
				const error = {
					message: errorReport.message,
					url: stripChatGPTDiagnosticUrl( document.location.href ),
				};

				if ( Array.isArray( errorReport.stack ) ) {
					const trace = errorReport.stack.slice( 0, 10 );
					trace.forEach( ( report ) =>
						Object.keys( report ).forEach( ( key ) => {
							if ( key === 'context' && report[ key ] ) {
								report[ key ] = JSON.stringify(
									report[ key ],
									redactChatGPTDiagnosticValue
								).substring( 0, 256 );
							} else if ( typeof report[ key ] === 'string' ) {
								report[ key ] = stripChatGPTDiagnosticUrl( report[ key ] ).substring( 0, 512 );
							} else if ( Array.isArray( report[ key ] ) ) {
								report[ key ] = report[ key ].slice( 0, 3 );
							}
						} )
					);
					if ( JSON.stringify( trace ).length < 8192 ) {
						error.trace = trace;
					}
				}

				const now = Date.now();
				if ( this.lastReport + REPORT_INTERVAL < now ) {
					this.lastReport = now;
					this.diagnose();
					this.sendToApi( Object.assign( error, this.diagnosticData ) );
					this.diagnosticData.extra.throttled = 0;
				} else {
					this.diagnosticData.extra.throttled++;
				}
			} );
		}
	}

	saveNewPath( newPath ) {
		const paths = this.diagnosticData.extra.previous_paths;
		paths.unshift( newPath );
		this.diagnosticData.extra.previous_paths = paths.slice( 0, 5 );
		this.diagnosticData.calypso_path = newPath;
	}

	saveDiagnosticReducer( fn ) {
		this.diagnosticReducers.push( fn );
	}

	saveDiagnosticData( data ) {
		if ( typeof data.extra === 'object' ) {
			this.saveExtraData( data );
		} else {
			Object.assign( this.diagnosticData, data );
		}
	}

	saveExtraData( data ) {
		Object.assign( this.diagnosticData.extra, data );
	}

	diagnose() {
		this.diagnosticReducers.forEach( ( diagnosticReducer ) => {
			try {
				this.saveDiagnosticData( diagnosticReducer() );
			} catch ( e ) {
				this.saveDiagnosticData( { diagnosticError: e.message } );
				log( 'diagnostic: %o', this.diagnosticData );
			}
		} );

		return this.diagnosticData;
	}

	log( msg, data ) {
		if ( typeof data === 'object' ) {
			this.saveExtraData( data );
		}
		try {
			TraceKit.report( new Error( msg ) );
		} catch ( e ) {}
	}

	sendToApi( error ) {
		const onUnableToRecordError = () => {
			// eslint-disable-next-line no-console
			console.error( 'Error: Unable to record the error in Logstash.' );
		};

		try {
			wpcom.req.post(
				{
					path: '/js-error',
					apiNamespace: 'rest/v1.1',
					body: {
						error: JSON.stringify( error, redactChatGPTDiagnosticValue ),
					},
				},
				( err ) => err && onUnableToRecordError()
			);
		} catch {
			onUnableToRecordError();
		}
	}
}
