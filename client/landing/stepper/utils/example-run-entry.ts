import config from '@automattic/calypso-config';

export const EXAMPLE_RUNS_FLAG = 'site-spec/example-runs';

export const EXAMPLE_RUN_REFUSED_PARAMS = [
	'spec_id',
	'siteSlug',
	'blueprint',
	'blueprint_slug',
	'blueprint_archive_import',
	'blueprint_simple_import',
	'build',
	'build_dest',
	'build_wow',
	'graph',
	'early_provision_site',
	'provision_target',
	'design_picker',
	'design_candidate',
	'wow_funnel',
] as const;

const EXAMPLE_KEY_PATTERN = /^[a-z0-9-]{1,63}$/;
const EXAMPLE_RUN_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
const RESERVED_RUN_IDS = new Set( [ 'examples', 'intents' ] );
const POSITIVE_DECIMAL_INT_PATTERN = /^[1-9]\d*$/;

export type ExampleRunEntryRefusalReason =
	'incompatible_parameters' | 'invalid_example' | 'invalid_run_id' | 'invalid_site_id';

export type ExampleRunEntry =
	| { kind: 'none' }
	| { kind: 'refused'; reason: ExampleRunEntryRefusalReason }
	| { kind: 'start'; exampleKey: string; siteId: number | null }
	| { kind: 'resume'; runId: string };

export function isExampleRunsEnabled(): boolean {
	return config.isEnabled( EXAMPLE_RUNS_FLAG );
}

export function isValidExampleKey( value: string ): boolean {
	return EXAMPLE_KEY_PATTERN.test( value );
}

export function isValidExampleRunId( value: string ): boolean {
	return EXAMPLE_RUN_ID_PATTERN.test( value ) && ! RESERVED_RUN_IDS.has( value );
}

export function parsePositiveSiteId( value: unknown ): number | null {
	if ( typeof value === 'number' ) {
		return Number.isSafeInteger( value ) && value > 0 ? value : null;
	}

	if ( typeof value !== 'string' || ! POSITIVE_DECIMAL_INT_PATTERN.test( value ) ) {
		return null;
	}

	const parsed = Number( value );
	if ( ! Number.isSafeInteger( parsed ) || parsed <= 0 || String( parsed ) !== value ) {
		return null;
	}

	return parsed;
}

function hasBracketedKey( params: URLSearchParams, prefix: string ): boolean {
	const needle = `${ prefix }[`;
	for ( const key of params.keys() ) {
		if ( key.startsWith( needle ) ) {
			return true;
		}
	}
	return false;
}

function toSearchParams( input: string | URLSearchParams ): URLSearchParams {
	return typeof input === 'string' ? new URLSearchParams( input ) : input;
}

export function hasExampleEntryParams( input: string | URLSearchParams ): boolean {
	const params = toSearchParams( input );
	return (
		params.has( 'example' ) ||
		params.has( 'example_run' ) ||
		hasBracketedKey( params, 'example' ) ||
		hasBracketedKey( params, 'example_run' )
	);
}

export function hasRefusedExampleCombination( params: URLSearchParams ): boolean {
	for ( const param of EXAMPLE_RUN_REFUSED_PARAMS ) {
		if ( params.has( param ) ) {
			return true;
		}
	}

	return params.getAll( 'source' ).some( ( value ) => value.startsWith( 'ciab-' ) );
}

export function parseExampleRunEntry( input: string | URLSearchParams ): ExampleRunEntry {
	const params = toSearchParams( input );

	if ( ! hasExampleEntryParams( params ) ) {
		return { kind: 'none' };
	}

	if ( hasRefusedExampleCombination( params ) ) {
		return { kind: 'refused', reason: 'incompatible_parameters' };
	}

	if ( hasBracketedKey( params, 'example_run' ) ) {
		return { kind: 'refused', reason: 'invalid_run_id' };
	}

	const runIds = params.getAll( 'example_run' );
	if ( runIds.length > 1 ) {
		return { kind: 'refused', reason: 'invalid_run_id' };
	}

	let validRunId: string | null = null;
	if ( runIds.length === 1 ) {
		if ( ! isValidExampleRunId( runIds[ 0 ] ) ) {
			return { kind: 'refused', reason: 'invalid_run_id' };
		}
		validRunId = runIds[ 0 ];
	}

	if ( hasBracketedKey( params, 'example' ) ) {
		return { kind: 'refused', reason: 'invalid_example' };
	}

	const exampleKeys = params.getAll( 'example' );
	if ( exampleKeys.length > 1 ) {
		return { kind: 'refused', reason: 'invalid_example' };
	}

	let validExampleKey: string | null = null;
	if ( exampleKeys.length === 1 ) {
		if ( ! isValidExampleKey( exampleKeys[ 0 ] ) ) {
			return { kind: 'refused', reason: 'invalid_example' };
		}
		validExampleKey = exampleKeys[ 0 ];
	}

	if ( hasBracketedKey( params, 'site_id' ) || hasBracketedKey( params, 'siteId' ) ) {
		return { kind: 'refused', reason: 'invalid_site_id' };
	}

	const snakeSiteIds = params.getAll( 'site_id' );
	const camelSiteIds = params.getAll( 'siteId' );

	if ( snakeSiteIds.length > 1 || camelSiteIds.length > 1 ) {
		return { kind: 'refused', reason: 'invalid_site_id' };
	}

	let parsedSnakeSiteId: number | null = null;
	if ( snakeSiteIds.length === 1 ) {
		parsedSnakeSiteId = parsePositiveSiteId( snakeSiteIds[ 0 ] );
		if ( parsedSnakeSiteId === null ) {
			return { kind: 'refused', reason: 'invalid_site_id' };
		}
	}

	let parsedCamelSiteId: number | null = null;
	if ( camelSiteIds.length === 1 ) {
		parsedCamelSiteId = parsePositiveSiteId( camelSiteIds[ 0 ] );
		if ( parsedCamelSiteId === null ) {
			return { kind: 'refused', reason: 'invalid_site_id' };
		}
	}

	if (
		parsedSnakeSiteId !== null &&
		parsedCamelSiteId !== null &&
		parsedSnakeSiteId !== parsedCamelSiteId
	) {
		return { kind: 'refused', reason: 'invalid_site_id' };
	}

	const siteId = parsedSnakeSiteId ?? parsedCamelSiteId;

	if ( validRunId !== null ) {
		return { kind: 'resume', runId: validRunId };
	}

	if ( validExampleKey !== null ) {
		return { kind: 'start', exampleKey: validExampleKey, siteId };
	}

	return { kind: 'refused', reason: 'invalid_example' };
}

export function parseAllowedHandoffUrl(
	rawUrl: string | null | undefined,
	siteAddress?: string | null
): URL | null {
	if ( typeof rawUrl !== 'string' || ! rawUrl ) {
		return null;
	}

	let parsed: URL;
	try {
		parsed = new URL( rawUrl );
	} catch {
		return null;
	}

	if ( parsed.protocol !== 'https:' ) {
		return null;
	}

	if ( parsed.username || parsed.password ) {
		return null;
	}

	const host = parsed.hostname.toLowerCase();
	if ( ! host ) {
		return null;
	}

	if ( host === 'wordpress.com' || host.endsWith( '.wordpress.com' ) ) {
		return parsed;
	}

	if ( typeof siteAddress === 'string' && siteAddress ) {
		try {
			const siteUrl = new URL( siteAddress );
			const isHttpScheme = siteUrl.protocol === 'https:' || siteUrl.protocol === 'http:';
			const siteHost = siteUrl.hostname.toLowerCase();
			if (
				isHttpScheme &&
				! siteUrl.username &&
				! siteUrl.password &&
				siteHost &&
				host === siteHost
			) {
				return parsed;
			}
		} catch {
			return null;
		}
	}

	return null;
}
