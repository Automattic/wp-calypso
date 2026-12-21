import { Badge } from '@automattic/components';
import { Button, VisuallyHidden } from '@wordpress/components';
import { useInstanceId } from '@wordpress/compose';
import { Icon } from '@wordpress/icons';
import clsx from 'clsx';
import './style.scss';
import { TranslateResult } from 'i18n-calypso';

export interface SelectItem< T > {
	key: string;
	title: TranslateResult;
	badge?: TranslateResult;
	description: TranslateResult;
	icon: React.ReactElement;
	titleIcon?: React.ReactElement; // If titleIcon is set, it will show on the same line of title and, icon will be ignored
	value: T;
	actionText: TranslateResult | null;
	hidden?: boolean;
	disabled?: boolean;
	// Shown under the description of a disabled item and referenced as the button's description.
	disabledReason?: TranslateResult;
	isPrimary?: boolean;
	allItemClickable?: boolean;
	'aria-label'?: string;
}

interface Props< T > {
	className?: string;
	items: SelectItem< T >[];
	onSelect: ( value: T ) => void;
	preventWidows: ( text: TranslateResult, wordsToKeep?: number ) => string;
}

function SelectItems< T >( { className, items, onSelect, preventWidows }: Props< T > ) {
	const instanceId = useInstanceId( SelectItems, 'select-items' );

	return (
		<div className={ clsx( 'select-items', className ) }>
			{ items.map(
				( {
					key,
					title,
					badge,
					description,
					icon,
					titleIcon,
					actionText,
					value,
					allItemClickable,
					disabled,
					disabledReason,
					'aria-label': ariaLabel,
				} ) => (
					<div key={ key } className={ clsx( 'select-items__item', { 'is-disabled': disabled } ) }>
						{ ! titleIcon && (
							<Icon className="select-items__item-icon" icon={ icon } size={ 24 } />
						) }
						<div className="select-items__item-info-wrapper">
							<div className="select-items__item-info" aria-hidden="true">
								<h2 className="select-items__item-title">
									{ titleIcon && (
										<Icon className="select-items__item-icon" icon={ titleIcon } size={ 24 } />
									) }
									<span className="select-items__item-title-text">{ preventWidows( title ) }</span>
									{ badge && (
										<span className="select-items__item-title-badge">
											<Badge className="free-domain__primary-badge" type="info-green">
												{ preventWidows( badge ) }
											</Badge>
										</span>
									) }
								</h2>
								<div className="select-items__item-description">
									{ preventWidows( description ) }
									{ disabled && disabledReason && <p>{ preventWidows( disabledReason ) }</p> }
								</div>
							</div>
							{ actionText && (
								<Button
									label={ `${ title }. ${ actionText }` }
									variant="secondary"
									className="select-items__item-button"
									onClick={ () => onSelect( value ) }
									aria-hidden={ allItemClickable && ! disabled ? 'true' : 'false' }
									tabIndex={ allItemClickable && ! disabled ? -1 : 0 }
									disabled={ disabled }
									accessibleWhenDisabled
									aria-describedby={
										disabled && disabledReason
											? `${ instanceId }-${ key }-disabled-reason`
											: undefined
									}
								>
									{ actionText }
								</Button>
							) }
							{ disabled && disabledReason && (
								// The visible copy above is aria-hidden, so the button's description needs its own node.
								<VisuallyHidden id={ `${ instanceId }-${ key }-disabled-reason` }>
									{ disabledReason }
								</VisuallyHidden>
							) }
						</div>
						{ allItemClickable && ! disabled && (
							<button
								className="select-items__item-clickable"
								onClick={ () => onSelect( value ) }
								aria-label={ ariaLabel || `${ title }. ${ description }` }
							/>
						) }
					</div>
				)
			) }
		</div>
	);
}

export default SelectItems;
