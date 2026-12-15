import clsx from 'clsx';
import type { ReactNode } from 'react';

import './style.scss';

export function StarterPreviewDock( {
	children,
	className,
	transitionActive = true,
}: {
	children: ReactNode;
	className?: string;
	transitionActive?: boolean;
} ) {
	return (
		<div
			className={ clsx( 'site-starter-preview-dock', className ) }
			style={ { viewTransitionName: transitionActive ? 'starter-preview-dock' : 'none' } }
		>
			{ children }
		</div>
	);
}
