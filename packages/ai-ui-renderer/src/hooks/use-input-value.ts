import { createComponentImplementation, useSignalValue } from '@a2ui/react';
import { WritableBinding } from '@a2ui/web_core';
import { createContext, createElement, useContext, useState } from '@wordpress/element';
import type { NodeViewProps } from '@a2ui/react';

const IsValueBoundContext = createContext( false );

/**
 * Creates an input whose `useInputValue()` knows whether its `value` is bound, which its resolved
 * props don't say.
 */
export const createInputImplementation: typeof createComponentImplementation = ( api, render ) => {
	const implementation = createComponentImplementation( api, render );
	const View = implementation.view!;

	function ValueBindingView( { node, buildChild }: NodeViewProps ) {
		const isBound = useSignalValue( node.props ).value instanceof WritableBinding;

		return createElement(
			IsValueBoundContext.Provider,
			{ value: isBound },
			createElement( View, { node, buildChild } )
		);
	}

	return { ...implementation, view: ValueBindingView };
};

/**
 * Shows a bound input's data model value, and keeps a literal input editable, since its
 * `setValue` writes nowhere, until the agent sends it a new value.
 */
export function useInputValue< T extends string | number | boolean | string[] >(
	value: T | undefined,
	setValue: ( value: T ) => void,
	fallback: T
) {
	const isBound = useContext( IsValueBoundContext );
	// Resolved arrays are new on every update, so compare them by content.
	const valueKey = JSON.stringify( value );
	const [ localValue, setLocalValue ] = useState( value );
	const [ previousValueKey, setPreviousValueKey ] = useState( valueKey );

	if ( valueKey !== previousValueKey ) {
		setPreviousValueKey( valueKey );
		setLocalValue( value );
	}

	return [
		( isBound ? value : localValue ) ?? fallback,
		( nextValue: T ) => {
			setLocalValue( nextValue );
			setValue( nextValue );
		},
	] as const;
}
