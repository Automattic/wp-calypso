import { Button, Spinner } from '@wordpress/components';
import clsx from 'clsx';
import type { ReactNode, JSX } from 'react';

import './style.scss';

export interface ActionButtonsProps {
	primaryLabel: ReactNode;
	primaryOnClick?: () => void;
	primaryHref?: string;
	primaryType?: 'button' | 'submit';
	primaryLoading?: boolean;
	primaryDisabled?: boolean;
	/** Disables the primary button but keeps it focusable, e.g. while a required checkbox is unticked. */
	primaryAriaDisabled?: boolean;
	/** Id of an element that describes the primary button, e.g. why it's disabled. */
	primaryDescribedBy?: string;
	primaryClassName?: string;
	secondaryLabel?: ReactNode;
	secondaryOnClick?: () => void;
	secondaryDisabled?: boolean;
	secondaryClassName?: string;
	tertiaryLabel?: ReactNode;
	tertiaryOnClick?: () => void;
	tertiaryHref?: string;
	className?: string;
}

/**
 * Button group for connect screen actions
 * @example
 * <ActionButtons
 *   primaryLabel="Accept Invite"
 *   primaryOnClick={() => handleAccept()}
 *   primaryLoading={isSubmitting}
 *   primaryClassName="custom-primary-class"
 *   secondaryLabel="Cancel"
 *   secondaryOnClick={() => handleCancel()}
 *   secondaryClassName="custom-secondary-class"
 *   tertiaryLabel="Sign in with another account"
 *   tertiaryOnClick={() => handleSignIn()}
 * />
 * @example <caption>Actions that navigate render as links</caption>
 * <ActionButtons
 *   primaryLabel="Open the directory"
 *   primaryHref="https://example.com/directory"
 *   tertiaryLabel="Skip for now"
 *   tertiaryHref="/"
 * />
 */
export function ActionButtons( {
	primaryLabel,
	primaryOnClick,
	primaryHref,
	primaryType = 'button',
	primaryLoading = false,
	primaryDisabled = false,
	primaryAriaDisabled = false,
	primaryDescribedBy,
	primaryClassName,
	secondaryLabel,
	secondaryOnClick,
	secondaryDisabled = false,
	secondaryClassName,
	tertiaryLabel,
	tertiaryOnClick,
	tertiaryHref,
	className,
}: ActionButtonsProps ): JSX.Element {
	return (
		<div className={ clsx( 'connect-screen-action-buttons', className ) }>
			<div className="connect-screen-action-buttons__main">
				{ secondaryLabel && secondaryOnClick && (
					<Button
						variant="secondary"
						onClick={ secondaryOnClick }
						disabled={ secondaryDisabled || primaryLoading }
						className={ clsx( 'connect-screen-action-buttons__secondary', secondaryClassName ) }
					>
						{ secondaryLabel }
					</Button>
				) }
				<Button
					variant="primary"
					{ ...( primaryHref ? { href: primaryHref } : { type: primaryType } ) }
					onClick={ primaryOnClick }
					disabled={ primaryDisabled || primaryAriaDisabled || primaryLoading }
					accessibleWhenDisabled={ primaryAriaDisabled && ! primaryDisabled && ! primaryLoading }
					aria-describedby={ primaryDescribedBy }
					className={ clsx( 'connect-screen-action-buttons__primary', primaryClassName ) }
				>
					{ primaryLoading && <Spinner /> }
					{ ! primaryLoading && primaryLabel }
				</Button>
			</div>
			{ tertiaryLabel && ( tertiaryOnClick || tertiaryHref ) && (
				<Button
					variant="link"
					{ ...( tertiaryHref && { href: tertiaryHref } ) }
					onClick={ tertiaryOnClick }
					className="connect-screen-action-buttons__tertiary"
				>
					{ tertiaryLabel }
				</Button>
			) }
		</div>
	);
}
