interface StartsWithGroup {
	field: string;
	key?: string;
	values: string[];
	negate: boolean;
}

export function isRecord( value: unknown ): value is Record< string, unknown > {
	return typeof value === 'object' && value !== null && ! Array.isArray( value );
}

/**
 * Reads a condition group that says one field starts with one of several values, or with
 * none of them. The API has no operator for that, so it takes a group: `any` of the
 * `starts_with` conditions, or `all` of them negated. Returns `null` for any other group.
 */
export function readStartsWithGroup( group: unknown ): StartsWithGroup | null {
	if ( ! isRecord( group ) || ! Array.isArray( group.conditions ) || ! group.conditions.length ) {
		return null;
	}
	const [ first ] = group.conditions;
	if ( ! isRecord( first ) || typeof first.field !== 'string' ) {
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
			condition.op !== 'starts_with' ||
			condition.field !== first.field ||
			condition.key !== first.key ||
			!! condition.negate !== negate ||
			typeof condition.value !== 'string'
		) {
			return null;
		}
		values.push( condition.value );
	}
	return {
		field: first.field,
		...( typeof first.key === 'string' && { key: first.key } ),
		values,
		negate,
	};
}
