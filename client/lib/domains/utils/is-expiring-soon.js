import { addDays, isBefore } from 'date-fns';

export function isExpiringSoon( domain, expiresWithinDays ) {
	return (
		! domain.expired &&
		// Connected domains can have no expiry, and `new Date( null )` is 1970.
		!! domain.expiry &&
		isBefore( new Date( domain.expiry ), addDays( new Date(), expiresWithinDays ) )
	);
}
