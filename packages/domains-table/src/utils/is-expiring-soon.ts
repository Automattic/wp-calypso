import { addDays, isBefore } from 'date-fns';
import { ResponseDomain } from './types';

export function isExpiringSoon( domain: ResponseDomain, expiresWithinDays: number ) {
	return (
		! domain.expired &&
		// Connected domains can have no expiry, and `new Date( null )` is 1970.
		!! domain.expiry &&
		isBefore( new Date( domain.expiry ), addDays( new Date(), expiresWithinDays ) )
	);
}
