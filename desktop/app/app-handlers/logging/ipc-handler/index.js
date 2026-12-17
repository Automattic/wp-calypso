const { ipcMain: ipc } = require( 'electron' );
const { isTrustedSender, policies } = require( '../../../lib/trusted-sender' );

module.exports = {
	/**
	 * JSON object that stores references to loggers initialized
	 * by calls from the renderer process over IPC (keyed by `namespace`).
	 */
	loggers: {},

	/**
	 * Gets the logging object for the provided `namespace` (and creates a logger
	 * if one doesn't exist). Logger references are tracked in the `loggers`
	 * object and keyed by `namespace`.
	 * @param {string} namespace Namespace of the logger to be used or initialized.
	 * @returns {Object} Logger instance.
	 */
	getLogger: function ( namespace ) {
		let logger = this.loggers[ namespace ];
		if ( ! logger ) {
			logger = require( '../../../lib/logger' )( namespace );
			this.loggers[ namespace ] = logger;
		}
		return logger;
	},

	/**
	 * Registers an ipc listener on the `log` channel to relay logging
	 * events from the renderer process.
	 */
	listen: function () {
		// The renderer's logger options are ignored: they would let a page configure the log transports.
		ipc.on( 'log', ( event, level, namespace, _options, message, meta ) => {
			if ( ! isTrustedSender( event, 'log', policies.WORDPRESS_COM ) ) {
				return;
			}
			const logger = this.getLogger( namespace );

			switch ( level ) {
				case 'error':
					logger.error( message, meta );
					break;
				case 'warn':
					logger.warn( message, meta );
					break;
				case 'info':
					logger.info( message, meta );
					break;
				case 'debug':
					logger.debug( message, meta );
					break;
				case 'silly':
					logger.silly( message, meta );
					break;
			}
		} );
	},
};
