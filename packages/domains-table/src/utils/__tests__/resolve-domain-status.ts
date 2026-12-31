import { resolveDomainStatus } from '../resolve-domain-status';
import type { ResponseDomain } from '../types';
import type { I18N } from 'i18n-calypso';

test( 'a connected domain with no dates is neither expiring nor in error', () => {
	const domain = {
		type: 'mapping',
		pointsToWpcom: false,
		expiry: null,
		registrationDate: null,
	} as unknown as ResponseDomain;
	const translate = ( ( text: string ) => text ) as unknown as I18N[ 'translate' ];

	expect( resolveDomainStatus( domain, { translate, getMappingErrors: true } )?.status ).toBe(
		'Active'
	);
} );
