import { createContext, useContext } from 'react';
import type { OmnibarNode, OmnibarProps } from '../types';

export const OmnibarLinkContext = createContext< OmnibarProps[ 'onClickLink' ] >( undefined );

/**
 * Returns the click handler for a node: the node's own `onClick`, then the omnibar's `onClickLink`
 * for a link, unless the former already prevented the default.
 */
export function useNodeClickHandler( node: OmnibarNode ) {
	const onClickLink = useContext( OmnibarLinkContext );
	if ( ! node.href || ! onClickLink ) {
		return node.onClick;
	}
	return ( event: React.MouseEvent ) => {
		node.onClick?.( event );
		if ( ! event.defaultPrevented ) {
			onClickLink( event, node );
		}
	};
}
