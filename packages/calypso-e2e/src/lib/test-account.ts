import fs from 'fs/promises';
import path from 'path';
import { styleText } from 'util';
import { BrowserContext, Cookie, Page, errors } from 'playwright';
import { TestAccountName } from '..';
import { getAccountSiteURL, getCalypsoURL } from '../data-helper';
import { EmailClient } from '../email-client';
import envVariables from '../env-variables';
import { RestAPIClient } from '../rest-api-client';
import { SecretsManager } from '../secrets';
import { TOTPClient } from '../totp-client';
import { withLoginLock } from './login-lock';
import { LoginPage } from './pages/login-page';
import type { TestAccountCredentials } from '../secrets';

// How many times a worker may adopt the cookies another worker saved before logging in
// for itself: an adopted file can be dead on arrival, and each retry costs a lock hold
// and a page load.
const MAX_ADOPTIONS = 2;

// How long bare /home gets to redirect to the account's landing page. It resolves the
// destination from fetched preferences and site data, so it can fire well after load.
const LANDING_REDIRECT_TIMEOUT = 20 * 1000;

/**
 * Represents the WPCOM test account.
 */
export class TestAccount {
	readonly accountName: TestAccountName;
	readonly credentials: TestAccountCredentials;
	private _restAPIClient: RestAPIClient | null = null;

	/**
	 * Returns a RestAPIClient instance for this test account.
	 * The instance is cached after first creation.
	 */
	get restAPI(): RestAPIClient {
		if ( ! this._restAPIClient ) {
			this._restAPIClient = new RestAPIClient( this.credentials );
		}
		return this._restAPIClient;
	}

	/**
	 * Constructs an instance of the TestAccount for the given account name.
	 * Available test accounts should be defined in the e2e secrets file.
	 */
	constructor( accountName: TestAccountName ) {
		this.accountName = accountName;
		this.credentials = SecretsManager.secrets.testAccounts[ accountName ];
	}

	/**
	 * Authenticates the account using previously saved cookies or via the login
	 * page UI if cookies are unavailable.
	 *
	 * Waits for the redirect off bare /home to the account's landing page, but not for
	 * the landing page to render. Specs navigate to their own target next; one that
	 * drives the landing page waits for the part of it that it uses.
	 *
	 * @param {Page} page Page object.
	 * @param {string} [url] URL to expect once authenticated and redirections are finished.
	 */
	async authenticate( page: Page, { url }: { url?: string | RegExp } = {} ): Promise< void > {
		const browserContext = page.context();
		await browserContext.clearCookies();

		const saved = await this.readFreshAuthCookies();

		if ( saved ) {
			this.log( 'Found fresh cookies, skipping log in' );
			await browserContext.addCookies( saved );
			await page.goto( getCalypsoURL( '/home' ) );
		}

		// Freshness is read off the cookie file's age, but the session behind it can be gone
		// well inside that window, having expired. WordPress.com answers a rejected session
		// by redirecting to the login page, which otherwise surfaces much later as a missing
		// app shell.
		const rejected = saved && TestAccount.isLoginPage( page.url() ) ? saved : undefined;

		if ( ! saved || rejected ) {
			if ( rejected ) {
				this.log( 'Saved cookies were rejected' );
				await browserContext.clearCookies();
			}
			await this.ensureFreshAuthCookies( page, rejected );
		} else {
			await this.waitForLandingRedirect( page );
		}

		if ( url ) {
			await page.waitForURL( url, { timeout: 20 * 1000 } );
		}
	}

	/**
	 * Creates fresh authentication cookies under the account login lock, or adopts cookies
	 * another worker wrote while this one waited.
	 *
	 * @param {Page} page Page object.
	 * @param {Cookie[]} [rejected] Cookies already known to name a dead session.
	 */
	async ensureFreshAuthCookies( page: Page, rejected?: Cookie[] ): Promise< void > {
		// Each pass adopts a file it has not already rejected, up to the cap. Rejecting the
		// adopted file before looping is what stops the same dead session being picked twice.
		for ( let adoptions = 0; ; adoptions++ ) {
			const adopted = await withLoginLock( this.accountName, async () => {
				const cookies = await this.readFreshAuthCookies();
				const isRejected = !! cookies && JSON.stringify( cookies ) === JSON.stringify( rejected );

				if ( cookies && ! isRejected && adoptions < MAX_ADOPTIONS ) {
					console.log( `Login lock: ${ this.accountName } adopted cookies from another worker.` );
					await page.context().addCookies( cookies );
					return cookies;
				}

				if ( isRejected ) {
					// Only the file naming the session this worker proved dead. At the cap the
					// file can hold a live session another worker has just saved.
					await this.discardAuthCookies();
				}

				console.log( `Login lock: logging in as ${ this.accountName }.` );
				await this.logInViaLoginPage( page );
				await this.confirmLoggedIn( page );
				await this.saveAuthCookies( page.context() );
				return undefined;
			} );

			// Both ways out leave the page on /home with its landing redirect pending, and a
			// caller's next goto started before it fires is aborted with net::ERR_ABORTED.
			if ( ! adopted ) {
				await this.waitForLandingRedirect( page );
				return;
			}

			await page.goto( getCalypsoURL( '/home' ) );
			if ( ! TestAccount.isLoginPage( page.url() ) ) {
				await this.waitForLandingRedirect( page );
				return;
			}

			await page.context().clearCookies();
			rejected = adopted;
		}
	}

	/**
	 * Waits out the redirect off the login page.
	 *
	 * logInViaLoginPage only waits for a navigation, and a rejected credential navigates too,
	 * so without this a failed login is saved as a session: the file then looks fresh and
	 * every other worker adopts a logged-out state. The budget matches the one the blackbox
	 * spec documents, since the redirect waits on remoteLoginUser's token-link iframes.
	 */
	private async confirmLoggedIn( page: Page ): Promise< void > {
		await page.waitForURL( ( url ) => ! TestAccount.isLoginPage( url.toString() ), {
			waitUntil: 'commit',
			timeout: 60 * 1000,
		} );
	}

	/**
	 * Waits out the redirect bare /home makes to the account's landing page.
	 *
	 * Both ways of authenticating end on /home, and its redirect can fire after load. When
	 * the landing page is on another origin (the hosting dashboard, wp-admin) the redirect
	 * is a document navigation, and it aborts a goto the spec has started but not committed
	 * with net::ERR_ABORTED. If the landing page can't be resolved, /home stays put, so a
	 * timeout isn't an error.
	 */
	private async waitForLandingRedirect( page: Page ): Promise< void > {
		try {
			await page.waitForURL( ( url ) => url.pathname.replace( /\/$/, '' ) !== '/home', {
				waitUntil: 'commit',
				timeout: LANDING_REDIRECT_TIMEOUT,
			} );
		} catch ( error ) {
			if ( ! ( error instanceof errors.TimeoutError ) ) {
				throw error;
			}
			this.log( 'Stayed on /home' );
		}
	}

	/**
	 * Holds the account's login lock while a spec drives a login of its own.
	 *
	 * Serialising is all it does: the shared cookie file is left alone, and the session
	 * this creates does not invalidate the ones already in use.
	 */
	async logInExclusively( fn: () => Promise< void > ): Promise< void > {
		await withLoginLock( this.accountName, async () => {
			await fn();
		} );
	}

	/**
	 * Whether a URL is the login page, including its locale-suffixed forms.
	 */
	private static isLoginPage( url: string ): boolean {
		try {
			return new URL( url ).pathname.startsWith( '/log-in' );
		} catch {
			return false;
		}
	}

	/**
	 * Logs in via the login page UI. The verification code will be submitted
	 * automatically if it's defined in the secrets file.
	 *
	 * @param {Page} page on which actions are to take place.
	 */
	async logInViaLoginPage( page: Page ): Promise< void > {
		const loginPage = new LoginPage( page );

		await loginPage.visit();
		await loginPage.logInWithCredentials( this.credentials.username, this.credentials.password );

		// Handle possible 2FA.
		if ( this.credentials.totpKey ) {
			return await loginPage.submitVerificationCode( this.getTOTP() );
		}
		if ( this.credentials.smsNumber ) {
			return await loginPage.submitVerificationCode( await this.getSMSOTP() );
		}
	}

	/**
	 * Logs in via the login page UI, but shown on a popup.
	 *
	 * @param {Page} page Handle to the popup Page object.
	 */
	async logInViaPopupPage( page: Page ): Promise< void > {
		const loginPage = new LoginPage( page );

		const { username, password } = this.credentials;

		// On mobile viewports the cookie consent banner can overlay the login
		// form's submit button, blocking the click and leaving the popup open.
		await loginPage.dismissCookieBanner();

		await loginPage.fillUsername( username );
		await loginPage.clickSubmit();
		await loginPage.fillPassword( password );

		// Popup pages close once authentication is successful. The like/comment
		// login runs a cross-domain "highlander" handshake (via r-login.wordpress.com)
		// after submitting, which can take well over the default 10s before the
		// popup closes, so wait longer.
		await Promise.all( [
			page.waitForEvent( 'close', { timeout: 30 * 1000 } ),
			loginPage.clickSubmit(),
		] );
	}

	/**
	 * Retrieves the Time-based One-Time Password (a.k.a. verification code) from
	 * the secret file if defined for the current account.
	 *
	 * @returns {string} Generated TOTP value.
	 * @throws {Error} If TOTP secrets are missing for the user.
	 */
	getTOTP(): string {
		if ( ! this.credentials.totpKey ) {
			throw new Error(
				`Unable to generate TOTP verification code for user ${ this.credentials.username } due to missing TOTP key.`
			);
		}

		const totpClient = new TOTPClient( this.credentials.totpKey );
		return totpClient.getToken();
	}

	/**
	 * Retrives the SMS-based One-Time Password from Mailosaur.
	 *
	 * @returns {string} SMS 2FA value.
	 * @throws {Error} If EmailClient is unable to obtain the 2FA code.
	 */
	async getSMSOTP(): Promise< string > {
		if ( ! this.credentials.smsNumber ) {
			throw new Error( `User ${ this.credentials.username } has no SMS 2FA.` );
		}

		const emailClient = new EmailClient();
		const message = await emailClient.getLastMatchingMessage( {
			inboxId: SecretsManager.secrets.mailosaur.totpUserInboxId,
			sentTo: this.credentials.smsNumber.number,
			body: 'WordPress.com verification code',
			receivedAfter: new Date( Date.now() - 10 * 1000 ), // Last 10 seconds
		} );
		return emailClient.get2FACodeFromMessage( message );
	}

	/**
	 * Retrieves the site URL from the config file if defined for the current
	 * account.
	 *
	 * If `protocol` is set to false, only the site slug portion is returned.
	 *
	 * @param param0 Keyed object parameter.
	 * @param {boolean} [param0.protocol] Whether to include the protocol in
	 * the returned string. Defaults to true.
	 * @returns {string} Site Slug or fully-formed URL.
	 * @throws If the site URL is not available.
	 */
	getSiteURL( { protocol = true }: { protocol?: boolean } = {} ): string {
		return getAccountSiteURL( this.accountName, { protocol } );
	}

	/**
	 * Checks whether the current account has fresh auth cookies file available or
	 * not. Authentication cookies are considered to be fresh when they have less
	 * than 2 days.
	 */
	async hasFreshAuthCookies(): Promise< boolean > {
		try {
			const { birthtimeMs } = await fs.stat( this.getAuthCookiesPath() );
			const nowMs = Date.now();
			const twoDaysMs = 2 * 24 * 60 * 60 * 1000;

			return nowMs < birthtimeMs + twoDaysMs;
		} catch {
			return false;
		}
	}

	/**
	 * Saves the authentication cookies to a JSON file inside the folder specified
	 * by the COOKIES_PATH env var. If that folder doesn't exist it will be
	 * created when this method is called.
	 */
	async saveAuthCookies( browserContext: BrowserContext ): Promise< void > {
		const cookiesPath = this.getAuthCookiesPath();

		// Parallel workers share one cookie file per account. Writing in place
		// lets a concurrent reader observe a half-written file
		// and throw a JSON parse error. Write to a per-process temp file and
		// rename it into place: rename is atomic, so a reader always sees a
		// complete file (old or new), never a torn one. The renamed file also
		// gets a fresh birthtime, which the freshness check relies on.
		const tempPath = `${ cookiesPath }.${ process.pid }.tmp`;

		this.log( `Saving auth cookies to ${ cookiesPath }` );
		await browserContext.storageState( { path: tempPath } );
		await fs.rename( tempPath, cookiesPath );
	}

	/**
	 * Removes the account's saved cookie file.
	 */
	async discardAuthCookies(): Promise< void > {
		await fs.rm( this.getAuthCookiesPath(), { force: true } );
	}

	/**
	 * Saved cookies worth reusing, and undefined when the file is missing, stale, empty or
	 * unreadable.
	 */
	private async readFreshAuthCookies(): Promise< Cookie[] | undefined > {
		if ( ! ( await this.hasFreshAuthCookies() ) ) {
			return undefined;
		}

		try {
			const { cookies } = JSON.parse(
				await fs.readFile( this.getAuthCookiesPath(), { encoding: 'utf8' } )
			);
			return Array.isArray( cookies ) && cookies.length > 0 ? cookies : undefined;
		} catch {
			return undefined;
		}
	}

	/**
	 * Retrieves the path for the authentication cookies folder defined by the
	 * COOKIES_PATH env var.
	 *
	 * @throws If the COOKIES_PATH env var value is invalid.
	 */
	private getAuthCookiesPath(): string {
		return path.join( envVariables.COOKIES_PATH, `${ this.accountName }.json` );
	}

	/**
	 * Custom logger for the current account. Won't print unless the DEBUG env var
	 * is defined. Prefixes each message with the account name for easier
	 * reference. Formatted similarly to the pw:api logs.
	 */
	private log( message: string ) {
		const { DEBUG } = process.env;
		if ( DEBUG && DEBUG !== 'false' ) {
			console.log(
				`${ styleText( [ 'bold', 'magenta' ], `TestAccount:${ this.accountName }` ) } => ${ message }`
			);
		}
	}
}
