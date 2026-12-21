import { createContext, useContext } from 'react';
import { getCheckoutRedesignIdeas } from './variant';
import type { CheckoutRedesignIdeas } from './variant';

/**
 * The arm's ideas, for the few components deep inside checkout that change
 * with them (the Pay button's words). Control's ideas are the default, so a
 * component outside the provider behaves as today.
 */
export const CheckoutRedesignIdeasContext = createContext< CheckoutRedesignIdeas >(
	getCheckoutRedesignIdeas( 'control' )
);

export function useCheckoutRedesignIdeas() {
	return useContext( CheckoutRedesignIdeasContext );
}
