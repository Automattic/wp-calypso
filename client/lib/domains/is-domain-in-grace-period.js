import { subDays } from 'date-fns';

export function isDomainInGracePeriod( domain ) {
	return !! domain?.expiry && subDays( new Date(), 18 ) <= new Date( domain.expiry );
}
