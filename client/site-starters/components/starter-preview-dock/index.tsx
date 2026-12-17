import { Button } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { desktop, mobile, tablet } from '@wordpress/icons';
import clsx from 'clsx';
import type { ReactNode } from 'react';

import './style.scss';

export type PreviewDevice = 'desktop' | 'tablet' | 'mobile';

export function PreviewDeviceToggle( {
	device,
	onChange,
}: {
	device: PreviewDevice;
	onChange: ( device: PreviewDevice ) => void;
} ) {
	return (
		<div
			className="site-starter-preview-dock__devices"
			role="group"
			aria-label={ __( 'Preview device' ) }
		>
			<Button
				__next40pxDefaultSize
				size="compact"
				icon={ desktop }
				iconSize={ 18 }
				label={ __( 'Desktop preview' ) }
				aria-pressed={ device === 'desktop' }
				showTooltip
				onClick={ () => onChange( 'desktop' ) }
			/>
			<Button
				__next40pxDefaultSize
				size="compact"
				icon={ tablet }
				iconSize={ 18 }
				label={ __( 'Tablet preview' ) }
				aria-pressed={ device === 'tablet' }
				showTooltip
				onClick={ () => onChange( 'tablet' ) }
			/>
			<Button
				__next40pxDefaultSize
				size="compact"
				icon={ mobile }
				iconSize={ 18 }
				label={ __( 'Mobile preview' ) }
				aria-pressed={ device === 'mobile' }
				showTooltip
				onClick={ () => onChange( 'mobile' ) }
			/>
		</div>
	);
}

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
