import { translationExists } from '@automattic/i18n-utils';
import { __, _n, sprintf } from '@wordpress/i18n';
import { parse, isValid, format, differenceInCalendarDays } from 'date-fns';
import { getIntlLocale } from './locale';

const HOUR_MS = 3_600_000;
const YMD_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const DATE_STYLE_FIELDS: Record<
	NonNullable< Intl.DateTimeFormatOptions[ 'dateStyle' ] >,
	Intl.DateTimeFormatOptions
> = {
	full: { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' },
	long: { year: 'numeric', month: 'long', day: 'numeric' },
	medium: { year: 'numeric', month: 'short', day: 'numeric' },
	short: { year: '2-digit', month: 'numeric', day: 'numeric' },
};

const TIME_STYLE_FIELDS: Record<
	NonNullable< Intl.DateTimeFormatOptions[ 'timeStyle' ] >,
	Intl.DateTimeFormatOptions
> = {
	full: { hour: 'numeric', minute: '2-digit', second: '2-digit' },
	long: { hour: 'numeric', minute: '2-digit', second: '2-digit' },
	medium: { hour: 'numeric', minute: '2-digit', second: '2-digit' },
	short: { hour: 'numeric', minute: '2-digit' },
};

/**
 * `Intl.DateTimeFormat` rejects `timeZoneName` alongside `dateStyle` or
 * `timeStyle`, so spell the styles out as the fields they show.
 */
function withTimeZoneNameFields(
	formatOptions: Intl.DateTimeFormatOptions
): Intl.DateTimeFormatOptions {
	const { dateStyle, timeStyle, ...rest } = formatOptions;
	if ( ! rest.timeZoneName || ( ! dateStyle && ! timeStyle ) ) {
		return formatOptions;
	}
	return {
		...( dateStyle && DATE_STYLE_FIELDS[ dateStyle ] ),
		...( timeStyle && TIME_STYLE_FIELDS[ timeStyle ] ),
		...rest,
	};
}

/**
 * Format a date for `locale`. Pass `timeZoneName` to show the time zone, also
 * with `dateStyle` or `timeStyle`, which `Intl` doesn't otherwise allow.
 */
export function formatDate(
	date: Date,
	locale: string,
	formatOptions: Intl.DateTimeFormatOptions = { dateStyle: 'medium' }
) {
	if ( isNaN( date.getTime() ) ) {
		return '';
	}
	return new Intl.DateTimeFormat(
		getIntlLocale( locale ),
		withTimeZoneNameFields( formatOptions )
	).format( date );
}

const msPerHour = 60 * 60 * 1000;
const msPerDay = 24 * msPerHour;

function getMsInUnit( unit: 'hours' | 'days' ): number {
	switch ( unit ) {
		case 'hours':
			return msPerHour;
		case 'days':
			return msPerDay;
		default:
			throw new Error(
				`Unknown unit '${ unit }'. Can only work with hours or days because other units (eg: months) are too vague.`
			);
	}
}

/**
 * Return true if the date is in the past X hours or days.
 */
export function isWithinLast( date: Date, count: number, unit: 'hours' | 'days' ): boolean {
	const now = new Date();
	const difference = ( now.getTime() - date.getTime() ) / getMsInUnit( unit );
	return difference >= 0 && difference <= count;
}

/**
 * Return true if the date is in the next X hours or days.
 */
export function isWithinNext( date: Date, count: number, unit: 'hours' | 'days' ): boolean {
	const now = new Date();
	const daysDifference = ( date.getTime() - now.getTime() ) / getMsInUnit( unit );
	return daysDifference >= 0 && daysDifference <= count;
}

/**
 * Whole days from today until `date` in the viewer's time zone: positive for
 * future dates, negative for past ones, 0 for any time today.
 *
 * For example, if today is July 27 in the viewer's time zone (any time during
 * that day) and a `date` is passed in corresponding to any time of day on July
 * 29 in the viewer's time zone, this function will return 2.
 *
 * This is especially helpful to use when the viewer is being shown both the
 * number of days and the date itself (since the date itself would typically be
 * displayed in their time zone too); it guarantees they will stay consistent.
 * For example, "Expires in X days on July 29"; if today is July 27, then the
 * viewer would obviously expect X to be 2, and that is what this function
 * provides.
 *
 * See also `getRelativeDayString` if you want to handle the relative date
 * strings ("in X days" in the above example) automatically.
 */
export function getCalendarDaysUntil( date: Date ): number {
	return differenceInCalendarDays( date, new Date() );
}

/**
 * Like `getRelativeTimeString`, but it never gets more precise than a day, and
 * never points the wrong way (where "wrong" is defined by the passed-in
 * `direction`). Instead, anything that happens today reads "today", as does
 * anything that has already moved past the expected `direction`.
 *
 * For example:
 * - If your text is like "Expires %s", calling this function and passing in
 *   "upcoming" for the `direction` means that a `date` 1 day from now will
 *   render as "Expires in 1 day", but a `date` 1 day ago will render as
 *   "Expires today" (rather than the nonsensical "Expires 1 day ago").
 * - Similarly, if your text is like "Expired %s", passing in "past" for the
 *   `direction` will ensure the text is either like "Expired 1 day ago" or
 *   "Expired today", and never like "Expired in 1 day".
 *
 * This is helpful for cases where the timing of a server-determined status
 * ("expires" vs. "expired" in the above example) may not line up exactly with
 * calendar date transitions in the viewer's time zone; if we know the
 * transition hasn't happened yet, then it is better to indicate it will happen
 * imminently (i.e. "today") than to claim it will happen at a specific time
 * that already passed.
 */
export function getRelativeDayString( date: Date, direction: 'upcoming' | 'past' ): string {
	const days = getCalendarDaysUntil( date );
	const isToday = direction === 'upcoming' ? days <= 0 : days >= 0;

	if ( isToday && translationExists( 'today' ) ) {
		return __( 'today' );
	}

	return getRelativeTimeString( date );
}

/**
 * Return a string like "in 2 days" or "1 month ago" for a given date.
 *
 * Note that given the imprecision of date math and time zones, this may not be
 * totally accurate. Use it only in places where precision is not required.
 *
 * It can drop to hours and minutes within a single day, and always says which
 * direction the date actually points (for example, "in 2 minutes" for a date 2
 * minutes in the future, or "2 minutes ago" for a date 2 minutes in the past).
 *
 * If your wording assumes a particular direction (for example, "Expires %s" or
 * "Expired %s") and the smallest unit of precision you need is a day (rather
 * than hours or minutes), use `getRelativeDayString` instead.
 */
export function getRelativeTimeString( date: Date ): string {
	const now = new Date();
	const isPast = date < now;

	const startDate = isPast ? date : now;
	const endDate = isPast ? now : date;

	// Calculate year difference
	let years = endDate.getFullYear() - startDate.getFullYear();
	let months = endDate.getMonth() - startDate.getMonth();
	let days = endDate.getDate() - startDate.getDate();

	// Adjust for negative days
	if ( days < 0 ) {
		months--;
		const lastMonth = new Date( endDate.getFullYear(), endDate.getMonth(), 0 );
		days += lastMonth.getDate();
	}

	// Adjust for negative months
	if ( months < 0 ) {
		years--;
		months += 12;
	}

	// Determine the most significant unit
	let value;
	let unit: 'year' | 'month' | 'day' | 'hour' | 'minute';

	if ( years > 0 ) {
		value = years;
		unit = 'year';
	} else if ( months > 0 ) {
		value = months;
		unit = 'month';
	} else if ( days > 0 ) {
		value = days;
		unit = 'day';
	} else {
		// For same day, fall back to hours/minutes
		const diffInMs = Math.abs( date.getTime() - now.getTime() );
		const hours = Math.floor( diffInMs / ( 60 * 60 * 1000 ) );
		const minutes = Math.floor( diffInMs / ( 60 * 1000 ) );

		if ( hours > 0 ) {
			value = hours;
			unit = 'hour';
		} else if ( minutes > 0 ) {
			value = minutes;
			unit = 'minute';
		} else {
			return __( 'just now' );
		}
	}

	// Return appropriate string
	if ( isPast ) {
		switch ( unit ) {
			case 'year':
				// translators: value is a number
				return sprintf( _n( '%(value)s year ago', '%(value)s years ago', value ), {
					value: String( value ),
				} );
			case 'month':
				// translators: value is a number
				return sprintf( _n( '%(value)s month ago', '%(value)s months ago', value ), {
					value: String( value ),
				} );
			case 'day':
				// translators: value is a number
				return sprintf( _n( '%(value)s day ago', '%(value)s days ago', value ), {
					value: String( value ),
				} );
			case 'hour':
				// translators: value is a number
				return sprintf( _n( '%(value)s hour ago', '%(value)s hours ago', value ), {
					value: String( value ),
				} );
			case 'minute':
				// translators: value is a number
				return sprintf( _n( '%(value)s minute ago', '%(value)s minutes ago', value ), {
					value: String( value ),
				} );
			default:
				return __( 'just now' );
		}
	}
	switch ( unit ) {
		case 'year':
			// translators: value is a number
			return sprintf( _n( 'in %(value)s year', 'in %(value)s years', value ), {
				value: String( value ),
			} );
		case 'month':
			// translators: value is a number
			return sprintf( _n( 'in %(value)s month', 'in %(value)s months', value ), {
				value: String( value ),
			} );
		case 'day':
			// translators: value is a number
			return sprintf( _n( 'in %(value)s day', 'in %(value)s days', value ), {
				value: String( value ),
			} );
		case 'hour':
			// translators: value is a number
			return sprintf( _n( 'in %(value)s hour', 'in %(value)s hours', value ), {
				value: String( value ),
			} );
		case 'minute':
			// translators: value is a number
			return sprintf( _n( 'in %(value)s minute', 'in %(value)s minutes', value ), {
				value: String( value ),
			} );
		default:
			return __( 'just now' );
	}
}

/**
 * Format a Date into a credit card expiry format (MM/YY).
 *
 * The use of `MM/YY` should not be localized as it is an ISO standard across credit card forms: https://en.wikipedia.org/wiki/ISO/IEC_7813
 */
export function formatCreditCardExpiry( cardExpiryDate: Date ): string {
	return `${
		// Note that months are 0 based here so we have to add 1.
		cardExpiryDate.getMonth() + 1
	}/${ cardExpiryDate.getFullYear().toString().slice( -2 ) }`;
}

/**
 * Transform a credit card expiry date like `11/23` into a Date representing 2023-11-30.
 *
 * Returns the last day of the month because credit cards typically expire at the end of the valid month.
 */
export function getDateFromCreditCardExpiry( cardExpiryDate: string ): Date {
	const [ month, year ] = cardExpiryDate.split( '/' );
	if ( ! month || ! year ) {
		throw new Error( `Could not parse credit card date '${ cardExpiryDate }'` );
	}
	const monthNumber = parseInt( month );
	const yearNumber = parseInt( year );
	if ( isNaN( monthNumber ) || isNaN( yearNumber ) ) {
		throw new Error( `Could not parse credit card date '${ cardExpiryDate }'` );
	}
	const currentYear = new Date().getFullYear();
	const currentMillenniumPrefix = Math.floor( currentYear / 100 );
	const fullYear = parseInt( `${ currentMillenniumPrefix }${ yearNumber }` );
	if ( isNaN( fullYear ) ) {
		throw new Error( `Could not parse credit card date '${ cardExpiryDate }'` );
	}
	// Note that the Date constructor expects the month to be 0 indexed, so 0
	// is January, but specifying a 0 as the day "underflows" and goes to the
	// last day of the previous month, which allows us to pass the wrong index
	// and get the right result.
	return new Date( fullYear, monthNumber, 0 );
}

/**
 * Format a date with a given offset in hours -- used as a fallback if the timezone is not available.
 */
export function formatDateWithOffset(
	input: Date | string | number,
	offsetHours: number,
	locale: string,
	options: Intl.DateTimeFormatOptions = { dateStyle: 'long', timeStyle: 'short' }
) {
	let sourceDate: Date;

	if ( typeof input === 'number' ) {
		sourceDate = new Date( input * 1000 ); // epoch seconds
	} else if ( typeof input === 'string' ) {
		sourceDate = new Date( input ); // ISO string
	} else {
		sourceDate = input; // Date
	}

	const sourceTimestampMs = sourceDate.getTime();
	if ( Number.isNaN( sourceTimestampMs ) ) {
		return '';
	}

	const adjusted = new Date( sourceTimestampMs + offsetHours * HOUR_MS );
	// The date is shifted and shown as UTC, so a time zone name would say UTC.
	const { timeZoneName, ...optionsWithoutTimeZoneName } = options;
	return formatDate( adjusted, locale, { ...optionsWithoutTimeZoneName, timeZone: 'UTC' } );
}

/**
 * Get a string representation of the UTC offset in the format "UTC±HH:MM".
 */
export function getUtcOffsetDisplay( offsetHours: number ): string {
	if ( ! offsetHours ) {
		return 'UTC';
	}
	let sign = '';
	if ( offsetHours > 0 ) {
		sign = '+';
	} else if ( offsetHours < 0 ) {
		sign = '-';
	}
	const abs = Math.abs( offsetHours );
	const hoursPart = String( Math.floor( abs ) ).padStart( 2, '0' );
	const minutesPart = String( Math.round( ( abs - Math.floor( abs ) ) * 60 ) ).padStart( 2, '0' );
	return `UTC${ sign }${ hoursPart }:${ minutesPart }`;
}

/**
 * The site's time zone, as a `timeZone` for `Intl.DateTimeFormat`, or
 * undefined if this browser can't represent it.
 *
 * A site set to a manual offset has no named time zone, only `gmtOffset`.
 * Whole hours map to "Etc/GMT" zones, which every browser has; other offsets,
 * like +5:30, to offset zones such as "+05:30", which only newer browsers have.
 */
export function getSiteTimeZone( timezoneString?: string, gmtOffset?: number ): string | undefined {
	const candidates: string[] = [];
	if ( timezoneString ) {
		candidates.push( timezoneString );
	}
	if ( typeof gmtOffset === 'number' && Number.isFinite( gmtOffset ) ) {
		if ( gmtOffset === 0 ) {
			candidates.push( 'UTC' );
		} else if ( Number.isInteger( gmtOffset ) ) {
			// "Etc/GMT" zones have the opposite sign: "Etc/GMT+6" is UTC-6.
			candidates.push( `Etc/GMT${ gmtOffset > 0 ? '-' : '+' }${ Math.abs( gmtOffset ) }` );
		} else {
			candidates.push( getUtcOffsetDisplay( gmtOffset ).replace( /^UTC/, '' ) );
		}
	}
	return candidates.find( ( timeZone ) => {
		try {
			return !! new Intl.DateTimeFormat( 'en', { timeZone } ).resolvedOptions().timeZone;
		} catch {
			return false;
		}
	} );
}

/**
 * Parse a date string in the format "YYYY-MM-DD" (local time).
 */
export function parseYmdLocal( value: string ): Date | null {
	if ( ! YMD_REGEX.test( value ) ) {
		return null;
	}
	const parsed = parse( value, 'yyyy-MM-dd', new Date() );
	if ( ! isValid( parsed ) ) {
		return null;
	}
	// Ensure strict match (reject overflows like 2023-02-31 -> 2023-03-03)
	return format( parsed, 'yyyy-MM-dd' ) === value ? parsed : null;
}

/**
 * Format a date as a site calendar day (YYYY-MM-DD).
 */
export function formatYmd( date: Date, timezoneString?: string, gmtOffset?: number ) {
	if ( isNaN( date.getTime() ) ) {
		return '';
	}
	const timeZone = timezoneString && getSiteTimeZone( timezoneString );
	if ( timeZone ) {
		const parts = new Intl.DateTimeFormat( 'en-US', {
			timeZone,
			year: 'numeric',
			month: '2-digit',
			day: '2-digit',
		} ).formatToParts( date );
		const part = ( type: Intl.DateTimeFormatPartTypes ) =>
			parts.find( ( p ) => p.type === type )?.value;
		return `${ part( 'year' ) }-${ part( 'month' ) }-${ part( 'day' ) }`;
	}
	const shifted = new Date( date.getTime() + ( gmtOffset ?? 0 ) * HOUR_MS );
	const year = shifted.getUTCFullYear();
	const month = String( shifted.getUTCMonth() + 1 ).padStart( 2, '0' );
	const day = String( shifted.getUTCDate() ).padStart( 2, '0' );
	return `${ year }-${ month }-${ day }`;
}

/**
 * Format a Date that already represents a site calendar day.
 * This avoids reapplying timezone math to dates coming from the picker or URL.
 */
export function formatSiteYmd( date: Date ) {
	const year = date.getFullYear();
	const month = String( date.getMonth() + 1 ).padStart( 2, '0' );
	const day = String( date.getDate() ).padStart( 2, '0' );
	return `${ year }-${ month }-${ day }`;
}

/**
 * Parse a date string as UTC, handling MySQL and ISO8601 formats.
 */
export function parseDateAsUTC( dateString: string ): Date {
	// Handle datetime without timezone: "YYYY-MM-DD HH:MM:SS" or "YYYY-MM-DDTHH:MM:SS" (optional microseconds)
	const match = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2}(?:\.\d+)?)$/.exec( dateString.trim() );
	if ( match ) {
		return new Date( `${ match[ 1 ] }T${ match[ 2 ] }Z` );
	}

	// Everything else - pass through unchanged
	return new Date( dateString );
}
