export type PersonalInfo = {
	type: 'email' | 'phone';
	value: string;
};

const EMAIL_REGEX = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const PHONE_REGEX = /(?<![\w.@/-])\+?\(?\d[\d\s().-]{6,}\d(?![\w@])/g;
const DATE_REGEX = /^\d{4}[-.]\d{1,2}[-.]\d{1,2}/;
const IP_ADDRESS_REGEX = /^\d{1,3}(?:\.\d{1,3}){3}$/;

const isPhoneNumber = ( value: string ) => {
	const digitCount = value.replace( /\D/g, '' ).length;
	return (
		digitCount >= 9 &&
		digitCount <= 15 &&
		! DATE_REGEX.test( value ) &&
		! IP_ADDRESS_REGEX.test( value )
	);
};

/**
 * Find email addresses and phone numbers in a text. It's a hint for the user, not a guarantee: it
 * can miss some, and it doesn't look for other private details, such as names.
 * @param text - The text to look in.
 * @returns What was found, without duplicates.
 */
export const findPersonalInfo = ( text: string ): PersonalInfo[] => {
	const emails = text.match( EMAIL_REGEX ) ?? [];
	const phones = ( text.match( PHONE_REGEX ) ?? [] ).filter( isPhoneNumber );

	return [
		...[ ...new Set( emails ) ].map( ( value ) => ( { type: 'email' as const, value } ) ),
		...[ ...new Set( phones ) ].map( ( value ) => ( { type: 'phone' as const, value } ) ),
	];
};
