import type { ReactNode, Ref } from 'react';

import './style.scss';

interface Props {
	ref?: Ref< HTMLDivElement >;
	children: ReactNode;
}

export function McpToolsPage( { ref, children }: Props ) {
	return (
		<div className="mcp-tools-page" ref={ ref }>
			{ children }
		</div>
	);
}

export function McpToolsToolbar( { ref, children }: Props ) {
	return (
		<div className="mcp-tools-toolbar" ref={ ref }>
			{ children }
		</div>
	);
}
