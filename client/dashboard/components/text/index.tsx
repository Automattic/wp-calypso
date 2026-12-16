import { Text as CoreText } from '@wordpress/ui';
import clsx from 'clsx';
import { forwardRef } from 'react';

import './style.scss';

export interface TextProps extends React.ComponentProps< typeof CoreText > {
	muted?: boolean;
	truncate?: boolean;
	intent?: 'success' | 'warning' | 'error';
}

function UnforwardedText(
	{ muted, truncate, intent, className, ...props }: TextProps,
	ref: React.ForwardedRef< HTMLSpanElement >
) {
	return (
		<CoreText
			ref={ ref }
			{ ...props }
			className={ clsx(
				'dashboard-text',
				intent && `dashboard-text--${ intent }`,
				muted && 'dashboard-text--muted',
				truncate && 'dashboard-text--truncate',
				className
			) }
		/>
	);
}

export const Text = forwardRef( UnforwardedText );
