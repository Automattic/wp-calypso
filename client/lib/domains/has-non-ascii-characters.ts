/**
 * Returns whether the string contains any character outside the ASCII range.
 */
export function hasNonAsciiCharacters( value: string ): boolean {
	return /[^\p{ASCII}]/u.test( value );
}
