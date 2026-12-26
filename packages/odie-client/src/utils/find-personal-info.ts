export type PersonalInfo = {
	type: 'email' | 'phone';
	value: string;
};

const EMAIL_REGEX = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const PHONE_REGEX = /(?<![\w.@/-])\+?\(?\d[\d \t().-]{6,}\d(?![\w@])/g;
const DATE_REGEX =
	/(?<![\d.-])(?:19|20)\d{2}([-.])(?:0?[1-9]|1[0-2])\1(?:0?[1-9]|[12]\d|3[01])(?![-.]?\d)/g;
const IP_ADDRESS_REGEX = /(?<![\d.])\d{1,3}(?:\.\d{1,3}){3}(?!\.?\d)/g;
const MIN_PHONE_DIGITS = 9;

/**
 * Find email addresses and phone numbers in texts. It's a hint for the user, not a guarantee: it
 * can miss some, and it doesn't look for other private details, such as names. Numbers next to each
 * other are found as one, whatever their length, rather than missed.
 * @param texts - The texts to look in, each on its own.
 * @returns What was found, without duplicates.
 */
export const findPersonalInfo = ( ...texts: string[] ): PersonalInfo[] => {
	const emails = texts.flatMap( ( text ) => text.match( EMAIL_REGEX ) ?? [] );
	const phones = texts
		.flatMap(
			( text ) =>
				// A line break ends a match, so what's around a date or an IP address isn't joined.
				text.replace( DATE_REGEX, '\n' ).replace( IP_ADDRESS_REGEX, '\n' ).match( PHONE_REGEX ) ??
				[]
		)
		.filter( ( value ) => value.replace( /\D/g, '' ).length >= MIN_PHONE_DIGITS );

	return [
		...[ ...new Set( emails ) ].map( ( value ) => ( { type: 'email' as const, value } ) ),
		...[ ...new Set( phones ) ].map( ( value ) => ( { type: 'phone' as const, value } ) ),
	];
};
