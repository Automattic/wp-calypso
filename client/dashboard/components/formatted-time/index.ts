import { __, sprintf } from '@wordpress/i18n';
import { useLocale } from '../../app/locale';
import {
	formatDate,
	formatDateWithOffset,
	formatYmd,
	getSiteTimeZone,
	parseYmdLocal,
} from '../../utils/datetime';

export function useFormattedTime(
	timestamp: string,
	formatOptions?: Intl.DateTimeFormatOptions,
	timezoneString?: string,
	gmtOffset?: number,
	lowercaseCalendarLabel?: boolean
) {
	const locale = useLocale();

	const date = new Date( timestamp );
	const timeZone = getSiteTimeZone( timezoneString, gmtOffset );

	// Use timezone-aware formatting when timezone info is provided
	const format = ( options?: Intl.DateTimeFormatOptions ) => {
		if ( timeZone ) {
			return formatDate( date, locale, { ...options, timeZone } );
		}
		if ( gmtOffset !== undefined ) {
			return formatDateWithOffset( date, gmtOffset, locale, options );
		}
		return formatDate( date, locale, options );
	};
	const formatted = format( formatOptions );

	if ( ! formatOptions?.dateStyle ) {
		// Determine "today" in the site's timezone, not browser's timezone
		let siteToday = new Date();
		if ( timezoneString || gmtOffset !== undefined ) {
			siteToday = parseYmdLocal( formatYmd( new Date(), timezoneString, gmtOffset ) ) || new Date();
		}

		let dateInSiteTimezone = date;
		if ( timezoneString || gmtOffset !== undefined ) {
			dateInSiteTimezone = parseYmdLocal( formatYmd( date, timezoneString, gmtOffset ) ) || date;
		}

		const isToday =
			dateInSiteTimezone.getDate() === siteToday.getDate() &&
			dateInSiteTimezone.getMonth() === siteToday.getMonth() &&
			dateInSiteTimezone.getFullYear() === siteToday.getFullYear();

		if ( isToday ) {
			if ( formatOptions?.timeStyle ) {
				if ( lowercaseCalendarLabel ) {
					// translators: %s: the time of day, e.g. 3:00 pm, or 15:00
					return sprintf( __( 'today at %s' ), formatted );
				}
				// translators: %s: the time of day, e.g. 3:00 pm, or 15:00
				return sprintf( __( 'Today at %s' ), formatted );
			}
			return lowercaseCalendarLabel ? __( 'today' ) : __( 'Today' );
		}

		return format( {
			...formatOptions,
			dateStyle: 'long',
		} );
	}

	return formatted;
}

interface FormattedTimeProps {
	timestamp: string;
	timezoneString?: string;
	gmtOffset?: number;
	formatOptions?: Intl.DateTimeFormatOptions;
}

export function FormattedTime( {
	timestamp,
	timezoneString,
	gmtOffset,
	formatOptions = {
		dateStyle: 'medium',
		timeStyle: 'short',
	},
}: FormattedTimeProps ) {
	return useFormattedTime( timestamp, formatOptions, timezoneString, gmtOffset );
}
