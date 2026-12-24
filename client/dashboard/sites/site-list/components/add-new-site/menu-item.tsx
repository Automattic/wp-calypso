import { Button } from '@wordpress/components';
import { Icon } from '@wordpress/icons';
import { Stack } from '@wordpress/ui';
import { Text } from '../../../../components/text';
import type { ComponentProps, JSX } from 'react';

type MenuItemProps = {
	children?: JSX.Element;
	description: string;
	title: string;
	icon: JSX.Element;
};

function MenuItem( {
	children,
	description,
	title,
	icon,
	...buttonProps
}: MenuItemProps & ComponentProps< typeof Button > ) {
	return (
		<Button
			className="dashboard-add-new-site__menu-item"
			{ ...buttonProps }
			label={ title }
			showTooltip={ false }
		>
			<Stack gap="sm" align="start" justify="flex-start">
				<div style={ { flexShrink: 0 } }>
					<Icon className="dashboard-add-new-site__menu-item-icon" icon={ icon } />
				</div>
				<Stack direction="column" gap="sm">
					<Text variant="heading-md">{ title }</Text>
					<Text tone="muted" render={ <p /> }>
						{ description }
					</Text>
					{ children }
				</Stack>
			</Stack>
		</Button>
	);
}

export default MenuItem;
