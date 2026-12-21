import clsx from 'clsx';
import type { ReactNode } from 'react';

import './style.scss';

const CircularProgressBar = ( {
	currentStep,
	numberOfSteps,
	size,
	enableDesktopScaling = false,
	strokeColor,
	strokeWidth = 4,
	showProgressText = true,
	customText,
	variant,
	ariaLabelledBy,
	ariaValueText,
}: {
	currentStep: number | null;
	numberOfSteps: number | null;
	size: number;
	enableDesktopScaling?: boolean;
	strokeColor?: string;
	strokeWidth?: number;
	showProgressText?: boolean;
	customText?: ReactNode;
	variant?: 'success';
	ariaLabelledBy?: string;
	ariaValueText?: string;
} ) => {
	const SIZE = size;
	const RADIUS = SIZE / 2 - strokeWidth / 2;
	const FULL_ARC = 2 * Math.PI * RADIUS;
	const renderedSize = `var(--circular-progress-bar-size, ${ SIZE }px)`;

	if ( currentStep === null || ! numberOfSteps ) {
		return null;
	}

	return (
		<div
			role="progressbar"
			aria-valuemin={ 0 }
			aria-valuemax={ numberOfSteps }
			aria-valuenow={ currentStep }
			aria-valuetext={ ariaValueText }
			aria-labelledby={ ariaLabelledBy }
			className={ clsx( 'circular__progress-bar', {
				'desktop-scaling': enableDesktopScaling,
				'is-success': variant === 'success',
			} ) }
			style={ {
				width: renderedSize,
				height: renderedSize,
				flex: `0 0 ${ renderedSize }`,
			} }
		>
			<svg
				viewBox={ `0 0 ${ SIZE } ${ SIZE }` }
				style={ { width: '100%', height: '100%' } }
				fill="none"
				xmlns="http://www.w3.org/2000/svg"
			>
				<circle
					className="circular__progress-bar-empty-circle"
					fill="none"
					cx={ SIZE / 2 }
					cy={ SIZE / 2 }
					r={ RADIUS }
					strokeWidth={ strokeWidth }
				/>
				<circle
					style={ {
						display: currentStep === 0 ? 'none' : 'block',
						stroke: strokeColor,
						strokeDasharray: `${ FULL_ARC * ( currentStep / numberOfSteps ) }, ${ FULL_ARC }`,
					} }
					className="circular__progress-bar-fill-circle"
					fill="none"
					cx={ SIZE / 2 }
					cy={ SIZE / 2 }
					r={ RADIUS }
					strokeWidth={ strokeWidth }
				/>
			</svg>
			{ ( customText || showProgressText ) && (
				<div className="circular__progress-bar-text">
					{ customText || `${ currentStep }/${ numberOfSteps }` }
				</div>
			) }
		</div>
	);
};

export default CircularProgressBar;
