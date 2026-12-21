import { createComponentImplementation, useSignalValue } from '@a2ui/react';
import { WritableBinding } from '@a2ui/web_core';
import { createContext, createElement, useContext, useState } from '@wordpress/element';
import type { NodeViewProps } from '@a2ui/react';

const IsValueBoundContext = createContext( false );

/** Creates an input that tells `useInputValue()` whether its `value` is bound. */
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

/** Keeps a literal input editable, since its `setValue` writes nowhere. */
export function useInputValue< T extends string | number | boolean | string[] >(
	value: T | undefined,
	setValue: ( value: T ) => void,
	fallback: T
) {
	const isBound = useContext( IsValueBoundContext );
	// Arrays arrive as new objects, so compare by content. Binding or unbinding drops an edit.
	const valueKey = JSON.stringify( [ isBound, value ] );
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
