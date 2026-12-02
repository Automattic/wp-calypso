import type {
	HostingFeaturesActivationPhase,
	HostingFeaturesSitePreview,
} from '@automattic/agents-manager/hosting-features-activation-card';

type TransferState =
	'not_started' | 'in_progress' | 'completed' | 'reverting' | 'failed' | 'uncertain';

export interface ActivationData {
	siteId: string;
	currentAddress: string;
	resultingAddress: string;
	oldAddressRedirects: boolean;
	prerequisites: string[];
	warnings: string[];
	eligible: boolean;
	state: TransferState;
	pluginInstallAvailable: boolean;
	transferId: string | null;
}

const transferStates: TransferState[] = [
	'not_started',
	'in_progress',
	'completed',
	'reverting',
	'failed',
	'uncertain',
];

function isRecord( value: unknown ): value is Record< string, unknown > {
	return typeof value === 'object' && value !== null && ! Array.isArray( value );
}

function displayText( value: unknown ): string | null {
	if ( typeof value === 'string' ) {
		return value;
	}
	if ( isRecord( value ) ) {
		for ( const key of [ 'message', 'description', 'name' ] ) {
			if ( typeof value[ key ] === 'string' ) {
				return value[ key ];
			}
		}
	}
	return null;
}

function displayList( value: unknown ): string[] {
	if ( ! Array.isArray( value ) ) {
		return [];
	}
	return value.map( displayText ).filter( ( item ): item is string => !! item );
}

function warningList( value: unknown ): string[] {
	if ( Array.isArray( value ) ) {
		return displayList( value );
	}
	if ( isRecord( value ) ) {
		return Object.values( value ).flatMap( displayList );
	}
	return [];
}

export function readToolData( result: unknown ): Record< string, unknown > {
	if ( ! isRecord( result ) || result.isError === true ) {
		throw new Error(
			'The site request could not be completed. Check the site before trying again.'
		);
	}
	if ( isRecord( result.structuredContent ) ) {
		return result.structuredContent;
	}
	if ( Array.isArray( result.content ) ) {
		const text = result.content.find( ( item ) => isRecord( item ) && item.type === 'text' );
		if ( isRecord( text ) && typeof text.text === 'string' ) {
			try {
				const parsed: unknown = JSON.parse( text.text );
				if ( isRecord( parsed ) ) {
					return parsed;
				}
			} catch ( error ) {
				throw new Error(
					'The site response could not be read. Check the site before trying again.',
					{
						cause: error,
					}
				);
			}
		}
	}
	throw new Error( 'The site response could not be read. Check the site before trying again.' );
}

export function updateActivationData(
	input: Record< string, unknown >,
	previous?: ActivationData
): ActivationData {
	const rawState = input.state;
	const siteId = input.site_id;
	const numericSiteId =
		typeof siteId === 'string' || typeof siteId === 'number' ? Number( siteId ) : NaN;
	return {
		siteId:
			Number.isSafeInteger( numericSiteId ) && numericSiteId > 0
				? String( numericSiteId )
				: ( previous?.siteId ?? '' ),
		currentAddress:
			typeof input.current_address === 'string'
				? input.current_address
				: ( previous?.currentAddress ?? '' ),
		resultingAddress:
			typeof input.resulting_address === 'string'
				? input.resulting_address
				: ( previous?.resultingAddress ?? '' ),
		oldAddressRedirects:
			typeof input.old_address_redirects === 'boolean'
				? input.old_address_redirects
				: ( previous?.oldAddressRedirects ?? false ),
		prerequisites:
			input.prerequisites !== undefined
				? displayList( input.prerequisites )
				: ( previous?.prerequisites ?? [] ),
		warnings:
			input.warnings !== undefined ? warningList( input.warnings ) : ( previous?.warnings ?? [] ),
		eligible:
			typeof input.eligible === 'boolean' ? input.eligible : ( previous?.eligible ?? false ),
		state:
			typeof rawState === 'string' && transferStates.includes( rawState as TransferState )
				? ( rawState as TransferState )
				: ( previous?.state ?? 'not_started' ),
		pluginInstallAvailable:
			typeof input.plugin_install_available === 'boolean'
				? input.plugin_install_available
				: ( previous?.pluginInstallAvailable ?? false ),
		transferId:
			typeof input.transfer_id === 'string' || typeof input.transfer_id === 'number'
				? String( input.transfer_id )
				: ( previous?.transferId ?? null ),
	};
}

export function getPreview( data: ActivationData | null ): HostingFeaturesSitePreview | null {
	if ( ! data?.siteId || ! data.currentAddress || ! data.resultingAddress ) {
		return null;
	}
	return {
		currentAddress: data.currentAddress,
		resultingAddress: data.resultingAddress,
		oldAddressRedirects: data.oldAddressRedirects,
		prerequisites: data.prerequisites,
		warnings: data.warnings,
	};
}

export function getPhase(
	data: ActivationData | null,
	starting: boolean,
	startOutcomeUnknown: boolean,
	verifyPolls: number
): HostingFeaturesActivationPhase {
	if ( starting ) {
		return 'starting';
	}
	if ( data?.state === 'completed' ) {
		if ( data.pluginInstallAvailable ) {
			return 'activated';
		}
		return verifyPolls < 20 ? 'activating' : 'uncertain';
	}
	if ( data?.state === 'reverting' ) {
		return 'restoring';
	}
	if ( data?.state === 'failed' ) {
		return 'failed';
	}
	if ( data?.state === 'in_progress' ) {
		return 'activating';
	}
	if ( startOutcomeUnknown || data?.state === 'uncertain' ) {
		return 'uncertain';
	}
	if ( ! getPreview( data ) ) {
		return 'loading';
	}
	return data?.eligible ? 'review' : 'unavailable';
}

export function shouldPoll( data: ActivationData | null, verifyPolls: number ): boolean {
	return (
		data?.state === 'in_progress' ||
		data?.state === 'reverting' ||
		data?.state === 'uncertain' ||
		( data?.state === 'completed' && ! data.pluginInstallAvailable && verifyPolls < 20 )
	);
}
