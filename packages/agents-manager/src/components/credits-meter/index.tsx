import { ProgressRing } from '@automattic/agenttic-ui';
import { Button, Dropdown } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { chartBar } from '@wordpress/icons';
import clsx from 'clsx';
import {
	type CreditsStatus,
	getCreditsRingPercent,
	getCreditsToggleLabel,
} from '../../utils/credits';
import { getCreditsAnswerStatus } from '../../utils/credits-command';
import { CreditsDetails, type CreditsDetailsButton } from '../credits-details';
import type { CreditsPurchaseAction } from '../../utils/credits-access';
import './style.scss';

interface Props {
	status: CreditsStatus;
	isOpen: boolean;
	onToggle: ( willOpen: boolean ) => void;
	/** Mock CTA: Upgrade on free plans, Add credits on paid ones. */
	onAction?: () => void;
	/** The live balance's Upgrade or Add credits link. */
	action?: CreditsPurchaseAction;
	/** Add credits, after Upgrade. */
	secondaryAction?: CreditsPurchaseAction;
	/** Shown instead of a CTA to people who can't buy for the site themselves. */
	purchaseHint?: string;
	/** Full balance and purchases page, when available. */
	manageUrl?: string;
	/** Asks the chat for the balance, as typing `/credits` does. */
	onShowCredits?: () => void;
}

/**
 * The composer's credits toggle and popover. The ring shows all credits left, top-ups included,
 * against one period's allowance, so it is empty only when none are left. The tooltip and the
 * popover's total give the amount.
 */
export default function CreditsMeter( {
	status,
	isOpen,
	onToggle,
	onAction,
	action,
	secondaryAction,
	purchaseHint,
	manageUrl,
	onShowCredits,
}: Props ) {
	const label = getCreditsToggleLabel( status );
	const ringPercent = getCreditsRingPercent( status );
	const isFree = status.plan === 'free';
	const buttons: CreditsDetailsButton[] = [];
	if ( action ) {
		buttons.push( { ...action, variant: 'primary' } );
	}
	if ( secondaryAction ) {
		buttons.push( { ...secondaryAction, variant: 'secondary' } );
	}
	if ( ! action && onAction ) {
		buttons.push( {
			label: isFree
				? __( 'Upgrade', __i18n_text_domain__ )
				: __( 'Add credits', __i18n_text_domain__ ),
			variant: isFree ? 'primary' : 'secondary',
			onClick: onAction,
		} );
	}

	return (
		<Dropdown
			className="agents-manager-credits-meter"
			contentClassName="agents-manager-credits-meter__popover"
			open={ isOpen }
			onToggle={ onToggle }
			focusOnMount
			// Render inside the panel node so the popover stacks with the panel
			popoverProps={ {
				inline: true,
				placement: 'top-end',
				offset: 8,
				role: 'dialog',
				'aria-label': __( 'Site credits', __i18n_text_domain__ ),
			} }
			renderToggle={ ( { onToggle: toggle } ) => (
				<Button
					className="agents-manager-credits-meter__toggle"
					icon={
						<ProgressRing
							percent={ ringPercent }
							tone="primary"
							className={ clsx( 'agents-manager-credits-meter__ring', {
								'agents-manager-credits-meter__ring--empty': ringPercent === 0,
							} ) }
						/>
					}
					iconSize={ 16 }
					label={ label }
					showTooltip={ ! isOpen }
					aria-expanded={ isOpen }
					aria-haspopup="dialog"
					onClick={ toggle }
					size="compact"
				/>
			) }
			renderContent={ () => (
				<div className="agents-manager-credits-meter__content">
					<div className="agents-manager-credits-meter__header">
						<span className="agents-manager-credits-meter__title">
							{ __( 'Site credits', __i18n_text_domain__ ) }
						</span>
						{ onShowCredits && (
							<Button
								className="agents-manager-credits-meter__show-credits"
								icon={ chartBar }
								iconSize={ 20 }
								label={ __( 'Show my credits in the chat', __i18n_text_domain__ ) }
								onClick={ onShowCredits }
								size="small"
							/>
						) }
						{ manageUrl && (
							<Button
								className="agents-manager-credits-meter__manage"
								variant="link"
								href={ manageUrl }
								target="_blank"
							>
								{ __( 'Manage', __i18n_text_domain__ ) }
							</Button>
						) }
					</div>
					<CreditsDetails
						status={ getCreditsAnswerStatus( status ) }
						purchaseHint={ purchaseHint }
						buttons={ buttons }
					/>
				</div>
			) }
		/>
	);
}
