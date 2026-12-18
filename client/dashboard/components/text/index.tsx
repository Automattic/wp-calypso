import { Text as CoreText } from '@wordpress/ui';
import clsx from 'clsx';
import { forwardRef } from 'react';

import './style.scss';

export type TextTone = 'muted' | 'success' | 'warning' | 'error';

export type TextProps = React.ComponentProps< typeof CoreText > & {
	tone?: TextTone;
	truncate?: boolean;
};

function UnforwardedText(
	{ tone, truncate, className, ...props }: TextProps,
	ref: React.ForwardedRef< HTMLSpanElement >
) {
	return (
		<CoreText
			ref={ ref }
			{ ...props }
			className={ clsx(
				'dashboard-text',
				tone && `dashboard-text--${ tone }`,
				truncate && 'dashboard-text--truncate',
				className
			) }
		/>
	);
}

export const Text = forwardRef( UnforwardedText );
