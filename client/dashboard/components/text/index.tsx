import { Text as CoreText } from '@wordpress/ui';
import clsx from 'clsx';
import { forwardRef } from 'react';

import './style.scss';

export type TextColorProps =
	{ muted?: boolean; intent?: never } | { muted?: never; intent?: 'success' | 'warning' | 'error' };

export type BaseTextProps = React.ComponentProps< typeof CoreText > & {
	truncate?: boolean;
};

export type TextProps = BaseTextProps & TextColorProps;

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
