import fs from 'fs';
import { setTimeout as delay } from 'node:timers/promises';
import { handleActiveThrottles, recordThrottle } from './lib/throttle-flags';
import { SecretsManager } from './secrets';
import {
	BearerTokenErrorResponse,
	TestFile,
	SettingsParams,
	PluginParams,
	AllDomainsResponse,
	DomainData,
	PublicizeConnectionDeletedResponse,
	PublicizeConnection,
	SubscriberDeletedResponse,
	PostCountsResponse,
} from './types';
import type { Roles } from './lib';
import type {
	AccountDetails,
	BearerTokenResponse,
	MyAccountInformationResponse,
	AccountClosureResponse,
	SiteDeletionResponse,
	CalypsoPreferences,
	CalypsoPreferencesResponse,
	ErrorResponse,
	AccountCredentials,
	NewSiteResponse,
	NewSiteParams,
	NewInviteResponse,
	NewCommentResponse,
	AllInvitesResponse,
	DeleteInvitesResponse,
	NewPostParams,
	NewMediaResponse,
	PostResponse,
	ReaderResponse,
	Invite,
	AllPluginsResponse,
	PluginResponse,
	PluginRemovalResponse,
	AllWidgetsResponse,
	CommentLikeResponse,
	JetpackSearchResponse,
	JetpackSearchParams,
	SiteSettingsParams,
	SiteSettingsResponse,
	AdminMenuResponse,
	Subscriber,
	SitePostState,
	AllPurchasesResponse,
	AtomicTransfer,
	PurchaseCancelParams,
	ShoppingCartResponse,
} from './types';

/* Internal types and interfaces */

/**
 * Specifies the version of WordPress.com REST API.
 */
type EndpointVersions = '1' | '1.1' | '1.2' | '1.3' | '1.4' | '2' | '3';
type EndpointNamespace = 'rest' | 'wpcom' | 'wp';

/**
 * Interface defining the request structure to be sent to the API.
 */

type RequestParams = Pick< RequestInit, 'method' | 'headers' | 'body' >;

/* Constants */

export const BEARER_TOKEN_URL = 'https://wordpress.com/wp-login.php?action=login-endpoint';
const REST_API_BASE_URL = 'https://public-api.wordpress.com';

// Statuses of a transfer that has not finished turning the site Atomic, matching
// the Dashboard's `isAtomicTransferInProgress`.
const ATOMIC_TRANSFER_IN_PROGRESS_STATUSES = [
	'pending',
	'active',
	'provisioned',
	'relocating_switcheroo',
];
// Cleanup waits for a running site transfer to end before it cancels the plan, so
// teardown steps run in order. Capped to fit in the specs' `afterAll` timeouts.
export const ATOMIC_TRANSFER_WAIT_MS = 90 * 1000;
const ATOMIC_TRANSFER_POLL_MS = 5 * 1000;

export interface AtomicTransferWaitOptions {
	timeoutMs?: number;
	pollMs?: number;
}

/**
 * Client to interact with the WordPress.com REST API.
 *
 * Each instance of the RestAPIClient represents a specific user,
 * represented by the credentials and bearer token.
 */
export class RestAPIClient {
	readonly credentials: AccountCredentials;
	private bearerToken: string | null;

	/**
	 * Constructs an instance of the API client.
	 *
	 * @param {AccountCredentials} credentials User credentials.
	 * @param {string} [bearerToken] BearerToken for the user.
	 */
	constructor( credentials: AccountCredentials, bearerToken?: string ) {
		this.credentials = credentials;
		this.bearerToken = bearerToken ? bearerToken : null;
	}

	/**
	 * Returns the bearer token for the user.
	 *
	 * If the token has been previously obtained, this method returns the value.
	 * Otherwise, an API call is made to obtain the bearer token and the resulting value is returned
	 *
	 * @returns {Promise<string>} String representing the bearer token.
	 * @throws {Error} If the API responded with a success status of false.
	 */
	async getBearerToken(): Promise< string > {
		if ( this.bearerToken !== null ) {
			return this.bearerToken;
		}

		// Bearer Token generation is done via a URL query param.
		const params = new URLSearchParams();
		params.append( 'username', this.credentials.username );
		params.append( 'password', this.credentials.password );
		params.append( 'client_id', SecretsManager.secrets.calypsoOauthApplication.client_id );
		params.append( 'client_secret', SecretsManager.secrets.calypsoOauthApplication.client_secret );
		params.append( 'get_bearer_token', '1' );

		// Request the bearer token for the user.
		const response: BearerTokenResponse | BearerTokenErrorResponse = await this.sendRequest(
			new URL( BEARER_TOKEN_URL ),
			{
				method: 'post',
				body: params,
			}
		);

		if ( response.success === false ) {
			const firstError = response.data.errors.at( 0 );
			throw new Error( `${ firstError?.code }: ${ firstError?.message }` );
		}

		this.bearerToken = response.data.bearer_token;
		return response.data.bearer_token;
	}

	/* Request builder methods */

	/**
	 * Returns the appropriate authorization header.
	 *
	 * @returns {Promise<string>} Authorization header in the requested scheme.
	 * @throws {Error} If a scheme not yet implemented is requested.
	 */
	async getAuthorizationHeader( scheme: 'bearer' ): Promise< string > {
		if ( scheme === 'bearer' ) {
			const bearerToken = await this.getBearerToken();
			return `Bearer ${ bearerToken }`;
		}

		throw new Error( 'Unsupported authorization scheme specified.' );
	}

	/**
	 * Returns the formatted Content-Type header string.
	 *
	 * @returns {string} Content-Type header string.
	 */
	private getContentTypeHeader( value: 'json' ): string {
		return `application/${ value }`;
	}

	/**
	 * Returns the store sandbox cookie header.
	 *
	 * E2E purchases are made in the browser with the `store_sandbox` cookie set
	 * (see `BrowserManager.setStoreCookie`), which routes the request to the
	 * sandboxed store and its own ownership registry. Store-facing REST calls
	 * made from Node must carry the same cookie, or they read the production
	 * store and see none of the purchases the tests created.
	 *
	 * @returns {string} Cookie header string.
	 */
	private getStoreSandboxCookieHeader(): string {
		return `store_sandbox=${ SecretsManager.secrets.storeSandboxCookieValue }`;
	}

	/**
	 * Returns a fully constructed URL object pointing to the request endpoint.
	 *
	 * @param {EndpointVersions} version Version of the API to use.
	 * @param {string} endpoint REST API path.
	 * @param {EndpointNamespace} [namespace] REST API namespace.
	 * @returns {URL} Full URL to the endpoint.
	 */
	getRequestURL(
		version: EndpointVersions,
		endpoint: string,
		namespace: EndpointNamespace = 'rest'
	): URL {
		const path = `/${ namespace }/v${ version }/${ endpoint }`.replace( /([^:]\/)\/+/g, '$1' );
		const sanitizedPath = path.trimEnd().replace( /\/$/, '' );
		return new URL( sanitizedPath, REST_API_BASE_URL );
	}

	/**
	 * Sends the request to the endpoint, then returns the decoded JSON.
	 *
	 * @param {URL} url URL of the endpoint.
	 * @param {RequestParams} params Parameters for the request.
	 * @returns {Promise<any>} Decoded JSON response.
	 */
	async sendRequest( url: URL, params: RequestParams | URLSearchParams ): Promise< any > {
		const response = await fetch( url.toString(), params as RequestInit );
		const responseBody = await response.text();
		try {
			return JSON.parse( responseBody.trim() );
		} catch ( error ) {
			console.error( 'Error parsing JSON:', error );
			throw new Error( `Failed to parse JSON: ${ responseBody }`, { cause: error } );
		}
	}

	/* Sites */

	/**
	 * Gets the list of domains belonging to the user.
	 *
	 * This method returns an array of DomainData objects, where
	 * each object exposes a few key pieces of data from
	 * the response JSON:
	 * - domain
	 * - blog id
	 *
	 * @returns {Promise<AllDomainsResponse>} JSON array of sites.
	 * @throws {Error} If API responded with an error.
	 */
	async getAllDomains(): Promise< AllDomainsResponse > {
		const params: RequestParams = {
			method: 'get',
			headers: {
				Authorization: await this.getAuthorizationHeader( 'bearer' ),
				'Content-Type': this.getContentTypeHeader( 'json' ),
			},
		};

		const response = await this.sendRequest( this.getRequestURL( '1.1', '/all-domains/' ), params );

		if ( response.hasOwnProperty( 'error' ) ) {
			throw new Error(
				`${ ( response as ErrorResponse ).error }: ${ ( response as ErrorResponse ).message }`
			);
		}

		return response;
	}

	/**
	 * Given parameters, create a new site.
	 *
	 * @param {NewSiteParams} newSiteParams Details for the new site.
	 * @returns {Promise<NewSiteResponse>} Confirmation details for the new site.
	 * @throws {ErrorResponse} If API responded with an error.
	 */
	async createSite( newSiteParams: NewSiteParams ): Promise< NewSiteResponse > {
		handleActiveThrottles( [ 'signup' ] );

		const body = {
			client_id: SecretsManager.secrets.calypsoOauthApplication.client_id,
			client_secret: SecretsManager.secrets.calypsoOauthApplication.client_secret,
			blog_name: newSiteParams.name,
			blog_title: newSiteParams.title,
			...( newSiteParams.public !== undefined && { public: newSiteParams.public } ),
			...( newSiteParams.find_available_url !== undefined && {
				find_available_url: newSiteParams.find_available_url,
			} ),
			...( newSiteParams.options && { options: newSiteParams.options } ),
		};

		const params: RequestParams = {
			method: 'post',
			headers: {
				Authorization: await this.getAuthorizationHeader( 'bearer' ),
				'Content-Type': this.getContentTypeHeader( 'json' ),
			},
			body: JSON.stringify( body ),
		};

		const url = this.getRequestURL( '1.1', '/sites/new' );

		let response;
		try {
			response = await this.sendRequest( url, params );
		} catch ( error ) {
			// A refusal that is not JSON is something `sendRequest` cannot parse, so
			// the throttle reaches us as a thrown error rather than a response body.
			// Recorded either way, and rethrown untouched. The endpoint travels
			// alongside: neither shape names it, and a bare `throttled` code means
			// nothing without it.
			const throttle = await recordThrottle( error, url.href );
			if ( throttle ) {
				// `raiseFlag` writes what this reads before `recordThrottle` returns,
				// so the ban the throw is about is applied to this test rather than to
				// the next one that happens to check.
				handleActiveThrottles( [ throttle ] );
			}
			throw error;
		}
		const throttle = await recordThrottle( response, url.href );
		if ( throttle ) {
			handleActiveThrottles( [ throttle ] );
		}

		if ( response.hasOwnProperty( 'error' ) ) {
			throw new Error(
				`${ ( response as ErrorResponse ).error }: ${ ( response as ErrorResponse ).message }`
			);
		}

		// Covert the `blogid` attribute to number, which is how
		// it is used elsewhre in the REST API.
		response[ 'blog_details' ][ 'blogid' ] = parseInt( response[ 'blog_details' ][ 'blogid' ] );
		return response;
	}

	/**
	 * Deletes a site belonging to the user.
	 *
	 * This method will perform a quick check to ensure the target site
	 * belongs to the user.
	 *
	 * Additionally, if the target site has an upgrade purchased within the
	 * sandboxed environment, it can be deleted without first
	 * cancelling the subscription.
	 *
	 * Otherwise the active subscription must be first cancelled
	 * or else the REST API will throw a HTTP 403 status.
	 *
	 * @param { {id: number, domain: string}} targetSite Details for the target site to be deleted.
	 * @returns {SiteDeletionResponse | null} Null if deletion was unsuccessful or not performed. SiteDeletionResponse otherwise.
	 */
	async deleteSite( targetSite: {
		id: number;
		domain: string;
	} ): Promise< SiteDeletionResponse | null > {
		// Every new testing site since 2021 has the prefix `e2e` of some sort.
		if ( ! targetSite.domain.includes( 'e2e' ) ) {
			return null;
		}

		// `/all-domains/` returns scheme-less, lowercase `domain` values, while
		// callers commonly pass `blog_details.url` (e.g.
		// `https://e2eflowtesting….wordpress.com/`). Normalize both sides (strip
		// scheme, path and trailing slash; lowercase) so the ownership comparison
		// below is not defeated by a formatting or case difference, which would
		// abort a legitimate cleanup and leak the site.
		const normalizeDomain = ( value: string ): string =>
			value
				.trim()
				.replace( /^https?:\/\//i, '' )
				.split( '/' )[ 0 ]
				.toLowerCase();
		const targetDomain = normalizeDomain( targetSite.domain );

		const mySites: AllDomainsResponse = await this.getAllDomains();

		// Ensure the target site actually belongs to the authenticated user before
		// issuing the deletion. The `.some()` predicate returns a real boolean; the
		// previous `.filter()` callback returned no value (always an empty, truthy
		// array), so this ownership guard never fired.
		const isOwnedByUser = mySites.domains.some(
			( site: DomainData ) =>
				site.blog_id === targetSite.id && normalizeDomain( site.domain ) === targetDomain
		);

		if ( ! isOwnedByUser ) {
			console.warn(
				`Aborting site deletion: site ${ targetSite.id } (${ targetDomain }) is not owned by the authenticated user.`
			);
			return null;
		}

		console.log( `Deleting site ${ targetSite.domain }.` );

		const params: RequestParams = {
			method: 'post',
			headers: {
				Authorization: await this.getAuthorizationHeader( 'bearer' ),
				'Content-Type': this.getContentTypeHeader( 'json' ),
			},
		};

		const response = await this.sendRequest(
			this.getRequestURL( '1.1', `/sites/${ targetSite.id }/delete` ),
			params
		);

		if ( response.hasOwnProperty( 'error' ) ) {
			console.warn( `Failed to delete site ID ${ targetSite.domain }` );
			throw new Error(
				`${ ( response as ErrorResponse ).error }: ${ ( response as ErrorResponse ).message }`
			);
		}

		console.log( `Successfully deleted site ID ${ targetSite.domain }` );
		return response;
	}

	/* Invites */

	/**
	 * Creates a user invite.
	 *
	 * @param {number} siteID ID of the site where a new invite will be created.
	 * @param param0 Keyed object parameter.
	 * @param {string[]} param0.email List of emails to send invites to.
	 * @param {Roles} param0.role Role of the user.
	 * @param {string} param0.message Message to be sent to the invitee.
	 * @throws {Error} If API responds with an error, or a list of errors are returned.
	 */
	async createInvite(
		siteID: number,
		{
			email,
			role,
			message,
		}: {
			email: string[];
			role: Roles;
			message?: string;
		}
	): Promise< NewInviteResponse > {
		const params: RequestParams = {
			method: 'post',
			headers: {
				Authorization: await this.getAuthorizationHeader( 'bearer' ),
				'Content-Type': this.getContentTypeHeader( 'json' ),
			},
			body: JSON.stringify( {
				invitees: email,
				role: role,
				message: message !== undefined ? message : '',
			} ),
		};

		const response = await this.sendRequest(
			this.getRequestURL( '1.1', `/sites/${ siteID }/invites/new` ),
			params
		);

		// This handles API errors such as `unauthorized`.
		if ( response.hasOwnProperty( 'error' ) ) {
			throw new Error(
				`${ ( response as ErrorResponse ).error }: ${ ( response as ErrorResponse ).message }`
			);
		}

		// This handles "errors" relating to the invite itself and can be an array.
		// For instance, if a user tries to invite itself, or invite an already added user.
		if ( response.errors.length ) {
			for ( const err of response.errors ) {
				console.error( `${ err.code }: ${ err.message }` );
			}
			throw new Error( `Failed to create invite due to ${ response.errors.length } errors.` );
		}

		return response;
	}

	/**
	 *
	 * @param siteID
	 * @param pageSize Page size. The endpoint defaults to 25 and paginates; pass a
	 * higher value (100 is the max page size) to fetch more in one request.
	 */
	async getInvites( siteID: number, pageSize?: number ): Promise< AllInvitesResponse > {
		const params: RequestParams = {
			method: 'get',
			headers: {
				Authorization: await this.getAuthorizationHeader( 'bearer' ),
				'Content-Type': this.getContentTypeHeader( 'json' ),
			},
		};

		const url = this.getRequestURL( '1.1', `/sites/${ siteID }/invites` );
		if ( pageSize !== undefined ) {
			url.searchParams.set( 'number', String( pageSize ) );
		}

		const response = await this.sendRequest( url, params );

		if ( response.hasOwnProperty( 'error' ) ) {
			throw new Error(
				`${ ( response as ErrorResponse ).error }: ${ ( response as ErrorResponse ).message }`
			);
		}

		return response[ 'invites' ];
	}

	/**
	 *
	 * @param siteID
	 * @param email
	 */
	async deleteInvite( siteID: number, email: string ): Promise< boolean > {
		const invites = await this.getInvites( siteID );

		const invite = Object.values( invites ).find(
			( invite: Invite ) =>
				invite.invited_by.site_ID === siteID && invite.is_pending && invite.user.email === email
		);

		if ( invite === undefined ) {
			throw new Error(
				`Aborting invite deletion: inviteID not found for email: ${ email } and siteID: ${ siteID }}`
			);
		}

		const response = await this.deleteInvites( siteID, [ invite.invite_key ] );
		return response.deleted.includes( invite.invite_key );
	}

	/**
	 * Bulk-deletes pending invites by their invite keys in a single request.
	 *
	 * @param siteID Target site ID.
	 * @param inviteKeys Invite keys to delete.
	 * @returns The list of deleted and invalid invite keys.
	 */
	async deleteInvites( siteID: number, inviteKeys: string[] ): Promise< DeleteInvitesResponse > {
		const params: RequestParams = {
			method: 'post',
			headers: {
				Authorization: await this.getAuthorizationHeader( 'bearer' ),
				'Content-Type': this.getContentTypeHeader( 'json' ),
			},
			body: JSON.stringify( {
				invite_ids: inviteKeys,
			} ),
		};

		const response = await this.sendRequest(
			this.getRequestURL( '2', `/sites/${ siteID }/invites/delete`, 'wpcom' ),
			params
		);

		// `wpcom/v2` endpoints report errors as `{ code, message, data }`.
		if ( response.hasOwnProperty( 'code' ) ) {
			throw new Error( `${ response.code }: ${ response.message }` );
		}

		if ( response.hasOwnProperty( 'error' ) ) {
			throw new Error(
				`${ ( response as ErrorResponse ).error }: ${ ( response as ErrorResponse ).message }`
			);
		}

		return response;
	}

	/* Me */

	/**
	 * Returns the account information for the user authenticated
	 * via the bearer token.
	 *
	 * @returns {Promise<MyAccountInformationResponse>} Response containing user details.
	 * @throws {Error} If API responded with an error.
	 */
	async getMyAccountInformation(): Promise< MyAccountInformationResponse > {
		const params: RequestParams = {
			method: 'get',
			headers: {
				Authorization: await this.getAuthorizationHeader( 'bearer' ),
				'Content-Type': this.getContentTypeHeader( 'json' ),
			},
		};

		const response = await this.sendRequest( this.getRequestURL( '1.1', '/me' ), params );

		if ( response.hasOwnProperty( 'error' ) ) {
			throw new Error(
				`${ ( response as ErrorResponse ).error }: ${ ( response as ErrorResponse ).message }`
			);
		}

		return response;
	}

	/**
	 * Updates the user's settings.
	 *
	 * @param {SettingsParams} details Key/value attributes to be set for the user.
	 * @returns { { [key: string]: string | number } } Generic object.
	 * @throws {Error} If an unknown attribute or invalid value for a known attribute was provided.
	 */
	async setMySettings( details: SettingsParams ): Promise< { [ key: string ]: string | number } > {
		const params: RequestParams = {
			method: 'post',
			headers: {
				Authorization: await this.getAuthorizationHeader( 'bearer' ),
				'Content-Type': this.getContentTypeHeader( 'json' ),
			},
			body: JSON.stringify( details ),
		};

		const response = await this.sendRequest( this.getRequestURL( '1.1', '/me/settings' ), params );

		if ( response.hasOwnProperty( 'error' ) ) {
			throw new Error(
				`${ ( response as ErrorResponse ).error }: ${ ( response as ErrorResponse ).message }`
			);
		}

		return response;
	}

	/**
	 * Closes the account.
	 *
	 * Prior to the account being closed, this method performs
	 * multiple checks to ensure the operation is safe and that
	 * the correct account is being closed.
	 *
	 * The userID, username and email of the account that is
	 * authenticated via the bearer token is checked against the
	 * supplied parameters.
	 *
	 * @param { AccountDetails} expectedAccountDetails Details of the accounts to be closed.
	 * @returns {Promise<boolean>} True if account closure was successful. False otherwise.
	 */
	async closeAccount( expectedAccountDetails: AccountDetails ): Promise< AccountClosureResponse > {
		const accountInformation = await this.getMyAccountInformation();

		// Multiple guards to ensure we are operating on the
		// intended account.
		// If at any point the validation fails the procedure is
		// aborted.

		// This portion validates whether the user represented by the
		// instance of the RestAPIClient is in fact a test user.
		const gmailBase = SecretsManager.secrets.gmailTestEmail?.split( '@' )[ 0 ];
		const isTestEmail =
			accountInformation.email.includes( 'mailosaur' ) ||
			accountInformation.email.startsWith( `${ gmailBase }+` );
		if ( ! isTestEmail ) {
			console.warn(
				'Aborting account closure: email address provided is not for an e2e test user.'
			);
			return { success: false };
		}

		if ( ! accountInformation.username.includes( 'e2eflowtesting' ) ) {
			console.warn( 'Aborting account closure: username is not for a test user.' );
			return { success: false };
		}

		// This portion validates that supplied account details match
		// the user represented by the instance of RestAPIClient.
		if ( expectedAccountDetails.userID !== accountInformation.ID ) {
			console.warn(
				`Failed to close account: target account user ID did not match.\nExpected: ${ accountInformation.ID }, Got: ${ expectedAccountDetails.userID }`
			);
			return { success: false };
		}

		if ( expectedAccountDetails.username !== accountInformation.username ) {
			console.warn(
				`Failed to close account: target account username did not match.\nExpected: ${ accountInformation.username }, Got: ${ expectedAccountDetails.username }`
			);
			return { success: false };
		}

		if ( expectedAccountDetails.email !== accountInformation.email ) {
			console.warn(
				`Failed to close account: target account email did not match.\nExpected: ${ accountInformation.email }, Got: ${ expectedAccountDetails.email }`
			);
			return { success: false };
		}

		const params: RequestParams = {
			method: 'post',
			headers: {
				Authorization: await this.getAuthorizationHeader( 'bearer' ),
				'Content-Type': this.getContentTypeHeader( 'json' ),
			},
		};

		return await this.sendRequest( this.getRequestURL( '1.1', '/me/account/close' ), params );
	}

	/* Purchases */

	/**
	 * Returns purchases belonging to the authenticated user.
	 *
	 * Discovery is bearer-scoped and needs no site ID, so it works even when the
	 * test failed before a site slug/ID was known. Pass `siteId` to scope the
	 * listing to one site: the long-lived shared accounts have accumulated enough
	 * sandbox purchases that the unscoped listing times out at the gateway.
	 *
	 * @param {number|string} [siteId] List only this site's purchases.
	 * @returns {Promise<AllPurchasesResponse>} Array of the user's purchases.
	 * @throws {Error} If the API responded with an error.
	 */
	async getAllPurchases( siteId?: number | string ): Promise< AllPurchasesResponse > {
		const params: RequestParams = {
			method: 'get',
			headers: {
				Authorization: await this.getAuthorizationHeader( 'bearer' ),
				'Content-Type': this.getContentTypeHeader( 'json' ),
				Cookie: this.getStoreSandboxCookieHeader(),
			},
		};

		const endpoint = siteId === undefined ? '/me/purchases' : `/sites/${ siteId }/purchases`;
		const response = await this.sendRequest( this.getRequestURL( '1.2', endpoint ), params );

		if ( response.hasOwnProperty( 'error' ) ) {
			throw new Error(
				`${ ( response as ErrorResponse ).error }: ${ ( response as ErrorResponse ).message }`
			);
		}

		return response;
	}

	/**
	 * Cancels and refunds a purchase. Cancelling a Business-plan purchase on an
	 * Atomic site triggers asynchronous deprovision of the site, the only lever
	 * that later allows the account to be closed.
	 *
	 * Mirrors Calypso's cancel-and-refund call (POST wpcom/v2 /purchases/{id}/cancel).
	 *
	 * @param {string|number} purchaseId ID of the purchase to cancel.
	 * @param {PurchaseCancelParams} body Cancellation parameters.
	 * @returns {Promise<any>} Decoded JSON response.
	 */
	async cancelPurchase( purchaseId: string | number, body: PurchaseCancelParams ): Promise< any > {
		const params: RequestParams = {
			method: 'post',
			headers: {
				Authorization: await this.getAuthorizationHeader( 'bearer' ),
				'Content-Type': this.getContentTypeHeader( 'json' ),
				Cookie: this.getStoreSandboxCookieHeader(),
			},
			body: JSON.stringify( body ),
		};

		return await this.sendRequest(
			this.getRequestURL( '2', `/purchases/${ purchaseId }/cancel`, 'wpcom' ),
			params
		);
	}

	/**
	 * Returns the site's latest Atomic transfer.
	 *
	 * @param {number|string} siteId ID of the site.
	 * @returns {Promise<AtomicTransfer | null>} The transfer, or null if the site was never transferred.
	 * @throws {Error} If the API responded with any other error.
	 */
	async getLatestAtomicTransfer( siteId: number | string ): Promise< AtomicTransfer | null > {
		const params: RequestParams = {
			method: 'get',
			headers: {
				Authorization: await this.getAuthorizationHeader( 'bearer' ),
				'Content-Type': this.getContentTypeHeader( 'json' ),
			},
		};

		const response = await this.sendRequest(
			this.getRequestURL( '2', `/sites/${ siteId }/atomic/transfers/latest`, 'wpcom' ),
			params
		);

		if ( response?.code === 'no_transfer_record' ) {
			return null;
		}
		if ( response?.hasOwnProperty( 'code' ) ) {
			throw new Error( `${ response.code }: ${ response.message }` );
		}

		return response;
	}

	/**
	 * Waits for the site's latest Atomic transfer to end, so teardown steps run
	 * in order. Returns at once when there is no transfer or it has already ended.
	 *
	 * Never throws: when the wait runs out or the first status check fails it warns
	 * and returns, leaving the caller to go ahead.
	 *
	 * @param {number|string} siteId ID of the site.
	 * @param {AtomicTransferWaitOptions} [options] Wait timeout and poll interval.
	 */
	async waitForAtomicTransferToEnd(
		siteId: number | string,
		{
			timeoutMs = ATOMIC_TRANSFER_WAIT_MS,
			pollMs = ATOMIC_TRANSFER_POLL_MS,
		}: AtomicTransferWaitOptions = {}
	): Promise< void > {
		const deadline = Date.now() + timeoutMs;
		let status: string | undefined;
		for (;;) {
			try {
				const transfer = await this.getLatestAtomicTransfer( siteId );
				if ( ! transfer || ! ATOMIC_TRANSFER_IN_PROGRESS_STATUSES.includes( transfer.status ) ) {
					return;
				}
				status = transfer.status;
			} catch ( error ) {
				console.warn( `Error checking Atomic transfer for site ${ siteId }: ${ error }` );
				// Once a transfer is known to be running, one failed check doesn't end the wait.
				if ( ! status ) {
					return;
				}
			}

			const remaining = deadline - Date.now();
			if ( remaining <= 0 ) {
				console.warn(
					`Atomic transfer for site ${ siteId } still "${ status }" after ${ timeoutMs }ms; continuing anyway.`
				);
				return;
			}
			console.log(
				`Waiting for Atomic transfer for site ${ siteId } to end (status "${ status }").`
			);
			await delay( Math.min( pollMs, remaining ) );
		}
	}

	/**
	 * Cancels the Business-plan purchase, triggering asynchronous Atomic-site
	 * deprovision (the only lever that later allows the account to be closed).
	 *
	 * The purchase is discovered bearer-scoped via `getAllPurchases`, so no site
	 * slug/ID is required. When `siteId` is omitted the first Business plan found
	 * is cancelled; pass `siteId` to restrict to that site's Business plan.
	 *
	 * The cancel first waits for the plan's site to finish any Atomic transfer
	 * (see `waitForAtomicTransferToEnd`), so teardown steps run in order.
	 *
	 * @param {number|string} [siteId] Restrict cancellation to this site's Business plan.
	 * @param {AtomicTransferWaitOptions} [transferWait] Options for the transfer wait.
	 * @returns {Promise<any | null>} The cancel response, or null if no Business plan was found.
	 * @throws {Error} If listing the purchases or cancelling the plan failed.
	 */
	async cancelAtomicPlan(
		siteId?: number | string,
		transferWait?: AtomicTransferWaitOptions
	): Promise< any | null > {
		const purchases = await this.getAllPurchases( siteId );

		const plan = purchases.find(
			( purchase ) =>
				purchase.product_slug === 'business-bundle' &&
				( siteId === undefined || Number( purchase.blog_id ) === Number( siteId ) )
		);

		if ( ! plan ) {
			console.info(
				siteId !== undefined
					? `No Business plan purchase found for site ${ siteId }; skipping Atomic deprovision.`
					: 'No Business plan purchase found; skipping Atomic deprovision.'
			);
			return null;
		}

		await this.waitForAtomicTransferToEnd( plan.blog_id, transferWait );

		console.log( `Cancelling Business plan purchase ${ plan.ID } to deprovision Atomic site.` );

		const response = await this.cancelPurchase( plan.ID, {
			product_id: plan.product_id,
			cancel_bundled_domain: 0,
			email_variant: 'control',
		} );

		if ( response?.status !== 'completed' ) {
			throw new Error( `Plan not cancelled: ${ JSON.stringify( response ) }` );
		}

		return response;
	}

	/**
	 * Returns Calypso preferences for the user.
	 *
	 * @returns {Promise<CalypsoPreferencesResponse>} JSON response containing Calypso preferences.
	 */
	async getCalypsoPreferences(): Promise< CalypsoPreferencesResponse > {
		const params: RequestParams = {
			method: 'get',
			headers: {
				Authorization: await this.getAuthorizationHeader( 'bearer' ),
				'Content-Type': this.getContentTypeHeader( 'json' ),
			},
		};

		return await this.sendRequest( this.getRequestURL( '1.1', '/me/preferences' ), params );
	}

	/**
	 * Updates Calypso preferences for the user.
	 *
	 * @param {Partial<CalypsoPreferences>} preferences Key/value preferences to persist.
	 * @returns {Promise<CalypsoPreferencesResponse>} JSON response containing the updated Calypso preferences.
	 */
	async setCalypsoPreferences(
		preferences: Partial< CalypsoPreferences >
	): Promise< CalypsoPreferencesResponse > {
		const params: RequestParams = {
			method: 'post',
			headers: {
				Authorization: await this.getAuthorizationHeader( 'bearer' ),
				'Content-Type': this.getContentTypeHeader( 'json' ),
			},
			body: JSON.stringify( { calypso_preferences: preferences } ),
		};

		return await this.sendRequest( this.getRequestURL( '1.1', '/me/preferences' ), params );
	}

	/* Reader */

	/**
	 * Gets the latest posts from blogs a user follows.
	 *
	 * @returns {Promise<ReaderResponse>} An Array of posts.
	 * @throws {Error} If API responded with an error.
	 */
	async getReaderFeed(): Promise< ReaderResponse > {
		const params: RequestParams = {
			method: 'get',
			headers: {
				Authorization: await this.getAuthorizationHeader( 'bearer' ),
				'Content-Type': this.getContentTypeHeader( 'json' ),
			},
		};

		const response = await this.sendRequest(
			this.getRequestURL( '1.1', '/read/following' ),
			params
		);

		if ( response.hasOwnProperty( 'error' ) ) {
			throw new Error(
				`${ ( response as ErrorResponse ).error }: ${ ( response as ErrorResponse ).message }`
			);
		}

		return response;
	}

	/* Posts */

	/**
	 * Given a siteID, checks whether any posts exists of a given state.
	 *
	 * @param {number} siteID Site ID.
	 * @param param1 Keyed object parameter.
	 * @param {SitePostState} param1.state State of the published post.
	 */
	async siteHasPost(
		siteID: number,
		{ state = 'publish' }: { state: SitePostState }
	): Promise< boolean > {
		const params: RequestParams = {
			method: 'get',
			headers: {
				Authorization: await this.getAuthorizationHeader( 'bearer' ),
				'Content-Type': this.getContentTypeHeader( 'json' ),
			},
		};

		const response: PostCountsResponse = await this.sendRequest(
			this.getRequestURL( '1.1', `/sites/${ siteID }/post-counts/post` ),
			params
		);

		return response.counts.all[ state ] !== undefined && response.counts.all[ state ] > 0;
	}

	/**
	 * Gets a post by its URL.
	 *
	 * @param {number} siteID Target site ID.
	 * @param {string} postURL URL of the post to retrieve.
	 */
	async getPostByURL( siteID: number, postURL: string ): Promise< PostResponse > {
		const params: RequestParams = {
			method: 'get',
			headers: {
				Authorization: await this.getAuthorizationHeader( 'bearer' ),
				'Content-Type': this.getContentTypeHeader( 'json' ),
			},
		};

		const url = this.getRequestURL( '1.1', `/sites/${ siteID }/post` );
		url.searchParams.set( 'url', postURL );

		const response = await this.sendRequest( url, params );

		if ( response.hasOwnProperty( 'error' ) ) {
			throw new Error(
				`${ ( response as ErrorResponse ).error }: ${ ( response as ErrorResponse ).message }`
			);
		}

		return response;
	}

	/**
	 * Creates a post on the site.
	 *
	 * @param {number} siteID Target site ID.
	 * @param {NewPostParams} details Details of the new post.
	 */
	async createPost( siteID: number, details: NewPostParams ): Promise< PostResponse > {
		const params: RequestParams = {
			method: 'post',
			headers: {
				Authorization: await this.getAuthorizationHeader( 'bearer' ),
				'Content-Type': this.getContentTypeHeader( 'json' ),
			},
			body: JSON.stringify( details ),
		};

		const response = await this.sendRequest(
			this.getRequestURL( '1.1', `/sites/${ siteID }/posts/new` ),
			params
		);

		if ( response.hasOwnProperty( 'error' ) ) {
			throw new Error(
				`${ ( response as ErrorResponse ).error }: ${ ( response as ErrorResponse ).message }`
			);
		}

		return response;
	}

	/**
	 * Deletes a post denoted by postID from the site.
	 *
	 * @param {number} siteID Target site ID.
	 * @param {number} postID Target post ID.
	 */
	async deletePost( siteID: number, postID: number ): Promise< PostResponse > {
		const params: RequestParams = {
			method: 'post',
			headers: {
				Authorization: await this.getAuthorizationHeader( 'bearer' ),
				'Content-Type': this.getContentTypeHeader( 'json' ),
			},
		};

		const response = await this.sendRequest(
			this.getRequestURL( '1.1', `/sites/${ siteID }/posts/${ postID }/delete` ),
			params
		);

		if ( response.hasOwnProperty( 'error' ) ) {
			throw new Error(
				`${ ( response as ErrorResponse ).error }: ${ ( response as ErrorResponse ).message }`
			);
		}

		return response;
	}

	/**
	 * Deletes form responses (feedback entries) matching a search term.
	 *
	 * Deliberately scoped by search rather than deleting every response on the
	 * site. These sites are shared, and a run that wiped the feedback list
	 * would fail any other run working through its own responses at the time.
	 * Callers should pass something unique to their run, such as the address
	 * they submitted the form with.
	 *
	 * Feedback cannot be created over REST — the post type sets
	 * `create_posts => do_not_allow` — so this is cleanup only.
	 *
	 * Individual delete failures are reported and skipped rather than thrown, so
	 * one bad response cannot strand the rest.
	 *
	 * @param {number} siteID Target site ID.
	 * @param {string} search Search term identifying the caller's own responses.
	 * @returns {Promise<number>} Count of responses actually deleted.
	 * @throws If the listing request itself fails.
	 */
	async deleteFeedbackBySearch( siteID: number, search: string ): Promise< number > {
		const params: RequestParams = {
			method: 'get',
			headers: {
				Authorization: await this.getAuthorizationHeader( 'bearer' ),
				'Content-Type': this.getContentTypeHeader( 'json' ),
			},
		};

		const buildURL = ( page: number ): URL => {
			const url = this.getRequestURL( '1.1', `/sites/${ siteID }/posts/` );
			url.searchParams.set( 'type', 'feedback' );
			// Not `any`: WP_Query excludes statuses registered `exclude_from_search`,
			// which covers core's `trash` and the `spam` status jetpack-forms registers.
			// Those are exactly what a failed run leaves behind, since this flow walks a
			// response through Spam and Trash. Verified against the endpoint: `any`
			// returned 0 on a site holding 21 trashed responses, `trash` returned all 21.
			// Unrecognised values are ignored rather than rejected, so listing `spam`
			// is safe even where it is not a supported filter.
			url.searchParams.set( 'status', 'publish,draft,pending,private,future,trash,spam' );
			url.searchParams.set( 'search', search );
			url.searchParams.set( 'number', '100' );
			url.searchParams.set( 'page', String( page ) );
			return url;
		};

		let deleted = 0;

		// Paginate: a caller passing a unique term expects one or two matches, but
		// nothing enforces that, and a single page would silently leave the rest.
		for ( let page = 1; ; page++ ) {
			const response = await this.sendRequest( buildURL( page ), params );

			if ( response.hasOwnProperty( 'error' ) ) {
				throw new Error(
					`${ ( response as ErrorResponse ).error }: ${ ( response as ErrorResponse ).message }`
				);
			}

			const posts = response?.posts ?? [];
			if ( ! posts.length ) {
				return deleted;
			}

			for ( const post of posts ) {
				try {
					await this.deletePost( siteID, post.ID );
					deleted++;
				} catch ( error ) {
					// deletePost throws, which would abandon every remaining response.
					// Report and continue: partial cleanup beats none. TeamCity service
					// message format so CI can collect these; it must not contain quotes.
					const message = `Could not delete feedback ${ post.ID } on site ${ siteID }: ${ error }`
						.replace( /'/g, '' )
						.replace( /[|[\]]/g, ' ' )
						.replace( /\s+/g, ' ' );
					// eslint-disable-next-line no-console
					console.log( `##teamcity[message text='${ message }' status='WARNING']` );
				}
			}

			// A short page means there is nothing after it.
			if ( posts.length < 100 ) {
				return deleted;
			}
		}
	}

	/* Comments */

	/**
	 * Creates a comment on the given post.
	 *
	 * @param {number} siteID Target site ID.
	 * @param {number} postID Target post ID.
	 * @param {string} comment Details of the new comment.
	 * @returns {Promise<NewCommentResponse>} Confirmation details of the new comment.
	 * @throws {Error} If API responded with an error.
	 */
	async createComment(
		siteID: number,
		postID: number,
		comment: string
	): Promise< NewCommentResponse > {
		const params: RequestParams = {
			method: 'post',
			headers: {
				Authorization: await this.getAuthorizationHeader( 'bearer' ),
				'Content-Type': this.getContentTypeHeader( 'json' ),
			},
			body: JSON.stringify( { content: comment } ),
		};

		const response = await this.sendRequest(
			this.getRequestURL( '1.1', `/sites/${ siteID }/posts/${ postID }/replies/new` ),
			params
		);

		if ( response.hasOwnProperty( 'error' ) ) {
			throw new Error(
				`${ ( response as ErrorResponse ).error }: ${ ( response as ErrorResponse ).message }`
			);
		}

		return response;
	}

	/**
	 * Gets a comment from a site.
	 *
	 * @param {number} siteID Target site ID.
	 * @param {number} commentID Target comment ID.
	 * @returns {Promise< any >} Decoded JSON response.
	 * @throws {Error} If API responded with an error.
	 */
	async getComment( siteID: number, commentID: number ): Promise< any > {
		const params: RequestParams = {
			method: 'get',
			headers: {
				Authorization: await this.getAuthorizationHeader( 'bearer' ),
			},
		};

		const response = await this.sendRequest(
			this.getRequestURL( '1.1', `/sites/${ siteID }/comments/${ commentID }` ),
			params
		);

		if ( response.hasOwnProperty( 'error' ) ) {
			throw new Error(
				`${ ( response as ErrorResponse ).error }: ${ ( response as ErrorResponse ).message }`
			);
		}

		return response;
	}

	/**
	 * Deletes a given comment from a site.
	 *
	 * @param {number} siteID Target site ID.
	 * @param {number} commentID Target comment ID.
	 * @returns {Promise< any >} Decoded JSON response.
	 * @throws {Error} If API responded with an error.
	 */
	async deleteComment( siteID: number, commentID: number ): Promise< any > {
		const params: RequestParams = {
			method: 'post',
			headers: {
				Authorization: await this.getAuthorizationHeader( 'bearer' ),
				'Content-Type': this.getContentTypeHeader( 'json' ),
			},
		};

		const response = await this.sendRequest(
			this.getRequestURL( '1.1', `/sites/${ siteID }/comments/${ commentID }/delete` ),
			params
		);

		if ( response.hasOwnProperty( 'error' ) ) {
			throw new Error(
				`${ ( response as ErrorResponse ).error }: ${ ( response as ErrorResponse ).message }`
			);
		}

		return response;
	}

	/**
	 * Likes a comment.
	 *
	 * @param {number} siteID Target site ID.
	 * @param {number} commentID Target comment ID.
	 */
	async likeComment( siteID: number, commentID: number ): Promise< CommentLikeResponse > {
		const params: RequestParams = {
			method: 'post',
			headers: {
				Authorization: await this.getAuthorizationHeader( 'bearer' ),
				'Content-Type': this.getContentTypeHeader( 'json' ),
			},
		};

		const response = await this.sendRequest(
			this.getRequestURL( '1.1', `/sites/${ siteID }/comments/${ commentID }/likes/new` ),
			params
		);

		if ( ! response.i_like ) {
			throw new Error(
				`Failed to like ${ commentID } on site ${ siteID }. Response: ${ JSON.stringify(
					response
				) }`
			);
		}

		return response;
	}

	/**
	 * Unlikes a comment.
	 *
	 * @param {number} siteID Target site ID.
	 * @param {number} commentID Target comment ID.
	 */
	async unlikeComment( siteID: number, commentID: number ): Promise< CommentLikeResponse > {
		const params: RequestParams = {
			method: 'post',
			headers: {
				Authorization: await this.getAuthorizationHeader( 'bearer' ),
				'Content-Type': this.getContentTypeHeader( 'json' ),
			},
		};

		const response = await this.sendRequest(
			this.getRequestURL( '1.1', `/sites/${ siteID }/comments/${ commentID }/likes/mine/delete` ),
			params
		);

		if ( response.i_like ) {
			throw new Error(
				`Failed to unlike ${ commentID } on site ${ siteID }. Response: ${ JSON.stringify(
					response
				) }`
			);
		}

		return response;
	}

	/**
	 * Likes or unlikes a post.
	 *
	 * @param {'like'|'unlike'} action Action to perform on the post.
	 * @param {number} siteID Target site ID.
	 * @param {number} postID Target post ID.
	 */
	async postLikeAction(
		action: 'like' | 'unlike',
		siteID: number,
		postID: number
	): Promise< any > {
		const params: RequestParams = {
			method: 'post',
			headers: {
				Authorization: await this.getAuthorizationHeader( 'bearer' ),
				'Content-Type': this.getContentTypeHeader( 'json' ),
			},
		};

		const endpoint =
			action === 'like'
				? this.getRequestURL( '1.1', `/sites/${ siteID }/posts/${ postID }/likes/new` )
				: this.getRequestURL( '1.1', `/sites/${ siteID }/posts/${ postID }/likes/mine/delete` );

		return await this.sendRequest( endpoint, params );
	}

	/* Media */

	/**
	 * Uploads a media file.
	 *
	 * @param {number} siteID Target site ID.
	 * @param param1 Optional object parameter.
	 * @param {TestFile} param1.media Local media file to be uploaded.
	 * @param {string} param1.mediaURL URL to the media file to be uploaded.
	 * @throws {Error} If neither media nor mediaURL are defined.
	 */
	async uploadMedia(
		siteID: number,
		{ media, mediaURL }: { media?: TestFile; mediaURL?: string }
	): Promise< NewMediaResponse > {
		let params: RequestParams | undefined;

		if ( ! media && ! mediaURL ) {
			throw new Error( 'Either `media` or `mediaURL` parameter must be defined.' );
		}

		if ( media ) {
			const data = new FormData();
			data.append( 'media[]', new Blob( [ fs.readFileSync( media.fullpath ) ] ), media.basename );

			params = {
				method: 'post',
				headers: {
					Authorization: await this.getAuthorizationHeader( 'bearer' ),
				},
				body: data,
			};
		}
		if ( mediaURL ) {
			params = {
				method: 'post',
				headers: {
					Authorization: await this.getAuthorizationHeader( 'bearer' ),
					'Content-Type': this.getContentTypeHeader( 'json' ),
				},
				body: JSON.stringify( { media_urls: mediaURL } ),
			};
		}

		const response = await this.sendRequest(
			this.getRequestURL( '1.1', `/sites/${ siteID }/media/new` ),
			params as RequestParams
		);

		if ( response.hasOwnProperty( 'error' ) ) {
			throw new Error(
				`${ ( response as ErrorResponse ).error }: ${ ( response as ErrorResponse ).message }`
			);
		}

		// `/sites/$site/media/new` wraps the uploaded item(s) in a `media` array;
		// per-file rejections come back as `{ media: [], errors: [...] }` with no
		// top-level `error` key.
		if ( ! response.media?.length ) {
			throw new Error( `Media upload failed: ${ JSON.stringify( response.errors ?? response ) }` );
		}
		return response.media[ 0 ];
	}

	/* Site Settings */

	/**
	 * Gets the settings of a site.
	 *
	 * @param {number|string} siteID Site ID or slug.
	 * @returns {Promise<SiteSettingsResponse>} The site name and its settings.
	 * @throws {Error} If API responded with an error.
	 */
	async getSiteSettings( siteID: number | string ): Promise< SiteSettingsResponse > {
		const params: RequestParams = {
			method: 'get',
			headers: {
				Authorization: await this.getAuthorizationHeader( 'bearer' ),
			},
		};

		const response = await this.sendRequest(
			this.getRequestURL( '1.4', `/sites/${ siteID }/settings` ),
			params
		);

		if ( response.hasOwnProperty( 'error' ) ) {
			throw new Error(
				`${ ( response as ErrorResponse ).error }: ${ ( response as ErrorResponse ).message }`
			);
		}

		return response;
	}

	/**
	 * Updates the settings of a site.
	 *
	 * @param {number|string} siteID Site ID or slug.
	 * @param {SiteSettingsParams} settings Key/value attributes to be set for the site.
	 * @returns {Promise<SiteSettingsParams>} The settings that were updated.
	 * @throws {Error} If API responded with an error.
	 */
	async setSiteSettings(
		siteID: number | string,
		settings: SiteSettingsParams
	): Promise< SiteSettingsParams > {
		const params: RequestParams = {
			method: 'post',
			headers: {
				Authorization: await this.getAuthorizationHeader( 'bearer' ),
				'Content-Type': this.getContentTypeHeader( 'json' ),
			},
			body: JSON.stringify( settings ),
		};

		const response = await this.sendRequest(
			this.getRequestURL( '1.4', `/sites/${ siteID }/settings` ),
			params
		);

		if ( response.hasOwnProperty( 'error' ) ) {
			throw new Error(
				`${ ( response as ErrorResponse ).error }: ${ ( response as ErrorResponse ).message }`
			);
		}

		return response.updated;
	}

	/**
	 * Gets the wp-admin menu of a site, as its sidebar lists it.
	 *
	 * @param {number|string} siteID Site ID or slug.
	 * @returns {Promise<AdminMenuResponse>} Top-level menu items with their submenus.
	 * @throws {Error} If API responded with an error.
	 */
	async getAdminMenu( siteID: number | string ): Promise< AdminMenuResponse > {
		const params: RequestParams = {
			method: 'get',
			headers: {
				Authorization: await this.getAuthorizationHeader( 'bearer' ),
			},
		};

		const response = await this.sendRequest(
			this.getRequestURL( '2', `/sites/${ siteID }/admin-menu`, 'wpcom' ),
			params
		);

		// Sites on the redesigned sidebar wrap the menu in `{ menu, groups, layoutDelta }`.
		const menu = Array.isArray( response ) ? response : response?.menu;

		if ( ! Array.isArray( menu ) ) {
			throw new Error( `Unexpected admin menu response: ${ JSON.stringify( response ) }` );
		}

		return menu;
	}

	/**
	 * Dismisses a JITM (Just In Time Message) on the site for the user.
	 *
	 * A dismissed JITM is skipped when the site's JITMs are next computed, so the
	 * one with the next highest priority is served in its place.
	 *
	 * @param {number} siteID ID of the site.
	 * @param {string} id ID of the JITM, e.g. `wpcom_free_site_mcp_202610`.
	 * @param {string} featureClass Feature class of the JITM; dismissals apply to the whole class.
	 * @throws {Error} If API responded with an error.
	 */
	async dismissJITM( siteID: number, id: string, featureClass: string ): Promise< void > {
		const params: RequestParams = {
			method: 'post',
			headers: {
				Authorization: await this.getAuthorizationHeader( 'bearer' ),
				'Content-Type': this.getContentTypeHeader( 'json' ),
			},
			body: JSON.stringify( { id, feature_class: featureClass } ),
		};

		const response = await this.sendRequest(
			this.getRequestURL( '3', `/sites/${ siteID }/jitm`, 'wpcom' ),
			params
		);

		if ( response !== true ) {
			throw new Error( `Failed to dismiss JITM ${ id }: ${ JSON.stringify( response ) }` );
		}
	}

	/* Shopping Cart */

	/**
	 * Clears the shopping cart.
	 *
	 * @param {number} siteID Site that has the shopping cart.
	 * @throws {Error} If the user doesn't have access to the siteID.
	 * @returns {{success:true}} If the request was successful.
	 */
	async clearShoppingCart( siteID: number ): Promise< { success: true } > {
		const params: RequestParams = {
			method: 'post',
			headers: {
				Authorization: await this.getAuthorizationHeader( 'bearer' ),
				'Content-Type': this.getContentTypeHeader( 'json' ),
			},
		};

		const response = await this.sendRequest(
			this.getRequestURL( '1.1', `/sites/${ siteID }/shopping-cart/clear` ),
			params
		);

		if ( response.hasOwnProperty( 'error' ) ) {
			throw new Error(
				`${ ( response as ErrorResponse ).error }: ${ ( response as ErrorResponse ).message }`
			);
		}

		return response;
	}

	/**
	 * Clears the shopping cart.
	 *
	 * @param {string} siteId Site that has the shopping cart.
	 * @throws {Error} If the user doesn't have access to the siteId.
	 * @returns {{success:true}} If the request was successful.
	 */
	async clearMyShoppingCart( siteId: number | 'no-site' ): Promise< { success: true } > {
		const params: RequestParams = {
			method: 'post',
			headers: {
				Authorization: await this.getAuthorizationHeader( 'bearer' ),
				'Content-Type': this.getContentTypeHeader( 'json' ),
			},
			body: JSON.stringify( {
				blog_id: siteId === 'no-site' ? 0 : siteId,
				products: [],
				temporary: false,
			} ),
		};

		const response = await this.sendRequest(
			this.getRequestURL( '1.1', `/me/shopping-cart/${ siteId }` ),
			params
		);

		if ( response.hasOwnProperty( 'error' ) ) {
			throw new Error(
				`${ ( response as ErrorResponse ).error }: ${ ( response as ErrorResponse ).message }`
			);
		}

		return response;
	}

	/**
	 * Gets the current user's shopping cart for a site.
	 *
	 * @param {number} siteId Site that has the shopping cart.
	 * @throws {Error} If the API responded with an error.
	 * @returns {Promise<ShoppingCartResponse>} The saved cart.
	 */
	async getShoppingCart( siteId: number ): Promise< ShoppingCartResponse > {
		const params: RequestParams = {
			method: 'get',
			headers: {
				Authorization: await this.getAuthorizationHeader( 'bearer' ),
				'Content-Type': this.getContentTypeHeader( 'json' ),
			},
		};

		const response = await this.sendRequest(
			this.getRequestURL( '1.1', `/me/shopping-cart/${ siteId }` ),
			params
		);

		if ( response.hasOwnProperty( 'error' ) ) {
			throw new Error(
				`${ ( response as ErrorResponse ).error }: ${ ( response as ErrorResponse ).message }`
			);
		}

		return response;
	}

	/**
	 * Removes the products whose `meta` contains a keyword from the current
	 * user's shopping cart for a site, e.g. every domain a search for
	 * `example` added (`example.blog`, `getexample.com`).
	 *
	 * The rest of the cart is posted back in the request shape Calypso's
	 * shopping-cart package sends (`convertResponseCartToRequestCart`), so the
	 * other products, the coupon and the tax location survive.
	 *
	 * @param {number} siteId Site that has the shopping cart.
	 * @param {string} keyword Text the `meta` of the products to remove contains.
	 * @throws {Error} If the API responded with an error.
	 * @returns {Promise<ShoppingCartResponse>} The saved cart.
	 */
	async removeCartProducts( siteId: number, keyword: string ): Promise< ShoppingCartResponse > {
		const cart = await this.getShoppingCart( siteId );

		const products = cart.products
			.filter( ( product ) => ! product.meta?.includes( keyword ) )
			.map( ( { product_slug, meta, product_id, extra, volume, quantity } ) => ( {
				product_slug,
				meta,
				product_id,
				extra,
				volume,
				quantity,
			} ) );

		// Calypso sends only these location fields, and a null tax when none is
		// set. The response location also carries fields such as `ip_address`.
		const location = {
			country_code: cart.tax.location.country_code,
			postal_code: cart.tax.location.postal_code,
			subdivision_code: cart.tax.location.subdivision_code,
			vat_id: cart.tax.location.vat_id,
			organization: cart.tax.location.organization,
			address: cart.tax.location.address,
			city: cart.tax.location.city,
			is_for_business: cart.tax.location.is_for_business,
		};
		const tax = Object.values( location ).some( Boolean ) ? { location } : null;

		const params: RequestParams = {
			method: 'post',
			headers: {
				Authorization: await this.getAuthorizationHeader( 'bearer' ),
				'Content-Type': this.getContentTypeHeader( 'json' ),
			},
			body: JSON.stringify( {
				blog_id: cart.blog_id,
				coupon: cart.coupon,
				products,
				temporary: false,
				tax,
			} ),
		};

		const response = await this.sendRequest(
			this.getRequestURL( '1.1', `/me/shopping-cart/${ siteId }` ),
			params
		);

		if ( response.hasOwnProperty( 'error' ) ) {
			throw new Error(
				`${ ( response as ErrorResponse ).error }: ${ ( response as ErrorResponse ).message }`
			);
		}

		return response;
	}

	/* Plugins */

	/**
	 * Gets a list of plugins installed in a site.
	 *
	 * @param {number} siteID Target site ID.
	 * @returns {Promise<AllPluginsResponse>} An Array of plugins.
	 * @throws {Error} If API responded with an error.
	 */
	async getAllPlugins( siteID: number ): Promise< AllPluginsResponse > {
		const params: RequestParams = {
			method: 'get',
			headers: {
				Authorization: await this.getAuthorizationHeader( 'bearer' ),
				'Content-Type': this.getContentTypeHeader( 'json' ),
			},
		};

		const response = await this.sendRequest(
			this.getRequestURL( '1.1', `/sites/${ siteID }/plugins` ),
			params
		);

		if ( response.hasOwnProperty( 'error' ) ) {
			throw new Error(
				`${ ( response as ErrorResponse ).error }: ${ ( response as ErrorResponse ).message }`
			);
		}

		return response;
	}

	/**
	 * Modifies a plugin installed in a site.
	 *
	 * @param {number} siteID Target site ID.
	 * @param {string} pluginID Plugin ID.
	 * @param {PluginResponse} details Key/value attributes to be set for the user.
	 * @returns {Promise<PluginResponse>} Details for the plugin.
	 * @throws {Error} If API responded with an error.
	 */
	async modifyPlugin(
		siteID: number,
		pluginID: string,
		details: PluginParams
	): Promise< PluginResponse > {
		const params: RequestParams = {
			method: 'post',
			headers: {
				Authorization: await this.getAuthorizationHeader( 'bearer' ),
				'Content-Type': this.getContentTypeHeader( 'json' ),
			},
			body: JSON.stringify( details ),
		};

		const response = await this.sendRequest(
			this.getRequestURL( '1.1', `/sites/${ siteID }/plugins/${ pluginID }` ),
			params
		);

		if ( response.hasOwnProperty( 'error' ) ) {
			throw new Error(
				`${ ( response as ErrorResponse ).error }: ${ ( response as ErrorResponse ).message }`
			);
		}

		return response;
	}

	/**
	 * Finds a plugin by name, deactivates it, and removes it from the site.
	 *
	 * @returns {Promise<PluginRemovalResponse | null>} Null if plugin removal was unsuccessful or not performed. PluginRemovalResponse otherwise.
	 * @throws {Error} If API responded with an error.
	 */
	async removePluginIfInstalled(
		siteID: number,
		pluginName: string
	): Promise< PluginRemovalResponse | null > {
		const myPlugins = await this.getAllPlugins( siteID );
		for ( const plugin of myPlugins.plugins ) {
			if ( plugin.name === pluginName ) {
				const pluginID = encodeURIComponent( plugin.id );
				/// Plugin should be deactivated before removal.
				if ( plugin.active ) {
					await this.modifyPlugin( siteID, pluginID, { active: false } );
				}
				const params: RequestParams = {
					method: 'post',
					headers: {
						Authorization: await this.getAuthorizationHeader( 'bearer' ),
						'Content-Type': this.getContentTypeHeader( 'json' ),
					},
				};

				return await this.sendRequest(
					this.getRequestURL( '1.1', `/sites/${ siteID }/plugins/${ pluginID }/delete` ),
					params
				);
			}
		}

		// If nothing matches, return that no action was performed.
		return null;
	}

	/* Widgets */

	/**
	 * This method either deactivates or deletes the widget from the site.
	 *
	 * As noted in the comments, this method is quite overloaded as its outcome
	 * differs depending on the current state of the widget (activate/deactivated).
	 *
	 * @param {number} siteID ID of the target site.
	 * @param {string} widgetID ID of the target widget.
	 */
	async deleteWidget( siteID: number, widgetID: string ): Promise< void > {
		const params: RequestParams = {
			method: 'post',
			headers: {
				Authorization: await this.getAuthorizationHeader( 'bearer' ),
				'Content-Type': this.getContentTypeHeader( 'json' ),
			},
		};

		const response = await this.sendRequest(
			this.getRequestURL( '1.1', `/sites/${ siteID }/widgets/widget:${ widgetID }/delete` ),
			params
		);

		// This API call is quite overloaded in what it can do.
		// If the `widgetId` does not exist for any reason, then an 'error' is returned.
		// We can safely ignore this 'error'.
		// If the widget is active, the call will first deactivate the widget.
		// If the widget is deactivated, the call will remoe the widget.
		// For all other unexpected errors, throw an error.
		if ( response.hasOwnProperty( 'error' ) && response.error === 'not_found' ) {
			console.info( `Widget ${ widgetID } not found.` );
			return;
		} else if ( response.length === 0 ) {
			console.info( `Deleted widget ${ widgetID }.` );
		} else if ( response.id === widgetID ) {
			console.info( `Deactivated widget ${ widgetID }` );
		} else {
			throw new Error(
				`${ ( response as ErrorResponse ).error }: ${ ( response as ErrorResponse ).message }`
			);
		}
	}

	/**
	 * Returns the list of widgets for a siteID.
	 *
	 * @param {number} siteID ID of the target site.
	 * @returns {AllWidgetsResponse} Array of Widgets object describing the list of widgets on the site.
	 */
	async getAllWidgets( siteID: number ): Promise< AllWidgetsResponse > {
		const params: RequestParams = {
			method: 'get',
			headers: {
				Authorization: await this.getAuthorizationHeader( 'bearer' ),
				'Content-Type': this.getContentTypeHeader( 'json' ),
			},
		};

		const response = await this.sendRequest(
			this.getRequestURL( '1.1', `/sites/${ siteID }/widgets` ),
			params
		);

		if ( response.hasOwnProperty( 'error' ) ) {
			throw new Error(
				`${ ( response as ErrorResponse ).error }: ${ ( response as ErrorResponse ).message }`
			);
		}

		return response.widgets;
	}

	/**
	 * Deletes or deactivates all widgets for a given site.
	 *
	 * @param {number} siteID ID of the target site.
	 */
	async deleteAllWidgets( siteID: number ): Promise< void > {
		const widgets = await this.getAllWidgets( siteID );

		await Promise.all( widgets.map( ( widget ) => this.deleteWidget( siteID, widget.id ) ) );
	}

	/* Search */

	/**
	 * Execute a primitive Jetpack site search request.
	 * Useful for checking if something has been indexed yet.
	 *
	 * @param {number} siteId ID of the target site.
	 * @param {JetpackSearchParams} searchParams The search parameters.
	 */
	async jetpackSearch(
		siteId: number,
		searchParams: JetpackSearchParams
	): Promise< JetpackSearchResponse > {
		// Private sites require auth, so always auth!
		const requestParams: RequestParams = {
			method: 'get',
			headers: {
				Authorization: await this.getAuthorizationHeader( 'bearer' ),
			},
		};

		const requestUrl = this.getRequestURL( '1.3', `/sites/${ siteId }/search` );

		const { query, size } = searchParams;
		requestUrl.searchParams.append( 'query', query );
		if ( size ) {
			requestUrl.searchParams.append( 'size', size.toString() );
		}

		const response = await this.sendRequest( requestUrl, requestParams );

		if ( response.hasOwnProperty( 'error' ) ) {
			throw new Error(
				`${ ( response as ErrorResponse ).error }: ${ ( response as ErrorResponse ).message }`
			);
		}

		return response;
	}

	/* Publicize */

	/**
	 * Returns an array of existing publicize (social) connections.
	 *
	 * @param {number} siteID Site ID.
	 * @returns {Promise<Array<PublicizeConnection>>} Array of Publicize connections.
	 */
	async getAllPublicizeConnections( siteID: number ): Promise< Array< PublicizeConnection > > {
		const params: RequestParams = {
			method: 'get',
			headers: {
				Authorization: await this.getAuthorizationHeader( 'bearer' ),
				'Content-Type': this.getContentTypeHeader( 'json' ),
			},
		};

		const response = await this.sendRequest(
			this.getRequestURL( '1.1', `/sites/${ siteID }/publicize-connections` ),
			params
		);

		if ( response.hasOwnProperty( 'error' ) ) {
			throw new Error(
				`${ ( response as ErrorResponse ).error }: ${ ( response as ErrorResponse ).message }`
			);
		}

		return response[ 'connections' ];
	}

	/**
	 * Given siteID and connectionID, deletes the connection.
	 *
	 * @param {number} siteID Site ID.
	 * @param {number} connectionID Publicize connection ID.
	 * @returns {Promise<PublicizeConnectionDeletedResponse>} Confirmation of connection being deleted.
	 */
	async deletePublicizeConnection(
		siteID: number,
		connectionID: number
	): Promise< PublicizeConnectionDeletedResponse > {
		const params: RequestParams = {
			method: 'post',
			headers: {
				Authorization: await this.getAuthorizationHeader( 'bearer' ),
				'Content-Type': this.getContentTypeHeader( 'json' ),
			},
		};

		return await this.sendRequest(
			this.getRequestURL(
				'1.1',
				`/sites/${ siteID }/publicize-connections/${ connectionID }/delete`
			),
			params
		);
	}

	/* Subscribers/Email Followers/Newsletters */

	/**
	 * Given a site ID, returns the list of newsletter subscribers.
	 *
	 * @param {number} siteID Site ID to return list of users for.
	 */
	async getAllSubscribers( siteID: number ): Promise< Subscriber[] > {
		const params: RequestParams = {
			method: 'post',
			headers: {
				Authorization: await this.getAuthorizationHeader( 'bearer' ),
				'Content-Type': this.getContentTypeHeader( 'json' ),
			},
		};

		// This is a V2 API call.
		const response = await this.sendRequest(
			this.getRequestURL( '2', `/sites/${ siteID }/subscribers`, 'wpcom' ),
			params
		);

		return response[ 'subscribers' ];
	}

	/**
	 * Given a siteID and email address of the subscribed user to delete,
	 * removes the subscribed user.
	 *
	 * @param {number} siteID Site ID where the user is subscribed.
	 * @param {string} email Email address of the subscriber to delete.
	 */
	async deleteSubscriber(
		siteID: number,
		email: string
	): Promise< SubscriberDeletedResponse | null > {
		const params: RequestParams = {
			method: 'post',
			headers: {
				Authorization: await this.getAuthorizationHeader( 'bearer' ),
				'Content-Type': this.getContentTypeHeader( 'json' ),
			},
		};

		const subscribers = await this.getAllSubscribers( siteID );

		for ( const subscriber of subscribers ) {
			if ( subscriber.email_address.trim() === email.trim() ) {
				return await this.sendRequest(
					this.getRequestURL(
						'1.1',
						`/sites/${ siteID }/email-followers/${ subscriber.subscription_id }/delete`
					),
					params
				);
			}
		}
		return null;
	}

	/**
	 * Get the active theme for a given site.
	 *
	 * @param siteID
	 */
	async getActiveTheme( siteID: number ): Promise< string > {
		const params: RequestParams = {
			method: 'get',
			headers: {
				Authorization: await this.getAuthorizationHeader( 'bearer' ),
				'Content-Type': this.getContentTypeHeader( 'json' ),
			},
		};

		// This is a V2 API call.
		const response = await this.sendRequest(
			this.getRequestURL( '2', `/sites/${ siteID }/themes?status=active`, 'wp' ),
			params
		);

		return response[ 0 ].stylesheet;
	}
}
