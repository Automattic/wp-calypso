import { EventEmitter } from 'events';
import keychain from '../../lib/keychain';
import makeLogger from '../../lib/logger';

const log = makeLogger( 'desktop:session' );

/*
 * Module constants
 */
const PUBLIC_API_URL = 'https://public-api.wordpress.com';
// Electron reports cookie domains with a leading dot and no scheme.
const PUBLIC_API_COOKIE_DOMAIN = '.public-api.wordpress.com';

class SessionManager extends EventEmitter {
	constructor() {
		super();
	}

	async init( window ) {
		log.info( 'Initializing session manager...' );

		this.loggedIn = false;
		this.connectedWith = null;
		this.window = window;

		// Check for existing cookies
		const wordpress_logged_in = await getCookie(
			window,
			'https://public-api.wordpress.com',
			'wordpress_logged_in'
		);
		if ( wordpress_logged_in && ! this.loggedIn ) {
			log.info( `Got 'wordpress_logged_in' cookie, emitting 'logged-in' event...` );

			this.loggedIn = true;
			this.emit( 'logged-in', wordpress_logged_in );
			log.debug( `Logged in with cookie 'wordpress_logged_in': `, wordpress_logged_in );

			await keychainWrite( 'wordpress_logged_in', decodeURIComponent( wordpress_logged_in.value ) );
		}

		if ( this.loggedIn ) {
			await this.saveApiCookies();
		}

		// Listen for auth events
		this.window.webContents.session.cookies.on(
			'changed',
			async ( _, cookie, changeCause, removed ) => {
				// Re-setting a cookie removes the old one (cause 'overwrite') and then inserts the new one.
				// That removal is not a logout.
				if ( removed && changeCause === 'overwrite' ) {
					return;
				}

				// Listen for logged in/out events
				if ( cookie.name === 'wordpress_logged_in' && cookie.domain === '.wordpress.com' ) {
					if ( removed ) {
						if ( this.loggedIn ) {
							log.info(
								`'wordpress_logged_in' cookie was removed, emitting 'logged-out' event...`
							);

							this.loggedIn = false;
							this.emit( 'logged-out' );
							this.connectedWith = null;
							this.emit( 'api:disconnect' );
							try {
								await keychain.clear();
							} catch ( e ) {
								log.error( 'Failed to clear keychain: ', e );
							}
						}
						return;
					}

					log.info( `Got 'wordpress_logged_in' cookie, emitting 'logged-in' event...` );

					this.loggedIn = true;
					this.emit( 'logged-in' );

					await keychainWrite( 'wordpress_logged_in', decodeURIComponent( cookie.value ) );
					// The API cookies may have been set before the login cookie.
					await this.saveApiCookies();
					return;
				}

				// wp_api_sec authenticates Pinghub; wp_api the notifications REST API.
				// Their removal is ignored: wp_api_sec expires after two days while the session stays valid,
				// and signing out disconnects through the login cookie.
				if (
					! removed &&
					this.loggedIn &&
					( cookie.name === 'wp_api_sec' || cookie.name === 'wp_api' ) &&
					cookie.domain === PUBLIC_API_COOKIE_DOMAIN
				) {
					await this.saveApiCookies();
				}
			}
		);
	}

	isLoggedIn() {
		return this.loggedIn;
	}

	// Saves both API cookies, and connects Pinghub once both are present and whenever wp_api_sec changes.
	async saveApiCookies() {
		const wp_api_sec = await getCookie( this.window, PUBLIC_API_URL, 'wp_api_sec' );
		// wp_api is scoped to the REST proxy's path, so it isn't visible from the site root.
		const wp_api = await getCookie(
			this.window,
			`${ PUBLIC_API_URL }/wp-admin/rest-proxy/`,
			'wp_api'
		);
		if ( ! wp_api_sec || ! wp_api ) {
			return;
		}
		await keychainWrite( 'wp_api_sec', decodeURIComponent( wp_api_sec.value ) );
		await keychainWrite( 'wp_api', decodeURIComponent( wp_api.value ) );
		if ( wp_api_sec.value !== this.connectedWith ) {
			this.connectedWith = wp_api_sec.value;
			this.emit( 'api:connect' );
		}
	}
}

async function getCookie( window, cookieDomain, cookieName ) {
	let cookies = await window.webContents.session.cookies.get( {
		url: cookieDomain,
		name: cookieName,
	} );
	if ( cookies ) {
		if ( ! Array.isArray( cookies ) ) {
			cookies = [ cookies ];
		}
		return cookies[ 0 ];
	}
	return null;
}

async function keychainWrite( key, value ) {
	let success = false;
	try {
		await keychain.write( key, value );
		success = true;
	} catch ( e ) {
		log.error( 'Failed to write to keychain: ', e );
	}
	return success;
}

export default new SessionManager();
