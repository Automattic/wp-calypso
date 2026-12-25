import { wpcom } from '../wpcom-fetcher';
import { adaptReadEmailSettings } from './adapters';
import type { ReadEmailSettings } from './types';

export async function fetchReadEmailSettings(): Promise< ReadEmailSettings > {
	return adaptReadEmailSettings( await wpcom.req.get( '/read/email-settings' ) );
}
