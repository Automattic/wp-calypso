import { createInterpolateElement } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { differenceInDays, isValid, parseISO } from 'date-fns';
import { getLocaleSlug } from 'i18n-calypso';
import { formatDate } from 'calypso/dashboard/utils/datetime';

const formatLongDate = ( date ) =>
	formatDate( date, getLocaleSlug() ?? 'en', { calendar: 'gregory', dateStyle: 'long' } );

export const getTransferRestrictionMessage = ( inboundTransferStatus ) => {
	const { domain, termMaximumInYears, transferEligibleDate, transferRestrictionStatus } =
		inboundTransferStatus;

	let reason = null;

	const eligibleDate = parseISO( transferEligibleDate ?? '' );

	if ( 'max_term' === transferRestrictionStatus ) {
		reason = sprintf(
			/* translators: %(transferEligibleDate)s: a date formatted according to the user's locale (e.g: September 28, 2021), %(termMaximumInYears)d: number of years */
			__(
				'Transferring this domain would extend the registration period beyond the maximum allowed term ' +
					'of %(termMaximumInYears)d years. It can be transferred starting %(transferEligibleDate)s.'
			),
			{
				termMaximumInYears,
				transferEligibleDate: formatLongDate( eligibleDate ),
			}
		);
	} else if ( 'initial_registration_period' === transferRestrictionStatus ) {
		reason = createInterpolateElement(
			sprintf(
				/* translators:  %(daysUntilTransferEligible)d: number of days, %(transferEligibleDate)s: a date formatted according to the user's locale (e.g: September 28, 2021) */
				__(
					'Newly registered domains cannot be transferred. This domain can be transferred in <strong>%(daysUntilTransferEligible)d days</strong>, ' +
						"starting %(transferEligibleDate)s. You don't have to wait though, you can connect your domain to your site instead."
				),
				{
					domain,
					daysUntilTransferEligible: differenceInDays( eligibleDate, new Date() ),
					transferEligibleDate: formatLongDate( eligibleDate ),
				}
			),
			{
				strong: <strong />,
			}
		);
	}

	return reason;
};

/*
 * Restriction copy for a domain that is already connected to the site, so it never suggests
 * connecting instead. Returns null when there is no restriction-specific copy.
 */
export const getConnectedDomainTransferRestrictionMessage = ( domain, inboundTransferStatus ) => {
	const { transferEligibleDate, transferRestrictionStatus } = inboundTransferStatus ?? {};
	const eligibleDate = parseISO( transferEligibleDate ?? '' );
	const hasEligibleDate = isValid( eligibleDate );

	if ( 'initial_registration_period' === transferRestrictionStatus ) {
		if ( hasEligibleDate ) {
			return createInterpolateElement(
				sprintf(
					/* translators: %(domain)s: a domain name, %(transferEligibleDate)s: a date formatted according to the user's locale (e.g: September 28, 2021) */
					__(
						'Domains can’t be transferred for 60 days after they’re registered or transferred. <strong>%(domain)s</strong> can be transferred starting %(transferEligibleDate)s.'
					),
					{
						domain,
						transferEligibleDate: formatLongDate( eligibleDate ),
					}
				),
				{ strong: <strong /> }
			);
		}

		return createInterpolateElement(
			sprintf(
				/* translators: %(domain)s: a domain name */
				__(
					'Domains can’t be transferred for 60 days after they’re registered or transferred, so <strong>%(domain)s</strong> can’t be transferred yet.'
				),
				{ domain }
			),
			{ strong: <strong /> }
		);
	}

	if ( 'max_term' === transferRestrictionStatus && hasEligibleDate ) {
		return getTransferRestrictionMessage( inboundTransferStatus );
	}

	return null;
};
