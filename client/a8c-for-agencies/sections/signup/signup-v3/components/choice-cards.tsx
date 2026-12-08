/**
 * Multi-select answers shown as a list of toggleable rows. An option marked
 * `isOther` expands into a text field when selected, so people can describe
 * what's missing from the list.
 *
 * With `ranked`, `value` keeps click order and each selected row shows its
 * position (1, 2, 3…), so the order people pick in becomes their priority.
 * Rows stay where they are, and only the numbers show the order.
 *
 * With `max`, unpicked rows switch off once that many are picked.
 *
 * An option's `icon` draws itself in at the row's end when it's picked: line
 * icons trace their strokes, filled ones (sparkles) pop in piece by piece.
 */
import { TextareaControl } from '@wordpress/components';
import { Icon, check } from '@wordpress/icons';
import clsx from 'clsx';
import { useTranslate } from 'i18n-calypso';
import type { ChoiceOption } from '../lib/options';

type Props = {
	options: ChoiceOption[];
	value: string[];
	onChange: ( value: string[] ) => void;
	label: string;
	otherText?: string;
	onOtherTextChange?: ( text: string ) => void;
	otherPlaceholder?: string;
	ranked?: boolean;
	max?: number;
};

// Every path measures 1 long, so one stroke-dash animation in CSS draws any
// icon's lines in, whatever their real length.
const normalizePathLengths = ( node: HTMLSpanElement | null ) =>
	node?.querySelectorAll( 'path' ).forEach( ( path ) => path.setAttribute( 'pathLength', '1' ) );

export default function ChoiceCards( {
	options,
	value,
	onChange,
	label,
	otherText = '',
	onOtherTextChange,
	otherPlaceholder,
	ranked = false,
	max,
}: Props ) {
	const translate = useTranslate();

	const isFull = max !== undefined && value.length >= max;

	const toggle = ( optionValue: string ) =>
		onChange(
			value.includes( optionValue )
				? value.filter( ( v ) => v !== optionValue )
				: [ ...value, optionValue ]
		);

	return (
		<div className="a4a-choice-cards" role="group" aria-label={ label }>
			{ options.map( ( option ) => {
				const rank = value.indexOf( option.value ) + 1;
				const isSelected = rank > 0;
				const isExpanded = !! option.isOther && isSelected && !! onOtherTextChange;
				const isOff = isFull && ! isSelected;

				return (
					<div
						key={ option.value }
						className={ clsx( 'a4a-choice-card-group', { 'is-expanded': isExpanded } ) }
					>
						<button
							type="button"
							className={ clsx( 'a4a-choice-card', {
								'is-selected': isSelected,
								'is-off': isOff,
							} ) }
							aria-pressed={ isSelected }
							disabled={ isOff }
							aria-expanded={ option.isOther ? isExpanded : undefined }
							onClick={ () => toggle( option.value ) }
						>
							<span
								className={ clsx( 'a4a-choice-card-check', { 'is-ranked': ranked } ) }
								aria-hidden="true"
							>
								{ isSelected && ( ranked ? rank : <Icon icon={ check } size={ 16 } /> ) }
							</span>
							{ ranked && isSelected && (
								<span className="screen-reader-text">
									{ translate( 'Priority %(rank)d', { args: { rank } } ) }
								</span>
							) }
							<span className="a4a-choice-card-text">
								<span className="a4a-choice-card-label">{ option.label }</span>
								{ option.description && (
									<span className="a4a-choice-card-description">{ option.description }</span>
								) }
							</span>
							{ option.icon && (
								<span
									className="a4a-choice-card-icon"
									aria-hidden="true"
									ref={ normalizePathLengths }
								>
									<Icon icon={ option.icon } size={ 24 } />
								</span>
							) }
						</button>

						{ isExpanded && (
							<div className="a4a-choice-card-other">
								<TextareaControl
									__nextHasNoMarginBottom
									label={ translate( 'Tell us more' ) }
									hideLabelFromVision
									value={ otherText }
									onChange={ onOtherTextChange }
									placeholder={ otherPlaceholder ?? translate( 'Tell us more…' ) }
									rows={ 3 }
									maxLength={ 500 }
									// Focus the field as soon as "Other" is picked.
									// eslint-disable-next-line jsx-a11y/no-autofocus
									autoFocus
								/>
							</div>
						) }
					</div>
				);
			} ) }
		</div>
	);
}
