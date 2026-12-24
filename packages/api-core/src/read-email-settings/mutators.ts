import { wpcom } from '../wpcom-fetcher';
import { adaptReadEmailSettings } from './adapters';
import type { ReadEmailSettings, ReadEmailSettingsUpdate } from './types';

/**
 * Returns only the settings that the update touched.
 */
export async function updateReadEmailSettings(
	data: ReadEmailSettingsUpdate
): Promise< Partial< ReadEmailSettings > > {
	return adaptReadEmailSettings( await wpcom.req.post( '/read/email-settings', data ) );
}
