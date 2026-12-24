import { CheckboxControl, Icon } from '@wordpress/components';
import { published, swatch } from '@wordpress/icons';
import { Stack } from '@wordpress/ui';
import { CollapsibleCard } from '../../../../components/collapsible-card';
import { Text } from '../../../../components/text';

interface SetupStepProps {
	expanded: boolean;
	completed: boolean;
	title: string;
	label?: string;
	children: React.ReactNode;
	onCheckboxChange: ( checked: boolean ) => void;
	onToggle: ( expanded: boolean ) => void;
	className?: string;
}

export default function SetupStep( {
	expanded,
	completed,
	title,
	label,
	children,
	onCheckboxChange,
	onToggle,
	className,
}: SetupStepProps ) {
	return (
		<CollapsibleCard
			className={ className }
			header={
				<Stack gap="lg" align="center" justify="flex-start">
					<Icon
						size={ 24 }
						icon={ completed ? published : swatch }
						style={ {
							color: completed
								? 'var(--dashboard__background-color-success)'
								: 'var(--dashboard-menu-item__color)',
						} }
					/>
					<Text variant="heading-lg">{ title }</Text>
				</Stack>
			}
			expanded={ expanded }
			onToggle={ onToggle }
			size={ { blockStart: 'medium', blockEnd: 'medium', inlineStart: 'none', inlineEnd: 'none' } }
			isBorderless
		>
			<Stack
				direction="column"
				gap="xl"
				style={ { paddingInlineStart: '40px', paddingTop: '16px' } }
			>
				{ children }
				{ label && (
					<CheckboxControl
						checked={ completed }
						onChange={ onCheckboxChange }
						label={ label }
						__nextHasNoMarginBottom
					/>
				) }
			</Stack>
		</CollapsibleCard>
	);
}
