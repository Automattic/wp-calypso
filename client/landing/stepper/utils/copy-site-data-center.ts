import { getDataCenterOptions } from '@automattic/api-core';
import config from '@automattic/calypso-config';

export const COPY_SITE_DATA_CENTER_FLAG = 'copy-site/data-center';
export const COPY_SITE_DATA_CENTER_PARAM = 'dataCenter';

/**
 * The data center chosen for a copy, or undefined when there is no valid choice.
 */
export function getCopySiteDataCenter( searchParams: URLSearchParams ): string | undefined {
	const value = searchParams.get( COPY_SITE_DATA_CENTER_PARAM );
	return config.isEnabled( COPY_SITE_DATA_CENTER_FLAG ) &&
		value &&
		Object.hasOwn( getDataCenterOptions(), value )
		? value
		: undefined;
}
