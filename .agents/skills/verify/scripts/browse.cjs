#!/usr/bin/env node
/**
 * Opens a local or hosted Calypso page as a logged-in user and reports what it shows.
 *
 *   node browse.cjs <url> [options]
 *
 * <url> is absolute, or a path on the local dashboard (http://my.localhost:$PORT). An absolute
 * local URL without a port gets $PORT too. $PORT defaults to the checkout's dev server port.
 * The options are documented in ../browser.md.
 */
const fs = require( 'node:fs' );
const os = require( 'node:os' );
const path = require( 'node:path' );
const { setTimeout: delay } = require( 'node:timers/promises' );
const { parseArgs } = require( 'node:util' );
const {
	AGENCY_ACCOUNT,
	AUTH_COMMAND,
	BLACKBOX_OUTCOMES,
	DEFAULT_ACCOUNT,
	OWN_ACCOUNT,
	PORT,
	REPO_ROOT,
	UserActionRequired,
	devServerCheckouts,
	isLoginUrl,
	launchBrowser,
	logInTestAccount,
	routeBlackboxKey,
	saveState,
	statePath,
	submitLoginForm,
	testAccountSite,
} = require( './lib.cjs' );

const { values: options, positionals } = parseArgs( {
	allowPositionals: true,
	options: {
		as: { type: 'string' },
		'wait-for': { type: 'string' },
		eval: { type: 'string' },
		'eval-file': { type: 'string' },
		screenshot: { type: 'string' },
		clip: { type: 'string' },
		arrow: { type: 'string' },
		'full-page': { type: 'boolean', default: false },
		'no-snapshot': { type: 'boolean', default: false },
		viewport: { type: 'string', default: '1440x1000' },
		settle: { type: 'string', default: '2000' },
		'log-requests': { type: 'string' },
		stub: { type: 'string' },
		'stub-file': { type: 'string' },
		offline: { type: 'boolean', default: false },
		blackbox: { type: 'string', default: 'allow' },
	},
} );

// The made-up account `--offline` signs in as. It has no saved login: see goOffline().
const OFFLINE_ACCOUNT = 'offline';
const OFFLINE_TOKEN = 'offline-token';
const LOGGED_OUT_ACCOUNT = 'logged-out';
// Node runs the TypeScript file by stripping its types.
const offlineFixtures = options.offline && require( './offline-fixtures.mts' );

const AsyncFunction = async function () {}.constructor;

class UsageError extends Error {}

// `.wpcom-site__logo` is Calypso's W logo, shown until its JavaScript loads.
const LOADING_SELECTOR = [
	'.components-spinner',
	'.wpcom-site__logo',
	'.loading-line-bar',
	'.dashboard-text-blur--is-blurred',
	'[aria-busy="true"]',
].join( ', ' );
const LOADING_TIMEOUT = 60000;
// A spinner may only mount once the first render has fired its queries, which after a
// click in the dashboard can take over a second.
const LOADING_QUIET_PERIOD = 2000;

const BUILD_TIMEOUT = 90000;
// API responses wrapped in an envelope that carries their real status.
const ENVELOPE = /[?&](http_envelope|_envelope)=1/;
const LOCAL_DASHBOARD_ORIGIN = `http://my.localhost:${ PORT }`;

function isLocalTarget( url ) {
	const { hostname } = new URL( url, LOCAL_DASHBOARD_ORIGIN );
	return (
		hostname === 'localhost' ||
		hostname.endsWith( '.localhost' ) ||
		hostname === '127.0.0.1' ||
		hostname === '[::1]'
	);
}

/**
 * Points an absolute local URL at this checkout's dev server: `http://calypso.localhost/read`
 * gets its port, and another port is refused, since another checkout's server may be there.
 */
function withDevServerPort( target ) {
	if ( ! URL.canParse( target ) || ! isLocalTarget( target ) ) {
		return target;
	}
	const { port } = new URL( target );
	if ( ! port ) {
		return target.replace( /^(\w+:\/\/[^/?#]+)/, `$1:${ PORT }` );
	}
	if ( port !== String( PORT ) ) {
		throw new UserActionRequired(
			`${ target } is on port ${ port }, but this checkout's dev server uses port ${ PORT }. ` +
				`Leave the port out of the URL, or put PORT=${ port } in front of the command if that server runs this checkout.`
		);
	}
	return target;
}

function isCalypsoLiveTarget( url ) {
	const { hostname } = new URL( url );
	return hostname === 'calypso.live' || hostname.endsWith( '.calypso.live' );
}

const A4A_HOSTNAMES = [
	'my.a4a.localhost',
	'agencies.localhost',
	'agencies-beta.automattic.com',
	'agencies.automattic.com',
];
const A4A_LIVE_ENVS = [ 'dashboard-a4a', 'a8c-for-agencies' ];

function isA4ATarget( target ) {
	if ( ! target || ! URL.canParse( target ) ) {
		return false;
	}
	const { hostname, searchParams } = new URL( target );
	return (
		A4A_HOSTNAMES.includes( hostname ) ||
		hostname.endsWith( '-a4a.calypso.live' ) ||
		( isCalypsoLiveTarget( target ) && A4A_LIVE_ENVS.includes( searchParams.get( 'env' ) ) )
	);
}

function isA4ASignupUrl( url ) {
	return /^\/signup(\/|$)/.test( new URL( url ).pathname );
}

// The `oauth_client_id` of A4A in development, stage and production.
const A4A_OAUTH_CLIENT_IDS = [ '95928', '95931', '95932' ];

function isOAuthApprovalUrl( url ) {
	const { hostname, pathname } = new URL( url );
	return hostname === 'public-api.wordpress.com' && pathname.startsWith( '/oauth2/authorize' );
}

/**
 * A4A signs in with OAuth, and WordPress.com asks for approval in every new browser. Approves it
 * for the shared agency account only, and saves the token so that later runs don't need to.
 */
async function approveA4A( context, page, writes, account, url ) {
	const clientId = new URL( page.url() ).searchParams.get( 'client_id' );
	if ( account !== AGENCY_ACCOUNT || ! A4A_OAUTH_CLIENT_IDS.includes( clientId ) ) {
		throw new UserActionRequired(
			`WordPress.com asks ${ account } to approve an app before it opens ${ url }. ` +
				`This script approves only A4A, and only for ${ AGENCY_ACCOUNT }. Don't approve it ` +
				"yourself. An approval in another browser doesn't carry over to this one, so to check " +
				'A4A with their own account, the user needs Claude in Chrome.'
		);
	}
	console.log( `Approving the A4A app for ${ account }…` );
	const { origin } = new URL( url );
	writes.allowed = true;
	try {
		await page.getByRole( 'button', { name: 'Approve', exact: true } ).click();
		await page.waitForURL(
			( current ) => current.origin === origin && current.pathname !== '/oauth/token',
			{ timeout: 60000 }
		);
	} finally {
		writes.allowed = false;
	}
	await saveState( context, account, origin );
	await waitForFirstRender( page );
}

// Below this, `yarn start` can run out of memory.
const SMALL_MACHINE_MEMORY = 8 * 2 ** 30;

function devServerDownMessage() {
	const down = `The dev server isn't running on port ${ PORT }.`;
	const next =
		"Don't start one without asking the user, unless no one can answer: it takes several GB of memory. " +
		'See "Choosing where to test" in .agents/skills/verify/browser.md for what to use instead.' +
		( os.totalmem() < SMALL_MACHINE_MEMORY
			? ' This machine has less than 8 GB of memory, so if you start one, start ' +
				'`yarn start-dashboard:vite`, not `yarn start`. It serves the Dashboards, Stepper, signup and checkout only.'
			: '' );
	const checkouts = devServerCheckouts();
	if ( ! checkouts ) {
		return `${ down } ${ next }`;
	}
	const root = fs.realpathSync( REPO_ROOT );
	if ( checkouts.includes( root ) ) {
		return (
			`${ down } One is running or still starting in this checkout: wait for its build, then ` +
			'run this again. If it was started with another `PORT`, put the same one in front of this command.'
		);
	}
	if ( checkouts.length ) {
		return (
			`${ down } Another checkout's dev server is running, but it doesn't serve this checkout:\n  ` +
			`${ checkouts.join( '\n  ' ) }\n${ next }`
		);
	}
	return `${ down } No other checkout's dev server is running either. ${ next }`;
}

/**
 * Until the first webpack build finishes, the dev server answers `/` with a "please wait"
 * page and holds every other request.
 */
async function waitForDevServer() {
	const deadline = Date.now() + BUILD_TIMEOUT;
	let announced = false;
	for (;;) {
		let body;
		try {
			body = await ( await fetch( `http://127.0.0.1:${ PORT }/` ) ).text();
		} catch {
			throw new UserActionRequired( devServerDownMessage() );
		}
		if ( ! body.includes( 'webpack has finished compiling' ) ) {
			return;
		}
		if ( Date.now() > deadline ) {
			throw new UserActionRequired(
				'The dev server is still compiling its first build. ' +
					'Wait until it prints "Ready!", then run this again.'
			);
		}
		if ( ! announced ) {
			console.log( 'dev server: compiling its first build, waiting…' );
			announced = true;
		}
		await delay( 5000 );
	}
}

async function wpcomUnreachableReason() {
	try {
		await fetch( 'https://public-api.wordpress.com/', {
			method: 'HEAD',
			signal: AbortSignal.timeout( 5000 ),
		} );
		return null;
	} catch ( error ) {
		return error.cause?.code ?? error.name;
	}
}

async function ensureState( account ) {
	if (
		[ OFFLINE_ACCOUNT, LOGGED_OUT_ACCOUNT ].includes( account ) ||
		fs.existsSync( statePath( account ) )
	) {
		return;
	}
	if ( account === OWN_ACCOUNT ) {
		throw new UserActionRequired(
			'No saved login for the user. Ask them to log in once with: ' + AUTH_COMMAND
		);
	}
	console.log( `Logging in ${ account }…` );
	await logInTestAccount( account );
}

// Keeps both ends of a long message: React errors end with the component tree that failed.
function clip( text, head = 300, tail = 800 ) {
	return text.length > head + tail ? `${ text.slice( 0, head ) } … ${ text.slice( -tail ) }` : text;
}

/**
 * `message.text()` leaves a format string such as React's `%s\n\n%s` unfilled, followed by
 * its arguments, so read the arguments and fill it in the way the browser console does.
 */
async function consoleText( message ) {
	const values = await Promise.all(
		message.args().map( ( arg ) =>
			arg
				.evaluate( ( value ) => {
					if ( value instanceof Error ) {
						return value.stack || String( value );
					}
					if ( typeof value === 'string' ) {
						return value;
					}
					try {
						return JSON.stringify( value ) ?? String( value );
					} catch {
						return String( value );
					}
				} )
				.catch( () => null )
		)
	);
	if ( ! values.length || values.includes( null ) ) {
		return message.text();
	}
	const [ first, ...rest ] = values;
	if ( ! /%[sdifoOc]/.test( first ) ) {
		return values.join( ' ' );
	}
	const filled = first.replace( /%([sdifoOc%])/g, ( match, type ) => {
		if ( type === '%' ) {
			return '%';
		}
		if ( ! rest.length ) {
			return match;
		}
		const value = rest.shift();
		return type === 'c' ? '' : value;
	} );
	return [ filled, ...rest ].join( ' ' );
}

function watch( page, stubbedRequests ) {
	const problems = [];
	const requests = [];
	const pending = new Set();
	const track = ( promise ) => {
		pending.add( promise );
		promise.finally( () => pending.delete( promise ) );
	};
	const logPattern = options[ 'log-requests' ] && new RegExp( options[ 'log-requests' ] );
	page.on( 'console', ( message ) => {
		// Report-only CSP violations block nothing; the site preview logs them on Atomic sites.
		// A request blocked by blockWrites() logs one too, and it's reported there.
		if (
			message.type() === 'error' &&
			! /report-only|ERR_BLOCKED_BY_CLIENT/i.test( message.text() )
		) {
			track(
				consoleText( message ).then( ( text ) => problems.push( `console: ${ clip( text ) }` ) )
			);
		}
	} );
	page.on( 'pageerror', ( error ) => problems.push( `pageerror: ${ clip( error.message ) }` ) );
	page.on( 'response', ( response ) => track( reportResponse( response ) ) );

	async function reportResponse( response ) {
		const url = response.url();
		const logged = logPattern?.test( url );
		if (
			! logged &&
			! /localhost|wordpress\.com|calypso\.live|agencies(-beta)?\.automattic\.com/.test( url )
		) {
			return;
		}
		let status = String( response.status() );
		if ( response.status() >= 400 ) {
			problems.push( `http ${ response.status() }: ${ url.slice( 0, 200 ) }` );
		} else if ( ENVELOPE.test( url ) ) {
			// Most API calls use an envelope, which reports the real status in the body: as `code`
			// with `http_envelope=1` (REST v1), as `status` with `_envelope=1` (wpcom/v2).
			try {
				const body = await response.json();
				const code = body.code ?? body.status;
				status += ` (envelope ${ code })`;
				if ( Number( code ) >= 400 ) {
					const error = body.body?.error ?? body.body?.code ?? '';
					problems.push( `api ${ code } ${ error }: ${ url.slice( 0, 200 ) }` );
				}
			} catch {}
		}
		if ( logged ) {
			const stubbed = stubbedRequests.has( response.request() ) ? ' (stubbed)' : '';
			requests.push(
				`${ status }${ stubbed } ${ response.request().method() } ${ url.slice( 0, 200 ) }`
			);
		}
	}

	// Waits for the handlers above, which read a response or a console message asynchronously.
	const settled = async () => {
		while ( pending.size ) {
			await Promise.allSettled( [ ...pending ] );
		}
	};
	return { problems, requests, settled };
}

async function mainContent( page ) {
	const mainElement = page.locator( 'main' ).first();
	return ( await mainElement.count() ) ? mainElement : page.locator( 'body' );
}

// Returns the loading indicators still showing when it gives up.
async function waitUntilLoaded( page ) {
	const root = await mainContent( page );
	const indicators = root.locator( LOADING_SELECTOR ).filter( { visible: true } );
	const deadline = Date.now() + LOADING_TIMEOUT;
	let clearSince = Date.now();
	while ( Date.now() < deadline ) {
		if ( await indicators.count() ) {
			clearSince = Date.now();
		} else if ( Date.now() - clearSince >= LOADING_QUIET_PERIOD ) {
			return [];
		}
		await page.waitForTimeout( 200 );
	}
	return indicators.evaluateAll( ( elements ) =>
		elements.map(
			( element ) =>
				element.tagName.toLowerCase() +
				[ ...element.classList ].map( ( name ) => `.${ name }` ).join( '' )
		)
	);
}

async function navigate( page, url, problems, requests ) {
	// Hosted pages can render while third-party resources are still loading.
	const waitUntil = isLocalTarget( url ) ? 'load' : 'domcontentloaded';
	if ( ! isCalypsoLiveTarget( url ) ) {
		await page.goto( url, { waitUntil, timeout: 60000 } );
		return;
	}

	const deadline = Date.now() + BUILD_TIMEOUT;
	let status;
	do {
		problems.length = 0;
		requests.length = 0;
		// Retry the original link so the launcher can resolve the current container.
		const response = await page
			.goto( url, { waitUntil, timeout: Math.max( 1, deadline - Date.now() ) } )
			.catch( ( error ) => {
				if ( error.name !== 'TimeoutError' ) {
					throw error;
				}
			} );
		status = response?.status();
		if ( status >= 200 && status < 300 && status !== 202 ) {
			return;
		}
		if ( status !== 202 && ! ( status >= 500 && status <= 599 ) ) {
			break;
		}
		await delay( Math.min( 3000, Math.max( 0, deadline - Date.now() ) ) );
	} while ( Date.now() < deadline );

	if ( status === 404 ) {
		throw new UsageError(
			'Calypso Live has no image for this link (HTTP 404): the preview is not built yet, or its image ' +
				"was removed. Wait for the PR's `Docker image (Web app)` check, then use the link in the bot's " +
				'comment as it reads now.'
		);
	}
	if ( ! status ) {
		throw new UsageError(
			`Calypso Live did not answer within ${ BUILD_TIMEOUT / 1000 }s. ` +
				'A container that is still starting does that: run this again.'
		);
	}
	throw new Error( `Calypso Live did not load: HTTP ${ status }.` );
}

// A page that failed to render, e.g. an app the dev server doesn't serve, reports no error.
function isBlank( page ) {
	return page.evaluate( () => {
		const content = document.querySelector( 'main' );
		return ! document.querySelector( 'h1' ) && ! content?.innerText.trim();
	} );
}

// The dashboard checks the session client-side, so a rejected one redirects after load.
async function waitForFirstRender( page ) {
	await Promise.race( [
		page.waitForURL( ( current ) => isLoginUrl( current.toString() ), { timeout: 30000 } ),
		page.getByRole( 'heading', { level: 1 } ).first().waitFor( { timeout: 30000 } ),
	] ).catch( () => {} );
}

const READ_METHODS = [ 'GET', 'HEAD', 'OPTIONS' ];
// Error logs and analytics the page posts itself: blocked too, but not worth reporting.
const TELEMETRY =
	/\/rest\/v1\.1\/(logstash|js-error)|\/\/(pixel|stats)\.wp\.com\/|\/cspreport(\?|$)/;

/**
 * The E2E test accounts are shared, so their checks must not change anything. Aborts every
 * other request and lists it.
 *
 * Playwright tries page routes before context routes, and the latest page route first. This
 * one is registered before any stub, so `stub.write()`'s page routes run before it and answer
 * their writes in the browser, while `stub()`'s context routes run after it, so no stub can
 * send a write to the server.
 */
async function blockWrites( page, account ) {
	const blocked = [];
	// Logged out, there is no shared session to protect.
	const writes = { allowed: account === LOGGED_OUT_ACCOUNT, blocked, stubbed: [] };
	if ( account === OWN_ACCOUNT ) {
		writes.allowed = true;
		return writes;
	}
	await page.route( '**/*', ( route ) => {
		const request = route.request();
		if ( writes.allowed || READ_METHODS.includes( request.method() ) ) {
			return route.fallback();
		}
		if ( ! TELEMETRY.test( request.url() ) ) {
			blocked.push(
				`${ request.method() } ${ request.url().slice( 0, 200 ) }${ bodyOf( request ) }`
			);
		}
		return route.abort( 'blockedbyclient' );
	} );
	return writes;
}

// A request's body for the report, shortened.
function bodyOf( request ) {
	const body = request.postData();
	return body ? ` ${ clip( body, 300, 0 ) }` : '';
}

/**
 * Gives `--stub` code `stub( pattern, edit, { status } )`, which changes a read's response, and
 * `stub.write( pattern, reply, { status } )`, which answers a write in the browser.
 *
 * `edit` gets the real response's data, without its `http_envelope` wrapper, and changes it in
 * place or returns new data; the response then succeeds unless `status` says otherwise, so a
 * stub can also stand in for a read that fails, such as one for a made-up domain.
 *
 * `reply` gets the write's parsed body and returns the data to answer with. The write never
 * reaches the server: see blockWrites() for the order the routes run in.
 */
function responder( stubbedRequests ) {
	return ( route, data, status, real = { headers: [] } ) => {
		stubbedRequests.add( route.request() );
		const url = route.request().url();
		// Offline, the app calls the API cross-origin with an OAuth token instead of through
		// the same-origin proxy iframe.
		const origin = route.request().headers().origin;
		const headers = origin
			? { 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true' }
			: {};
		if ( /[?&]_envelope=1/.test( url ) ) {
			return route.fulfill( { status: 200, headers, json: { ...real, status, body: data } } );
		}
		if ( /[?&]http_envelope=1/.test( url ) ) {
			return route.fulfill( { status: 200, headers, json: { ...real, code: status, body: data } } );
		}
		return route.fulfill( { status, headers, json: data } );
	};
}

/**
 * Cuts the browser off the network, as in a sandbox with no network access: signs in with a
 * made-up OAuth token, answers API reads from offline-fixtures.mts, and aborts every request
 * that isn't to the dev server. Registered before any stub, so `stub()`'s routes run first.
 */
async function goOffline( context, offline, respond ) {
	await context.addInitScript( ( token ) => {
		if ( /(^|\.)localhost$/.test( window.location.hostname ) ) {
			// The dashboard calls the API directly with an OAuth token when `oauth` is on.
			// Development builds read config flags from sessionStorage.
			window.localStorage.setItem( 'wpcom_token', token );
			window.sessionStorage.setItem( 'flags', 'oauth' );
		}
	}, OFFLINE_TOKEN );
	await context.route( '**/*', ( route ) => {
		const request = route.request();
		const url = new URL( request.url() );
		if ( isLocalTarget( request.url() ) ) {
			return route.fallback();
		}
		if ( url.hostname === 'public-api.wordpress.com' && request.method() === 'GET' ) {
			const fixture = offlineFixtures.read( request );
			if ( fixture ) {
				return respond( route, fixture.data, fixture.status );
			}
			offline.unstubbed.add( `GET ${ url.pathname }` );
			return respond(
				route,
				{ error: 'offline_unstubbed', message: 'No fixture or --stub answers this read.' },
				404
			);
		}
		offline.blockedHosts.add( url.hostname );
		return route.abort( 'blockedbyclient' );
	} );
}

function stubber( context, page, problems, stubbedWrites, respond ) {
	const stub = ( pattern, edit, { status = 200 } = {} ) =>
		context.route( pattern, async ( route ) => {
			const request = route.request();
			if ( ! READ_METHODS.includes( request.method() ) ) {
				return route.fallback();
			}
			if ( options.offline ) {
				// A stub replaces an error fixture, such as a read a Simple site isn't allowed.
				const fixture = offlineFixtures.read( request );
				const data = fixture?.status === 200 ? fixture.data : undefined;
				return respond( route, ( await edit( data, request ) ) ?? data ?? {}, status );
			}
			const response = await route.fetch();
			let json;
			try {
				json = await response.json();
			} catch {
				problems.push(
					`stub: ${ request.url().slice( 0, 200 ) } isn't JSON, so it wasn't changed`
				);
				return route.fulfill( { response } );
			}
			const enveloped = ENVELOPE.test( request.url() ) && json && 'body' in json;
			const data = enveloped ? json.body : json;
			return respond(
				route,
				( await edit( data, request ) ) ?? data,
				status,
				enveloped ? json : undefined
			);
		} );

	stub.write = ( pattern, reply = () => ( {} ), { status = 200 } = {} ) =>
		page.route( pattern, async ( route ) => {
			const request = route.request();
			if ( READ_METHODS.includes( request.method() ) ) {
				return route.fallback();
			}
			stubbedWrites.push(
				`${ request.method() } ${ request.url().slice( 0, 200 ) }${ bodyOf( request ) }`
			);
			let body;
			try {
				body = request.postDataJSON();
			} catch {
				body = request.postData();
			}
			return respond( route, ( await reply( body, request ) ) ?? {}, status );
		} );

	return stub;
}

const stubCode =
	options.stub ?? ( options[ 'stub-file' ] && fs.readFileSync( options[ 'stub-file' ], 'utf8' ) );

async function open( browser, account, url ) {
	const [ width, height ] = options.viewport.split( 'x' ).map( Number );
	const context = await browser.newContext( {
		storageState: [ OFFLINE_ACCOUNT, LOGGED_OUT_ACCOUNT ].includes( account )
			? undefined
			: statePath( account ),
		viewport: { width, height },
		reducedMotion: 'reduce',
		// Requests from a service worker would skip the routes below.
		serviceWorkers: 'block',
	} );
	const page = await context.newPage();
	const writes = await blockWrites( page, account );
	// The requests a stub answered, so the report can tell them from the server's answers.
	const stubbedRequests = new WeakSet();
	const respond = responder( stubbedRequests );
	const offline = { unstubbed: new Set(), blockedHosts: new Set() };
	if ( account === OFFLINE_ACCOUNT ) {
		await goOffline( context, offline, respond );
	} else {
		await routeBlackboxKey( context, options.blackbox );
	}
	const { problems, requests, settled } = watch( page, stubbedRequests );
	if ( stubCode ) {
		const stub = stubber( context, page, problems, writes.stubbed, respond );
		await new AsyncFunction( 'stub', 'context', stubCode )( stub, context );
	}
	await navigate( page, url, problems, requests );
	await waitForFirstRender( page );
	return { context, page, problems, requests, settled, writes, offline };
}

function screenshotTarget( file ) {
	const target = path.resolve( file );
	if ( ! path.relative( REPO_ROOT, target ).startsWith( '..' ) ) {
		throw new Error(
			`Save screenshots outside the repository, not in ${ target }: images must never be committed.`
		);
	}
	return target;
}

async function findElement( page, selector ) {
	const element = page.locator( selector ).first();
	const found = await element
		.waitFor( { state: 'attached', timeout: 5000 } )
		.then( () => true )
		.catch( () => false );
	if ( ! found ) {
		throw new UsageError(
			`No element on ${ page.url() } matches ${ JSON.stringify( selector ) }. ` +
				`Check with --eval 'return page.locator( ${ JSON.stringify( selector ) } ).count();'`
		);
	}
	return element;
}

/**
 * Draws a red arrow pointing at the element from the first side with room for it, within
 * the page or, with `inViewport`, the visible part of it. Returns the bounds of the
 * arrow and element in page coordinates, so a cropped screenshot can include them.
 */
function drawArrow( node, inViewport ) {
	const LENGTH = 80;
	const rect = node.getBoundingClientRect();
	const box = {
		left: rect.left + window.scrollX - 4,
		top: rect.top + window.scrollY - 4,
		right: rect.right + window.scrollX + 4,
		bottom: rect.bottom + window.scrollY + 4,
	};
	const root = document.documentElement;
	const limits = inViewport
		? {
				left: window.scrollX,
				top: window.scrollY,
				right: window.scrollX + window.innerWidth,
				bottom: window.scrollY + window.innerHeight,
			}
		: { left: 0, top: 0, right: root.scrollWidth, bottom: root.scrollHeight };
	const midX = ( box.left + box.right ) / 2;
	const midY = ( box.top + box.bottom ) / 2;
	const reach = LENGTH + 16;
	const sides = [
		{ tip: [ box.left, midY ], dir: [ 1, 0 ], fits: box.left - reach >= limits.left },
		{ tip: [ box.right, midY ], dir: [ -1, 0 ], fits: box.right + reach <= limits.right },
		{ tip: [ midX, box.bottom ], dir: [ 0, -1 ], fits: box.bottom + reach <= limits.bottom },
		{ tip: [ midX, box.top ], dir: [ 0, 1 ], fits: box.top - reach >= limits.top },
	];
	const { tip, dir } = sides.find( ( side ) => side.fits ) ?? sides[ 0 ];
	const at = ( back, side = 0 ) => [
		tip[ 0 ] - dir[ 0 ] * back - dir[ 1 ] * side,
		tip[ 1 ] - dir[ 1 ] * back + dir[ 0 ] * side,
	];
	const [ tailX, tailY ] = at( LENGTH );
	const [ neckX, neckY ] = at( 20 );

	const svg = document.createElementNS( 'http://www.w3.org/2000/svg', 'svg' );
	svg.id = 'verify-arrow';
	svg.setAttribute(
		'style',
		'position:absolute;left:0;top:0;width:1px;height:1px;overflow:visible;z-index:2147483647;' +
			'pointer-events:none;filter:drop-shadow(0 0 2px #fff) drop-shadow(0 0 1px #fff)'
	);
	svg.innerHTML = `<g stroke="#d63638" fill="#d63638" stroke-width="5" stroke-linejoin="round">
		<line x1="${ tailX }" y1="${ tailY }" x2="${ neckX }" y2="${ neckY }" stroke-linecap="round" />
		<polygon points="${ [ at( 0 ), at( 20, 12 ), at( 20, -12 ) ].join( ' ' ) }" />
	</g>`;
	root.appendChild( svg );

	return {
		left: Math.min( box.left, tailX - 16 ),
		top: Math.min( box.top, tailY - 16 ),
		right: Math.max( box.right, tailX + 16 ),
		bottom: Math.max( box.bottom, tailY + 16 ),
	};
}

// Also available to --eval code as `screenshot( path, options )`.
async function takeScreenshot( page, file, { selector, fullPage = false, arrow } = {} ) {
	const target = screenshotTarget( file );
	fs.mkdirSync( path.dirname( target ), { recursive: true } );
	const settings = {
		path: target,
		animations: 'disabled',
		caret: 'hide',
		// The dev server's environment badge isn't on production.
		style: '.environment-badge { display: none !important; }',
	};
	let drawing;
	if ( arrow ) {
		const marked = await findElement( page, arrow );
		await marked.scrollIntoViewIfNeeded();
		drawing = await marked.evaluate( drawArrow, ! selector && ! fullPage );
	}
	try {
		if ( selector ) {
			const element = await findElement( page, selector );
			// Crop a full-page capture rather than scrolling to the element, so fixed
			// headers stay at the top of the page instead of covering it.
			const box = await element.evaluate( ( node ) => {
				const { left, top, right, bottom } = node.getBoundingClientRect();
				return {
					left: left + window.scrollX,
					top: top + window.scrollY,
					right: right + window.scrollX,
					bottom: bottom + window.scrollY,
				};
			} );
			if ( drawing ) {
				box.left = Math.max( 0, Math.min( box.left, drawing.left ) );
				box.top = Math.max( 0, Math.min( box.top, drawing.top ) );
				box.right = Math.max( box.right, drawing.right );
				box.bottom = Math.max( box.bottom, drawing.bottom );
			}
			const area = {
				x: box.left,
				y: box.top,
				width: box.right - box.left,
				height: box.bottom - box.top,
			};
			await page.screenshot( { ...settings, fullPage: true, clip: area } );
		} else {
			await page.screenshot( { ...settings, fullPage } );
		}
	} finally {
		if ( drawing ) {
			await page.evaluate( () => document.getElementById( 'verify-arrow' )?.remove() );
		}
	}
	console.log( 'screenshot:', target );
}

if ( options.offline && options.as ) {
	console.error( '--offline signs in as a made-up account, so leave out --as.' );
	process.exit( 1 );
}
const accounts = options.offline
	? [ OFFLINE_ACCOUNT ]
	: ( options.as ?? ( isA4ATarget( positionals[ 0 ] ) ? AGENCY_ACCOUNT : DEFAULT_ACCOUNT ) ).split(
			','
		);

function screenshotPathFor( file, account ) {
	if ( accounts.length === 1 ) {
		return file;
	}
	const { dir, name, ext } = path.parse( file );
	return path.join( dir, `${ name }-${ account }${ ext }` );
}

async function check( browser, account, target ) {
	const resolved = target.includes( '{site}' )
		? target.replaceAll( '{site}', testAccountSite( account ) )
		: target;
	const url = new URL( resolved, LOCAL_DASHBOARD_ORIGIN ).toString();
	await ensureState( account );

	let { context, page, problems, requests, settled, writes, offline } = await open(
		browser,
		account,
		url
	);

	if (
		account === OFFLINE_ACCOUNT &&
		( isLoginUrl( page.url() ) || isOAuthApprovalUrl( page.url() ) )
	) {
		await context.close();
		throw new UsageError(
			`Offline, the app still sent ${ url } to log in (${ page.url().slice( 0, 120 ) }). ` +
				'It does when /me fails: check that a --stub of /me returns a user.'
		);
	}

	if ( account !== LOGGED_OUT_ACCOUNT && isLoginUrl( page.url() ) && ! isLoginUrl( url ) ) {
		if ( account === OWN_ACCOUNT ) {
			throw new UserActionRequired(
				'The saved login has expired. Ask the user to log in again with: ' + AUTH_COMMAND
			);
		}
		console.log( `The ${ account } session has expired. Logging in again…` );
		await context.close();
		await logInTestAccount( account );
		( { context, page, problems, requests, settled, writes, offline } = await open(
			browser,
			account,
			url
		) );
		if ( isLoginUrl( page.url() ) ) {
			throw new Error( `Still redirected to the login page after logging in ${ account } again.` );
		}
	}

	if ( isOAuthApprovalUrl( page.url() ) ) {
		await approveA4A( context, page, writes, account, url );
	}
	if ( isA4ATarget( url ) && isA4ASignupUrl( page.url() ) && ! isA4ASignupUrl( url ) ) {
		throw new UsageError(
			`${ account } has no agency, so A4A sent it to signup. Use --as ${ AGENCY_ACCOUNT }, ` +
				`or --as ${ OWN_ACCOUNT } if the user asked for their own account and it has one.`
		);
	}

	try {
		if ( isCalypsoLiveTarget( url ) && ! isLoginUrl( page.url() ) ) {
			const commit = await page.evaluate( () => window.COMMIT_SHA );
			if ( ! isCalypsoLiveTarget( page.url() ) || ! commit ) {
				throw new Error( `Calypso Live did not load a build at ${ page.url() }.` );
			}
			console.log( 'preview commit:', commit );
		}

		const waitFor = options[ 'wait-for' ];
		if ( waitFor ) {
			await page.locator( waitFor ).first().waitFor( { timeout: 60000 } );
		}

		// Reported after the rest of the report, which shows what the page did before it failed.
		let evalError;
		const code =
			options.eval ??
			( options[ 'eval-file' ] && fs.readFileSync( options[ 'eval-file' ], 'utf8' ) );
		if ( code ) {
			await waitUntilLoaded( page );
			const screenshot = ( file, settings ) =>
				takeScreenshot( page, screenshotPathFor( file, account ), settings );
			const loaded = async () => {
				const left = await waitUntilLoaded( page );
				if ( left.length ) {
					throw new Error(
						`Still loading after ${ LOADING_TIMEOUT / 1000 }s: ${ left.join( ', ' ) }`
					);
				}
			};
			const logIn = async ( name = DEFAULT_ACCOUNT ) => {
				if ( account !== LOGGED_OUT_ACCOUNT ) {
					throw new UsageError( `logIn() needs --as ${ LOGGED_OUT_ACCOUNT }.` );
				}
				const response = await submitLoginForm( page, name );
				// The browser now holds a shared account's session.
				writes.allowed = ! response.success;
				return response.success;
			};
			let result;
			try {
				result = await new AsyncFunction(
					'page',
					'context',
					'screenshot',
					'loaded',
					'logIn',
					code
				)( page, context, screenshot, loaded, logIn );
			} catch ( error ) {
				evalError = error;
			}
			if ( result !== undefined ) {
				console.log(
					'eval result:',
					typeof result === 'string' ? result : JSON.stringify( result, null, 2 )
				);
			}
		}

		const stillLoading = await waitUntilLoaded( page );
		await page.waitForTimeout( Number( options.settle ) );
		await settled();
		if ( await isBlank( page ) ) {
			problems.push(
				'blank page: it rendered no heading and no main content. ' +
					'Check the screenshot, and whether the dev server serves this app.'
			);
		}

		console.log( 'account:', account );
		console.log( 'url:', page.url() );
		console.log( 'title:', await page.title() );
		if ( stillLoading.length ) {
			console.log(
				`STILL LOADING after ${ LOADING_TIMEOUT / 1000 }s, so this report may be incomplete:\n  ` +
					stillLoading.join( '\n  ' )
			);
		}
		console.log( problems.length ? `problems:\n  ${ problems.join( '\n  ' ) }` : 'problems: none' );
		if ( writes.stubbed.length ) {
			console.log(
				'stubbed writes (answered in the browser, so these never reached the server):\n  ' +
					writes.stubbed.join( '\n  ' )
			);
		}
		if ( writes.blocked.length ) {
			console.log(
				( account === OFFLINE_ACCOUNT
					? 'blocked writes (offline, a write needs stub.write() to answer it):\n  '
					: 'blocked writes (test accounts are read-only, so these never reached the server):\n  ' ) +
					[ ...new Set( writes.blocked ) ].join( '\n  ' )
			);
		}
		if ( offline.unstubbed.size ) {
			console.log(
				'unstubbed reads (offline, these got a 404: stub the ones the screen needs):\n  ' +
					[ ...offline.unstubbed ].join( '\n  ' )
			);
		}
		if ( offline.blockedHosts.size ) {
			console.log(
				'blocked hosts (offline, every request to these was aborted):\n  ' +
					[ ...offline.blockedHosts ].sort().join( '\n  ' )
			);
		}
		if ( options[ 'log-requests' ] ) {
			console.log(
				requests.length ? `requests:\n  ${ requests.join( '\n  ' ) }` : 'requests: none matched'
			);
		}

		if ( options.screenshot && ! evalError ) {
			await takeScreenshot( page, screenshotPathFor( options.screenshot, account ), {
				selector: options.clip,
				fullPage: options[ 'full-page' ],
				arrow: options.arrow,
			} );
		}

		if ( ! options[ 'no-snapshot' ] ) {
			const root = await mainContent( page );
			console.log( '\nARIA snapshot:\n' + ( await root.ariaSnapshot() ) );
		}
		if ( evalError ) {
			throw evalError;
		}
	} finally {
		await context.close();
	}
}

async function main() {
	if ( ! positionals[ 0 ] ) {
		throw new UserActionRequired( 'Usage: node browse.cjs <url> [options]' );
	}
	if ( ! BLACKBOX_OUTCOMES.includes( options.blackbox ) ) {
		throw new UsageError( `--blackbox takes one of: ${ BLACKBOX_OUTCOMES.join( ', ' ) }.` );
	}
	const target = withDevServerPort( positionals[ 0 ] );
	const isLocalDashboard =
		new URL( target, LOCAL_DASHBOARD_ORIGIN ).origin === LOCAL_DASHBOARD_ORIGIN;
	if ( options.offline && ! isLocalDashboard ) {
		throw new UsageError(
			`--offline checks only the local WordPress.com Dashboard (${ LOCAL_DASHBOARD_ORIGIN }), not ${ target }. ` +
				'Skip the browser check and report it as not done, with this reason.'
		);
	}
	const unreachable = ! options.offline && ( await wpcomUnreachableReason() );
	if ( unreachable ) {
		throw new UserActionRequired(
			`Nothing can reach WordPress.com from here (${ unreachable }), so no account can log in. ` +
				( isLocalDashboard
					? 'Check the Dashboard offline instead: start the dev server with `yarn start-dashboard:vite`, ' +
						'not `yarn start`, then run this again with --offline. ' +
						'See .agents/skills/verify/offline.md.'
					: 'Only the local WordPress.com Dashboard can be checked offline, so skip the browser check ' +
						'and report it as not done, with this reason.' )
		);
	}
	if ( options.screenshot ) {
		screenshotTarget( options.screenshot );
	}

	if ( isLocalTarget( target ) ) {
		await waitForDevServer();
		console.log( `dev server: up on port ${ PORT }` );
	}

	const browser = await launchBrowser();
	try {
		for ( const account of accounts ) {
			if ( accounts.length > 1 ) {
				console.log( `\n===== ${ account } =====` );
			}
			await check( browser, account, target );
		}
	} finally {
		await browser.close();
	}
}

main().catch( ( error ) => {
	console.error(
		error instanceof UserActionRequired || error instanceof UsageError ? error.message : error
	);
	process.exit( error instanceof UserActionRequired ? 2 : 1 );
} );
