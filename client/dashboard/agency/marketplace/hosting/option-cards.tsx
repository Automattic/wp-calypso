import { Icon, __experimentalText as Text } from '@wordpress/components';
import { check } from '@wordpress/icons';
import { Badge, Stack } from '@wordpress/ui';
import clsx from 'clsx';
import { Card, CardBody } from '../../../components/card';
import type { ReactNode } from 'react';

export interface OptionCardItem {
	value: string;
	label: string;
	/** What the option costs, under its name. */
	price?: ReactNode;
	description?: string;
	disabled?: boolean;
	/** A short status, such as why the option can't be picked. */
	tag?: string;
}

export default function OptionCards( {
	label,
	options,
	selected,
	onSelect,
}: {
	label: string;
	options: OptionCardItem[];
	selected: string;
	onSelect: ( value: string ) => void;
} ) {
	return (
		<div
			className="dashboard-marketplace-hosting__option-grid"
			role="radiogroup"
			aria-label={ label }
		>
			{ options.map( ( option ) => {
				const isSelected = option.value === selected;
				const select = () => {
					if ( ! option.disabled ) {
						onSelect( option.value );
					}
				};
				return (
					<Card
						key={ option.value }
						className={ clsx( 'dashboard-marketplace-hosting__option-card', {
							'is-selected': isSelected,
							'is-disabled': option.disabled,
						} ) }
						role="radio"
						aria-checked={ isSelected }
						aria-disabled={ option.disabled }
						tabIndex={ option.disabled ? -1 : 0 }
						onClick={ select }
						onKeyDown={ ( event: React.KeyboardEvent ) => {
							if ( event.key === 'Enter' || event.key === ' ' ) {
								event.preventDefault();
								select();
							}
						} }
					>
						<CardBody>
							<Stack direction="column" gap="sm">
								<Stack gap="sm" align="center" justify="space-between">
									<Text weight={ 600 }>{ option.label }</Text>
									<Icon icon={ check } className="dashboard-marketplace-hosting__option-check" />
								</Stack>
								{ option.price }
								{ option.description && <Text variant="muted">{ option.description }</Text> }
								{ option.tag && (
									<Stack gap="sm" align="center" justify="flex-start">
										<Badge>{ option.tag }</Badge>
									</Stack>
								) }
							</Stack>
						</CardBody>
					</Card>
				);
			} ) }
		</div>
	);
}
