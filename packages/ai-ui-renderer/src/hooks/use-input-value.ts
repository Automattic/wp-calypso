import { useState } from '@wordpress/element';

/**
 * Keeps literal inputs editable, since their `setValue` writes nowhere, while following each new
 * value the surface resolves, from the data model or from the agent.
 */
export function useInputValue< T extends string | number | boolean | string[] >(
	value: T,
	setValue: ( value: T ) => void
) {
	const [ localValue, setLocalValue ] = useState( value );
	const [ previousValue, setPreviousValue ] = useState( value );

	// Resolved arrays are new on every update, so compare them by content.
	if ( JSON.stringify( value ) !== JSON.stringify( previousValue ) ) {
		setPreviousValue( value );
		setLocalValue( value );
	}

	return [
		localValue,
		( nextValue: T ) => {
			setLocalValue( nextValue );
			setValue( nextValue );
		},
	] as const;
}
