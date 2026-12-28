import { generatePath } from 'react-router';
import { Primitive } from 'utility-types';
import { STEPS } from 'calypso/landing/stepper/declarative-flow/internals/steps';
import { getMoveKind } from 'calypso/landing/stepper/declarative-flow/migration/move-kind';
import { ImporterPlatform } from 'calypso/lib/importer/types';
import { addQueryArgs } from 'calypso/lib/url';
import type {
	ManualPlatform,
	StaticImportIssue,
} from 'calypso/landing/stepper/declarative-flow/migration/static-import';

/**
 * Builds a path helper function that can be used to build paths with query params and path params.
 * @param path - The path to build.
 * @returns A function that can be used to build paths with query params and path params.
 * @example
 * const path = buildPathHelper<{
 * 	queryParams: {
 * 		from: string;
 * 	};
 * 	params: {
 * 		id: string;
 * 	};
 * }>( '/test/:id' );
 *
 * path( { from: 'test' }, { id: '123' } ); // '/test/123?from=test'
 * path( { from: 'test' } ); // '/test?from=test'
 * path( null, { id: '123' } ); // '/test/123'
 */
export function buildPathHelper<
	T extends { queryParams?: Record< string, Primitive | null >; params?: Record< string, string > },
	U extends string = string,
>( path: U ) {
	return ( queryParams?: T[ 'queryParams' ] | null, params?: T[ 'params' ] ) => {
		const pathWithParams = generatePath(
			path as string,
			params as Record< string, string >
		) as `${ U }?${ string }`;

		if ( ! queryParams ) {
			return pathWithParams;
		}

		return addQueryArgs( queryParams, pathWithParams ) as `${ U }?${ string }`;
	};
}

type FlowQuery = {
	from: string;
	platform: ImporterPlatform | '';
	manualPlatform: ManualPlatform | '';
	host: string;
	isWpcom: '';
	/** Importing content with a platform's importer, rather than moving the whole site. */
	action: 'import' | '';
	start: string;
	preview: '';
	importIssue: '';
	checkoutExit: '';
};

/**
 * Blanks the flow's own query params, which Stepper otherwise carries from step to step. A blank
 * `platform` means nothing looked the source up yet; `unknown` is a lookup that couldn't name it.
 */
export const freshQuery = ( query: Partial< FlowQuery > = {} ): FlowQuery => ( {
	from: '',
	platform: '',
	manualPlatform: '',
	host: '',
	isWpcom: '',
	action: '',
	start: '',
	preview: '',
	importIssue: '',
	checkoutExit: '',
	...query,
} );

export const siteCreationPath = buildPathHelper<
	{
		queryParams: {
			from: string;
			platform: ImporterPlatform;
			host?: string;
			action: 'import';
		};
	},
	typeof STEPS.SITE_CREATION_STEP.slug
>( STEPS.SITE_CREATION_STEP.slug );

export const sitePickerPath = buildPathHelper<
	{
		queryParams: {
			from: string | null;
			platform?: ImporterPlatform;
			siteId?: number | '';
			siteSlug?: string;
		};
	},
	typeof STEPS.PICK_SITE.slug
>( STEPS.PICK_SITE.slug );

export const plansPath = buildPathHelper<
	{
		queryParams: {
			from: string;
			siteId?: number;
			siteSlug?: string;
			preview?: '';
			importIssue?: '';
		};
	},
	typeof STEPS.UNIFIED_PLANS.slug
>( STEPS.UNIFIED_PLANS.slug );

export const siteCheckPath = buildPathHelper<
	{
		queryParams: {
			from: string;
			platform?: ImporterPlatform;
			manualPlatform?: ManualPlatform | '';
			host?: string;
			action?: FlowQuery[ 'action' ];
			isWpcom?: boolean;
			siteId?: number;
			siteSlug?: string;
			/** Why a static source's import couldn't start; blank once the source or destination changes. */
			importIssue?: StaticImportIssue | '';
			/** Confirming builds a preview rather than opening plans. Set for a self-hosted WordPress source; blank once the destination changes. */
			preview?: '' | '1';
		};
	},
	typeof STEPS.SITE_MIGRATION_CHECK.slug
>( STEPS.SITE_MIGRATION_CHECK.slug );

export const preparePath = buildPathHelper<
	{
		queryParams: {
			from: string;
			/** Blank for a preview, which the step builds. */
			siteId: number | '';
			siteSlug: string;
			/** The customer chose a preview, so confirming again builds one rather than opening plans. */
			preview?: '1';
			importIssue?: '';
		};
	},
	typeof STEPS.SITE_MIGRATION_PREPARE.slug
>( STEPS.SITE_MIGRATION_PREPARE.slug );

export const staticMigrationProgressPath = buildPathHelper<
	{
		queryParams: {
			from: string;
			siteId: number;
			siteSlug: string;
			importSessionId: string;
			/** The site is a preview built for this move rather than one the customer bought. */
			isPreview: 'true' | '';
			/** Launch the site once the move lands on it: set when this move's checkout created the site. */
			launch: 'true' | '';
		};
	},
	typeof STEPS.STATIC_MIGRATION_PROGRESS.slug
>( STEPS.STATIC_MIGRATION_PROGRESS.slug );

export const alreadyWpcomPath = buildPathHelper<
	{
		queryParams: {
			siteId?: number | string;
			siteSlug?: string;
			from?: string | null;
		};
	},
	typeof STEPS.SITE_MIGRATION_ALREADY_WPCOM.slug
>( STEPS.SITE_MIGRATION_ALREADY_WPCOM.slug );

export const otherPlatformDetectedImportPath = buildPathHelper<
	{
		queryParams: {
			siteId?: number | string;
			siteSlug?: string;
			from?: string | null;
			platform?: ImporterPlatform;
		};
	},
	typeof STEPS.SITE_MIGRATION_OTHER_PLATFORM_DETECTED_IMPORT.slug
>( STEPS.SITE_MIGRATION_OTHER_PLATFORM_DETECTED_IMPORT.slug );

export const applicationPasswordAuthorizationPath = buildPathHelper<
	{
		queryParams: {
			siteId?: number | string;
			siteSlug?: string;
			from?: string | null;
			authorizationUrl?: string | null;
			success?: string | null;
			password?: string | null;
			user_login?: string | null;
		};
	},
	typeof STEPS.SITE_MIGRATION_APPLICATION_PASSWORD_AUTHORIZATION.slug
>( STEPS.SITE_MIGRATION_APPLICATION_PASSWORD_AUTHORIZATION.slug );

export const fallbackCredentialsPath = buildPathHelper<
	{
		queryParams: {
			siteId?: number | string;
			siteSlug?: string;
			from?: string | null;
			authorizationUrl?: string | null;
			backTo?: string;
		};
	},
	typeof STEPS.SITE_MIGRATION_FALLBACK_CREDENTIALS.slug
>( STEPS.SITE_MIGRATION_FALLBACK_CREDENTIALS.slug );

export const supportInstructionsPath = buildPathHelper<
	{
		queryParams: {
			siteId?: number | string;
			siteSlug?: string;
			from?: string | null;
			preventTicketCreation?: boolean;
		};
	},
	typeof STEPS.SITE_MIGRATION_SUPPORT_INSTRUCTIONS.slug
>( STEPS.SITE_MIGRATION_SUPPORT_INSTRUCTIONS.slug );

export const identifyPath = buildPathHelper<
	{
		queryParams: Partial< Omit< FlowQuery, 'from' > > & {
			from: string | null;
			siteId?: number | '';
			siteSlug?: string;
		};
	},
	typeof STEPS.SITE_MIGRATION_IDENTIFY.slug
>( STEPS.SITE_MIGRATION_IDENTIFY.slug );

export const importListPath = buildPathHelper<
	{ queryParams: FlowQuery },
	typeof STEPS.IMPORT_LIST.slug
>( STEPS.IMPORT_LIST.slug );

export const siteSetupImportListPath = buildPathHelper< {
	queryParams: {
		from: string | null;
		siteId?: number | string;
		siteSlug: string;
		origin: string;
		backToFlow: string;
	};
} >( `/setup/site-setup/${ STEPS.IMPORT_LIST.slug }` );

export const calypsoOverviewPath = buildPathHelper< {
	queryParams: { ref: string };
	params: { siteSlug: string };
} >( '/overview/:siteSlug' );

/**
 * Where an old step URL now goes, if anywhere: identify, keeping the language and the query.
 */
export function legacyStepRedirect( { pathname, search, hash }: Location ) {
	const step = pathname.match( /^\/setup\/[^/]+\/([^/]+)/ )?.[ 1 ];
	const toIdentify = ( query: string ) =>
		pathname.replace( `/${ step }`, `/${ STEPS.SITE_MIGRATION_IDENTIFY.slug }` ) + query + hash;
	const query = new URLSearchParams( search );

	// Landing pages (e.g. /move) analyze the URL themselves and deep link WordPress sources to the
	// site picker; identify hands what they found on to the confirmation. Remove once landing pages
	// link to identify directly (see README).
	if (
		step === 'sitePicker' &&
		query.get( 'start' ) === 'true' &&
		query.get( 'platform' ) === 'wordpress' &&
		query.get( 'from' ) &&
		! query.get( 'sessionId' )
	) {
		return toIdentify( search );
	}

	// The migration key instructions step was removed.
	if ( step === 'site-migration-instructions' ) {
		return toIdentify( search );
	}

	// The confirmation opens the picker for a WordPress site or an import, and creates a site for an
	// import. Any other link to them is left over, as are ones to the removed "how do you want to
	// migrate" and upgrade steps. They check their source from the start of the flow, keeping the
	// destination they carried.
	const kind = getMoveKind( query );
	if (
		( step === 'sitePicker' && kind !== 'wordpress' && kind !== 'import' ) ||
		( step === 'create-site' && kind !== 'import' ) ||
		step === 'site-migration-how-to-migrate' ||
		step === 'site-migration-upgrade-plan' ||
		step === 'site-migration-import-or-migrate'
	) {
		query.delete( 'how' );
		if ( query.get( 'action' ) === 'migrate' ) {
			query.delete( 'action' );
		}
		if ( query.get( 'from' ) ) {
			query.delete( 'platform' );
			query.set( 'start', 'true' );
		}
		return toIdentify( `?${ query }` );
	}

	return undefined;
}
