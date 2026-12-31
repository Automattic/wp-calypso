const { execFileSync } = require( 'node:child_process' );
const fs = require( 'node:fs' );
const { createRequire } = require( 'node:module' );
const os = require( 'node:os' );
const path = require( 'node:path' );

const REPO_ROOT = path.resolve( __dirname, '../../../..' );
const e2eRequire = createRequire( path.join( REPO_ROOT, 'test/e2e/package.json' ) );

try {
	process.loadEnvFile( path.join( REPO_ROOT, '.env' ) );
} catch {
	// `.env` is optional, and a sandbox can block reading it.
}

const { getDefaultPort } = require(
	path.join( REPO_ROOT, 'client/server/config/default-port.js' )
);

const PORT = process.env.PORT || getDefaultPort( REPO_ROOT );
const OWN_ACCOUNT = 'me';
const DEFAULT_ACCOUNT = 'defaultUser';
const AGENCY_ACCOUNT = 'automatticForAgenciesUser';
// Where Calypso keeps its OAuth token in localStorage.
const TOKEN_KEYS = [ 'wpcom_token', 'wpcom_token_expires_in' ];
const AUTH_COMMAND = `node .agents/skills/verify/scripts/auth.cjs ${ OWN_ACCOUNT }`;
const SETUP_COMMAND = '.agents/skills/verify/scripts/setup-test-accounts.sh';
const STATE_DIR = path.join(
	process.env.XDG_STATE_HOME || path.join( os.homedir(), '.local/state' ),
	'wp-calypso-verify'
);

class UserActionRequired extends Error {}

// `yarn start`, `yarn start-dashboard` and the other `start` scripts build first, then run
// `node build/server.js`.
const DEV_SERVER_PROCESS =
	/^(\S*node\s+(-\S+\s+)*)?(build\/server\.js|\S*yarn\S*\s+(run\s+)?(start([:-][\w:-]+)?|build-start))(\s|$)/;

function processCwd( pid ) {
	try {
		return fs.readlinkSync( `/proc/${ pid }/cwd` );
	} catch {}
	try {
		// Outside a UTF-8 locale, `lsof` escapes the non-ASCII characters of a path.
		const output = execFileSync( 'lsof', [ '-a', '-p', pid, '-d', 'cwd', '-Fn' ], {
			encoding: 'utf8',
			env: { ...process.env, LC_ALL: 'en_US.UTF-8' },
			stdio: [ 'ignore', 'pipe', 'ignore' ],
		} );
		return output.match( /^n(.+)$/m )?.[ 1 ];
	} catch {}
}

function isCalypsoCheckout( dir ) {
	try {
		const { name } = JSON.parse( fs.readFileSync( path.join( dir, 'package.json' ), 'utf8' ) );
		return name === 'wp-calypso';
	} catch {
		return false;
	}
}

/**
 * Lists the Calypso checkouts with a dev server that is running or still starting, by the working
 * directory of its processes. Returns null when the processes can't be listed, or when it finds
 * none and can't read the working directory of a process that matches.
 */
function devServerCheckouts() {
	try {
		// Without `-ww`, Linux cuts each command at `COLUMNS` when that is in the environment.
		const dirs = execFileSync( 'ps', [ '-axww', '-o', 'pid=,command=' ], { encoding: 'utf8' } )
			.split( '\n' )
			.map( ( line ) => line.trim().match( /^(\d+)\s+(.*)$/ ) )
			.filter( ( match ) => match && DEV_SERVER_PROCESS.test( match[ 2 ] ) )
			.map( ( match ) => processCwd( match[ 1 ] ) );
		const checkouts = [ ...new Set( dirs.filter( isCalypsoCheckout ) ) ];
		return checkouts.length || ! dirs.includes( undefined ) ? checkouts : null;
	} catch {
		return null;
	}
}

function statePath( account ) {
	return path.join( STATE_DIR, `${ account }.json` );
}

function isLoginUrl( url ) {
	return /\/log-in(?:[/?#]|$)|\/wp-login\.php/.test( url );
}

async function launchBrowser( options ) {
	const { chromium } = e2eRequire( 'playwright' );
	try {
		return await chromium.launch( options );
	} catch ( error ) {
		if ( /Executable doesn't exist/.test( error.message ) ) {
			throw new UserActionRequired(
				"Playwright's Chromium isn't installed. Ask the user to run: " +
					'(cd test/e2e && npx playwright install chromium)'
			);
		}
		throw error;
	}
}

/**
 * Locally, the app reaches the API through a public-api.wordpress.com iframe embedded in
 * a *.localhost page. That's a cross-site context, so Chromium withholds the session
 * cookies, which wordpress.com sets as SameSite=Lax, and the app bounces to the login page.
 *
 * Of the app at `appOrigin`, only the OAuth token is kept: its cached data would be stale in
 * later runs.
 */
async function saveState( context, account, appOrigin ) {
	const state = await context.storageState();
	const app = state.origins.find( ( { origin } ) => origin === appOrigin );
	if ( app ) {
		app.localStorage = app.localStorage.filter( ( { name } ) => TOKEN_KEYS.includes( name ) );
	}
	for ( const cookie of state.cookies ) {
		if ( /(^|\.)wordpress\.com$/.test( cookie.domain ) ) {
			cookie.sameSite = 'None';
			cookie.secure = true;
		}
	}
	fs.mkdirSync( STATE_DIR, { recursive: true, mode: 0o700 } );
	// Renamed into place, so a run reading the file at the same moment never sees it half-written.
	const temporaryPath = `${ statePath( account ) }.${ process.pid }.tmp`;
	fs.writeFileSync( temporaryPath, JSON.stringify( state ), { mode: 0o600 } );
	fs.renameSync( temporaryPath, statePath( account ) );
}

function e2eSetupError( reason ) {
	return new UserActionRequired(
		`The E2E test accounts aren't set up on this machine: ${ reason }\n` +
			'In a git worktree, run this yourself first: it asks for no key when another checkout has current secrets to copy.\n' +
			`  ${ SETUP_COMMAND }\n` +
			'Otherwise ask the user to run it in their own terminal, not through the agent, so the key stays out of the conversation. ' +
			'It asks for the key and says where to get it.\n' +
			`Or they can use their own login instead: ${ AUTH_COMMAND }`
	);
}

// WordPress.com's human check answers the login page with HTTP 403 on some networks, e.g. a
// cloud sandbox, and no login can succeed there.
function watchForRefusedLogin( page ) {
	let refused = false;
	page.on( 'response', ( response ) => {
		refused ||=
			response.status() === 403 &&
			response.request().isNavigationRequest() &&
			isLoginUrl( response.url() );
	} );
	return () => refused;
}

// Blackbox's public test keys.
const BLACKBOX_TEST_KEYS = {
	allow: '1xAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
	block: '2xAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
	challenge: '3xAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
};
const BLACKBOX_OUTCOMES = [ ...Object.keys( BLACKBOX_TEST_KEYS ), 'real' ];

// Blackbox blocks scripted browsers. Test keys are allowed only via a8c proxy.
async function routeBlackboxKey( context, outcome = 'allow' ) {
	const testKey = BLACKBOX_TEST_KEYS[ outcome ];
	if ( ! testKey ) {
		return;
	}
	await context.route( 'https://blackbox-api.wp.com/v1/collect**', async ( route ) => {
		const request = route.request();
		if ( request.method() === 'GET' ) {
			const url = new URL( request.url() );
			url.searchParams.set( 'apikey', testKey );
			await route.continue( { url: url.toString() } );
			return;
		}
		if ( request.method() === 'POST' ) {
			await route.continue( {
				headers: { ...request.headers(), 'x-blackbox-api-key': testKey },
			} );
			return;
		}
		await route.continue();
	} );
}

// Keeps the password out of --eval code.
async function submitLoginForm( page, account ) {
	const { TestAccount } = e2eRequire( '@automattic/calypso-e2e' );
	const { credentials } = new TestAccount( account );
	if ( ! credentials ) {
		throw new UserActionRequired( `"${ account }" isn't an account in the E2E secrets.` );
	}
	const submit = page.locator( 'form button[type="submit"]' ).first();
	await page.locator( '#usernameOrEmail' ).fill( credentials.username );
	await submit.click();
	await page.locator( '#password' ).fill( credentials.password );
	const response = page.waitForResponse( /action=login-endpoint/ );
	await submit.click();
	return ( await response ).json();
}

async function logInTestAccount( account ) {
	// Logging in on calypso.localhost can't set the wordpress.com session cookie (it would
	// be a cross-site cookie), so log in on wordpress.com itself.
	process.env.CALYPSO_BASE_URL = 'https://wordpress.com';

	let TestAccount;
	try {
		( { TestAccount } = e2eRequire( '@automattic/calypso-e2e' ) );
	} catch ( error ) {
		throw e2eSetupError( `@automattic/calypso-e2e couldn't be loaded (${ error.message }).` );
	}

	let testAccount;
	try {
		testAccount = new TestAccount( account );
	} catch ( error ) {
		throw e2eSetupError( `the secrets couldn't be read (${ error.message }).` );
	}
	if ( ! testAccount.credentials ) {
		throw new UserActionRequired(
			`"${ account }" isn't an account in the E2E secrets. Try defaultUser, simpleSiteFreePlanUser or atomicUser.`
		);
	}

	const browser = await launchBrowser();
	try {
		const context = await browser.newContext();
		await routeBlackboxKey( context );
		const page = await context.newPage();
		// The same steps as TestAccount.authenticate() on a first login, without its login lock:
		// a killed login leaves that lock behind, and every later login waits on it forever.
		// logInViaLoginPage() also returns when the password is rejected, so wait to leave the
		// login page, as its confirmLoggedIn() does, before saving the session.
		const loginWasRefused = watchForRefusedLogin( page );
		try {
			await testAccount.logInViaLoginPage( page );
			await page.waitForURL( ( url ) => ! isLoginUrl( url.toString() ), {
				waitUntil: 'commit',
				timeout: 60 * 1000,
			} );
		} catch ( error ) {
			if ( loginWasRefused() ) {
				throw new UserActionRequired(
					'WordPress.com refused the login page with HTTP 403, as its human check does on some ' +
						`networks, so ${ account } can't log in from here. ` +
						'Skip the browser check and report it as not done, with this reason.'
				);
			}
			if ( await page.getByText( /incorrect password/i ).count() ) {
				throw new UserActionRequired(
					`WordPress.com rejected the password of ${ account }. The secrets here may be out of date: ` +
						`ask the user to run ${ SETUP_COMMAND } in their own terminal. Don't keep retrying.`
				);
			}
			throw error;
		}
		await saveState( context, account );
	} finally {
		await browser.close();
	}
}

function testAccountSite( account ) {
	try {
		const { DataHelper } = e2eRequire( '@automattic/calypso-e2e' );
		return DataHelper.getAccountSiteURL( account, { protocol: false } );
	} catch ( error ) {
		throw new Error( `Couldn't find the site of "${ account }" for {site}: ${ error.message }`, {
			cause: error,
		} );
	}
}

async function logInOwnAccount( { timeoutMs = 10 * 60 * 1000 } = {} ) {
	const browser = await launchBrowser( {
		headless: false,
		args: [ '--disable-blink-features=AutomationControlled' ],
	} );
	try {
		const context = await browser.newContext( { viewport: null } );
		const page = await context.newPage();
		await page.goto( 'https://wordpress.com/log-in' );
		console.log( 'A browser window has opened. Log in to WordPress.com there.' );

		const deadline = Date.now() + timeoutMs;
		while ( Date.now() < deadline ) {
			const cookies = await context.cookies( 'https://wordpress.com' );
			if ( cookies.some( ( cookie ) => cookie.name.startsWith( 'wordpress_logged_in' ) ) ) {
				await saveState( context, OWN_ACCOUNT );
				return;
			}
			if ( ! browser.isConnected() || page.isClosed() ) {
				break;
			}
			await new Promise( ( resolve ) => setTimeout( resolve, 1000 ) );
		}
		throw new UserActionRequired( 'Login was not completed.' );
	} finally {
		if ( browser.isConnected() ) {
			await browser.close();
		}
	}
}

module.exports = {
	AGENCY_ACCOUNT,
	AUTH_COMMAND,
	BLACKBOX_OUTCOMES,
	DEFAULT_ACCOUNT,
	REPO_ROOT,
	OWN_ACCOUNT,
	PORT,
	UserActionRequired,
	devServerCheckouts,
	isLoginUrl,
	launchBrowser,
	logInOwnAccount,
	logInTestAccount,
	routeBlackboxKey,
	saveState,
	statePath,
	submitLoginForm,
	testAccountSite,
};
