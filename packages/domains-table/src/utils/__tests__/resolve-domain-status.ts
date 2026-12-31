import { addDays } from 'date-fns';
import { resolveDomainStatus } from '../resolve-domain-status';
import type { ResponseDomain } from '../types';
import type { I18N } from 'i18n-calypso';

const translate = ( ( text: string, options?: { args?: Record< string, string > } ) =>
	Object.values( options?.args ?? {} ).join() || text ) as unknown as I18N[ 'translate' ];

const connectedDomain = {
	type: 'mapping',
	bundledPlanSubscriptionId: null,
	pointsToWpcom: false,
} as unknown as ResponseDomain;

test( 'a connected domain with no dates is neither expiring nor in error', () => {
	const domain = {
		...connectedDomain,
		expiry: null,
		registrationDate: null,
	} as unknown as ResponseDomain;

	expect( resolveDomainStatus( domain, { translate, getMappingErrors: true } )?.status ).toBe(
		'Active'
	);
} );

test( 'dates follow the locale, including variants that Intl rejects as written', () => {
	const expiring = { ...connectedDomain, expiry: addDays( new Date(), 10 ).toISOString() };
	const expired = {
		type: 'registered',
		expired: true,
		expiry: '2023-08-01T00:00:00+00:00',
	} as unknown as ResponseDomain;
	const options = { translate, locale: 'de_formal' };

	expect( resolveDomainStatus( expiring, options )?.statusText ).toBe( '10 Tage' );
	expect( resolveDomainStatus( expired, options )?.noticeText ).toEqual( [ '1. August 2023' ] );
} );
