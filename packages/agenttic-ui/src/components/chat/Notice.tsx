import { __ } from '@wordpress/i18n';
import React, { useCallback } from 'react';
import Markdown from 'react-markdown';
import { cn } from '../../utils/classNames';
import { AlertCircleIcon } from '../icons/AlertCircleIcon';
import { AlertTriangleIcon } from '../icons/AlertTriangleIcon';
import { XIcon } from '../icons/XIcon';
import { Button } from '../ui/button';
import styles from './Notice.module.css';
import type { NoticeConfig } from '../../types';

interface NoticeProps {
	icon?: React.ReactNode | null | false;
	message: string;
	action?: NoticeConfig[ 'action' ];
	secondaryAction?: NoticeConfig[ 'action' ];
	dismissible?: boolean;
	onDismiss?: () => void;
	className?: string;
	status?: 'success' | 'warning' | 'error';
}

function NoticeAction( { action }: { action: NonNullable< NoticeConfig[ 'action' ] > } ) {
	if ( action.href !== undefined ) {
		return (
			<Button className={ styles.action } variant="link" asChild>
				<a
					href={ action.href }
					target={ action.target }
					rel={ action.rel }
					onClick={ action.onClick }
				>
					{ action.label }
				</a>
			</Button>
		);
	}
	return (
		<Button type="button" className={ styles.action } onClick={ action.onClick } variant="link">
			{ action.label }
		</Button>
	);
}

export function Notice( {
	icon,
	message,
	action,
	secondaryAction,
	dismissible = true,
	onDismiss,
	className,
	status,
}: NoticeProps ) {
	const getIcon = useCallback( () => {
		// If a custom icon is provided, use it
		if ( React.isValidElement( icon ) ) {
			return icon;
		}

		// If icon is explicitly set to false or null, do not render any icon
		if ( icon === false || icon === null ) {
			return null;
		}

		// Default icons based on status
		switch ( status ) {
			case 'warning':
				return <AlertCircleIcon />;
			case 'error':
				return <AlertTriangleIcon />;
			default:
				return null;
		}
	}, [ icon, status ] );

	const iconNode = getIcon();

	return (
		<div
			data-slot="notice"
			className={ cn(
				styles.container,
				{
					[ styles.isSuccess ]: status === 'success',
					[ styles.isWarning ]: status === 'warning',
					[ styles.isError ]: status === 'error',
				},
				className
			) }
		>
			<div className={ styles.content }>
				{ iconNode && <div className={ styles.icon }>{ iconNode }</div> }
				{ /* Add markdown support with select whitelisted tags */ }
				<div>
					<Markdown
						allowedElements={ [ 'p', 'strong', 'em', 'a', 'br' ] }
						unwrapDisallowed
						components={ {
							a: ( { node, ...props } ) => (
								<a { ...props } target="_blank" rel="noopener noreferrer">
									{ props.children }
								</a>
							),
						} }
					>
						{ message }
					</Markdown>
				</div>
			</div>
			<div className={ styles.actions }>
				{ action && <NoticeAction action={ action } /> }
				{ secondaryAction && <NoticeAction action={ secondaryAction } /> }
				{ dismissible && onDismiss && (
					<Button
						type="button"
						aria-label={ __( 'Dismiss notice', 'a8c-agenttic' ) }
						className={ styles.dismissible }
						onClick={ onDismiss }
						variant="ghost"
						size="sm"
						icon={ <XIcon /> }
					/>
				) }
			</div>
		</div>
	);
}
