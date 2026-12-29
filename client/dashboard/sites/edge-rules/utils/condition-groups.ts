interface ValuesGroup {
	field: string;
	op: 'starts_with' | 'contains';
	key?: string;
	values: string[];
	negate: boolean;
}

export function isRecord( value: unknown ): value is Record< string, unknown > {
	return typeof value === 'object' && value !== null && ! Array.isArray( value );
}

/**
 * Whether the wizard offers `contains one of` for a field.
 */
export function takesContainsAny( field: string ) {
	return field === 'http.user_agent';
}

/**
 * Reads a condition group that says one field starts with, or contains, one of several
 * values or none of them. The API has no operator for that, so it takes a group: `any` of
 * the conditions, or `all` of them negated. Returns `null` for any other group.
 */
export function readValuesGroup( group: unknown ): ValuesGroup | null {
	if ( ! isRecord( group ) || ! Array.isArray( group.conditions ) || ! group.conditions.length ) {
		return null;
	}
	const [ first ] = group.conditions;
	if ( ! isRecord( first ) || typeof first.field !== 'string' ) {
		return null;
	}
	const { field, op } = first;
	if ( op !== 'starts_with' && ! ( op === 'contains' && takesContainsAny( field ) ) ) {
		return null;
	}
	const negate = !! first.negate;
	if ( group.logic !== ( negate ? 'all' : 'any' ) ) {
		return null;
	}

	const values: string[] = [];
	for ( const condition of group.conditions ) {
		if (
			! isRecord( condition ) ||
			condition.op !== op ||
			condition.field !== field ||
			condition.key !== first.key ||
			!! condition.negate !== negate ||
			typeof condition.value !== 'string'
		) {
			return null;
		}
		values.push( condition.value );
	}
	return {
		field,
		op,
		...( typeof first.key === 'string' && { key: first.key } ),
		values,
		negate,
	};
}
