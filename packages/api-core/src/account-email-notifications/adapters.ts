import type { ReadEmailSettingsResponse } from './types';

/**
 * The API answers 200 even when it fails, with the errors in place of the settings.
 */
export function adaptReadEmailSettings< T extends object >( {
	settings,
}: ReadEmailSettingsResponse< T > ): T {
	if ( 'errors' in settings ) {
		throw new Error( Object.values( settings.errors ).flat().join( ' ' ) );
	}

	return settings;
}
